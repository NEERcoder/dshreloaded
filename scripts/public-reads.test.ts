import { test } from "node:test";
import assert from "node:assert/strict";
import { sharePublicRead } from "../src/lib/publicReads.ts";

test("only concurrent reads with the same public query share a result", async () => {
  let calls = 0;
  const feed = sharePublicRead(async (size: number) => {
    calls++;
    return size;
  });
  const first = feed.read(120);
  assert.equal(first, feed.read(120));
  assert.deepEqual(await Promise.all([first, feed.read(6)]), [120, 6]);
  assert.equal(calls, 2);
  await feed.read(120);
  assert.equal(calls, 3);
});

test("failed reads can retry, and old responses never evict a replacement after an edit", async () => {
  let calls = 0;
  const feed = sharePublicRead(async (_key: string) => {
    const n = ++calls;
    if (n === 1) throw new Error("offline");
    if (n === 3) await new Promise(resolve => setTimeout(resolve, 10));
    return n;
  });
  await assert.rejects(feed.read("events"), /offline/);
  const old = feed.read("events");
  feed.clear();
  const fresh = feed.read("events");
  assert.equal(await old, 2);
  assert.equal(feed.read("events"), fresh);
  assert.equal(await fresh, 3);
});
