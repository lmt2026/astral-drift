// ship.js: the ship itself — Newtonian thrust and drift, fuel, autopilot toward
// a clicked body or waypoint, scanning, harvesting, and hazard wear.

import { CONFIG } from './config.js';
import { angleDelta, clamp, dist } from './random.js';
import { bodyById, cargoUsed, nearestBody } from './world.js';
import { addLog, resolveScan } from './discovery.js';

export function createShip() {
  return {
    x: 150, y: 90, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: CONFIG.fuelMax, hull: CONFIG.hullMax, speed: 0,
    thrusting: false, autopilot: false,
  };
}

// Steer the autopilot: accelerate toward the desired velocity for the leg.
function autopilotSteer(state, dt) {
  const ship = state.ship;
  if (ship.fuel <= 0) {
    // Dead stick: no fuel, no thrust. Drift until rescued or towed.
    ship.autopilot = false; state.target = null; state.waypoint = null; ship.thrusting = false;
    return;
  }
  let tx, ty, arriveR;
  if (state.target) {
    const b = bodyById(state.world, state.target);
    if (!b) { state.target = null; return; }
    tx = b.x; ty = b.y; arriveR = b.radius + CONFIG.orbitRange * 0.6;
  } else if (state.waypoint) {
    tx = state.waypoint.x; ty = state.waypoint.y; arriveR = 60;
  } else { ship.autopilot = false; return; }
  const d = dist(ship.x, ship.y, tx, ty);
  const desired = Math.min(state.maxSpeed * 0.9, Math.max(40, d * 0.55));
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  const dvx = Math.cos(want) * desired - ship.vx;
  const dvy = Math.sin(want) * desired - ship.vy;
  const acc = Math.hypot(dvx, dvy);
  if (acc > 1 && d > arriveR) {
    const a = Math.min(state.thrust, acc / dt * 0.9);
    ship.vx += (dvx / acc) * a * dt;
    ship.vy += (dvy / acc) * a * dt;
    ship.angle += angleDelta(ship.angle, Math.atan2(ship.vy, ship.vx)) * Math.min(1, dt * 6);
    burnFuel(state, CONFIG.fuelBurnAutopilot * dt);
    ship.thrusting = true;
  } else {
    ship.thrusting = false;
    if (d <= arriveR) {
      // Arrived: kill most of the drift so the ship holds its orbit ring,
      // and hand control back.
      ship.vx *= 0.1; ship.vy *= 0.1;
      if (state.target) {
        const b = bodyById(state.world, state.target);
        if (b) addLog(state, 'Arrived at ' + b.name + ' — holding orbit. Scan [E] or harvest [F].', 'info');
      }
      state.target = null; state.waypoint = null; ship.autopilot = false;
    }
  }
}

function burnFuel(state, amount) {
  const engine = state.upgrades.has('engine');
  state.ship.fuel = Math.max(0, state.ship.fuel - amount * (engine ? 0.85 : 1));
}

export function updateShip(state, input, dt) {
  const ship = state.ship;
  const thrust = state.thrust * (state.upgrades.has('engine') ? 1.35 : 1);
  state.thrust = state.thrust || CONFIG.shipThrust;
  ship.thrusting = false;

  // Manual thrust: WASD / arrows. Any manual input cancels the autopilot.
  let ax = 0, ay = 0;
  if (input.key('KeyW') || input.key('ArrowUp')) ay -= 1;
  if (input.key('KeyS') || input.key('ArrowDown')) ay += 1;
  if (input.key('KeyA') || input.key('ArrowLeft')) ax -= 1;
  if (input.key('KeyD') || input.key('ArrowRight')) ax += 1;
  if (ax !== 0 || ay !== 0) {
    state.target = null; state.waypoint = null; ship.autopilot = false;
    if (ship.fuel > 0) {
      const len = Math.hypot(ax, ay);
      ship.vx += (ax / len) * thrust * dt;
      ship.vy += (ay / len) * thrust * dt;
      ship.angle = Math.atan2(ship.vy, ship.vx);
      burnFuel(state, CONFIG.fuelBurnThrust * dt);
      ship.thrusting = true;
      spawnTrail(state);
    }
  } else if (ship.autopilot) {
    autopilotSteer(state, dt);
  }

  // Gentle drag keeps drift controllable without killing the feel of inertia.
  ship.vx *= (1 - CONFIG.shipDrag * dt);
  ship.vy *= (1 - CONFIG.shipDrag * dt);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > state.maxSpeed) {
    ship.vx = (ship.vx / speed) * state.maxSpeed;
    ship.vy = (ship.vy / speed) * state.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.speed = Math.hypot(ship.vx, ship.vy);
  state.stats.distanceFlown += ship.speed * dt;

  updateScan(state, dt);
  updateHarvest(state, dt);
  updateHazards(state, dt);
  updateParticles(state, dt);
}

