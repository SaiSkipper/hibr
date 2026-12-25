// What only the person drawing sees, on a layer of its own over the picture: the colour dots along
// the top and a mark at each fingertip. Nobody else gets it, and it is not in photos or clips.

export const COLORS = { white: "#ffffff", ink: "#17123f", red: "#e5332a", pink: "#ff4f9a", saffron: "#ffb800", green: "#1fbf5c", sky: "#21b4ff" };

/** The dots, spread over the top of a picture with this aspect. */
export function spots(aspect) {
  const names = [...Object.keys(COLORS), "undo", "clear"];
  const step = Math.min(0.19, (aspect - 0.16) / names.length);
  const from = aspect / 2 - (step * (names.length - 1)) / 2;
  return names.map((name, i) => ({ name, x: from + step * i, y: 0.085, r: Math.min(0.046, step * 0.38), long: name === "clear" }));
}

function sign(c, name, x, y, r) {
  c.strokeStyle = "#17123f";
  c.lineWidth = r * 0.17;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  if (name === "undo") {
    c.arc(x + r * 0.05, y + r * 0.1, r * 0.4, -Math.PI * 0.95, Math.PI * 0.5);
    c.moveTo(x - r * 0.62, y - r * 0.3);
    c.lineTo(x - r * 0.36, y + r * 0.02);
    c.lineTo(x - r * 0.04, y - r * 0.24);
  } else {
    for (const s of [-1, 1]) {
      c.moveTo(x - r * 0.36, y - r * 0.36 * s);
      c.lineTo(x + r * 0.36, y + r * 0.36 * s);
    }
  }
  c.stroke();
}

export function drawGuide(canvas, { dots, marks, color, size }) {
  const c = canvas.getContext("2d");
  const h = canvas.height;
  c.clearRect(0, 0, canvas.width, h);
  for (const d of dots) {
    const [x, y] = [d.x * h, d.y * h];
    const mark = marks.find((m) => m.spot === d.name);
    const r = d.r * h * (mark ? 1.18 : 1);
    c.fillStyle = COLORS[d.name] ?? "#ffffff";
    c.shadowColor = "#0009";
    c.shadowBlur = h * 0.012;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.shadowBlur = 0;
    c.lineWidth = h * 0.003;
    c.strokeStyle = "#17123f";
    c.stroke();
    if (!COLORS[d.name]) sign(c, d.name, x, y, r);
    const ring = (part, style, width) => {
      c.strokeStyle = style;
      c.lineWidth = h * width;
      c.beginPath();
      c.arc(x, y, r + h * 0.011, -Math.PI / 2, -Math.PI / 2 + part * 2 * Math.PI);
      c.stroke();
    };
    if (d.name === color) {
      ring(1, "#17123f", 0.011);
      ring(1, "#ffffff", 0.007);
    }
    if (mark && mark.part < 1) ring(mark.part, "#ffb800", 0.011);
  }
  for (const m of marks) {
    const [x, y] = [m.x * h, m.y * h];
    c.beginPath();
    if (m.mode === "wipe") {
      c.arc(x, y, m.r * h, 0, 7);
      c.fillStyle = "#ffffff26";
      c.fill();
      c.lineWidth = h * 0.005;
      c.strokeStyle = "#ffffff";
      c.setLineDash([h * 0.018, h * 0.014]);
      c.stroke();
      c.setLineDash([]);
      continue;
    }
    // Full while the pen writes, an empty ring while it only points.
    const r = Math.max(size * h * 0.9, h * 0.009);
    c.arc(x, y, r, 0, 7);
    if (m.mode === "down") {
      c.fillStyle = COLORS[color];
      c.fill();
    }
    c.lineWidth = h * 0.007;
    c.strokeStyle = "#17123f";
    c.stroke();
    c.lineWidth = h * 0.0035;
    c.strokeStyle = "#ffffff";
    c.stroke();
  }
}
