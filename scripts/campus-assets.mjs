// WebPs are already compressed. Group by ID so replacing a picture changes
// only its own archive. Vite serves individual files, never the ZIPs.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { zipSync, unzipSync, strFromU8 } from "fflate";

const photos = JSON.parse(readFileSync("src/data/campusPhotos.json", "utf8"));
const output = "public/campuses";
const packs = "assets/campuses";
const files = new Set();
for (const {photos: gallery} of Object.values(photos)) {
  let needCover = true;
  for (const [id, source] of gallery) {
    if (!/^[a-f0-9]{12}$/.test(id)) throw Error("Invalid photo ID");
    files.add(id + ".webp");
    if (needCover) files.add(id + "-sm.webp");
    if (source) needCover = false;
  }
}

if (process.argv.includes("--pack")) {
  mkdirSync(packs, {recursive:true});
  const byPrefix = new Map();
  for (const name of [...files].sort()) {
    const index = (parseInt(name.slice(0, 2), 16) >> 3).toString(16).padStart(2, "0");
    if (!byPrefix.has(index)) byPrefix.set(index, {});
    byPrefix.get(index)[name] = readFileSync(output + "/" + name);
  }
  for (const [id, group] of byPrefix) {
    const path = packs + "/" + id + ".zip";
    const content = zipSync(group, {level:0, mtime:new Date(2000,0,1)});
    if (!existsSync(path) || !readFileSync(path).equals(content)) writeFileSync(path, content);
  }
} else {
  mkdirSync(output, {recursive:true});
  for (const name of readdirSync(packs).filter(n => n.endsWith(".zip"))) {
    const entries = unzipSync(readFileSync(packs + "/" + name));
    for (const [key, bytes] of Object.entries(entries)) {
      if (!files.delete(key) || strFromU8(bytes.subarray(0,4)) !== "RIFF" || strFromU8(bytes.subarray(8,12)) !== "WEBP") {
        throw Error("Unexpected campus asset " + key);
      }
      const path = output + "/" + key;
      if (!existsSync(path) || !readFileSync(path).equals(bytes)) writeFileSync(path, bytes);
    }
  }
  if (files.size) throw Error("Missing campus images " + [...files].join(", "));
}
