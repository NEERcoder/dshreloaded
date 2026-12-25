import { emptyQuestion, labels, type Kind, type Question } from "./api";
import Papa from "papaparse";
import { unzipSync, strFromU8 } from "fflate";

function keyOf(q: Question, v: string) {
  if (["essay", "short", "blank"].includes(q.type)) return v.trim();
  const letters = v.toUpperCase().replace(/\s+/g, "").split(/[,;/]/);
  if (letters.every((s) => /^[A-J]$/.test(s)))
    return [...new Set(letters.map((s) => s.charCodeAt(0) - 65))]
      .sort()
      .join(",");
  const idx = q.options.findIndex(
    (o) => o.trim().toLowerCase() === v.trim().toLowerCase(),
  );
  return idx < 0 ? "" : String(idx);
}
function typeOf(t: string, opts: string[]): Kind {
  const value = t.trim().toLowerCase();
  if (value in labels && Object.prototype.hasOwnProperty.call(labels, value))
    return value as Kind;
  if (value.includes("multiple correct")) return "multi";
  if (value.includes("descriptive")) return "essay";
  if (value.includes("true") || /^true,false$/i.test(opts.join(",")))
    return "boolean";
  if (value.includes("fill")) return "blank";
  return opts.length ? "single" : "short";
}
function make(
  text: string,
  opts: string[],
  key: string,
  type = "",
  why = "",
  points = "1",
  penalty = "0",
  seconds = "0",
) {
  const q = emptyQuestion(typeOf(type, opts));
  q.text = text.trim();
  if (opts.length) q.options = opts;
  q.key = keyOf(q, key);
  q.explanation = why.trim();
  if (q.type === "single" && q.key.includes(",")) q.type = "multi";
  q.points = Number(points) || 1;
  q.penalty = Number(penalty) || 0;
  q.seconds = Number(seconds) || 0;
  return q;
}

export function parseText(source: string) {
  const [body, keyText = ""] = source
    .replace(/\r/g, "")
    .replace(/^.*\bPage\s+\d+\s+of\s+\d+\s*$/gim, "")
    .split(/(?:Part\s+[IVX\d]+\s*:\s*)?Answer Key\b/i);
  const keys = new Map<string, string[]>();
  for (const [, i, k, exp] of keyText.matchAll(
    /^\s*(\d+)[.):-]?\s+([A-J])\b([\s\S]*?)(?=\n\s*\d+[.):-]?\s+[A-J]\b|(?![\s\S]))/gim,
  ))
    keys.set(i, [k, exp.replace(/\s+/g, " ").trim()]);
  const items: Question[] = [];
  for (const [, num, block] of body.matchAll(
    /^\s*(?:Q(?:uestion)?\s*)?(\d+)[.):]\s+([\s\S]*?)(?=\n\s*(?:Q(?:uestion)?\s*)?\d+[.):]\s+|(?![\s\S]))/gim,
  )) {
    const fields = new Map<string, string>();
    const lines = block
      .split("\n")
      .map((x) => x.trim())
      .filter((x) => {
        const m = x.match(
          /^(?:correct )?(answer|marks|time|negative|type|explanation)\s*:\s*(.+)/i,
        );
        if (m) fields.set(m[1].toLowerCase(), m[2]);
        return !m;
      });
    const [title, ...opts] = lines
      .join("\n")
      .split(/(?:^|\n)\(?[A-J][.)]\s+/i)
      .map((s) => s.replace(/\s+/g, " ").trim());
    items.push(
      make(
        title,
        opts,
        fields.get("answer") || keys.get(num)?.[0] || "",
        fields.get("type"),
        fields.get("explanation") || keys.get(num)?.[1],
        fields.get("marks"),
        fields.get("negative"),
        fields.get("time"),
      ),
    );
  }
  return items;
}
function table(rows: string[][]) {
  const head = rows.shift()?.map((x) => x.trim().toLowerCase()) ?? [];
  if (!head.includes("question"))
    throw Error(
      "Include a Question column. Download the template for column names.",
    );
  return rows
    .filter((r) => r[head.indexOf("question")]?.trim())
    .map((r) => {
      const get = (name: string) => r[head.indexOf(name)]?.trim() || "";
      return make(
        get("question"),
        [..."abcdefghij"].map(get).filter(Boolean),
        get("answer"),
        get("type"),
        get("explanation"),
        get("marks"),
        get("negative"),
        get("time"),
      );
    });
}
function office(bytes: Uint8Array, word: boolean) {
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        !/^(word\/document|xl\/(sharedStrings|worksheets\/sheet1))\.xml$/.test(
          f.name,
        )
      )
        return false;
      if ((size += f.originalSize) > 16e6) throw Error("Document too large");
      return true;
    },
  });
  const xml = (path: string) =>
    new DOMParser().parseFromString(
      files[path] ? strFromU8(files[path]) : "<empty/>",
      "application/xml",
    );
  const tags = (doc: Document | Element, name: string) =>
    Array.from(doc.getElementsByTagNameNS("*", name));
  if (word)
    return parseText(
      tags(xml("word/document.xml"), "p")
        .map((p) => p.textContent)
        .join("\n"),
    );
  const shared = tags(xml("xl/sharedStrings.xml"), "si").map(
    (x) => x.textContent || "",
  );
  return table(
    tags(xml("xl/worksheets/sheet1.xml"), "row").map((row) => {
      const fields: string[] = [];
      for (const c of tags(row, "c")) {
        const i = (c.getAttribute("r") || "A").charCodeAt(0) - 65;
        const v = tags(c, "v")[0]?.textContent || c.textContent || "";
        fields[i] = c.getAttribute("t") === "s" ? shared[+v] : v;
      }
      return fields;
    }),
  );
}
export async function importPaper(file: File) {
  if (file.size > 8e6) throw Error("Choose a file smaller than 8 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "csv")
    return table(
      Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data,
    );
  if (ext === "txt") return parseText(await file.text());
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (ext === "docx" || ext === "xlsx") return office(bytes, ext === "docx");
  if (ext !== "pdf") throw Error("Use PDF, DOCX, XLSX, CSV or TXT.");
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
  ).default;
  const doc = await pdf.getDocument({ data: bytes, isEvalSupported: false })
    .promise;
  try {
    if (doc.numPages > 80) throw Error("Import up to 80 pages at a time.");
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      let y = Infinity;
      for (const item of content.items)
        if ("str" in item && item.str.trim()) {
          text +=
            (Math.abs(y - item.transform[5]) > 3 ? "\n" : " ") +
            item.str.trim();
          y = item.transform[5];
        }
      text += "\n";
    }
    return parseText(text);
  } finally {
    await doc.destroy();
  }
}
