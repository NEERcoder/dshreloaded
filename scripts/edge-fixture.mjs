// Execute the checked-in Edge handler against in-memory stand-ins only.
// Never load the provider SDK, environment variables or the real network.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import ts from "typescript";

export function edgeFixture(name, { createClient, fetch, extras = {}, env = {} }) {
  let handler;
  const Deno = {
    serve(fn) { handler = fn; },
    env: { get: key => env[key] ?? "fixture" },
  };
  const logs = [];
  const source = readFileSync("supabase/functions/" + name + "/index.ts", "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022},
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics.length, 0);
  const body = compiled.outputText.replace(/^import .* from .*;$/gm, "");
  const sandbox = {Deno, createClient, fetch, console: {error: (...args) => logs.push(args)}, ...extras};
  Function(...Object.keys(sandbox), '"use strict";\n' + body)(...Object.values(sandbox));
  assert.equal(typeof handler, "function");
  return { handler, logs };
}
