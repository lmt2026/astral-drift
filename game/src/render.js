// render.js: the space scene. Starfield parallax, nebulae, planets with glow
// and surface detail, the belt, the ship with its thrust flame, scan pulses,
// harvest beams, and off-screen indicators pointing at the charted bodies.

import { CONFIG, RESOURCE_COLORS } from './config.js';
import { bodyById } from './world.js';
import { clamp } from './random.js';

export function drawSpace(ctx, state, view) {
  const { w, h } = view;
  const cam = state.camera;
  // Deep-space backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#04060f');
  bg.addColorStop(0.55, '#070d1f');
  bg.addColorStop(1, '#0a0618');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Nebulae (faint, far parallax).
  for (const n of state.world.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(1, n.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
  }
  // Stars, three layers drifting at different parallax.
  const t = state.animT;
  state.world.stars.forEach((layer, li) => {
    const par = [0.25, 0.5, 0.85][li];
    ctx.fillStyle = '#ffffff';
    for (const s of layer) {
      const sx = s.x * par + cam.x * (1 - par);
      const sy = s.y * par + cam.y * (1 - par);
      const a = 0.45 + 0.35 * Math.sin(t * 1.3 + s.tw);
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  drawBelt(ctx, state);
  for (const b of state.world.bodies) {
    if (b.locked) continue;
    drawBody(ctx, state, b);
  }
  drawWaypoint(ctx, state);
  drawShip(ctx, state);
  drawParticles(ctx, state);
  drawScanPulse(ctx, state);
  drawHarvestBeam(ctx, state);
  ctx.restore();

  drawIndicators(ctx, state, view);
  if (state.flash && state.time < state.flash.until) {
    ctx.fillStyle = state.flash.color + '22';
    ctx.fillRect(0, 0, w, h);
  }
}

function drawBelt(ctx, state) {
  const belt = bodyById(state.world, 'shatter');
  if (!belt) return;
  ctx.fillStyle = '#8a7a68';
  for (const r of state.world.beltRocks) {
    const x = belt.x + r.x, y = belt.y + r.y;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(r.rot + state.time * r.spin * 0.1);
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-r.s, -r.s * 0.6); ctx.lineTo(r.s * 0.7, -r.s); ctx.lineTo(r.s, r.s * 0.5);
    ctx.lineTo(-r.s * 0.5, r.s * 0.8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // Faint ring guide.
  ctx.strokeStyle = '#8a7a6822';
  ctx.lineWidth = 260;
  ctx.beginPath(); ctx.ellipse(belt.x, belt.y, 260, 145, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawBody(ctx, state, b) {
  const t = state.animT;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(b.x, b.y, b.radius * 0.6, b.x, b.y, b.radius * 2.1);
  glow.addColorStop(0, b.glow + '44');
  glow.addColorStop(1, b.glow + '00');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.radius * 2.1, 0, Math.PI * 2); ctx.fill();

  // Orbit / interaction ring when the ship is near or targeting it.
  const shipD = Math.hypot(state.ship.x - b.x, state.ship.y - b.y) - b.radius;
  const targeted = state.target === b.id;
  if (targeted || shipD < 500) {
    ctx.strokeStyle = targeted ? '#7ee7ff' : '#ffffff33';
    ctx.lineWidth = targeted ? 2 : 1;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius + CONFIG.orbitRange, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Body disc with a lit hemisphere and surface marks.
  const g = ctx.createRadialGradient(
    b.x - b.radius * 0.4, b.y - b.radius * 0.45, b.radius * 0.1,
    b.x, b.y, b.radius,
  );
  g.addColorStop(0, lighten(b.color));
  g.addColorStop(0.55, b.color);
  g.addColorStop(1, shade(b.color));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill();

  if (b.kind === 'planet') {
    // Craters / patches, seeded by position so they never move.
    ctx.fillStyle = '#00000026';
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const rr = b.radius * (0.25 + ((i * 37) % 50) / 100);
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr * 0.8, b.radius * 0.09 + (i % 3) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Polar cap for icy worlds, lava cracks for Cinder.
    if (b.id === 'glaciem' || b.id === 'verdant') {
      ctx.fillStyle = '#ffffff55';
      ctx.beginPath(); ctx.ellipse(b.x, b.y - b.radius * 0.72, b.radius * 0.55, b.radius * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (b.id === 'cinder') {
      ctx.strokeStyle = '#ffd23cbb';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a) * b.radius * 0.2, b.y + Math.sin(a) * b.radius * 0.2);
        ctx.lineTo(b.x + Math.cos(a + 0.5) * b.radius * 0.75, b.y + Math.sin(a + 0.5) * b.radius * 0.75);
        ctx.stroke();
      }
    }
  }
  if (b.id === 'aurelia') {
    // Rings.
    ctx.strokeStyle = '#ffd76a99';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.radius * 1.7, b.radius * 0.42, -0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#fff2c488';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.radius * 1.95, b.radius * 0.5, -0.35, 0, Math.PI * 2); ctx.stroke();
  }
  if (b.kind === 'station') {
    // Rotating ring station.
    ctx.strokeStyle = '#cfe9ff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius * 0.72, t * 0.25, t * 0.25 + Math.PI * 1.5); ctx.stroke();
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a86ff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bfe9ff';
    for (let i = 0; i < 4; i++) {
      const a = t * 0.25 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * b.radius * 0.72, b.y + Math.sin(a) * b.radius * 0.72, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (b.kind === 'derelict') {
    // Broken hull: two hull plates and a blinking light.
    ctx.fillStyle = '#7d8296';
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(0.6);
    ctx.fillRect(-b.radius, -10, b.radius * 1.6, 20);
    ctx.fillRect(-b.radius * 0.4, 8, b.radius * 0.9, 12);
    ctx.restore();
    const blink = (Math.sin(t * 3) > 0) ? '#ff5a5a' : '#551111';
    ctx.fillStyle = blink;
    ctx.beginPath(); ctx.arc(b.x + 18, b.y - 8, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (b.kind === 'comet') {
    // Tail streaming behind the direction of travel.
    const tail = ctx.createLinearGradient(b.x, b.y, b.x + 260, b.y + 60);
    tail.addColorStop(0, '#aef3ff88');
    tail.addColorStop(1, '#aef3ff00');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 12); ctx.lineTo(b.x + 260, b.y + 26); ctx.lineTo(b.x, b.y + 12);
    ctx.closePath(); ctx.fill();
  }

  // Label: name, and status markers. Scanned bodies show their yield dots.
  ctx.font = '600 15px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(b.name.toUpperCase(), b.x, b.y - b.radius - 14);
  ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
  if (b.anomaly) {
    ctx.fillStyle = '#ffcf5c';
    ctx.fillText('⚠ SIGNAL ANOMALY — scan me', b.x, b.y - b.radius - 32);
  } else if (b.scanned) {
    let x = b.x - 18;
    ctx.textAlign = 'left';
    for (const key of Object.keys(b.yields)) {
      if (b.yields[key] > 0) {
        ctx.fillStyle = RESOURCE_COLORS[key];
        ctx.fillText('●', x, b.y + b.radius + 18);
        x += 14;
      }
    }
    ctx.textAlign = 'center';
  } else if (b.kind !== 'station') {
    ctx.fillStyle = '#9db8cc';
    ctx.fillText('uncharted — press E in range to scan', b.x, b.y + b.radius + 18);
  }
  const dShip = Math.round(Math.hypot(state.ship.x - b.x, state.ship.y - b.y));
  ctx.fillStyle = '#7d97ab';
  ctx.fillText(dShip + ' km', b.x, b.y + b.radius + 34);
}

function drawWaypoint(ctx, state) {
  if (!state.waypoint) return;
  const { x, y } = state.waypoint;
  ctx.strokeStyle = '#7ee7ffcc';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 14 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 22, y); ctx.lineTo(x - 8, y); ctx.moveTo(x + 8, y); ctx.lineTo(x + 22, y);
  ctx.moveTo(x, y - 22); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 22);
  ctx.stroke();
}

function drawShip(ctx, state) {
  const s = state.ship;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + Math.PI / 2);
  // Engine flame.
  if (s.thrusting) {
    const f = 16 + Math.sin(state.animT * 40) * 6 + state.rng() * 4;
    const g = ctx.createLinearGradient(0, 10, 0, 10 + f);
    g.addColorStop(0, '#ffe9a8');
    g.addColorStop(0.5, '#ff9a3c');
    g.addColorStop(1, '#ff5a3c00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-6, 10); ctx.lineTo(0, 10 + f); ctx.lineTo(6, 10); ctx.closePath(); ctx.fill();
  }
  // Hull: a dart silhouette with a cyan canopy stripe.
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(6, 8); ctx.lineTo(0, 12); ctx.lineTo(-6, 8); ctx.lineTo(-13, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#20293d';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(5, 4); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7ee7ff';
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(3.5, 0); ctx.lineTo(-3.5, 0); ctx.closePath(); ctx.fill();
  // Wing lights.
  ctx.fillStyle = '#ff5a5a';
  ctx.beginPath(); ctx.arc(-13, 10, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6fd67a';
  ctx.beginPath(); ctx.arc(13, 10, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Low-fuel / low-hull warning ring.
  if (s.fuel < 20 || s.hull < 25) {
    ctx.strokeStyle = (Math.sin(state.animT * 6) > 0) ? '#ff5a5a' : '#ff5a5a55';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 30, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.kind === 'flame' ? '#ffb35c' : '#ffd76a';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScanPulse(ctx, state) {
  if (!state.scanning) return;
  const body = bodyById(state.world, state.scanning.bodyId);
  if (!body) return;
  const prog = state.scanning.t / CONFIG.scanTimeSec;
  const r = body.radius + prog * (CONFIG.scanRange * 0.9);
  ctx.strokeStyle = 'rgba(126, 231, 255, ' + (1 - prog * 0.7) + ')';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(body.x, body.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#7ee7ff';
  ctx.beginPath(); ctx.arc(body.x, body.y, body.radius + 6, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
}

function drawHarvestBeam(ctx, state) {
  if (!state.harvesting) return;
  const body = bodyById(state.world, state.harvesting.bodyId);
  if (!body) return;
  const wob = Math.sin(state.animT * 30) * 2;
  ctx.strokeStyle = '#ffd76acc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(state.ship.x, state.ship.y);
  ctx.lineTo(body.x + wob, body.y + wob);
  ctx.stroke();
  ctx.strokeStyle = '#ffd76a44';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(state.ship.x, state.ship.y);
  ctx.lineTo(body.x, body.y);
  ctx.stroke();
}

// Edge arrows for bodies outside the current view. Labels are staggered and
// clamped so they never clip off-screen or print on top of each other.
function drawIndicators(ctx, state, view) {
  const { w, h } = view;
  const cam = state.camera;
  const toScreen = (x, y) => ({
    x: (x - cam.x) * cam.zoom + w / 2,
    y: (y - cam.y) * cam.zoom + h / 2,
  });
  ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
  const usedLabels = [];
  let idx = 0;
  for (const b of state.world.bodies) {
    if (b.locked) continue;
    const p = toScreen(b.x, b.y);
    if (p.x > 20 && p.x < w - 20 && p.y > 20 && p.y < h - 20) { idx++; continue; }
    const cx = clamp(p.x, 30, w - 30);
    const cy = clamp(p.y, 30, h - 30);
    const a = Math.atan2(p.y - cy, p.x - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = b.anomaly ? '#ffcf5c' : b.color;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    const d = Math.round(Math.hypot(state.ship.x - b.x, state.ship.y - b.y));
    const label = b.name + ' ' + d + 'km';
    const tw = ctx.measureText(label).width;
    let lx = clamp(cx, tw / 2 + 8, w - tw / 2 - 8);
    let ly = cy + 24 + (idx % 3) * 13;
    if (cy > h - 80) ly = cy - 18 - (idx % 3) * 13;
    // Keep labels out from under the discovery-log panel (top-right), below
    // a body's own caption lines.
    if (lx > w - 340 && ly < 475) ly = 475 + (idx % 3) * 13;
    // Skip the label when another one already sits there.
    if (usedLabels.some((u) => Math.abs(u.x - lx) < 70 && Math.abs(u.y - ly) < 14)) { idx++; continue; }
    usedLabels.push({ x: lx, y: ly });
    ctx.fillStyle = '#cfe3f2';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly);
    idx++;
  }
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.45);
  const g = Math.round(((n >> 8) & 255) * 0.45);
  const b = Math.round((n & 255) * 0.45);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
