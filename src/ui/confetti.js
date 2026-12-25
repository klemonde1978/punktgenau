// Konfetti auf einer eigenen Ebene, räumt sich selbst weg
const COL = ['#e5383b', '#ffffff', '#ffd23f', '#1e8e5a', '#3b82f6', '#ec5a9b', '#f77f21'];
let bits = [], raf = 0, cv = null;

export function confetti(amount = 1) {
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'confetti'; document.body.append(cv); }
  const W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio || 1), n = Math.round(150 * amount), u = Math.min(W, H) / 400;
  cv.width = W * d; cv.height = H * d;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1;
    bits.push({ x: s > 0 ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.2), vx: s * (2.5 + Math.random() * 7) * u * 1.1, vy: -(7 + Math.random() * 8) * u, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35, w: (5 + Math.random() * 5) * u, h: (8 + Math.random() * 6) * u, c: COL[i % COL.length], t: -Math.random() * 14, round: Math.random() < 0.25 });
  }
  if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
}
let last = 0;
function loop(t) {
  const g = cv.getContext('2d'), d = cv.width / innerWidth, H = innerHeight, dt = Math.min(2.5, last ? (t - last) / 16.7 : 1), u = Math.min(innerWidth, H) / 400;
  last = t;
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, innerWidth, H);
  for (const b of bits) {
    b.t += dt; if (b.t < 0) continue;
    b.vy += 0.2 * u * dt; b.vx *= 0.987 ** dt; if (b.vy > 2.4 * u) b.vy = 2.4 * u;
    b.x += (b.vx + Math.sin(b.t / 9 + b.w) * 0.7) * dt; b.y += b.vy * dt; b.r += b.vr * dt;
    g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.t / 7 + b.h)); g.fillStyle = b.c;
    if (b.round) { g.beginPath(); g.arc(0, 0, b.w / 2, 0, 7); g.fill(); } else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    g.restore();
  }
  bits = bits.filter((b) => b.y < H + 30);
  if (bits.length) raf = requestAnimationFrame(loop); else { raf = 0; g.clearRect(0, 0, innerWidth, H); }
}
