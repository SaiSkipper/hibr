// Turns hand points into pen events: down, move, up, wipe, pick.
// Pure logic, no camera and no page, so the tests can drive it with made-up hands.
//
//   only the first finger up   the pen is on the paper
//   anything else              the pen is lifted
//   an open palm, held         a cloth that wipes away what it passes over
//   pointing at a spot         picks it after a moment (colours, undo, clear)
//
// Places are measured in picture heights: x runs from 0 to the picture's aspect, y from 0 to 1.

export const TIMING = {
  start: 0.06, // the finger has to be up for this long: hands pass through all kinds of shapes
  blink: 0.14, // a blurred picture may lose the shape for this long without lifting the pen
  lost: 0.3, // and the whole hand for this long
  touch: 0.08, // a line shorter than this was no line, only a hand on its way to another shape
  tail: 0.05, // while the finger folds, the tip still moves a little: leave that off the line
  palm: 0.45, // people wave their hands while they talk: only a palm that stays open wipes
  dwell: 0.4, // pointing at a spot for this long picks it
  dwellLong: 1, // ... and at one that takes everything away
  rest: 0.22, // after picking, the pen starts again where the finger comes to rest
};
const RESTING = 0.35; // heights per second

const flat = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

/** Size of a palm in picture heights: the ruler for everything else on the hand. */
export const palmSize = (hand, aspect) => Math.max(flat(hand[0], hand[9], aspect), flat(hand[5], hand[17], aspect) * 1.2, 1e-4);

/** "point", "palm" or "other". A hand that is already pointing gets the benefit of the doubt. */
export function shapeOf(hand, aspect, pointing = false) {
  const size = palmSize(hand, aspect);
  // How far a fingertip reaches past its middle joint, seen from the wrist.
  const reach = (tip) => (flat(hand[tip], hand[0], aspect) - flat(hand[tip - 2], hand[0], aspect)) / size;
  const [first, middle, ring, little] = [8, 12, 16, 20].map(reach);
  if (Math.min(first, middle, ring) > 0.25 && little > 0.15) return "palm";
  const up = pointing ? 0.06 : 0.2;
  const folded = pointing ? 0.2 : 0.08;
  return first > up && first - middle > (pointing ? 0.1 : 0.2) && middle < folded && ring < folded && little < folded + 0.05 ? "point" : "other";
}

/** Steadies a shaking point without dragging behind a fast one (the "one euro" filter). */
class Steady {
  constructor(at, t) {
    Object.assign(this, { at, raw: at, t, speed: 0 });
  }
  move(raw, t) {
    const dt = Math.max(t - this.t, 1e-3);
    const mix = (cutoff) => 1 - Math.exp(-2 * Math.PI * cutoff * dt);
    this.speed += (Math.hypot(raw.x - this.raw.x, raw.y - this.raw.y) / dt - this.speed) * mix(2.5);
    const k = mix(1.7 + 7 * this.speed);
    this.at = { x: this.at.x + (raw.x - this.at.x) * k, y: this.at.y + (raw.y - this.at.y) * k };
    this.raw = raw;
    this.t = t;
    return this.at;
  }
}

let number = 0;

class Hand {
  constructor(center) {
    Object.assign(this, { id: ++number, center, seen: 0, mode: "up", shape: "other", since: 0, off: null, offCount: 0, tip: null, spot: null, spotSince: 0, picked: false, wait: false, restSince: null });
  }
}

export class Pen {
  constructor() {
    this.spots = []; // {name, x, y, r, long}
    this.wiping = true;
    this.hands = [];
  }

