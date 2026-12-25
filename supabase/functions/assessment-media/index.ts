// The browser never receives Drive credentials, file IDs or public sharing URLs.
// JWTs are checked by Auth here. Only the scheduled purge uses a separate private nonce.
import { createClient } from "npm:@supabase/supabase-js@2.109.0";
const env = (name: string) => Deno.env.get(name) || "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const base = "https://www.googleapis.com/drive/v3/files";
const cors = {
  "Access-Control-Allow-Origin": "https://javlin.space",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
async function sql(op: string, data: object) {
  const r = await db.rpc("assessment_media", { p_op: op, p_data: data });
  if (r.error) throw Error("Denied");
  return r.data;
}
async function connect() {
  const client_id = env("DRIVE_CLIENT_ID"),
    client_secret = env("DRIVE_CLIENT_SECRET"),
    refresh_token = env("DRIVE_REFRESH_TOKEN");
  if (!client_id || !client_secret || !refresh_token)
    throw Error("unconfigured");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      client_secret,
      refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const token = (await res.json()).access_token;
  if (!res.ok || !token) throw Error("unconfigured");
  return async (url: string, options: RequestInit = {}) => {
    const r = await fetch(url, {
      ...options,
      headers: { Authorization: "Bearer " + token, ...options.headers },
    });
    if (!r.ok && !(r.status === 404 && options.method === "DELETE"))
      throw Error("Drive failed");
    return r;
  };
}
type Drive = Awaited<ReturnType<typeof connect>>;
async function folder(drive: Drive, parent: string, name: string) {
  const clean = name.replace(/[^\p{L}\p{M}\p{N} _.-]/gu, "_");
  const mimeType = "application/vnd.google-apps.folder";
  const q =
    "trashed=false and mimeType='" +
    mimeType +
    "' and name='" +
    clean +
    "' and '" +
    parent +
    "' in parents";
  const existing = (
    await (
      await drive(
        base +
          "?" +
          new URLSearchParams({ q, fields: "files(id)", pageSize: "1" }),
      )
    ).json()
  ).files[0];
  if (existing) return existing.id;
  return (
    await (
      await drive(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: clean, parents: [parent], mimeType }),
      })
    ).json()
  ).id;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({}, 405);
  try {
    if (req.headers.get("content-type")?.includes("application/json")) {
      const body = await req.json();
      if (body.action !== "purge" || typeof body.token !== "string")
        return json({}, 403);
      const items = await sql("expired", { token: body.token });
      if (items.length) {
        const drive = await connect();
        for (let i = 0; i < items.length; i += 5)
          await Promise.all(
            items
              .slice(i, i + 5)
              .map(async ({ drive_id: file }: { drive_id: string }) => {
                await drive(base + "/" + encodeURIComponent(file), {
                  method: "DELETE",
                });
                await sql("deleted", { file });
              }),
          );
      }
      return json({ ok: true });
    }
    const jwt = req.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!jwt) return json({}, 401);
    const {
      data: { user },
    } = await db.auth.getUser(jwt);
    if (!user) return json({}, 401);
    if (Number(req.headers.get("content-length")) > 8500000)
      return json({}, 413);
    const body = await req.formData(),
      action = body.get("action");
    const args = {
      user: user.id,
      attempt: body.get("attempt") || null,
      slot: String(body.get("slot")),
      device: body.get("device"),
    };
    const admin = async () => {
      const client = createClient(
        env("SUPABASE_URL"),
        env("SUPABASE_ANON_KEY"),
        { global: { headers: { Authorization: "Bearer " + jwt } } },
      );
      return (await client.rpc("is_admin")).data === true;
    };
    if (action === "status") {
      if (!(await admin()) && !(await sql("allowed", args)))
        return json({
          error:
            "Drive verification is available only to admins and eligible candidates during their test window.",
        });
      const drive = await connect();
      await folder(drive, "root", "JAVLIN Assessments");
      await sql("ready", {});
      return json({ ready: true });
    }
    if (action === "view") {
      if (!(await admin())) return json({}, 403);
      const info = await sql("view", args),
        drive = await connect();
      const file = await drive(
        base + "/" + encodeURIComponent(info.file) + "?alt=media",
      );
      return new Response(file.body, {
        headers: {
          ...cors,
          "Content-Type": "application/octet-stream",
          "X-Media-Type": info.mime,
          "Access-Control-Expose-Headers": "X-Media-Type",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    const file = body.get("file");
    if (action !== "upload" || !(file instanceof File) || !file.size)
      return json({}, 400);
    const mime = file.type.split(";")[0],
      ext = (
        {
          "image/jpeg": "jpg",
          "audio/webm": "webm",
          "audio/mp4": "m4a",
          "audio/ogg": "ogg",
          "video/webm": "webm",
          "video/mp4": "mp4",
        } as Record<string, string>
      )[mime];
    const kind = args.slot.split("-")[0],
      expected = ["audio", "video"].includes(kind) ? kind : "image";
    if (
      !ext ||
      !mime.startsWith(expected + "/") ||
      file.size > (expected === "video" ? 8000000 : 600000)
    )
      return json({}, 400);
    const info = await sql("reserve", { ...args, mime });
    if (info.done) return json({ ok: true });
    try {
      const drive = await connect();
      let parent = "root";
      for (const name of ["JAVLIN Assessments", info.group, info.folder])
        parent = await folder(drive, parent, name);
      const session = await drive(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Upload-Content-Type": mime,
            "X-Upload-Content-Length": String(file.size),
          },
          body: JSON.stringify({
            parents: [parent],
            name:
              info.student.replace(/[^a-zA-Z0-9_.-]/g, "_") +
              "_" +
              args.slot +
              "." +
              ext,
            mimeType: mime,
          }),
        },
      );
      const result = await drive(session.headers.get("location")!, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: file,
      });
      const id = (await result.json()).id;
      if (!id) throw Error("Upload failed");
      try {
        if (!(await sql("complete", { ...args, file: id })))
          throw Error("Could not save reference");
      } catch {
        await drive(base + "/" + encodeURIComponent(id), { method: "DELETE" });
        throw Error("Upload failed");
      }
      return json({ ok: true });
    } catch (e) {
      await sql("abort", args);
      throw e;
    }
  } catch (e) {
    if (e instanceof Error && e.message === "unconfigured")
      return json({
        error:
          "Google Drive is not configured for JAVLIN. Contact the administrator before starting.",
      });
    return json(
      {
        error:
          "Media access unavailable. Check your permissions and try again.",
      },
      400,
    );
  }
});
