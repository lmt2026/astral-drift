// rover.js: the surface mode. Landing on a landable planet drops a rover onto a
// procedurally built patch of terrain: mineral nodes to collect, craters that
// slow the wheels, a lander to return to, and an oxygen clock.

import { CONFIG } from './config.js';
import { clamp, makeRng, range } from './random.js';
import { addLog } from './discovery.js';

export function createSurface(state, body) {
  const rng = makeRng(state.seed + body.name.length * 977 + 13);
  const W = 2600, H = 1500;
  const nodes = [];
  const kinds = Object.keys(body.yields).filter((k) => body.yields[k] > 0);
  for (let i = 0; i < 14; i++) {
    const kind = kinds[Math.floor(rng() * kinds.length)] || 'ore';
    nodes.push({
      x: range(rng, 150, W - 150), y: range(rng, 150, H - 150),
      kind, amount: Math.round(range(rng, 6, 14)), taken: false,
      pulse: rng() * Math.PI * 2,
    });
  }
  const craters = [];
  for (let i = 0; i < 9; i++) {
    craters.push({ x: range(rng, 120, W - 120), y: range(rng, 120, H - 120), r: range(rng, 55, 130) });
  }
  // Keep the lander pad clear of craters and nodes.
  const lander = { x: 240, y: H / 2 };
  return {
    body, W, H, nodes, craters, lander,
    x: lander.x + 60, y: lander.y, vx: 0, vy: 0, angle: 0,
    oxygen: CONFIG.roverOxygenSec,
    dust: [],
  };
}

export function updateRover(state, input, dt) {
  const r = state.rover;
  if (!r) return;
  let ax = 0, ay = 0;
  if (input.key('KeyW') || input.key('ArrowUp')) ay -= 1;
  if (input.key('KeyS') || input.key('ArrowDown')) ay += 1;
  if (input.key('KeyA') || input.key('ArrowLeft')) ax -= 1;
  if (input.key('KeyD') || input.key('ArrowRight')) ax += 1;
  const inCrater = r.craters.some((c) => Math.hypot(r.x - c.x, r.y - c.y) < c.r);
  const speed = CONFIG.roverSpeed * (inCrater ? 0.45 : 1);
  if (ax !== 0 || ay !== 0) {
    const len = Math.hypot(ax, ay);
    const tx = (ax / len) * speed, ty = (ay / len) * speed;
    r.vx += (tx - r.vx) * Math.min(1, dt * 6);
    r.vy += (ty - r.vy) * Math.min(1, dt * 6);
    r.angle = Math.atan2(r.vy, r.vx);
    if (state.rng() < dt * 20 && r.dust.length < 60) {
      r.dust.push({ x: r.x, y: r.y + 8, vx: -r.vx * 0.2, vy: -r.vy * 0.2, life: 0.6, maxLife: 0.6 });
    }
  } else {
    r.vx *= (1 - dt * 5); r.vy *= (1 - dt * 5);
  }
  r.x = clamp(r.x + r.vx * dt, 40, r.W - 40);
  r.y = clamp(r.y + r.vy * dt, 40, r.H - 40);
  for (const d of r.dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; }
  r.dust = r.dust.filter((d) => d.life > 0);

  // Driving over a node collects it.
  for (const n of r.nodes) {
    if (n.taken) continue;
    if (Math.hypot(r.x - n.x, r.y - n.y) < 34) {
      n.taken = true;
      const mult = state.upgrades.has('drill') ? 2 : 1;
      const amount = n.amount * mult;
      state.cargo[n.kind] = (state.cargo[n.kind] || 0) + amount;
      state.stats.harvested += amount;
      addLog(state, 'Rover collected ' + amount + ' ' + n.kind + ' on ' + r.body.name + '.', 'info');
      state.sfx('pickup');
    }
  }

  r.oxygen -= dt;
  if (r.oxygen <= 0) {
    addLog(state, 'Oxygen low — auto-return to the lander.', 'warning');
    returnToShip(state);
    return;
  }
  // Near the lander, L lifts off.
  if (input.pressed('KeyL') && Math.hypot(r.x - r.lander.x, r.y - r.lander.y) < 90) {
    returnToShip(state);
  }
}

export function returnToShip(state) {
  if (!state.rover) return;
  const body = state.rover.body;
  const collected = state.rover.nodes.filter((n) => n.taken).length;
  addLog(state, 'Liftoff from ' + body.name + ' — ' + collected + ' surface nodes collected.', 'info');
  state.rover = null;
  state.mode = 'space';
  state.sfx('launch');
}