function spawnTrail(state) {
  const ship = state.ship;
  if (state.particles.length > 220) return;
  const back = ship.angle + Math.PI;
  state.particles.push({
    x: ship.x + Math.cos(back) * 16, y: ship.y + Math.sin(back) * 16,
    vx: Math.cos(back) * 60 + (state.rng() - 0.5) * 30,
    vy: Math.sin(back) * 60 + (state.rng() - 0.5) * 30,
    life: 0.5, maxLife: 0.5, size: 3 + state.rng() * 2, kind: 'flame',
  });
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// Scanning: hold near a body, press E, wait for the pulse to finish.
// Station-keeping holds the ship in range while the scan runs.
function updateScan(state, dt) {
  if (!state.scanning) return;
  state.ship.vx *= (1 - dt * 1.2);
  state.ship.vy *= (1 - dt * 1.2);
  const body = bodyById(state.world, state.scanning.bodyId);
  state.scanning.t += dt;
  if (!body || dist(state.ship.x, state.ship.y, body.x, body.y) > body.radius + scanRangeOf(state)) {
    state.scanning = null;
    return;
  }
  if (state.scanning.t >= CONFIG.scanTimeSec) {
    const result = resolveScan(state, body);
    if (result === 'artifact') state.sfx('artifact');
    else state.sfx('scan');
    state.scanning = null;
  }
}

export function scanRangeOf(state) {
  return CONFIG.scanRange + (state.upgrades.has('scanner') ? 350 : 0);
}

export function tryScan(state) {
  if (state.scanning || state.mode !== 'space') return;
  const body = nearestBody(state.world, state.ship.x, state.ship.y, scanRangeOf(state));
  if (!body) return;
  if (body.scanned && !body.anomaly) {
    addLog(state, body.name + ' is already charted. ' + body.blurb, 'info');
    return;
  }
  state.scanning = { bodyId: body.id, t: 0 };
  state.sfx('scanStart');
}

// Harvesting: hold F in orbit; the beam pulls resources aboard over time.
function updateHarvest(state, dt) {
  if (!state.harvesting) return;
  const body = bodyById(state.world, state.harvesting.bodyId);
  const inOrbit = body && dist(state.ship.x, state.ship.y, body.x, body.y) <= body.radius + CONFIG.orbitRange;
  if (!body || !inOrbit || body.kind === 'station') { state.harvesting = false; return; }
  // Station-keeping: the beam holds the ship in the orbit ring.
  state.ship.vx *= (1 - dt * 1.5);
  state.ship.vy *= (1 - dt * 1.5);
  const boost = body.id === 'comet' && state.time < state.cometBoostUntil ? 1.5 : 1;
  const totalYield = Object.values(body.yields).reduce((a, b) => a + b, 0);
  if (totalYield <= 0) { state.harvesting = false; return; }
  const room = state.cargoMax - cargoUsed(state.cargo);
  if (room <= 0.01) {
    addLog(state, 'Cargo hold full — dock at Port Meridian to sell.', 'warning');
    state.harvesting = false;
    return;
  }
  let gained = 0;
  for (const key of Object.keys(body.yields)) {
    const rate = body.yields[key] * CONFIG.harvestRate * boost;
    if (rate <= 0) continue;
    const add = Math.min(rate * dt, room - gained);
    state.cargo[key] += add;
    gained += add;
  }
  state.stats.harvested += gained;
  state.harvestBeam = { bodyId: body.id, t: state.time };
  if (state.rng() < dt * 2) {
    const a = Math.atan2(body.y - state.ship.y, body.x - state.ship.x);
    state.particles.push({
      x: body.x + Math.cos(a + Math.PI) * body.radius * 0.7,
      y: body.y + Math.sin(a + Math.PI) * body.radius * 0.7,
      vx: Math.cos(a) * 160, vy: Math.sin(a) * 160,
      life: 0.45, maxLife: 0.45, size: 2.5, kind: 'ore',
    });
  }
}

export function tryHarvest(state, on) {
  if (state.mode !== 'space') return;
  if (!on) { state.harvesting = null; return; }
  const body = nearestBody(state.world, state.ship.x, state.ship.y, CONFIG.orbitRange);
  if (body && body.kind !== 'station') {
    state.harvesting = { bodyId: body.id };
    state.sfx('harvest');
  }
}

// Hazards: hot or violent bodies wear the hull down while you linger close.
function updateHazards(state, dt) {
  const body = nearestBody(state.world, state.ship.x, state.ship.y, CONFIG.orbitRange + 40);
  if (!body || body.hazard <= 0) return;
  const factor = state.upgrades.has('shield') ? 0.3 : 1;
  const dmg = body.hazard * 1.6 * factor * dt;
  state.ship.hull = Math.max(0, state.ship.hull - dmg);
  if (state.rng() < dt * 0.5) {
    addLog(state, 'Warning: ' + body.name + ' hazard is eating the hull.', 'warning');
  }
}

// Nearest body the ship can interact with right now, for the action bar.
export function contextBody(state) {
  const ship = state.ship;
  const home = bodyById(state.world, 'meridian');
  if (home && dist(ship.x, ship.y, home.x, home.y) <= home.radius + CONFIG.dockRange) {
    return { body: home, actions: ['dock'] };
  }
  const near = nearestBody(state.world, ship.x, ship.y, scanRangeOf(state));
  if (!near) return { body: null, actions: [] };
  const d = dist(ship.x, ship.y, near.x, near.y) - near.radius;
  const actions = [];
  if (d <= scanRangeOf(state)) actions.push('scan');
  if (d <= CONFIG.orbitRange && near.kind !== 'station') actions.push('harvest');
  if (d <= CONFIG.orbitRange && near.landable) actions.push('land');
  return { body: near, actions };
}
