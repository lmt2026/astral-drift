// hud.js: the DOM interface — resource bar, objective panel, discovery log,
// context action buttons, toast banner, and the station / end / help overlays.
// main.js owns the game state; this file only renders it and forwards clicks.

import { CONFIG, ARTIFACT_GOAL } from './config.js';
import { bodyById, cargoValue, formatClock } from './world.js';
import { contextBody } from './ship.js';
import { expeditionScore } from './discovery.js';

function $(id) { return document.getElementById(id); }

const OBJECTIVES = [
  'Recover 3 alien artifacts and return to Port Meridian. The Derelict Kestrel is dark — scan it first.',
  'One artifact aboard. Watch for a signal anomaly — and Nyx-9 is now on the chart.',
  'Two artifacts aboard. Nyx-9, the dark world beyond the lanes, holds the last one.',
  'All artifacts aboard — dock at Port Meridian to complete the expedition.',
];

export function createHUD(cb) {
  let lastLogLen = -1;
  let lastLogFirst = '';

  $('btn-launch').addEventListener('click', () => cb.onLaunch());
  $('btn-scan').addEventListener('click', () => cb.onScan());
  $('btn-harvest').addEventListener('mousedown', () => cb.onHarvest(true));
  $('btn-harvest').addEventListener('mouseup', () => cb.onHarvest(false));
  $('btn-harvest').addEventListener('mouseleave', () => cb.onHarvest(false));
  $('btn-land').addEventListener('click', () => cb.onLand());
  $('btn-dock').addEventListener('click', () => cb.onDock());
  $('btn-refuel').addEventListener('click', () => cb.onRefuel());
  $('btn-repair').addEventListener('click', () => cb.onRepair());
  $('btn-sell').addEventListener('click', () => cb.onSell());
  $('btn-leave').addEventListener('click', () => cb.onLeave());
  $('btn-again').addEventListener('click', () => cb.onAgain());
  $('btn-retry').addEventListener('click', () => cb.onAgain());
  $('btn-close-help').addEventListener('click', () => cb.onCloseHelp());

  function showOverlay(id) {
    for (const el of document.querySelectorAll('.overlay')) el.classList.remove('on');
    if (id) $(id).classList.add('on');
  }

  function renderUpgrades(state) {
    const list = $('upgrade-list');
    list.innerHTML = '';
    for (const u of CONFIG.upgrades) {
      const owned = state.upgrades.has(u.id);
      const div = document.createElement('div');
      div.className = 'item';
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.textContent = u.name;
      const small = document.createElement('small');
      small.textContent = u.desc;
      nm.appendChild(small);
      const btn = document.createElement('button');
      btn.textContent = owned ? 'OWNED ✓' : 'BUY — ' + u.cost + ' cr';
      btn.disabled = owned || state.credits < u.cost;
      btn.addEventListener('click', () => cb.onBuy(u.id));
      div.appendChild(nm);
      div.appendChild(btn);
      list.appendChild(div);
    }
  }

  function renderStation(state) {
    const missingFuel = Math.ceil(state.fuelMax - state.ship.fuel);
    const fuelCost = Math.ceil(missingFuel * CONFIG.refuelPricePerUnit);
    const missingHull = Math.ceil(CONFIG.hullMax - state.ship.hull);
    const hullCost = Math.ceil(missingHull * CONFIG.repairPricePerUnit);
    const value = cargoValue(state.cargo);
    $('station-line').textContent =
      'Credits: ' + state.credits + ' cr · Fuel ' + Math.floor(state.ship.fuel) + '/' + state.fuelMax +
      ' · Hull ' + Math.floor(state.ship.hull) + '/' + CONFIG.hullMax +
      ' · Cargo value ' + value + ' cr';
    const rb = $('btn-refuel');
    rb.textContent = missingFuel <= 0 ? 'FUEL FULL' : 'REFUEL +' + missingFuel + ' — ' + fuelCost + ' cr';
    rb.disabled = missingFuel <= 0 || state.credits < fuelCost;
    const pb = $('btn-repair');
    pb.textContent = missingHull <= 0 ? 'HULL SOUND' : 'REPAIR +' + missingHull + ' — ' + hullCost + ' cr';
    pb.disabled = missingHull <= 0 || state.credits < hullCost;
    const sb = $('btn-sell');
    sb.textContent = value <= 0 ? 'HOLD EMPTY' : 'SELL CARGO — +' + value + ' cr';
    sb.disabled = value <= 0;
    renderUpgrades(state);
  }

  function update(state) {
    // Top bar.
    $('fuel-text').textContent = Math.floor(state.ship.fuel);
    $('hull-text').textContent = Math.floor(state.ship.hull);
    const fb = $('fuel-bar');
    fb.querySelector('i').style.width = (state.ship.fuel / state.fuelMax * 100) + '%';
    fb.classList.toggle('low', state.ship.fuel < 25);
    const hb = $('hull-bar');
    hb.querySelector('i').style.width = (state.ship.hull / CONFIG.hullMax * 100) + '%';
    hb.classList.toggle('low', state.ship.hull < 25);
    $('credits-text').textContent = state.credits;
    $('ore-text').textContent = Math.floor(state.cargo.ore);
    $('ice-text').textContent = Math.floor(state.cargo.ice);
    $('bio-text').textContent = Math.floor(state.cargo.bio);
    $('aur-text').textContent = Math.floor(state.cargo.aurelium);
    $('art-text').textContent = state.artifacts + '/' + ARTIFACT_GOAL;
    $('clock-text').textContent = formatClock(state.time).text;
    // Objective.
    $('artifact-pips').textContent =
      '◈ '.repeat(state.artifacts) + '◇ '.repeat(ARTIFACT_GOAL - state.artifacts);
    $('objective-text').textContent = OBJECTIVES[Math.min(state.artifacts, 3)];
    // Target info.
    let ti = 'No autopilot target.<br>Click a planet to fly there.';
    if (state.target) {
      const b = bodyById(state.world, state.target);
      if (b) {
        const d = Math.round(Math.hypot(state.ship.x - b.x, state.ship.y - b.y));
        ti = 'AUTOPILOT → <b>' + b.name + '</b> · ' + d + ' km<br>' +
          (b.scanned ? 'Charted: ' + b.blurb : 'Uncharted — scan on arrival.');
      }
    } else if (state.waypoint) {
      const d = Math.round(Math.hypot(state.ship.x - state.waypoint.x, state.ship.y - state.waypoint.y));
      ti = 'AUTOPILOT → waypoint · ' + d + ' km';
    }
    $('target-info').innerHTML = ti;
    // Log (rebuild only when it changed).
    const first = state.log.length ? state.log[0].text : '';
    if (state.log.length !== lastLogLen || first !== lastLogFirst) {
      lastLogLen = state.log.length;
      lastLogFirst = first;
      const ul = $('log-list');
      ul.innerHTML = '';
      for (const e of state.log.slice(0, 7)) {
        const li = document.createElement('li');
        li.className = e.kind;
        const t = document.createElement('span');
        t.className = 't';
        t.textContent = e.clock;
        li.appendChild(t);
        li.appendChild(document.createTextNode(e.text));
        ul.appendChild(li);
      }
    }
    // Action buttons.
    const btns = { scan: $('btn-scan'), harvest: $('btn-harvest'), land: $('btn-land'), dock: $('btn-dock') };
    for (const b of Object.values(btns)) { b.disabled = true; b.classList.remove('primary'); }
    if (state.mode === 'space') {
      const ctx = contextBody(state);
      if (ctx.body) {
        if (ctx.actions.includes('scan')) {
          btns.scan.disabled = false;
          btns.scan.textContent = 'SCAN ' + ctx.body.name.toUpperCase() + ' [E]';
          btns.scan.classList.add('primary');
        }
        if (ctx.actions.includes('harvest')) {
          btns.harvest.disabled = false;
          btns.harvest.textContent = 'HARVEST [F]';
        }
        if (ctx.actions.includes('land')) {
          btns.land.disabled = false;
          btns.land.textContent = 'LAND ON ' + ctx.body.name.toUpperCase() + ' [L]';
          btns.land.classList.add('primary');
        }
        if (ctx.actions.includes('dock')) {
          btns.dock.disabled = false;
          btns.dock.textContent = 'DOCK [G]';
          btns.dock.classList.add('primary');
        }
      }
    }
    // Speed readout.
    const sp = $('speed-readout');
    if (state.mode === 'surface' && state.rover) {
      sp.textContent = 'ROVER · O₂ ' + Math.max(0, Math.ceil(state.rover.oxygen)) + 's';
    } else {
      const mode = state.ship.autopilot ? 'AUTOPILOT' : state.ship.thrusting ? 'THRUST' : 'DRIFT';
      sp.textContent = mode + ' · ' + Math.round(state.ship.speed) + ' km/s';
    }
    // Toast.
    const toast = $('toast');
    if (state.toast && state.time < state.toast.until) {
      toast.style.display = 'block';
      if (toast.textContent !== state.toast.text) toast.textContent = state.toast.text;
    } else {
      toast.style.display = 'none';
    }
    $('paused').style.display = state.paused ? 'block' : 'none';
  }

  function showEnd(state) {
    const stats = $('end-stats');
    stats.innerHTML =
      'Sols flown: <b>' + formatClock(state.time).sol + '</b><br>' +
      'Distance flown: <b>' + Math.round(state.stats.distanceFlown).toLocaleString('en-US') + ' km</b><br>' +
      'Resources harvested: <b>' + Math.floor(state.stats.harvested) + ' units</b><br>' +
      'Worlds scanned: <b>' + state.stats.scans + '</b> · Discoveries: <b>' + state.stats.discoveries + '</b><br>' +
      'Credits banked: <b>' + state.credits + ' cr</b><br>' +
      'EXPEDITION SCORE: <b>' + expeditionScore(state) + '</b>';
    showOverlay('overlay-end');
  }

  function showGameOver(state) {
    const reason = state.endReason === 'hull'
      ? 'The Wayfarer\'s hull gave out under the strain of deep space. The rescue beacon fired, but the expedition is over.'
      : 'Out of fuel and adrift too far from home, with too few credits for a tow. The Wayfarer goes dark among the stars.';
    $('gameover-reason').textContent = reason;
    $('gameover-stats').innerHTML =
      'Artifacts recovered: <b>' + state.artifacts + ' / ' + ARTIFACT_GOAL + '</b><br>' +
      'Sols flown: <b>' + formatClock(state.time).sol + '</b> · Credits: <b>' + state.credits + ' cr</b><br>' +
      'EXPEDITION SCORE: <b>' + expeditionScore(state) + '</b>';
    showOverlay('overlay-gameover');
  }

  return {
    update,
    showOverlay,
    renderStation,
    showEnd,
    showGameOver,
    setSeedLine(text) { $('seed-line').textContent = text; },
  };
}
