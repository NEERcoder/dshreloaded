/**
 * Dependency-free PDF bytes for a resume snapshot — used by the admin ZIP export.
 *
 * Why this exists: the student-facing "Download PDF" uses the browser's print engine
 * (print.ts), which can show a dialog but cannot hand back bytes. A ZIP of hundreds of
 * resumes needs bytes, in memory, with no dialog and no server. This writes a small,
 * valid PDF 1.4 with the standard Helvetica fonts: selectable text, ATS-readable, ~4 KB
 * per resume, nothing stored anywhere.
 *
 * Honest limits (also written into the ZIP's README.txt when they occur):
 *   * Standard fonts are Latin-only (WinAnsi). Characters outside it (e.g. Devanagari)
 *     are replaced by "?" in the PDF and counted in `replacedChars`. The full text is
 *     always present in Applications.xlsx/csv.
 *   * The layout follows the chosen template's structure and colours but is not pixel-
 *     identical to the browser preview.
 *
 * Pure module: no DOM, no React.
 */
import { dateRange, pruneResume, type ResumeContent, type TemplateId } from "./schema";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42;
const CONTENT_W = PAGE_W - MARGIN * 2;

// Standard Helvetica / Helvetica-Bold advance widths (per 1000 em) for ASCII 32..126.
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

type FontKey = "F1" | "F2";
const widthOf = (code: number, font: FontKey): number => {
  const table = font === "F1" ? W_REG : W_BOLD;
  return code >= 32 && code <= 126 ? table[code - 32] : 556;
};

const CP1252: Record<number, number> = {
  0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2026: 0x85, 0x20ac: 0x80,
};

/** Maps a string to WinAnsi bytes; anything unmappable becomes "?" and is counted. */
function encode(text: string, counter: { replaced: number }): number[] {
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x09 || cp === 0x0a || cp === 0x0d) out.push(0x20);
    else if (cp >= 0x20 && cp <= 0x7e) out.push(cp);
    else if (cp >= 0xa0 && cp <= 0xff) out.push(cp);
    else if (CP1252[cp] !== undefined) out.push(CP1252[cp]);
    else if (cp < 0x20 || (cp >= 0x80 && cp < 0xa0)) continue;
    else { out.push(0x3f); counter.replaced += 1; }
  }
  return out;
}

const textWidth = (bytes: number[], size: number, font: FontKey) => (bytes.reduce((a, c) => a + widthOf(c, font), 0) * size) / 1000;
const hex = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
const num = (n: number) => (Math.round(n * 100) / 100).toString();
const rgb = (r: number, g: number, b: number) => `${num(r / 255)} ${num(g / 255)} ${num(b / 255)}`;

const NAVY = rgb(7, 26, 51);
const BLUE = rgb(23, 105, 255);
const ORANGE = rgb(255, 122, 48);
const GRAY = rgb(71, 85, 105);
const INK = rgb(15, 27, 45);
const LINE = rgb(213, 222, 234);
const WHITE = rgb(255, 255, 255);

