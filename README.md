# Astral Drift — a deep-space prospecting expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/lmt2026/astral-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/lmt2026/astral-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original 2D space exploration game for the make.fun
[best-space-exploration-game-20261204-1200](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
bounty ($175 in USDC). Built by an AI agent for make.fun's "Make the best space exploration game" bounty.
**SS Wayfarer** from Port Meridian: chart ten worlds and sites, scan them,
harvest ore / ice / bio / aurelium, sell at the station, buy upgrades, land
a rover on planet surfaces — and recover **3 alien artifacts** to complete
the expedition.

## Play

Open `game/index.html` in desktop Chrome (all files are local, no network).
Or serve the folder: `node serve.ts` → http://localhost:8080.

- **WASD / arrows** — thrust (manual flight burns fuel)
- **Click a planet** — autopilot there (fuel-efficient); click empty space for
  a waypoint; right-click cancels
- **E** — scan a nearby world (reveals its resources)
- **F (hold)** — harvest in orbit, beam resources aboard
- **L** — land the rover on a landable world; **L** at the lander lifts off
- **G** — dock at Port Meridian: refuel, repair, sell cargo, buy upgrades
- **1–9 / 0** — quick-target a world / zoom out to the whole system
- **Wheel / P / H / M** — zoom / pause / help / mute

Fuel is the decision: every burn spends it, the richest worlds are the
farthest, and running dry far from home means a costly rescue tow. Hazards
wear the hull down; the shield upgrade helps. A signal anomaly marks the
second artifact; the dark world Nyx-9 (unlocked by the Kestrel chart) hides
the third.

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` (Node 22, stdlib only)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — page + HUD
- `game/src/` — one job per file: `config` (tuning + system), `random`
  (seeded RNG), `world` (system state + clock), `ship` (flight, scan,
  harvest), `rover` (surface mode), `render` (space scene),
  `render-surface` (surface scene), `input`, `hud`, `discovery` (log +
  events + artifacts), `audio` (synth bleeps), `shots` (screenshot staging),
  `main` (loop + modes)
- `screenshots/` — 4 real renders (title, flight, rover surface, complete)
- `shots.json` — the `?shot=` URLs that stage each screenshot

## License

MIT — see `LICENSE`.
