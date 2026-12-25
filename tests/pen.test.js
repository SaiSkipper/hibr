import assert from "node:assert/strict";
import { test } from "node:test";
import { spots } from "../hibr/web/js/guide.js";
import { Pen, TIMING, shapeOf } from "../hibr/web/js/pen.js";
import { ASPECT, FIST, PALM, POINT, hand, kinds, run } from "./hand.js";

test("one finger up is the pen, in every direction and at every distance", () => {
  for (const size of [0.05, 0.12, 0.25]) {
    for (let turn = -1.5; turn <= 1.5; turn += 0.25) {
      assert.equal(shapeOf(hand({ size, turn, folded: POINT }), ASPECT), "point", `${size} ${turn}`);
      assert.equal(shapeOf(hand({ size, turn, folded: PALM }), ASPECT), "palm", `${size} ${turn}`);
      assert.equal(shapeOf(hand({ size, turn, folded: FIST }), ASPECT), "other", `${size} ${turn}`);
    }
  }
});

test("other signs are not the pen", () => {
  for (const folded of [[0, 0, 1, 1], [0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1], [1, 1, 1, 0], [0, 0.4, 1, 1], [0.5, 1, 1, 1]])
    assert.equal(shapeOf(hand({ folded }), ASPECT), "other", String(folded));
});

test("a raised finger draws, and a folded one lifts the pen", () => {
  const pen = new Pen();
  const events = run(pen, 3, (t) => [hand({ x: 0.5 + t * 0.2, folded: t > 1 && t < 2 ? POINT : FIST })]);
  assert.deepEqual(kinds(events), ["down", "move", "up"]);
  const [down, up] = [events[0], events.at(-1)];
  assert.ok(down.at > 1 && down.at < 1.15, String(down.at));
  assert.ok(up.at > 2 && up.at < 2.25, String(up.at));
  assert.equal(up.trim, TIMING.tail);
  assert.ok(events.filter((e) => e.type === "move").every((e) => e.at <= 2.01), "no ink after the finger is folded");
});

test("the ink is where the fingertip is", () => {
  const events = run(new Pen(), 3, (t) => [hand({ x: 0.9 + Math.cos(t * 2) * 0.3, y: 0.5 + Math.sin(t * 2) * 0.3, folded: POINT })]);
  for (const e of events.filter((e) => e.type === "move").slice(5)) {
    const off = Math.hypot(e.x - (0.9 + Math.cos(e.at * 2) * 0.3), e.y - (0.5 + Math.sin(e.at * 2) * 0.3));
    assert.ok(off < 0.03, `${off} at ${e.at}`);
  }
});

test("a resting finger does not tremble", () => {
  const moves = run(new Pen(), 3, () => [hand({ folded: POINT })], { noise: 0.006 }).filter((e) => e.type === "move").slice(20);
  const spread = (k) => Math.max(...moves.map((e) => e[k])) - Math.min(...moves.map((e) => e[k]));
  assert.ok(spread("y") < 0.0045, String(spread("y"))); // it was 0.006 before
});

test("a picture or two without the hand does not break the line", () => {
  const events = run(new Pen(), 3, (t) => ((t > 1 && t < 1.2) || (t > 2 && t < 2.1) ? [] : [hand({ x: 0.5 + t * 0.2, folded: POINT })]));
  assert.deepEqual(kinds(events), ["down", "move"]);
  const blurred = run(new Pen(), 3, (t) => [hand({ x: 0.5 + t * 0.2, folded: t > 1 && t < 1.1 ? [0.6, 0.5, 1, 1] : POINT })]);
  assert.deepEqual(kinds(blurred), ["down", "move"]);
});

test("a hand that leaves lifts the pen", () => {
  assert.deepEqual(kinds(run(new Pen(), 3, (t) => (t < 1 ? [hand({ folded: POINT })] : []))), ["down", "move", "up"]);
});

test("a palm wipes only when it stays open", () => {
  const waving = run(new Pen(), 4, (t) => [hand({ folded: t % 0.8 < 0.4 ? PALM : FIST })]);
  assert.deepEqual(waving, []);
  const events = run(new Pen(), 3, (t) => [hand({ x: 0.5 + t * 0.3, folded: t < 2 ? PALM : FIST })]);
  assert.deepEqual(kinds(events), ["wipe", "wiped"]);
  assert.ok(events[0].at >= TIMING.palm - 0.05);
  assert.ok(events[0].r > 0.05 && events[0].r < 0.2);
  const off = new Pen();
  off.wiping = false;
  assert.deepEqual(run(off, 3, () => [hand({ folded: PALM })]), []);
});

