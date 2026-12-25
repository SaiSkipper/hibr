// The ink itself: lines as points, painted on canvases, with undo.
// Places and sizes are in picture heights, so a drawing survives a change of picture size.

export const PENS = ["reed", "marker", "neon"];
export const SIZES = { thin: 0.008, medium: 0.014, thick: 0.026 };
const UNDO = 150; // steps that can be taken back; older ones are painted for good

const NIB = { x: 0.5, y: -0.866 }; // how the reed pen's flat edge is held: level strokes come out thick, upright ones thin

/** The points of a line joined by smooth curves, close enough together to paint one by one. */
export function smooth(points, step = 0.004) {
  if (points.length < 3) return points;
  const out = [points[0]];
  let from = points[0];
  const curve = (a, c, b) => {
    const n = Math.max(1, Math.ceil((Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)) / step));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const [p, q, r] = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
      out.push({ x: a.x * p + c.x * q + b.x * r, y: a.y * p + c.y * q + b.y * r });
    }
  };
  for (let i = 1; i < points.length - 1; i++) {
    const last = i === points.length - 2;
    const to = last ? points[i + 1] : { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
    curve(from, points[i], to);
    from = to;
  }
  return out;
}

function paintLine(c, h, { pen, color, size, points }) {
  if (!points.length) return;
  const line = smooth(points).map((p) => ({ x: p.x * h, y: p.y * h }));
  const w = size * h;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = c.fillStyle = color;
  if (pen === "reed") {
    const n = { x: NIB.x * w * 1.25, y: NIB.y * w * 1.25 };
    const end = line.at(-1);
    // A touch leaves the pen's own diamond, like the dots of the letters.
    if (Math.hypot(end.x - line[0].x, end.y - line[0].y) < w && line.every((p) => Math.hypot(p.x - line[0].x, p.y - line[0].y) < w * 1.5)) line.splice(0, line.length, { x: line[0].x - w * 1.05, y: line[0].y - w * 0.6 }, { x: line[0].x + w * 1.05, y: line[0].y + w * 0.6 });
    c.lineWidth = Math.max(1, w * 0.22);
    c.beginPath();
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      c.moveTo(a.x - n.x, a.y - n.y);
      c.lineTo(a.x + n.x, a.y + n.y);
      c.lineTo(b.x + n.x, b.y + n.y);
      c.lineTo(b.x - n.x, b.y - n.y);
      c.closePath();
    }
    c.stroke();
    // One by one: together, pieces that run in opposite ways would cut holes into each other.
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      c.beginPath();
      c.moveTo(a.x - n.x, a.y - n.y);
      c.lineTo(a.x + n.x, a.y + n.y);
      c.lineTo(b.x + n.x, b.y + n.y);
      c.lineTo(b.x - n.x, b.y - n.y);
      c.fill();
    }
    return;
  }
  const stroke = (width, style) => {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.beginPath();
    c.moveTo(line[0].x, line[0].y);
    if (line.length === 1) c.lineTo(line[0].x + 0.01, line[0].y);
    for (const p of line) c.lineTo(p.x, p.y);
    c.stroke();
  };
  stroke(w * 1.3, color);
  if (pen === "neon") stroke(w * 0.6, "#fff");
}

function paintWipe(c, h, { points }) {
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.lineCap = c.lineJoin = "round";
  points.forEach((p, i) => {
    const a = points[i - 1] ?? p;
    c.lineWidth = p.r * 2 * h;
    c.beginPath();
    c.moveTo(a.x * h, a.y * h);
    c.lineTo(p.x * h + 0.01, p.y * h);
    c.stroke();
  });
  c.restore();
}

const same = (a, b) => (a.pen === "neon") === (b === "neon");

/** One sheet: what is painted for good, what is finished, and that with the lines still being drawn. */
class Sheet {
  constructor(make) {
    [this.ground, this.done, this.shown] = [make(), make(), make()];
  }
  get all() {
    return [this.ground, this.done, this.shown];
  }
}

export class Ink {
  /** `make`: how to get a canvas (the tests bring their own). */
  constructor(make = () => document.createElement("canvas")) {
    this.sheets = { plain: new Sheet(make), neon: new Sheet(make) }; // neon glows, so it is kept apart
    this.steps = [];
    this.live = new Map();
    this.settled = false; // whether there is ink that can no longer be taken back
    this.version = 0; // grows with every visible change
    this.fit(1280, 720);
  }

