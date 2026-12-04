// discovery.js: the discovery log and the events that fill it. Scanning a body
// reveals what it holds, the first scan of certain sites recovers an artifact,
// and random deep-space events keep the expedition surprising.

import { ARTIFACT_GOAL, CONFIG, RESOURCE_NAMES } from './config.js';
import { bodyById, cargoValue, formatClock } from './world.js';
import { pick } from './random.js';

export function addLog(state, text, kind) {
  const clock = formatClock(state.time);
  state.log.unshift({ sol: clock.sol, clock: clock.text, text, kind: kind || 'info' });
  if (state.log.length > 60) state.log.length = 60;
  state.stats.discoveries += kind === 'discovery' ? 1 : 0;
}

export function describeYields(body) {
  const parts = [];
  for (const key of ['ore', 'ice', 'bio', 'aurelium']) {
    const v = body.yields[key] || 0;
    if (v > 0) parts.push(RESOURCE_NAMES[key] + ' ' + v.toFixed(1) + '/s');
  }
  return parts.length ? parts.join(' · ') : 'no usable resources';
}

// Called when a scan finishes: reveal the body, log it, maybe find an artifact.
export function resolveScan(state, body) {
  body.scanned = true;
  state.stats.scans += 1;
  if (body.anomaly && !body.artifactTaken && state.artifacts < ARTIFACT_GOAL) {
    body.artifactTaken = true;
    body.anomaly = false;
    state.artifacts += 1;
    addLog(state, 'SIGNAL ANOMALY at ' + body.name + ' — a second alien artifact, buried in the signal.', 'discovery');
    state.toast = { text: '◈ ARTIFACT RECOVERED ◈  ' + state.artifacts + ' / ' + ARTIFACT_GOAL, until: state.time + 4 };
    return 'artifact';
  }
  if (body.artifactOnScan && !body.artifactTaken) {
    body.artifactTaken = true;
    state.artifacts += 1;
    addLog(state, 'ARTIFACT RECOVERED at ' + body.name + ' — an alien device, warm to the touch.', 'discovery');
    state.toast = { text: '◈ ARTIFACT RECOVERED ◈  ' + state.artifacts + ' / ' + ARTIFACT_GOAL, until: state.time + 4 };
    if (body.id === 'kestrel') {
      const nyx = bodyById(state.world, 'nyx');
      if (nyx) nyx.locked = false;
      addLog(state, 'The Kestrel star chart marks a world beyond the lanes: Nyx-9 is now on the chart.', 'discovery');
    }
    return 'artifact';
  }
  addLog(state, 'Scan complete: ' + body.name + ' — ' + describeYields(body) + '. ' + body.blurb, 'info');
  return 'scan';
}

// Random events, one every 45–75 seconds, weighted toward the situation.
export function maybeEvent(state, dt) {
  state.nextEventAt -= dt;
  if (state.nextEventAt > 0) return;
  state.nextEventAt = 45 + state.rng() * 30;
  const shielded = state.upgrades.has('shield');
  // Guarantee the second artifact: once the first is aboard, the next event
  // is always a signal anomaly pointing at a world that still hides one.
  if (state.artifacts >= 1 && !state.anomalyEverSet) {
    state.anomalyEverSet = true;
    const candidates = state.world.bodies.filter((b) => !b.locked && b.kind !== 'station' && !b.artifactTaken);
    if (candidates.length) {
      const target = pick(state.rng, candidates);
      target.anomaly = true;
      addLog(state, 'Anomaly detected: a signal is coming from ' + target.name + '. Worth a scan.', 'discovery');
      state.toast = { text: '⚠ SIGNAL ANOMALY — ' + target.name.toUpperCase(), until: state.time + 4 };
    }
    return;
  }
  const roll = state.rng();
  if (roll < 0.22) {
    const dmg = shielded ? 2 : 6;
    state.ship.hull = Math.max(1, state.ship.hull - dmg);
    addLog(state, 'Solar flare! Radiation storm scorches the hull (-' + dmg + ' hull).', 'warning');
    state.flash = { color: '#ff9a3c', until: state.time + 0.5 };
  } else if (roll < 0.42) {
    const gain = 20 + Math.floor(state.rng() * 25);
    state.credits += gain;
    addLog(state, 'Drifting cargo pod recovered: +' + gain + ' credits of salvage.', 'credit');
  } else if (roll < 0.6) {
    // A signal anomaly marks a body worth visiting (even one already charted).
    const candidates = state.world.bodies.filter((b) => !b.locked && b.kind !== 'station' && !b.artifactTaken);
    if (candidates.length) {
      state.anomalyEverSet = true;
      const target = pick(state.rng, candidates);
      target.anomaly = true;
      addLog(state, 'Anomaly detected: a signal is coming from ' + target.name + '. Worth a scan.', 'discovery');
      state.toast = { text: '⚠ SIGNAL ANOMALY — ' + target.name.toUpperCase(), until: state.time + 4 };
    }
  } else if (roll < 0.78) {
    addLog(state, "Hale's Tear brightens as it rounds the sun — ice harvests are richer while it passes.", 'info');
    state.cometBoostUntil = state.time + 40;
  } else {
    const gain = 8 + Math.floor(state.rng() * 12);
    state.credits += gain;
    addLog(state, 'Survey data sold to a passing freighter: +' + gain + ' credits.', 'credit');
  }
}

// Win: dock home with every artifact. Lose: hull gone, or stranded without fuel
// and too poor for a rescue tow.
export function checkEndings(state) {
  if (state.mode !== 'space') return;
  if (state.ship.hull <= 0) {
    state.mode = 'gameover';
    state.endReason = 'hull';
    addLog(state, 'Hull integrity lost. The expedition ends here.', 'warning');
    return;
  }
  const home = bodyById(state.world, 'meridian');
  const dHome = Math.hypot(state.ship.x - home.x, state.ship.y - home.y) - home.radius;
  if (state.ship.fuel <= 0 && state.ship.speed < 5 && dHome > 400 && state.credits < CONFIG.rescueCost) {
    state.mode = 'gameover';
    state.endReason = 'stranded';
    addLog(state, 'Out of fuel, adrift, and unable to pay for a tow.', 'warning');
  }
}

export function expeditionScore(state) {
  return Math.max(0, Math.round(
    state.credits + cargoValue(state.cargo) + state.artifacts * 200 +
    state.stats.discoveries * 25 + state.stats.scans * 10 - formatClock(state.time).sol * 5,
  ));
}
