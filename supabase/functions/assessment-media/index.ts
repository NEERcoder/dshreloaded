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
class MediaError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
// A client may omit Content-Length. Bound the bytes before parsing multipart
// data or scheduler JSON, including chunked requests.
async function readBody(req: Request, limit: number) {
  if (Number(req.headers.get("content-length")) > limit)
    throw new MediaError("Request too large.", 413);
  if (!req.body) throw new MediaError("Missing request body.");
  const reader = req.body.getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new MediaError("Request too large.", 413);
      }
      parts.push(new Uint8Array(result.value));
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Blob(parts), {headers: {"content-type": req.headers.get("content-type") || ""}});
}

// Check the container created by the camera or MediaRecorder. This does not
// decode untrusted media or claim to validate every codec or frame.
async function matchesCapture(file: File, mime: string) {
  const head = new Uint8Array(await file.slice(0, 128).arrayBuffer());
  const starts = (...signature: number[]) => signature.every((byte, i) => head[i] === byte);
  if (mime === "image/jpeg") {
    if (file.size < 20 || !starts(0xff, 0xd8, 0xff)) return false;
    const end = new Uint8Array(await file.slice(-2).arrayBuffer());
    return end[0] === 0xff && end[1] === 0xd9;
  }
  const header = String.fromCharCode(...head);
  if (mime.endsWith("/webm"))
    return starts(0x1a, 0x45, 0xdf, 0xa3) && header.includes("webm");
  if (mime.endsWith("/mp4")) {
    if (head.length < 16 || header.slice(4, 8) !== "ftyp") return false;
    const size = new DataView(head.buffer).getUint32(0);
    return size >= 16 && size <= file.size && /^(isom|iso[2-9]|mp4[12]|avc1|M4A |M4V |qt  |cmf[acv])$/.test(header.slice(8,12));
  }
  return mime === "audio/ogg" && header.startsWith("OggS\x00") &&
    (header.includes("OpusHead") || header.includes("vorbis"));
}

async function sql(op: string, data: object) {
  const r = await db.rpc("assessment_media", { p_op: op, p_data: data });
  if (r.error) {
    console.error("assessment_media_rpc_failed", { op, code: r.error.code });
    throw new MediaError("Assessment media service could not complete the request.", 503);
  }
  return r.data;
}
// A resumable session URL is response data. Validate it before attaching
// either the OAuth bearer or the student's file. No provider hop may redirect.
function uploadSession(location: string | null): string {
  const invalid = () => new MediaError("Drive could not start the upload. Please retry.", 503);
  if (!location) throw invalid();
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    throw invalid();
  }
  if (url.origin !== "https://www.googleapis.com" ||
      url.protocol !== "https:" || url.username || url.password || url.hash ||
      url.pathname !== "/upload/drive/v3/files" ||
      url.searchParams.get("uploadType") !== "resumable" ||
      !url.searchParams.get("upload_id")) throw invalid();
  return url.href;
}

async function googleRequest(url: string, init: RequestInit, timeoutMs: number) {
  try {
    return await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new MediaError("Google Drive did not respond in time. Check your connection and retry.", 503);
  }
}

async function connect() {
  const client_id = env("DRIVE_CLIENT_ID"),
    client_secret = env("DRIVE_CLIENT_SECRET"),
    refresh_token = env("DRIVE_REFRESH_TOKEN");
  if (!client_id || !client_secret || !refresh_token)
    throw new MediaError("Drive setup is incomplete. Ask the JAVLIN admin to add the Google Drive OAuth secrets.", 503);
  const res = await googleRequest("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      client_secret,
      refresh_token,
      grant_type: "refresh_token",
    }),
  }, 10000);
  const tokenResult = await res.json();
  const token = tokenResult.access_token;
  if (!res.ok || !token) {
    console.error("drive_oauth_refresh_failed", { status: res.status });
    if (tokenResult.error === "invalid_grant")
      throw new MediaError("Google Drive authorization expired or was revoked. Reconnect the JAVLIN Drive account.", 503);
    throw new MediaError("Google Drive could not authorize JAVLIN. Check the OAuth client and refresh token in Edge Function secrets.", 503);
  }
  return async (url: string, options: RequestInit = {}) => {
    const r = await googleRequest(url, {
      ...options,
      headers: { Authorization: "Bearer " + token, ...options.headers },
    }, options.method === "PUT" || url.endsWith("?alt=media") ? 30000 : 10000);
    if (!r.ok && !(r.status === 404 && options.method === "DELETE")) {
      console.error("drive_api_failed", { status: r.status, method: options.method || "GET" });
      if (r.status === 401)
        throw new MediaError("Google Drive authorization expired. Reconnect the JAVLIN Drive account.", 503);
      if (r.status === 403)
        throw new MediaError("Google Drive denied access. Check that the OAuth account, consent, and Drive scope are correct.", 503);
      throw new MediaError("Google Drive is temporarily unavailable. Please retry.", 503);
    }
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
      const body = await (await readBody(req, 2048)).json().catch(() => null);
      if (body?.action !== "purge" || typeof body.token !== "string" || !body.token || body.token.length > 256)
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
    if (!req.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;"))
      return json({error:"Expected a media form."}, 415);
    const body = await (await readBody(req, 8500000)).formData().catch(() => null);
    if (!body) return json({error:"Invalid media form."}, 400);
    const action = body.get("action");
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
    if ((action !== "view" && action !== "upload") ||
        typeof args.attempt !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(args.attempt) ||
        !/^(?:photo|extra|audio|video)-(?:0|[1-9][0-9]?)$/.test(args.slot))
      return json({error:"Invalid assessment or recording slot."}, 400);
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
    if (body.getAll("file").length !== 1 || !(file instanceof File) || !file.size)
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
    if (!await matchesCapture(file, mime))
      return json({error:"The recording format could not be verified. Check your camera or microphone and retry."}, 415);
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
      const result = await drive(uploadSession(session.headers.get("location")), {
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
    if (e instanceof MediaError) return json({ error: e.message }, e.status);
    console.error("assessment_media_request_failed", { name: e instanceof Error ? e.name : "unknown" });
    return json(
      {
        error: "Media access failed. Please retry; if it continues, ask the JAVLIN admin to check the media service logs.",
      },
      503,
    );
  }
});
