// The app's name, written on the first page by the reed pen, stroke by stroke.
// One unit is the height of the writing; the pen goes from right to left.

const STROKES = [
  [[-0.24, -0.3], [-0.12, -0.36], [0.02, -0.31], [0.16, -0.25], [0.3, -0.26], [0.2, -0.22], [0.02, -0.13], [-0.12, -0.01], [-0.26, 0.07], [-0.42, 0.08], [-0.58, 0.07],
    [-0.68, 0.04], [-0.71, -0.1], [-0.73, 0.02], [-0.82, 0.08], [-0.96, 0.06], [-1.03, -0.03], [-1.06, -0.13], [-1.05, 0], [-1.1, 0.16], [-1.22, 0.3], [-1.4, 0.37], [-1.56, 0.35]],
  [[-0.76, 0.33]],
];

/** Writes the name with `ink`, its middle at `x`, `y`. Returns a function that stops the pen. */
export function write(ink, x, y, height, color, { still = false } = {}) {
  const style = { pen: "reed", color, size: height * 0.066 };
  const place = ([px, py]) => ({ x: x + (px + 0.63) * height, y: y + py * height });
  if (still) {
    STROKES.forEach((s, i) => {
      ink.down(`word${i}`, place(s[0]), style);
      for (const p of s.slice(1)) ink.move(`word${i}`, place(p));
      ink.up(`word${i}`);
    });
    return () => {};
  }
  let timer;
  let [stroke, k] = [0, 0];
  const step = () => {
    const s = STROKES[stroke];
    if (!s) return;
    if (k === 0) ink.down(`word${stroke}`, place(s[0]), style);
    else {
      // four points between every two, so that the pen glides
      const at = (k - 1) / 4;
      const i = Math.floor(at);
      if (i >= s.length - 1) {
        ink.up(`word${stroke}`);
        [stroke, k] = [stroke + 1, 0];
        timer = setTimeout(step, 260);
        return;
      }
      const [a, b, c, d] = [s[i - 1] ?? s[i], s[i], s[i + 1], s[i + 2] ?? s[i + 1]];
      const q = at - i;
      ink.move(`word${stroke}`, place([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * q + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * q * q + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * q ** 3))));
    }
    k++;
    timer = setTimeout(step, 13);
  };
  step();
  return () => clearTimeout(timer);
}