test("pointing at a colour picks it once, and the way back leaves no line", () => {
  const pen = new Pen();
  pen.spots = spots(ASPECT);
  const red = pen.spots.find((s) => s.name === "red");
  // To the dot, stay, and with the finger still up down to where the drawing starts; there it rests.
  const path = (t) => {
    const k = Math.min(1, Math.max(0, (t - 1.5) / 0.5));
    return { x: red.x + 0.4 * k, y: red.y + 0.5 * k + (t > 2.6 ? (t - 2.6) * 0.1 : 0) };
  };
  const events = run(pen, 4, (t) => [hand({ ...path(t), folded: POINT })]);
  assert.deepEqual(kinds(events), ["pick", "down", "move"]);
  assert.equal(events[0].name, "red");
  assert.ok(events[0].at > 0.4 && events[0].at < 0.6, String(events[0].at));
  assert.ok(events[1].at > 2.1, String(events[1].at));
  assert.ok(Math.hypot(events[1].x - red.x - 0.4, events[1].y - red.y - 0.5) < 0.03);
});

test("clearing takes longer than picking a colour", () => {
  const at = (name) => {
    const pen = new Pen();
    pen.spots = spots(ASPECT);
    const spot = pen.spots.find((s) => s.name === name);
    return run(pen, 2, () => [hand({ x: spot.x, y: spot.y, folded: POINT })])[0].at;
  };
  assert.ok(at("clear") > at("undo") + 0.5);
});

test("a line that passes over a dot goes on", () => {
  const pen = new Pen();
  pen.spots = spots(ASPECT);
  const events = run(pen, 4, (t) => [hand({ x: 0.1 + t * 0.4, y: t < 0.5 ? 0.3 : 0.085, folded: POINT })]);
  assert.deepEqual(kinds(events), ["down", "move"]);
});

test("two hands draw two lines", () => {
  const events = run(new Pen(), 2, (t) => {
    const two = [hand({ x: 0.4, y: 0.3 + t * 0.1, folded: POINT }), hand({ x: 1.4, y: 0.6 - t * 0.1, folded: POINT })];
    return Math.floor(t * 30) % 2 ? two : two.reverse(); // the model gives them in any order
  });
  const lines = new Map();
  for (const e of events) lines.set(e.id, [...(lines.get(e.id) ?? []), e]);
  assert.equal(lines.size, 2);
  for (const line of lines.values()) assert.ok(Math.max(...line.map((e) => e.x)) - Math.min(...line.map((e) => e.x)) < 0.02);
});

test("one wrong picture from a slow camera does not break the line", () => {
  let n = 0;
  const events = run(new Pen(), 5, (t) => [hand({ x: 0.4 + t * 0.2, folded: n++ % 6 === 5 ? FIST : POINT })], { fps: 6 });
  assert.deepEqual(kinds(events), ["down", "move"]);
});

test("a shape in passing leaves no dot, a short touch does", () => {
  const lift = (seconds, fps) => run(new Pen(), 2, (t) => [hand({ folded: t >= 0.5 && t < 0.5 + seconds ? POINT : FIST })], { fps }).find((e) => e.type === "up");
  assert.equal(lift(0.09, 30)?.drop ?? true, true);
  assert.equal(lift(0.25, 30).drop, false);
  assert.equal(lift(0.5, 10).drop, false);
});

test("one hand that is reported twice draws one line", () => {
  const events = run(new Pen(), 2, (t) => {
    const at = { x: 0.5 + t * 0.3, folded: POINT };
    return t > 0.5 && t < 1 ? [hand(at), hand({ ...at, x: at.x + 0.05, folded: t > 0.8 ? PALM : POINT })] : [hand(at)];
  });
  assert.deepEqual(kinds(events), ["down", "move"]);
  assert.equal(new Set(events.map((e) => e.id)).size, 1);
});

test("a slow camera still works", () => {
  assert.deepEqual(kinds(run(new Pen(), 3, (t) => [hand({ x: 0.5 + t * 0.1, folded: t > 1 && t < 2 ? POINT : FIST })], { fps: 10 })), ["down", "move", "up"]);
});

test("starting afresh ends every line", () => {
  const pen = new Pen();
  run(pen, 1, () => [hand({ folded: POINT })]);
  assert.deepEqual(pen.reset().map((e) => e.type), ["up"]);
  assert.deepEqual(pen.marks, []);
});

test("the dots fit into every picture", () => {
  for (const aspect of [16 / 9, 4 / 3, 1, 9 / 16]) {
    const all = spots(aspect);
    assert.ok(all[0].x - all[0].r > 0 && all.at(-1).x + all.at(-1).r < aspect, String(aspect));
    assert.ok(all[1].x - all[0].x > all[0].r * 2);
  }
});
