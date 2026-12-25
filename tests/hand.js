// Made-up hands for the tests.

export const ASPECT = 16 / 9;
export const FPS = 30;

/** A right hand seen from the front. `folded`: how far each finger is folded, from the first to the little one. */
export function hand({ x = 0.9, y = 0.5, size = 0.12, folded = [0, 0, 0, 0], turn = 0, far = 1 } = {}) {
  const at = (u, v) => ({ u, v });
  const p = [at(0, 0), at(-0.35, 0.25), at(-0.6, 0.5), at(-0.5, 0.7), at(-0.3, 0.75)];
  const roots = [at(-0.32, 0.95), at(0, 1), at(0.25, 0.93), at(0.48, 0.8)];
  const lengths = [0.85, 0.95, 0.85, 0.65];
  roots.forEach((r, i) => {
    for (let k = 0; k < 4; k++) {
      const open = at(r.u * (1 + 0.1 * k), r.v + (lengths[i] * (i ? 1 : far) * k) / 3);
      const closed = at(r.u * 0.9, r.v + [0, 0.22, 0.02, -0.18][k]);
      p.push(at(open.u + (closed.u - open.u) * folded[i], open.v + (closed.v - open.v) * folded[i]));
    }
  });
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const turned = p.map(({ u, v }) => ({ x: (u * c - v * s) * size, y: -(u * s + v * c) * size }));
  // `x`, `y` say where the first fingertip is, in picture heights.
  const tip = turned[8];
  return turned.map((q) => ({ x: (x + q.x - tip.x) / ASPECT, y: y + q.y - tip.y }));
}

export const POINT = [0, 1, 1, 1];
export const FIST = [1, 1, 1, 1];
export const PALM = [0, 0, 0, 0];

/** Runs `pen` for some seconds; `draw(t)` gives the hands. Returns every event with its time. */
export function run(pen, seconds, draw, { from = 0, fps = FPS, noise = 0 } = {}) {
  let seed = 7;
  const jitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * noise;
  const seen = [];
  for (let i = 0; i < seconds * fps; i++) {
    const t = from + i / fps;
    const hands = draw(t - from).map((h) => h.map((p) => ({ x: p.x + jitter(), y: p.y + jitter() })));
    for (const e of pen.update(hands, t, ASPECT)) seen.push({ ...e, at: t - from });
  }
  return seen;
}
export const kinds = (events) => events.map((e) => e.type).filter((k, i, all) => k !== all[i - 1]);
