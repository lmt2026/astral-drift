// main.js: Astral Drift — wires every module together. Owns the game state,
// the frame loop, the mode machine (title / space / surface / station / end /
// gameover), and every keyboard, mouse and button action.

import { CONFIG, BODIES } from './config.js';
import { makeRng, clamp, dist } from './random.js';
import { createWorld, bodyById, formatClock, cargoValue, updateComet } from './world.js';
import { createShip, updateShip, tryScan, tryHarvest, contextBody } from './ship.js';
import { createSurface, updateRover } from './rover.js';
import { drawSpace } from './render.js';
import { drawSurface } from './render-surface.js';
import { Input } from './input.js';
import { createAudio } from './audio.js';
import { createHUD } from './hud.js';
import { addLog, maybeEvent, checkEndings, resolveScan } from './discovery.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();
const input = new Input(canvas);

let state = null;
let hud = null;
let framesRendered = 0;
let lastMs = 0;

function newGame(seed) {
  const rng = makeRng(seed);
  const s = {
    seed, rng,
    world: createWorld(seed),
    time: 0, animT: 0,
    mode: 'title',
    ship: createShip(),
    cargo: { ore: 0, ice: 0, bio: 0, aurelium: 0 },
    credits: 60, artifacts: 0,
    upgrades: new Set(),
    fuelMax: CONFIG.fuelMax, cargoMax: CONFIG.cargoMax,
    thrust: CONFIG.shipThrust, maxSpeed: CONFIG.shipMaxSpeed,
    target: null, waypoint: null,
    scanning: null, harvesting: null, harvestBeam: null,
    log: [], stats: { distanceFlown: 0, harvested: 0, scans: 0, discoveries: 0, landings: 0 },
    camera: { x: 0, y: 0, zoom: 0.6, mode: 'follow' },
    particles: [], rover: null,
    nextEventAt: 50, cometBoostUntil: 0, anomalyEverSet: false,
    flash: null, toast: null,
    paused: false, endReason: null, endShown: false,
    shot: null,
    sfx: (name) => audio.play(name),
  };
  s.ship.x = 150; s.ship.y = 90;
  return s;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function screenToWorld(px, py) {
  const cam = state.camera;
  return {
    x: (px - window.innerWidth / 2) / cam.zoom + cam.x,
    y: (py - window.innerHeight / 2) / cam.zoom + cam.y,
  };
}

function setTargetForClick(wx, wy) {
  let best = null, bestD = 120;
  for (const b of state.world.bodies) {
    if (b.locked) continue;
    const d = dist(wx, wy, b.x, b.y) - b.radius;
    if (d < bestD) { bestD = d; best = b; }
  }
  if (best) {
    state.target = best.id;
    state.waypoint = null;
    state.ship.autopilot = true;
    addLog(state, 'Autopilot set: ' + best.name + ' (' + Math.round(dist(state.ship.x, state.ship.y, best.x, best.y)) + ' km).', 'info');
  } else {
    state.waypoint = { x: wx, y: wy };
    state.target = null;
    state.ship.autopilot = true;
  }
  state.camera.mode = 'follow';
  audio.play('click');
}

function tryLand() {
  if (state.mode !== 'space') return;
  const c = contextBody(state);
  if (c.body && c.actions.includes('land')) {
    state.rover = createSurface(state, c.body);
    state.mode = 'surface';
    state.stats.landings += 1;
    state.harvesting = null;
    addLog(state, 'Landed the rover on ' + c.body.name + '. Oxygen ' + CONFIG.roverOxygenSec + 's — make it count.', 'info');
    audio.play('launch');
  } else {
    audio.play('error');
  }
}

function openStation() {
  if (state.mode !== 'space') return;
  const c = contextBody(state);
  if (c.body && c.actions.includes('dock')) {
    state.mode = 'station';
    state.harvesting = null;
    hud.renderStation(state);
    hud.showOverlay('overlay-station');
    audio.play('dock');
  }
}

function leaveStation() {
  if (state.mode !== 'station') return;
  hud.showOverlay(null);
  if (state.artifacts >= 3) {
    state.mode = 'end';
    state.endShown = false;
    addLog(state, 'All artifacts delivered to Port Meridian. Expedition complete.', 'discovery');
    audio.play('artifact');
  } else {
    state.mode = 'space';
    audio.play('click');
  }
}

function launch() {
  if (state.mode !== 'title') return;
  state.mode = 'space';
  hud.showOverlay(null);
  addLog(state, 'Launched from Port Meridian. The Wayfarer is underway.', 'info');
  addLog(state, 'Tip: click a planet to autopilot there. Press E near a world to scan it.', 'info');
  audio.unlock();
  audio.play('launch');
}

function restart() {
  const seed = (Math.random() * 2 ** 31) | 0;
  state = newGame(seed);
  hud.showOverlay('overlay-title');
  hud.setSeedLine('System seed #' + seed + ' — a new system every expedition.');
  hud.update(state);
}

// Rescue tow: out of fuel, adrift, but rich enough to pay for help.
function maybeRescue() {
  if (state.mode !== 'space') return;
  const home = bodyById(state.world, 'meridian');
  const dHome = dist(state.ship.x, state.ship.y, home.x, home.y) - home.radius;
  if (state.ship.fuel <= 0 && state.ship.speed < 5 && dHome > 400 && state.credits >= CONFIG.rescueCost) {
    state.credits -= CONFIG.rescueCost;
    state.ship.x = 150; state.ship.y = 90; state.ship.vx = 0; state.ship.vy = 0;
    state.ship.fuel = 20;
    state.target = null; state.waypoint = null; state.ship.autopilot = false;
    addLog(state, 'Rescue tow to Port Meridian: -' + CONFIG.rescueCost + ' credits. The office is not pleased.', 'warning');
    state.toast = { text: 'RESCUE TOW — back at Port Meridian', until: state.time + 4 };
    audio.play('dock');
  }
}

function quickTarget(n) {
  const order = BODIES.filter((b) => b.id !== 'nyx');
  const b = order[n];
  if (!b || state.mode !== 'space') return;
  const live = bodyById(state.world, b.id);
  if (!live || live.locked) return;
  state.target = b.id;
  state.waypoint = null;
  state.ship.autopilot = true;
  state.camera.mode = 'follow';
  audio.play('click');
}

function stationAction(kind, id) {
  if (state.mode !== 'station') return;
  if (kind === 'refuel') {
    const cost = Math.ceil((state.fuelMax - state.ship.fuel) * CONFIG.refuelPricePerUnit);
    if (cost > 0 && state.credits >= cost) {
      state.credits -= cost; state.ship.fuel = state.fuelMax;
      addLog(state, 'Refuelled at Port Meridian: -' + cost + ' credits.', 'info');
      audio.play('buy');
    }
  } else if (kind === 'repair') {
    const cost = Math.ceil((CONFIG.hullMax - state.ship.hull) * CONFIG.repairPricePerUnit);
    if (cost > 0 && state.credits >= cost) {
      state.credits -= cost; state.ship.hull = CONFIG.hullMax;
      addLog(state, 'Hull repaired at Port Meridian: -' + cost + ' credits.', 'info');
      audio.play('buy');
    }
  } else if (kind === 'sell') {
    const value = cargoValue(state.cargo);
    if (value > 0) {
      state.credits += value;
      state.cargo = { ore: 0, ice: 0, bio: 0, aurelium: 0 };
      addLog(state, 'Cargo sold at Port Meridian: +' + value + ' credits.', 'credit');
      audio.play('buy');
    }
  } else if (kind === 'buy') {
    const up = CONFIG.upgrades.find((u) => u.id === id);
    if (up && !state.upgrades.has(id) && state.credits >= up.cost) {
      state.credits -= up.cost;
      state.upgrades.add(id);
      if (id === 'tank') { state.fuelMax += 60; state.ship.fuel += 60; }
      if (id === 'cargo') { state.cargoMax += 40; }
      addLog(state, 'Installed upgrade: ' + up.name + ' (-' + up.cost + ' credits).', 'credit');
      audio.play('buy');
    }
  }
  hud.renderStation(state);
}

hud = createHUD({
  onLaunch: launch,
  onScan: () => tryScan(state),
  onHarvest: (on) => tryHarvest(state, on),
  onLand: tryLand,
  onDock: () => { if (state.mode === 'space') openStation(); },
  onRefuel: () => stationAction('refuel'),
  onRepair: () => stationAction('repair'),
  onSell: () => stationAction('sell'),
  onBuy: (id) => stationAction('buy', id),
  onLeave: leaveStation,
  onAgain: restart,
  onCloseHelp: () => hud.showOverlay(null),
});

// ---- boot ----
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : ((Math.random() * 2 ** 31) | 0);
state = newGame(shotName ? 7 : seed);
if (shotName) {
  applyShot(state, shotName);
  hud.showOverlay(null);
  if (shotName === 'end') hud.showEnd(state);
  if (shotName === 'start') hud.showOverlay('overlay-title');
} else {
  hud.setSeedLine('System seed #' + state.seed + ' — a new system every expedition.');
}
hud.update(state);

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = lastMs ? clamp((nowMs - lastMs) / 1000, 0.001, 0.05) : 0.016;
  lastMs = nowMs;
  state.animT += dt;
  const playing = (state.mode === 'space' || state.mode === 'surface') && !state.paused;

  if (playing) {
    state.time += dt;
    updateComet(state.world, dt);
    if (state.mode === 'space') {
      // Keyboard one-shots.
      if (input.pressed('KeyE')) tryScan(state);
      if (input.pressed('KeyL')) tryLand();
      if (input.key('KeyF')) tryHarvest(state, true);
      else if (state.harvesting) tryHarvest(state, false);
      const click = input.consumeClick();
      if (click) {
        const wpt = screenToWorld(click.x, click.y);
        setTargetForClick(wpt.x, wpt.y);
      }
      if (input.consumeRightClick()) {
        state.target = null; state.waypoint = null; state.ship.autopilot = false;
      }
      for (let n = 0; n < 9; n++) {
        if (input.pressed('Digit' + (n + 1))) quickTarget(n);
      }
      if (input.pressed('Digit0')) {
        state.camera.mode = 'overview';
        state.camera.zoom = 0.16;
      }
      updateShip(state, input, dt);
      maybeEvent(state, dt);
      checkEndings(state);
      maybeRescue();
      if (state.mode === 'gameover' && !state.endShown) {
        state.endShown = true;
        hud.showGameOver(state);
      }
    } else if (state.mode === 'surface') {
      updateRover(state, input, dt);
    }
    // Camera.
    const wheel = input.consumeWheel();
    if (wheel !== 0) {
      state.camera.mode = 'follow';
      state.camera.zoom = clamp(state.camera.zoom * Math.exp(-wheel * 0.001), 0.45, 1.6);
    }
    if (state.camera.mode === 'follow') {
      const baseX = state.mode === 'surface' && state.rover ? state.rover.x : state.ship.x;
      const baseY = state.mode === 'surface' && state.rover ? state.rover.y : state.ship.y;
      const tx = baseX + (state.camera.ox || 0);
      const ty = baseY + (state.camera.oy || 0);
      state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 3);
      state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 3);
    } else if (state.camera.mode === 'overview') {
      state.camera.x += (0 - state.camera.x) * Math.min(1, dt * 2);
      state.camera.y += (-400 - state.camera.y) * Math.min(1, dt * 2);
    }
  }

  // Docking key, handled exactly once per frame: G docks when flying,
  // undocks when docked. (One evaluation, so a single press cannot do both.)
  if (input.pressed('KeyG')) {
    if (state.mode === 'space') openStation();
    else if (state.mode === 'station') leaveStation();
  }
  if (input.pressed('Escape') && state.mode === 'station') leaveStation();

  // Global keys.
  if (input.pressed('KeyH')) {
    const help = document.getElementById('overlay-help');
    if (help.classList.contains('on')) hud.showOverlay(null);
    else if (state.mode === 'space' || state.mode === 'surface') hud.showOverlay('overlay-help');
  }
  if (input.pressed('KeyP') && (state.mode === 'space' || state.mode === 'surface')) {
    state.paused = !state.paused;
  }
  if (input.pressed('KeyM')) {
    audio.setMuted(!audio.isMuted());
    state.toast = { text: audio.isMuted() ? 'SOUND MUTED' : 'SOUND ON', until: state.time + 2 };
  }
  if (input.pressed('Enter') && state.mode === 'title') launch();

  // Render.
  const view = { w: window.innerWidth, h: window.innerHeight };
  if (state.mode === 'surface' && state.rover) {
    drawSurface(ctx, state, view);
  } else {
    drawSpace(ctx, state, view);
  }
  if (state.mode === 'end' && !state.endShown) {
    state.endShown = true;
    hud.showEnd(state);
  }
  hud.update(state);
  input.endFrame();
  framesRendered += 1;
  if (framesRendered === 3) window.__shotReady = true;
}

requestAnimationFrame(frame);