  fit(w, h) {
    if (this.w === w && this.h === h) return;
    Object.assign(this, { w, h });
    for (const s of Object.values(this.sheets)) for (const c of s.all) Object.assign(c, { width: w, height: h });
    this.settled = false; // what was painted for good is gone with the old size
    this.#repaint();
  }

  get empty() {
    return !this.live.size && (this.steps.length ? this.steps.at(-1).type === "clear" : !this.settled);
  }

  down(id, at, style) {
    this.live.set(id, { type: "line", ...style, points: [at] });
    this.#show();
  }

  move(id, at) {
    const line = this.live.get(id);
    if (!line) return;
    const last = line.points.at(-1);
    if (Math.hypot(at.x - last.x, at.y - last.y) < 0.002) return; // the finger rests: no need for more points
    line.points.push(at);
    this.#show();
  }

  /** `trim`: seconds to leave off the end. */
  up(id, trim = 0) {
    const line = this.live.get(id);
    if (!line) return;
    this.live.delete(id);
    const end = line.points.at(-1).t ?? 0;
    const kept = trim ? line.points.filter((p) => (p.t ?? 0) <= end - trim) : line.points;
    line.points = kept.length ? kept : line.points.slice(0, 1);
    this.#add(line);
  }

  /** Takes a line back that was a mistake; it leaves no step to undo. */
  drop(id) {
    if (this.live.delete(id)) this.#show();
  }

  wipe(id, at) {
    let cloth = this.live.get(id);
    if (!cloth) {
      if (!this.#touches(at)) return; // nothing there to wipe
      cloth = { type: "wipe", points: [] };
      this.live.set(id, cloth);
    }
    cloth.points.push(at);
    for (const s of Object.values(this.sheets)) paintWipe(s.done.getContext("2d"), this.h, { points: cloth.points.slice(-2) });
    this.#show();
  }

  wiped(id) {
    const cloth = this.live.get(id);
    if (!cloth) return;
    this.live.delete(id);
    this.steps.push(cloth); // it is painted already
    this.#settle();
  }

  clear() {
    this.live.clear();
    if (!this.empty) this.#add({ type: "clear" });
    else this.#show();
  }

  undo() {
    if (this.live.size) this.live.clear();
    else if (!this.steps.pop()) return;
    this.#repaint();
  }

  /** A fresh sheet, with nothing to undo. */
  reset() {
    this.live.clear();
    this.steps = [];
    this.settled = false;
    for (const s of Object.values(this.sheets)) s.ground.getContext("2d").clearRect(0, 0, this.w, this.h);
    this.#repaint();
  }

  #touches({ x, y, r }) {
    const from = this.steps.findLastIndex((s) => s.type === "clear") + 1;
    if (this.settled && !from) return true; // too old to know where it is
    return this.steps.slice(from).some((s) => s.type === "line" && smooth(s.points, 0.03).some((p) => Math.hypot(p.x - x, p.y - y) < r + s.size));
  }

  #add(step) {
    this.steps.push(step);
    for (const [name, s] of Object.entries(this.sheets)) this.#paint(s.done, step, name);
    this.#settle();
    this.#show();
  }

  #settle() {
    while (this.steps.length > UNDO) {
      const step = this.steps.shift();
      this.settled = step.type !== "clear" && (this.settled || step.type === "line");
      for (const [name, s] of Object.entries(this.sheets)) this.#paint(s.ground, step, name);
    }
  }

  #paint(canvas, step, name) {
    const c = canvas.getContext("2d");
    if (step.type === "clear") c.clearRect(0, 0, this.w, this.h);
    else if (step.type === "wipe") paintWipe(c, this.h, step);
    else if (same(step, name)) paintLine(c, this.h, step);
  }

  #repaint() {
    for (const [name, s] of Object.entries(this.sheets)) {
      const c = s.done.getContext("2d");
      c.clearRect(0, 0, this.w, this.h);
      c.drawImage(s.ground, 0, 0);
      for (const step of this.steps) this.#paint(s.done, step, name);
    }
    this.#show();
  }

  #show() {
    for (const [name, s] of Object.entries(this.sheets)) {
      const c = s.shown.getContext("2d");
      c.clearRect(0, 0, this.w, this.h);
      c.drawImage(s.done, 0, 0);
      for (const line of this.live.values()) if (line.type === "line" && same(line, name)) paintLine(c, this.h, line);
    }
    this.version++;
  }

  get plain() {
    return this.sheets.plain.shown;
  }
  get neon() {
    return this.sheets.neon.shown;
  }
}