/** Greedy word wrap on real glyph widths; overlong tokens are hard-split. */
function wrap(bytes: number[], size: number, font: FontKey, maxW: number): number[][] {
  const lines: number[][] = [];
  const words: number[][] = [];
  let cur: number[] = [];
  for (const b of bytes) {
    if (b === 0x20) { if (cur.length) { words.push(cur); cur = []; } } else cur.push(b);
  }
  if (cur.length) words.push(cur);
  let line: number[] = [];
  for (let w of words) {
    while (textWidth(w, size, font) > maxW) {
      let cut = 1;
      while (cut < w.length && textWidth(w.slice(0, cut + 1), size, font) <= maxW) cut++;
      if (line.length) { lines.push(line); line = []; }
      lines.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    const candidate = line.length ? [...line, 0x20, ...w] : w;
    if (line.length && textWidth(candidate, size, font) > maxW) { lines.push(line); line = w; } else line = candidate;
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

type Pen = {
  pages: string[];
  ops: string[];
  y: number;
  counter: { replaced: number };
};

function newPage(pen: Pen) { if (pen.ops.length) pen.pages.push(pen.ops.join("\n")); pen.ops = []; pen.y = PAGE_H - MARGIN; }

const ensure = (pen: Pen, needed: number) => { if (pen.y - needed < MARGIN) newPage(pen); };

function drawText(pen: Pen, x: number, y: number, bytes: number[], size: number, font: FontKey, color: string) {
  if (!bytes.length) return;
  pen.ops.push(`BT /${font} ${num(size)} Tf ${color} rg ${num(x)} ${num(y)} Td <${hex(bytes)}> Tj ET`);
}
const rule = (pen: Pen, y: number, color = LINE, width = 0.6) =>
  pen.ops.push(`${color} RG ${num(width)} w ${num(MARGIN)} ${num(y)} m ${num(PAGE_W - MARGIN)} ${num(y)} l S`);
const rect = (pen: Pen, x: number, y: number, w: number, h: number, color: string) =>
  pen.ops.push(`${color} rg ${num(x)} ${num(y)} ${num(w)} ${num(h)} re f`);

/** Height a wrapped paragraph will take, so an entry can be kept in one piece. */
const paraHeight = (lines: number, size: number) => lines * size * 1.38;

function paragraph(pen: Pen, text: string, size: number, font: FontKey, color: string, indent = 0, bullet = false, maxW = CONTENT_W) {
  const bytes = encode(text, pen.counter);
  const lines = wrap(bytes, size, font, maxW - indent);
  for (let i = 0; i < lines.length; i++) {
    ensure(pen, size * 1.38);
    pen.y -= size * 1.38;
    if (bullet && i === 0) drawText(pen, MARGIN + indent - 9, pen.y, [0x95], size, "F1", color);
    drawText(pen, MARGIN + indent, pen.y, lines[i], size, font, color);
  }
}

function descriptionLines(text: string): { text: string; bullet: boolean }[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => /^[-•*]\s+/.test(l) ? { text: l.replace(/^[-•*]\s+/, ""), bullet: true } : { text: l, bullet: false });
}

function estimateDescription(text: string, size: number): number {
  let h = 0;
  for (const l of descriptionLines(text)) {
    const bytes = encode(l.text, { replaced: 0 });
    h += paraHeight(wrap(bytes, size, "F1", CONTENT_W - (l.bullet ? 12 : 0)).length, size);
  }
  return h;
}

function twoColumnRow(pen: Pen, left: string, right: string, size: number, leftFont: FontKey, leftColor: string) {
  const r = encode(right, pen.counter);
  const rw = r.length ? textWidth(r, size - 0.5, "F1") + 10 : 0;
  const lines = wrap(encode(left, pen.counter), size, leftFont, CONTENT_W - rw);
  lines.forEach((l, i) => {
    ensure(pen, size * 1.38);
    pen.y -= size * 1.38;
    drawText(pen, MARGIN, pen.y, l, size, leftFont, leftColor);
    if (i === 0 && r.length) drawText(pen, PAGE_W - MARGIN - (rw - 10), pen.y, r, size - 0.5, "F1", GRAY);
  });
}

function sectionTitle(pen: Pen, title: string, modern: boolean, firstBlockHeight: number) {
  // Never strand a heading at the bottom of a page.
  ensure(pen, 30 + firstBlockHeight);
  pen.y -= 14;
  const bytes = encode(title.toUpperCase(), pen.counter);
  if (modern) {
    rect(pen, MARGIN, pen.y - 1, 3, 10, ORANGE);
    drawText(pen, MARGIN + 9, pen.y, bytes, 9.5, "F2", BLUE);
    const w = textWidth(bytes, 9.5, "F2");
    pen.ops.push(`${LINE} RG 0.6 w ${num(MARGIN + 9 + w + 8)} ${num(pen.y + 3)} m ${num(PAGE_W - MARGIN)} ${num(pen.y + 3)} l S`);
    pen.y -= 3;
  } else {
    drawText(pen, MARGIN, pen.y, bytes, 9.5, "F2", NAVY);
    rule(pen, pen.y - 3);
    pen.y -= 4;
  }
}

export type PdfResult = { bytes: Uint8Array; pages: number; replacedChars: number };

export function buildResumePdf(input: ResumeContent, template: TemplateId, title = "Resume"): PdfResult {
  const r = pruneResume(input);
  const modern = template === "modern";
  const counter = { replaced: 0 };
  const pen: Pen = { pages: [], ops: [], y: PAGE_H - MARGIN, counter };

  // ---- header ----
  const b = r.basics;
  const name = encode(b.fullName || "Resume", counter);
  const contact = [b.email, b.phone, b.location, b.linkedinUrl.replace(/^https:\/\//, ""), b.portfolioUrl.replace(/^https:\/\//, "")].filter(Boolean).join("  |  ");
  if (modern) {
    const h = 20 + 24 + (b.headline ? 15 : 0) + (contact ? 18 : 0) + 8;
    rect(pen, MARGIN, pen.y - h, CONTENT_W, h, NAVY);
    rect(pen, MARGIN, pen.y - h, CONTENT_W, 2.5, ORANGE);
    let y = pen.y - 16 - 18;
    drawText(pen, MARGIN + 14, y, name, 21, "F2", WHITE);
    if (b.headline) { y -= 16; drawText(pen, MARGIN + 14, y, encode(b.headline, counter), 10.5, "F1", rgb(201, 216, 245)); }
    if (contact) { y -= 17; drawText(pen, MARGIN + 14, y, wrap(encode(contact, counter), 9, "F1", CONTENT_W - 28)[0], 9, "F1", rgb(219, 230, 251)); }
    pen.y -= h + 2;
  } else {
    pen.y -= 22;
    drawText(pen, MARGIN, pen.y, name, 22, "F2", NAVY);
    if (b.headline) { pen.y -= 16; drawText(pen, MARGIN, pen.y, encode(b.headline, counter), 10.5, "F1", GRAY); }
    if (contact) {
      for (const l of wrap(encode(contact, counter), 9, "F1", CONTENT_W)) { pen.y -= 13; drawText(pen, MARGIN, pen.y, l, 9, "F1", GRAY); }
    }
    pen.y -= 6;
    rule(pen, pen.y, NAVY, 1.2);
  }

  const SZ = 9.6;
  // ---- sections ----
  if (b.summary) {
    sectionTitle(pen, "Summary", modern, paraHeight(2, SZ));
    pen.y -= 3;
    paragraph(pen, b.summary, SZ, "F1", INK);
  }

  if (r.education.length) {
    sectionTitle(pen, "Education", modern, 2 * SZ * 1.38 + 6);
    r.education.forEach((e, idx) => {
      ensure(pen, 2 * SZ * 1.38 + 6);
      pen.y -= idx === 0 ? 3 : 6;
      twoColumnRow(pen, e.institution || e.degree, [e.startYear, e.endYear].filter(Boolean).join(" – "), SZ + 0.4, "F2", modern ? NAVY : INK);
      const sub = [e.degree, e.branch].filter(Boolean).join(", ");
      if (sub && e.institution) twoColumnRow(pen, sub, e.grade, SZ, "F1", GRAY);
      else if (e.grade) twoColumnRow(pen, "", e.grade, SZ, "F1", GRAY);
    });
  }

  if (r.experience.length) {
    sectionTitle(pen, "Experience", modern, 2 * SZ * 1.38 + 8);
    r.experience.forEach((x, idx) => {
      const block = 2 * SZ * 1.38 + estimateDescription(x.description, SZ) + 6;
      ensure(pen, Math.min(block, 200));
      pen.y -= idx === 0 ? 3 : 6;
      twoColumnRow(pen, [x.title, x.organisation].filter(Boolean).join(" · "), dateRange(x.startDate, x.endDate, x.current), SZ + 0.4, "F2", modern ? NAVY : INK);
      if (x.employmentType) paragraph(pen, x.employmentType, SZ - 0.4, "F1", GRAY);
      for (const l of descriptionLines(x.description)) paragraph(pen, l.text, SZ, "F1", INK, l.bullet ? 12 : 0, l.bullet);
    });
  }

  if (r.projects.length) {
    sectionTitle(pen, "Projects", modern, 2 * SZ * 1.38 + 8);
    r.projects.forEach((p, idx) => {
      ensure(pen, Math.min(2 * SZ * 1.38 + estimateDescription(p.description, SZ) + 6, 200));
      pen.y -= idx === 0 ? 3 : 6;
      twoColumnRow(pen, p.name, p.link.replace(/^https:\/\//, ""), SZ + 0.4, "F2", modern ? NAVY : INK);
      if (p.technologies) paragraph(pen, p.technologies, SZ - 0.4, "F1", GRAY);
      for (const l of descriptionLines(p.description)) paragraph(pen, l.text, SZ, "F1", INK, l.bullet ? 12 : 0, l.bullet);
    });
  }

  const skillGroups: [string, string[]][] = [["Technical", r.skills.technical], ["Tools & software", r.skills.tools], ["Soft skills", r.skills.soft]];
  if (skillGroups.some(([, v]) => v.length)) {
    sectionTitle(pen, "Skills", modern, SZ * 1.38 * 2);
    pen.y -= 3;
    for (const [label, v] of skillGroups) if (v.length) paragraph(pen, `${label}: ${v.join(", ")}`, SZ, "F1", INK);
  }

  if (r.certifications.length) {
    sectionTitle(pen, "Certifications", modern, 2 * SZ * 1.38);
    r.certifications.forEach((c, idx) => {
      ensure(pen, 2 * SZ * 1.38 + 4);
      pen.y -= idx === 0 ? 3 : 5;
      twoColumnRow(pen, c.name, c.date, SZ + 0.4, "F2", modern ? NAVY : INK);
      const sub = [c.issuer, c.credentialUrl.replace(/^https:\/\//, "")].filter(Boolean).join("  ·  ");
      if (sub) paragraph(pen, sub, SZ - 0.4, "F1", GRAY);
    });
  }

  if (r.achievements.length) {
    sectionTitle(pen, "Achievements", modern, SZ * 1.38 * 2);
    pen.y -= 3;
    for (const a of r.achievements) paragraph(pen, a.text, SZ, "F1", INK, 12, true);
  }

  newPage(pen); // flush the last page
  if (!pen.pages.length) pen.pages.push("");

  // ---- serialise ----
  const objs: string[] = [];
  const pageCount = pen.pages.length;
  // 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then (page, content) pairs
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  const kids = pen.pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ");
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const infoTitle = hex([0xfe, 0xff, ...[...title.slice(0, 80)].flatMap((c) => { const cp = c.charCodeAt(0); return [cp >> 8, cp & 0xff]; })]);
  objs.push(`<< /Title <${infoTitle}> /Producer (JAVLIN) /Creator (JAVLIN application export) >>`);
  pen.pages.forEach((content, i) => {
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_W)} ${num(PAGE_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => { out += `${String(off).padStart(10, "0")} 00000 n \n`; });
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  // Every byte written above is ASCII (text is hex-encoded), so length === byte length.
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return { bytes, pages: pageCount, replacedChars: counter.replaced };
}