  /** Lifts everything, for when the picture changes. */
  reset() {
    const out = this.hands.flatMap((h) => this.#lift(h, 0));
    this.hands = [];
    return out;
  }

  /** `seen`: hands as 21 points in 0..1. Returns what happened, in order. */
  update(seen, t, aspect) {
    const out = [];
    const left = [];
    for (const points of seen) {
      const center = { x: ((points[0].x + points[5].x + points[17].x) / 3) * aspect, y: (points[0].y + points[5].y + points[17].y) / 3 };
      // The model sometimes reports one hand twice. Two real hands are never in the same place.
      if (left.every((s) => Math.hypot(s.center.x - center.x, s.center.y - center.y) > palmSize(points, aspect))) left.push({ points, center });
    }
    const known = [...this.hands].sort((a, b) => Number(b.mode === "down") - Number(a.mode === "down"));
    for (const h of known) {
      let best = -1;
      let near = 0.45;
      left.forEach((s, i) => {
        const d = Math.hypot(s.center.x - h.center.x, s.center.y - h.center.y);
        if (d < near) [best, near] = [i, d];
      });
      if (best >= 0) {
        const [s] = left.splice(best, 1);
        h.center = s.center;
        h.seen = t;
        this.#follow(h, s.points, t, aspect, out);
      } else if (t - h.seen > TIMING.lost) {
        out.push(...this.#lift(h, 0));
        h.gone = true;
      }
    }
    this.hands = this.hands.filter((h) => !h.gone);
    for (const s of left) {
      const h = new Hand(s.center);
      h.seen = h.since = t;
      this.hands.push(h);
      this.#follow(h, s.points, t, aspect, out);
    }
    return out;
  }

  /** For drawing marks at the fingertips. */
  get marks() {
    return this.hands.filter((h) => h.mode !== "up" && h.tip).map((h) => ({ mode: h.mode, waiting: h.wait, ...h.tip.at, r: h.r, spot: h.spot?.name, part: h.part ?? 0 }));
  }

  #lift(h, trim) {
    const was = h.mode;
    h.mode = "up";
    h.spot = null;
    h.wait = false;
    h.off = null;
    h.offCount = 0;
    if (was === "down") return [{ type: "up", id: h.id, trim, drop: h.inkAt - h.downAt < TIMING.touch }];
    return was === "wipe" ? [{ type: "wiped", id: h.id }] : [];
  }

  #follow(h, points, t, aspect, out) {
    const active = h.mode === "down" || h.mode === "hover";
    const shape = shapeOf(points, aspect, active);
    if (shape !== h.shape) {
      h.shape = shape;
      h.since = t;
    }
    const wanted = h.mode === "wipe" ? "palm" : "point";
    if (h.mode !== "up" && shape !== wanted) {
      h.off ??= t;
      h.offCount++;
      // With a slow camera a single wrong picture takes longer than a blink: wait for a second one.
      if (t - h.off >= TIMING.blink && h.offCount > 1) out.push(...this.#lift(h, h.mode === "down" ? TIMING.tail : 0));
      if (h.mode !== "up") return; // perhaps only a blurred picture
    } else {
      h.off = null;
      h.offCount = 0;
    }

    if (h.mode === "up") {
      if (shape === "point" && t - h.since >= TIMING.start) {
        h.mode = "hover";
        h.tip = null;
      } else if (shape === "palm" && this.wiping && t - h.since >= TIMING.palm) {
        h.mode = "wipe";
        h.tip = null;
      } else return;
    }

    if (h.mode === "wipe") {
      const at = { x: h.center.x * 0.4 + points[9].x * aspect * 0.6, y: h.center.y * 0.4 + points[9].y * 0.6 };
      h.tip ??= new Steady(at, t);
      h.r = palmSize(points, aspect) * 0.8;
      out.push({ type: "wipe", id: h.id, ...h.tip.move(at, t), r: h.r });
      return;
    }

    const raw = { x: points[8].x * aspect, y: points[8].y };
    h.tip ??= new Steady(raw, t);
    const at = h.tip.move(raw, t);
    if (h.mode === "hover") {
      const spot = this.spots.find((s) => Math.hypot(s.x - at.x, s.y - at.y) < s.r * (s === h.spot ? 1.5 : 1.2)) ?? null;
      if (spot !== h.spot) {
        h.spot = spot;
        h.spotSince = t;
        h.picked = false;
      }
      if (spot) {
        // The finger came for the spot, not for drawing: on its way back it leaves no line.
        h.wait = true;
        h.restSince = null;
        h.part = h.picked ? 1 : Math.min(1, (t - h.spotSince) / (spot.long ? TIMING.dwellLong : TIMING.dwell));
        if (h.part === 1 && !h.picked) {
          h.picked = true;
          out.push({ type: "pick", name: spot.name });
        }
        return;
      }
      if (h.wait) {
        if (h.tip.speed > RESTING) h.restSince = null;
        else h.restSince ??= t;
        if (h.restSince === null || t - h.restSince < TIMING.rest) return;
        h.wait = false;
      }
      h.mode = "down";
      h.downAt = h.inkAt = t;
      out.push({ type: "down", id: h.id, ...at, t });
      return;
    }
    h.inkAt = t;
    out.push({ type: "move", id: h.id, ...at, t });
  }
}
