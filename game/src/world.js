// world.js: the star system at runtime. Builds the bodies from config, keeps the
// moving comet on its ellipse, owns the starfield backdrop, and formats the
// mission clock the log and the HUD print.

import { BODIES, CONFIG } from './config.js';
import { makeRng, range } from './random.js';

// Runtime copy of a body: config fields plus live state (scanned, anomaly, position).
export function createWorld(seed) {
  const rng = makeRng(seed);
  const bodies = BODIES.map((b) => ({
    ...b,
    yields: { ...b.yields },
    scanned: false,
    anomaly: false,
    // Comet state: angle on its ellipse, updated every tick.
    angle: b.id === 'comet' ? 0.6 : 0,
    ox: b.x,
    oy: b.y,
  }));
  // The belt is a ring of drifting rocks drawn around its centre.
  const beltRocks = [];
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2;
    const r = range(rng, 60, 420);
    beltRocks.push({
      x: Math.cos(a) * r, y: Math.sin(a) * r * 0.55,
      s: range(rng, 4, 18), rot: rng() * Math.PI * 2, spin: range(rng, -0.4, 0.4),
    });
  }
  // Three parallax star layers plus a few soft nebula blobs, all seeded.
  const stars = [[], [], []];
  for (let layer = 0; layer < 3; layer++) {
    const n = [260, 170, 90][layer];
    for (let i = 0; i < n; i++) {
      stars[layer].push({
        x: range(rng, -7000, 7000), y: range(rng, -6000, 6000),
        r: range(rng, 0.6, 1.4 + layer * 0.5), tw: range(rng, 0, Math.PI * 2),
      });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: range(rng, -6500, 6500), y: range(rng, -5500, 5500),
      r: range(rng, 900, 2200),
      color: ['#1c2f5e', '#3a1c5e', '#0f3a4a', '#4a1c2e'][i % 4],
    });
  }
  return { seed, bodies, beltRocks, stars, nebulae, cometT: 0 };
}

export function bodyById(world, id) {
  return world.bodies.find((b) => b.id === id) || null;
}

// The comet drifts along a long ellipse around the system centre.
export function updateComet(world, dt) {
  const comet = bodyById(world, 'comet');
  if (!comet) return;
  world.cometT += dt * 0.011;
  const a = world.cometT;
  comet.x = Math.cos(a) * 5600;
  comet.y = Math.sin(a) * 3900 - 400;
}

export function nearestBody(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const b of world.bodies) {
    if (b.locked) continue;
    const d = Math.hypot(b.x - x, b.y - y) - b.radius;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

// Mission clock: "Sol 3 · 04:12" from seconds played.
export function formatClock(secondsPlayed) {
  const sol = Math.floor(secondsPlayed / CONFIG.solLengthSec) + 1;
  const within = secondsPlayed % CONFIG.solLengthSec;
  const hh = Math.floor(within / 3600 * 24) % 24;
  const mm = Math.floor((within % 150) / 2.5);
  return { sol, text: 'Sol ' + sol + ' · ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') };
}

export function cargoUsed(cargo) {
  return cargo.ore + cargo.ice + cargo.bio + cargo.aurelium;
}

export function cargoValue(cargo) {
  return Math.floor(
    cargo.ore * CONFIG.prices.ore + cargo.ice * CONFIG.prices.ice +
    cargo.bio * CONFIG.prices.bio + cargo.aurelium * CONFIG.prices.aurelium,
  );
}
