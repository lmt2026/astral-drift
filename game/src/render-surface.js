// render-surface.js: the rover's view of a planet surface — dusty ground, the
// lander pad, glowing mineral nodes, craters, and the rover itself.

import { RESOURCE_COLORS } from './config.js';

export function drawSurface(ctx, state, view) {
  const { w, h } = view;
  const r = state.rover;
  const body = r.body;
  const camX = Math.max(w / 2, Math.min(r.W - w / 2, r.x));
  const camY = Math.max(h / 2, Math.min(r.H - h / 2, r.y));
  const ox = w / 2 - camX, oy = h / 2 - camY;

  // Ground: dusty gradient in the planet's own colour.
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, shade(body.color, 0.32));
  g.addColorStop(1, shade(body.color, 0.16));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(ox, oy);

  // Speckled ground texture (seeded dots) and scattered rocks.
  ctx.fillStyle = '#ffffff14';
  for (let i = 0; i < 420; i++) {
    const x = ((i * 733) % r.W), y = ((i * 389) % r.H);
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = '#00000030';
  for (let i = 0; i < 46; i++) {
    const x = ((i * 911 + 173) % r.W), y = ((i * 577 + 61) % r.H);
    const s = 4 + (i % 5) * 2;
    ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.7, (i % 7) * 0.5, 0, Math.PI * 2); ctx.fill();
  }

  // Craters.
  for (const c of r.craters) {
    ctx.fillStyle = '#00000033';
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.92, 0, Math.PI * 2); ctx.stroke();
  }

  // Lander pad.
  ctx.fillStyle = '#2a3348';
  ctx.beginPath(); ctx.arc(r.lander.x, r.lander.y, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7ee7ff';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.arc(r.lander.x, r.lander.y, 62, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#dfe9f5';
  ctx.save();
  ctx.translate(r.lander.x, r.lander.y);
  ctx.fillRect(-26, -14, 52, 28);
  ctx.fillStyle = '#3a86ff';
  ctx.fillRect(-26, -14, 52, 8);
  ctx.restore();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('LANDER — press L here to lift off', r.lander.x, r.lander.y + 84);

  // Mineral nodes: glowing crystals.
  for (const n of r.nodes) {
    if (n.taken) continue;
    const pulse = 0.6 + 0.4 * Math.sin(state.animT * 3 + n.pulse);
    const color = RESOURCE_COLORS[n.kind] || '#ffffff';
    const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 30);
    glow.addColorStop(0, color + 'aa');
    glow.addColorStop(1, color + '00');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(n.x, n.y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(n.x, n.y - 16); ctx.lineTo(n.x + 9, n.y); ctx.lineTo(n.x, n.y + 16); ctx.lineTo(n.x - 9, n.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffffcc';
    ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(n.kind.toUpperCase() + ' +' + n.amount, n.x, n.y - 24);
  }

  // Dust kicked up by the wheels.
  for (const d of r.dust) {
    ctx.globalAlpha = d.life / d.maxLife * 0.5;
    ctx.fillStyle = '#d8c9a8';
    ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The rover: six wheels, a mast camera, a cargo bin.
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.angle);
  ctx.scale(1.5, 1.5);
  ctx.fillStyle = '#1c2436';
  for (const wy of [-14, 0, 14]) {
    ctx.beginPath(); ctx.arc(-8, wy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, wy, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e8eef7';
  ctx.fillRect(-16, -12, 34, 24);
  ctx.fillStyle = '#3a86ff';
  ctx.fillRect(2, -12, 16, 24);
  ctx.fillStyle = '#20293d';
  ctx.fillRect(14, -3, 8, 6);
  ctx.fillStyle = '#7ee7ff';
  ctx.beginPath(); ctx.arc(18, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();

  // Off-screen lander indicator: an arrow and distance so the rover can
  // always find its way back to lift off.
  const lx = r.lander.x + ox, ly = r.lander.y + oy;
  const landerDist = Math.round(Math.hypot(r.x - r.lander.x, r.y - r.lander.y));
  if (lx < 0 || lx > w || ly < 0 || ly > h) {
    const cx = Math.max(30, Math.min(w - 30, lx));
    const cy = Math.max(50, Math.min(h - 50, ly));
    const a = Math.atan2(ly - cy, lx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = '#7ee7ff';
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-7, -8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#7ee7ff';
    ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LANDER ' + landerDist + 'm', cx, cy + 24);
  }

  // Sky strip: planet sky colour and the oxygen readout.
  ctx.fillStyle = '#050914cc';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 14px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SURFACE — ' + body.name.toUpperCase(), 14, 22);
  ctx.textAlign = 'right';
  const o2 = Math.max(0, Math.ceil(r.oxygen));
  ctx.fillStyle = o2 < 30 ? '#ff5a5a' : '#7ee7ff';
  ctx.fillText('OXYGEN ' + o2 + 's · LANDER ' + Math.round(Math.hypot(r.x - r.lander.x, r.y - r.lander.y)) + 'm', w - 14, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9db8cc';
  ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('WASD drive · collect crystals by driving over them · L near the lander lifts off', w / 2, h - 64);
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
