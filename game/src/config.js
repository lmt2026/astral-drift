// Astral Drift: tuning constants and the star system definition.
// Every number that shapes the economy, the physics and the map lives here,
// so the game can be rebalanced without touching the simulation code.

export const CONFIG = {
  title: 'ASTRAL DRIFT',
  subtitle: 'a deep-space prospecting expedition',
  seedDefault: 20261204,
  // Ship physics (world units are kilometres, times are seconds).
  shipThrust: 300,
  shipMaxSpeed: 430,
  shipDrag: 0.10,
  fuelMax: 100,
  fuelBurnThrust: 2.0,
  fuelBurnAutopilot: 1.1,
  hullMax: 100,
  cargoMax: 60,
  // Mission clock: one Sol lasts 150 seconds of play.
  solLengthSec: 150,
  // Interaction ranges (added to a body's radius).
  scanRange: 430,
  orbitRange: 110,
  dockRange: 120,
  harvestRate: 2.4,
  scanTimeSec: 1.4,
  // Rover surface mode.
  roverOxygenSec: 150,
  roverSpeed: 175,
  // Economy (credits per unit when sold at Port Meridian).
  prices: { ore: 2, ice: 3, bio: 5, aurelium: 25 },
  refuelPricePerUnit: 0.5,
  repairPricePerUnit: 2,
  rescueCost: 150,
  // Upgrades sold at the station.
  upgrades: [
    { id: 'tank', name: 'Aux Fuel Tank', desc: '+60 max fuel', cost: 120 },
    { id: 'engine', name: 'Ion Engine Mk II', desc: '+35% thrust, -15% fuel burn', cost: 150 },
    { id: 'scanner', name: 'Deep Scanner', desc: '+350 scan range, yields shown from afar', cost: 100 },
    { id: 'shield', name: 'Ablative Shielding', desc: 'hazard damage -70%', cost: 140 },
    { id: 'cargo', name: 'Cargo Racks', desc: '+40 cargo capacity', cost: 90 },
    { id: 'drill', name: 'Rover Drill', desc: 'surface nodes yield x2', cost: 110 },
  ],
};

// The star system. Distances are chosen so the near planets are a short hop
// from home while the richest worlds demand a real fuel commitment.
export const BODIES = [
  {
    id: 'meridian', name: 'Port Meridian', kind: 'station', x: 0, y: 0, radius: 64,
    color: '#8fd8ff', glow: '#3a86ff', landable: false, hazard: 0,
    yields: {}, blurb: 'Home station. Refuel, repair, sell cargo, buy upgrades.',
  },
  {
    id: 'ferrum', name: 'Ferrum Prime', kind: 'planet', x: 1850, y: 620, radius: 96,
    color: '#d97b4f', glow: '#ff9a5c', landable: true, hazard: 0.15,
    yields: { ore: 3.0, ice: 0.2, bio: 0, aurelium: 0.05 },
    blurb: 'Rust-red desert world. Rich iron ore, thin air, easy landing.',
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'planet', x: -2350, y: -850, radius: 88,
    color: '#bfe9ff', glow: '#7fd4ff', landable: true, hazard: 0.25,
    yields: { ore: 0.4, ice: 3.2, bio: 0.1, aurelium: 0 },
    blurb: 'Frozen ocean world. Water ice in abundance; mind the ice storms.',
  },
  {
    id: 'verdant', name: 'Verdant-3', kind: 'planet', x: 2650, y: -1750, radius: 102,
    color: '#6fd67a', glow: '#3fae5a', landable: true, hazard: 0.2,
    yields: { ore: 0.3, ice: 0.6, bio: 3.4, aurelium: 0.1 },
    blurb: 'Jungle world under a green sky. Biomass the labs will pay for.',
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'planet', x: -1550, y: 2450, radius: 90,
    color: '#ff5a3c', glow: '#ff7a00', landable: false, hazard: 0.8,
    yields: { ore: 2.2, ice: 0, bio: 0, aurelium: 0.9 },
    blurb: 'Volcanic world. Aurelium vents glow in the lava fields; too hot to land.',
  },
  {
    id: 'aurelia', name: 'Aurelia', kind: 'planet', x: 5300, y: 2650, radius: 118,
    color: '#ffd76a', glow: '#ffb700', landable: true, hazard: 0.35,
    yields: { ore: 0.8, ice: 0.4, bio: 0.2, aurelium: 2.6 },
    blurb: 'Ringed golden giant of the outer system. The aurelium motherlode.',
  },
  {
    id: 'kestrel', name: 'Derelict Kestrel', kind: 'derelict', x: -3850, y: 1750, radius: 46,
    color: '#c9c9d4', glow: '#9aa0b5', landable: false, hazard: 0.3,
    yields: { ore: 0.6, ice: 0, bio: 0, aurelium: 0.4 },
    blurb: 'A silent colony ship, dark for forty years. Something is aboard.',
    artifactOnScan: true,
  },
  {
    id: 'shatter', name: 'The Shatter', kind: 'belt', x: 0, y: -4300, radius: 150,
    color: '#a89a8c', glow: '#8a7a68', landable: false, hazard: 0.55,
    yields: { ore: 2.8, ice: 0.8, bio: 0, aurelium: 0.35 },
    blurb: 'A shattered moon, now a drifting ore field. Rich, and hard on hulls.',
  },
  {
    id: 'comet', name: "Hale's Tear", kind: 'comet', x: 4200, y: -3400, radius: 40,
    color: '#aef3ff', glow: '#5ad8f0', landable: false, hazard: 0.2, moving: true,
    yields: { ore: 0, ice: 3.8, bio: 0, aurelium: 0.2 },
    blurb: 'A comet on a long ellipse. Pure ice, but it never sits still.',
  },
  {
    id: 'nyx', name: 'Nyx-9', kind: 'planet', x: -6600, y: -4300, radius: 110,
    color: '#7a6fd0', glow: '#9a8cff', landable: true, hazard: 0.5, locked: true,
    yields: { ore: 1.2, ice: 1.0, bio: 0.8, aurelium: 3.4 },
    blurb: 'A dark world beyond the charted lanes. Its signal should not exist.',
    artifactOnScan: true,
  },
];

export const ARTIFACT_GOAL = 3;
export const RESOURCE_NAMES = { ore: 'Ore', ice: 'Ice', bio: 'Bio', aurelium: 'Aurelium' };
export const RESOURCE_COLORS = { ore: '#e08a5a', ice: '#7fd4ff', bio: '#6fd67a', aurelium: '#ffd76a' };
