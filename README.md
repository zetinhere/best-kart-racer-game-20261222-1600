# Ember Cove Karts — a sunset kart racer

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zetinhere/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zetinhere/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An entry for the [make.fun](https://make.fun) bounty
[Make the best kart racer game](https://make.fun/c/best-kart-racer-game-20261222-1600).

Eight karts, three laps of the **Sunset Cove Circuit**, one golden
shortcut. You start 8th on the grid behind Coral, Mango, Violet, Kelp,
Pearl, Slate and Berry — drift the hairpin, grab the item crates, and
cross the finish first.

## The race

- **Drift with intent** — hold `SHIFT` while steering to charge a drift;
  release for a boost, hold longer for the super tier.
- **Items that create comebacks** — drive through `?` crates and press
  `SPACE`: Ember Boost, Tide Bubble shield, a homing Comet Pebble, or a
  Tailwind Kite. The further back you are, the stronger your draw.
- **A shortcut worth finding** — the golden sand inside Ember Hairpin
  carries full speed while ordinary off-track turf bogs you down.
- **Rivals with habits** — seven AI karts take racing lines, dodge mines,
  boost, shield and drop pebble mines of their own. Arrive boosted and
  you punt them into a spin; arrive plain and you bounce off.
- **Full race furniture** — start lights and countdown, lap counter,
  live position, checkpoints, minimap with every kart, best lap, pause,
  mute, and a results table with projected rival times.

## Controls

`↑`/`W` drive · `↓`/`S` brake · `←` `→`/`A` `D` steer (mouse steers
too) · `SHIFT` drift · `SPACE`/`E` item · `P`/`ESC` pause · `M` mute ·
`R` reset to track when stopped.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080. No build step, no assets, no network — every
kart, palm, lighthouse and tune is drawn or synthesised in code
(canvas + procedural WebAudio).

## Layout

- `game/src/track.js` — the Sunset Cove Circuit: segments, scenery, crates
- `game/src/karts.js` — the eight racers, kart art, item catalogue
- `game/src/render.js` — pseudo-3D projector, HUD and screens
- `game/src/main.js` — physics, drift, items, rival AI, laps
- `game/src/audio.js` — engine, effects and the sunset loop
- `main.ts` — hands in `game/`, `screenshots/` and `dossier.json`
