import test from "node:test";
import assert from "node:assert/strict";
import { isFeedScrollRoot, selectedEventId } from "../src/lib/sidebarNav.ts";

test("the event list owns a scrollport, while details scroll with the document", () => {
  assert.equal(isFeedScrollRoot("/events"), true);
  assert.equal(isFeedScrollRoot("/events", "?event="), true);
  assert.equal(isFeedScrollRoot("/events", "?q=event=abc"), true);
  assert.equal(isFeedScrollRoot("/events", "?source=home&event=abc"), false);
  assert.equal(isFeedScrollRoot("/events", "?event=%20"), true);
  assert.equal(selectedEventId("?event=abc#registration"), "abc");
  assert.equal(isFeedScrollRoot("/opportunities/internships", "?event=abc"), true);
  assert.equal(isFeedScrollRoot("/circle"), false);
});
