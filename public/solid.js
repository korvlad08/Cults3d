// Малює «надрукований» предмет шар за шаром на canvas.
const mix = (hex, to, k) => {
  const c = i => parseInt(hex.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map(i => Math.round(c(i) + (to - c(i)) * k)).join()})`;
};

function radius(p, t) {
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) {
      const [t0, r0] = p[i - 1], [t1, r1] = p[i];
      const k = (t - t0) / (t1 - t0 || 1);
      return r0 + (r1 - r0) * k * k * (3 - 2 * k);
    }
  }
  return p.at(-1)[1];
}

export function drawSolid(canvas, shape, { build = 1, angle = 0.4, layers = 72, nozzle = false } = {}) {
  const w = canvas.clientWidth || 400, h = canvas.clientHeight || 400, d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = w * d; canvas.height = h * d;
  const g = canvas.getContext('2d');
  g.scale(d, d);
  const room = nozzle ? 0.7 : 0.8;
  const s = Math.min((h * room) / (shape.h + 0.45), (w * 0.86) / Math.max(1.5, 0.4 + 2 * Math.max(...shape.p.map(q => q[1]))));
  const cx = w / 2, base = h * (nozzle ? 0.95 : 0.9) - s * 0.24, tilt = 0.34, r0 = shape.p[0][1];

  g.fillStyle = 'rgba(0,0,0,.16)';
  g.beginPath(); g.ellipse(cx + s * 0.16, base + s * 0.05, s * (r0 + 0.22), s * (r0 + 0.22) * tilt, 0, 0, 7); g.fill();

  const top = Math.max(1, Math.round(layers * build));
  const n = shape.n || 0, lobe = shape.lobe || 0, thick = (s * shape.h) / layers;
  let tip = [cx, base];
  const ring = (t, scale = 1) => {
    const r = radius(shape.p, t) * s * scale, path = new Path2D();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2, rr = r * (1 + lobe * Math.cos(n * a + (shape.twist || 0) * t * 3));
      const x = cx + rr * Math.cos(a + angle), y = base - t * shape.h * s + rr * Math.sin(a + angle) * tilt;
      if (i === 12) tip = [x, y];
      path.lineTo(x, y);
    }
    return path;
  };
  for (let l = 0; l < top; l++) {
    const t = l / (layers - 1), r = Math.max(radius(shape.p, t) * s, 2);
    const color = shape.colors.findLast(c => t >= c[0])[1];
    const lit = g.createLinearGradient(cx - r, 0, cx + r, 0);
    lit.addColorStop(0, mix(color, 255, 0.1)); lit.addColorStop(0.28, mix(color, 255, 0.38));
    lit.addColorStop(0.6, color); lit.addColorStop(1, mix(color, 0, 0.42));
    const path = ring(t);
    g.lineWidth = thick * 1.25; g.lineJoin = 'round';
    g.strokeStyle = lit; g.fillStyle = lit; g.fill(path); g.stroke(path);
    g.lineWidth = Math.max(0.5, thick * 0.16); g.strokeStyle = 'rgba(0,0,0,.2)'; g.stroke(path);
    if (l === top - 1) {
      g.fillStyle = shape.open || build < 1 ? mix(color, 0, 0.5) : mix(color, 255, 0.25);
      g.fill(ring(t, shape.open || build < 1 ? 0.86 : 0.96));
      ring(t);
    }
  }
  if (nozzle) {
    const [x, y] = tip, u = s * 0.1;
    const metal = g.createLinearGradient(x - u, 0, x + u, 0);
    metal.addColorStop(0, '#d9a441'); metal.addColorStop(0.4, '#ffe9a8'); metal.addColorStop(1, '#8f6414');
    g.fillStyle = metal; g.beginPath();
    for (const [a, b] of [[-0.15, 0], [0.15, 0], [0.8, -0.9], [0.8, -1.5], [-0.8, -1.5], [-0.8, -0.9]]) g.lineTo(x + a * u, y + b * u - 1);
    g.fill();
    g.fillStyle = '#1c1a17'; g.fillRect(x - u * 1.5, y - u * 4, u * 3, u * 2.55);
    g.fillStyle = '#4a4640'; for (let i = 0; i < 4; i++) g.fillRect(x - u * 1.5, y - u * (3.7 - i * 0.6), u * 3, u * 0.16);
    g.fillStyle = shape.colors[0][1]; g.fillRect(x - u * 0.22, 0, u * 0.44, Math.max(0, y - u * 4));
  }
}
