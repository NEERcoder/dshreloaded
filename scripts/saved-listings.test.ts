import { test } from "node:test";
import assert from "node:assert/strict";
import { savedListingsKey, parseSavedListings, savedBatches } from "../src/lib/savedListings.ts";
import { importKey, offerGuestSaves, readSaves, subscribeToSaves, writeSaves } from "../src/lib/savedListingsStorage.ts";

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  };
}

function setup() {
  const browser = Object.assign(new EventTarget(), {
    localStorage: fakeStorage(),
    sessionStorage: fakeStorage(),
  });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  return browser;
}

const ids = (key: string) => parseSavedListings(readSaves(key));
const a = savedListingsKey("student-a");
const b = savedListingsKey("student-b");
const guest = savedListingsKey(null);

test("legacy and account-specific saves cannot populate another student's list", () => {
  const { localStorage } = setup();
  localStorage.setItem("javlin.savedListings.v1", '["unknown-owner"]');
  assert.deepEqual([ids(guest), ids(a), ids(b)], [[], [], []]);
  writeSaves(a, ["first", "event:1"]);
  writeSaves(b, ["second"]);
  // A late update for the previous owner should stay in that namespace.
  writeSaves(a, [...ids(a), "late"]);
  assert.deepEqual(ids(a), ["first", "event:1", "late"]);
  assert.deepEqual(ids(b), ["second"]);
  assert.deepEqual(ids(guest), []);
  assert.equal(localStorage.getItem("javlin.savedListings.v1"), '["unknown-owner"]');
});

test("guest saves stay tab-local and require a decision by the first account", () => {
  const { localStorage } = setup();
  writeSaves(guest, ["guest-item", "event:2"]);
  assert.equal(localStorage.getItem(guest), null);
  offerGuestSaves("student-a");
  offerGuestSaves("student-a");
  offerGuestSaves("student-b");
  assert.deepEqual(ids(guest), []);
  assert.deepEqual(ids(a), []);
  assert.deepEqual(ids(b), []);
  assert.deepEqual(ids(importKey("student-a")), ["guest-item", "event:2"]);
  assert.deepEqual(ids(importKey("student-b")), []);
  assert.equal(localStorage.getItem(importKey("student-a")), null);
});

test("blocked browser storage keeps updates isolated and subscriptions disposable", () => {
  const browser = setup();
  Object.defineProperty(browser, "localStorage", { get() { throw Error("blocked"); } });
  let updates = 0;
  const unsubscribe = subscribeToSaves(() => updates++);
  writeSaves(a, ["only-a"]);
  unsubscribe();
  writeSaves(b, ["only-b"]);
  assert.equal(updates, 1);
  assert.deepEqual(ids(a), ["only-a"]);
  assert.deepEqual(ids(b), ["only-b"]);
});

test("saved reads bound query length, deduplicate IDs and reject invalid device values", () => {
  const ids = Array.from({length:103}, (_,i) => "eeeeeeee-1111-4222-8333-" + String(i).padStart(12,"0"));
  const batches = savedBatches([...ids, ids[0], "invalid", "event:" + ids[1], ""]);
  assert.deepEqual(batches.map(batch => batch.length), [50,50,3]);
  assert.deepEqual(batches.flat(), ids);
  assert.deepEqual(savedBatches([]), []);
});
