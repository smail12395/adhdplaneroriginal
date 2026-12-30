import test from "node:test";
import assert from "node:assert/strict";
import { timelineScrollPosition } from "./scrollPosition.js";

const base = { container: { top: 100, left: 20 }, scrollTop: 200, scrollLeft: 80,
  clientTop: 2, clientLeft: 2, clientHeight: 600, clientWidth: 300 };

test("positions the timeline in the upper third of a nested viewport", () => {
  assert.deepEqual(timelineScrollPosition({ ...base, target: { top: 500, left: 50, right: 100 } }),
    { top: 398, left: 80 });
});
test("reveals targets to either side of a horizontally scrolled container", () => {
  assert.equal(timelineScrollPosition({ ...base, target: { top: 0, left: 10, right: 40 } }).left, 68);
  assert.equal(timelineScrollPosition({ ...base, target: { top: 0, left: 310, right: 370 } }).left, 128);
  assert.equal(timelineScrollPosition({ ...base, target: { top: 0, left: 10, right: 40 } }).top, 0);
});
