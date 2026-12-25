import { build } from "esbuild";
import { copyFileSync, readdirSync } from "node:fs";
const path = "node_modules/@mediapipe/tasks-vision/wasm/";
for (const name of readdirSync(path))
  copyFileSync(path + name, "public/exam-model/" + name);
await build({
  entryPoints: ["scripts/face.worker.mjs"],
  format: "iife",
  bundle: true,
  minify: true,
  outfile: "public/exam-model/worker.js",
  legalComments: "inline",
});
