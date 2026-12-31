import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

test("navigation and browser icons have compact delivery copies", () => {
  const bytes = file => statSync("public/brand/"+file).size;
  assert.ok(bytes("javlin-nav.webp")+bytes("javlin-tab.png") < 18000);
  assert.ok(bytes("javlin-touch.png") < 24000);
  const html=readFileSync("index.html","utf8");
  assert.match(html,/sizes="64x64" href="\/brand\/javlin-tab.png"/);
  assert.match(html,/sizes="180x180" href="\/brand\/javlin-touch.png"/);
  for(const path of ["components/Navbar","components/Footer","assessments/Page"]){
    const source=readFileSync("src/"+path+".tsx","utf8");
    assert.doesNotMatch(source,/javlin-logo-transparent.png/);
    assert.match(source,/javlin-nav.webp/);
  }
  assert.ok(bytes("javlin-logo-transparent.png")>bytes("javlin-nav.webp"));
});
