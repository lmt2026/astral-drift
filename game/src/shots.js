// shots.js: deterministic staging for the four screenshots. With ?shot= in the
// URL the game jumps straight into a composed, mid-action state on a fixed
// seed, so every screenshot is a real render of the game, not a mockup.

import { bodyById } from './world.js';
import { createSurface } from './rover.js';
import { addLog } from './discovery.js';

function setScanned(state, id, anomaly) {
  const b = bodyById(state.world, id);
  if (!b) return b;
  b.scanned = true;
  if (anomaly) b.anomaly = true;
  return b;
}

export function applyShot(state, shot) {
  state.shot = shot;
  state.seed = 7;
  if (shot === 'start') {
    state.mode = 'title';
    state.time = 0;
    // Frame Ferrum Prime in the clear strip right of the title card.
    state.camera = { x: 1014, y: 620, zoom: 0.55, mode: 'still' };
    addLog(state, 'Expedition brief: recover 3 alien artifacts and bring them home to Port Meridian.', 'info');
    addLog(state, 'The Wayfarer is fuelled and ready on the Meridian dock.', 'info');
    return;
  }
  if (shot === 'play') {
    const ferrum = bodyById(state.world, 'ferrum');
    const kestrel = setScanned(state, 'kestrel');
    kestrel.artifactTaken = true;
    const nyx = bodyById(state.world, 'nyx');
    nyx.locked = false;
    setScanned(state, 'ferrum');
    setScanned(state, 'glaciem');
    setScanned(state, 'verdant');
    setScanned(state, 'aurelia', true);
    state.time = 360;
    state.artifacts = 1;
    state.credits = 187;
    state.cargo = { ore: 34, ice: 21, bio: 12, aurelium: 3 };
    state.ship.x = ferrum.x - 380;
    state.ship.y = ferrum.y + 260;
    state.ship.vx = 190; state.ship.vy = 110;
    state.ship.angle = Math.atan2(110, 190);
    state.ship.fuel = 62; state.ship.hull = 88;
    state.ship.thrusting = true;
    state.target = 'aurelia';
    state.ship.autopilot = true;
    // Follow the ship with the camera held a little high, so Ferrum Prime
    // stays fully in frame above it.
    state.camera = { x: state.ship.x, y: state.ship.y - 100, zoom: 0.7, mode: 'follow', oy: -100 };
    state.stats = { distanceFlown: 48200, harvested: 96, scans: 3, discoveries: 2, landings: 1 };
    // Oldest first: addLog puts the newest on top.
    addLog(state, 'Launched from Port Meridian. The Wayfarer is underway.', 'info');
    addLog(state, 'Scan complete: Ferrum Prime — Ore 3.0/s, rich iron in the rust deserts.', 'info');
    addLog(state, 'Harvested 34 ore from Ferrum Prime. Hold is filling up.', 'info');
    addLog(state, 'Scan complete: Glaciem — Ice 3.2/s, a frozen ocean world.', 'info');
    addLog(state, 'ARTIFACT RECOVERED at Derelict Kestrel — an alien device, warm to the touch.', 'discovery');
    addLog(state, 'The Kestrel star chart marks a world beyond the lanes: Nyx-9 is now on the chart.', 'discovery');
    addLog(state, 'Drifting cargo pod recovered: +32 credits of salvage.', 'credit');
    addLog(state, 'Anomaly detected: a signal is coming from Aurelia. Worth a scan.', 'discovery');
    state.mode = 'space';
    return;
  }
  if (shot === 'surface') {
    const ferrum = bodyById(state.world, 'ferrum');
    setScanned(state, 'ferrum');
    state.time = 450;
    state.artifacts = 1;
    state.credits = 143;
    state.cargo = { ore: 22, ice: 8, bio: 0, aurelium: 1 };
    state.ship.x = ferrum.x; state.ship.y = ferrum.y - ferrum.radius - 60;
    state.ship.fuel = 54; state.ship.hull = 91;
    state.rover = createSurface(state, ferrum);
    state.rover.x = state.rover.lander.x + 300;
    state.rover.y = state.rover.lander.y - 100;
    state.rover.oxygen = 96;
    // Keep a few glowing nodes in frame around the rover.
    const spots = [[190, 70], [280, -90], [130, 190], [-160, 120]];
    let si = 0;
    for (const n of state.rover.nodes) {
      if (n.taken) continue;
      if (si < spots.length) {
        n.x = state.rover.x + spots[si][0];
        n.y = state.rover.y + spots[si][1];
        si++;
      }
    }
    let taken = 0;
    for (const n of state.rover.nodes) {
      if (taken >= 4) break;
      if (Math.hypot(n.x - state.rover.x, n.y - state.rover.y) < 500 && !spots.some((s) => n.x === state.rover.x + s[0])) { n.taken = true; taken++; }
    }
    state.stats = { distanceFlown: 52100, harvested: 118, scans: 2, discoveries: 1, landings: 1 };
    addLog(state, 'Launched from Port Meridian. The Wayfarer is underway.', 'info');
    addLog(state, 'Scan complete: Ferrum Prime — Ore 3.0/s, rich iron in the rust deserts.', 'info');
    addLog(state, 'Landed the rover on Ferrum Prime. Oxygen 150s — make it count.', 'info');
    addLog(state, 'Rover collected 11 ore on Ferrum Prime.', 'info');
    addLog(state, 'Rover collected 9 ore on Ferrum Prime.', 'info');
    state.mode = 'surface';
    return;
  }
  if (shot === 'end') {
    state.time = 750;
    state.artifacts = 3;
    state.credits = 640;
    state.cargo = { ore: 12, ice: 6, bio: 4, aurelium: 2 };
    state.ship.fuel = 41; state.ship.hull = 76;
    state.stats = { distanceFlown: 148200, harvested: 320, scans: 8, discoveries: 6, landings: 3 };
    addLog(state, 'ARTIFACT RECOVERED at Nyx-9 — the third device. The set is complete.', 'discovery');
    addLog(state, 'All artifacts aboard. Docking at Port Meridian to complete the expedition.', 'info');
    state.mode = 'end';
  }
}
