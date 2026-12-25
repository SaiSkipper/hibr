import assert from "node:assert/strict";
import { test } from "node:test";
import { Ink, PENS, smooth } from "../hibr/web/js/ink.js";

/** Just enough of a canvas to remember what was done to it. */
function fake() {
  const canvas = { width: 0, height: 0, log: [] };
  const c = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...args) => void (["clearRect", "drawImage", "stroke", "fill"].includes(k) && canvas.log.push(k === "drawImage" ? "copy" : k, ...(k === "stroke" ? [o.globalCompositeOperation ?? ""] : [])), args)),
    set: (o, k, v) => ((o[k] = v), true),
  });
  canvas.getContext = () => c;
  return canvas;
}
const LOOK = { pen: "marker", color: "#fff", size: 0.01 };
const line = (ink, id, y = 0.5, n = 10) => {
  ink.down(id, { x: 0.2, y, t: 0 }, LOOK);
  for (let i = 1; i < n; i++) ink.move(id, { x: 0.2 + i * 0.05, y, t: i / 30 });
};

test("undo takes back one thing at a time", () => {
  const ink = new Ink(fake);
  assert.ok(ink.empty);
  line(ink, 1);
  assert.ok(!ink.empty);
  ink.up(1);
  line(ink, 2, 0.7);
  ink.up(2);
  ink.clear();
  assert.ok(ink.empty);
  ink.undo();
  assert.ok(!ink.empty);
  assert.equal(ink.steps.length, 2);
  ink.undo();
  ink.undo();
  assert.ok(ink.empty);
  ink.undo(); // nothing left: no harm
});

test("the end of a line can be left off, but never the whole line", () => {
  const ink = new Ink(fake);
  line(ink, 1);
  ink.up(1, 0.05);
  assert.equal(ink.steps[0].points.length, 8);
  ink.down(2, { x: 0.5, y: 0.5, t: 1 }, LOOK);
  ink.up(2, 5);
  assert.equal(ink.steps[1].points.length, 1);
});

test("a line that was a mistake leaves nothing behind", () => {
  const ink = new Ink(fake);
  line(ink, 1);
  ink.drop(1);
  ink.up(1);
  assert.ok(ink.empty);
  assert.equal(ink.steps.length, 0);
});

test("a palm over nothing is not a step to undo", () => {
  const ink = new Ink(fake);
  line(ink, 1);
  ink.up(1);
  ink.wipe(9, { x: 1.5, y: 0.1, r: 0.1 });
  ink.wiped(9);
  assert.equal(ink.steps.length, 1);
  ink.wipe(9, { x: 0.4, y: 0.52, r: 0.1 });
  ink.wipe(9, { x: 0.5, y: 0.52, r: 0.1 });
  ink.wiped(9);
  assert.equal(ink.steps.length, 2);
  ink.clear();
  ink.wipe(9, { x: 0.4, y: 0.52, r: 0.1 });
  assert.equal(ink.live.size, 0);
});

test("clearing an empty sheet is not a step", () => {
  const ink = new Ink(fake);
  ink.clear();
  ink.clear();
  assert.equal(ink.steps.length, 0);
});

test("a long session keeps only the last steps, and can still be cleared", () => {
  const ink = new Ink(fake);
  for (let i = 0; i < 400; i++) {
    line(ink, i, 0.5, 3);
    ink.up(i);
  }
  assert.equal(ink.steps.length, 150);
  for (let i = 0; i < 200; i++) ink.undo();
  assert.ok(!ink.empty, "the old ink stays");
  ink.clear();
  assert.ok(ink.empty);
});

test("every pen paints a dot, a line and a line that turns back", () => {
  for (const pen of PENS) {
    const ink = new Ink(fake);
    ink.down(1, { x: 0.5, y: 0.5 }, { ...LOOK, pen });
    ink.up(1);
    ink.down(2, { x: 0.5, y: 0.5 }, { ...LOOK, pen });
    for (const x of [0.6, 0.7, 0.6, 0.5]) ink.move(2, { x, y: 0.5 });
    ink.up(2);
    const sheet = ink.sheets[pen === "neon" ? "neon" : "plain"];
    assert.ok(sheet.done.log.includes("stroke"), pen);
    assert.ok(!ink.sheets[pen === "neon" ? "plain" : "neon"].done.log.includes("stroke"));
  }
});

test("smoothing keeps both ends and stays close to the points", () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ x: i * 0.05, y: 0.5 + (i % 2) * 0.04 }));
  const s = smooth(points);
  assert.deepEqual([s[0], s.at(-1)].map((p) => [p.x, p.y]), [points[0], points.at(-1)].map((p) => [p.x, p.y]));
  assert.ok(s.every((p) => p.y > 0.49 && p.y < 0.55));
  assert.ok(s.every((p, i) => !i || Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) < 0.01));
});
