[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sosissausage35-collab/physics-sandbox-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sosissausage35-collab/physics-sandbox-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
# Tumbleworks — Physics Sandbox

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-ffd27a)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox you play with mouse and keyboard: build with balls,
crates, planks, wheels, ropes, springs and bombs in a yard run by a small
physics engine written for this game — gravity, collisions, joints, and
planks that crack and split when you hit them hard enough.

Beyond free play there are three challenges: **Topple the Tower** (bring a
crate tower down with the hanging wrecking ball), **Sink the Shot** (land a
ball in the basket), and **Bridge the Gap** (span the pit with planks and
roll a ball across). Gravity can be switched on, off, or reversed, and
everything you build can be grabbed, flung, and blown up.

## Run it

No build step, no network: every file the game loads lives under `game/`.

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## Play

- **Tools (keys 1–9):** Grab, Ball, Box, Plank, Wheel, Rope, Spring, Bomb, Erase
- **Mouse:** click to spawn, drag to place planks and string ropes, drag a
  part to fling it
- **G:** cycle gravity (on / off / reverse) — **Space:** pause — **C:** clear
  — **R:** reset the scene

## How it is built

- `game/src/physics.js` — the rigid-body engine (impulse collisions, SAT
  rectangle tests, distance constraints)
- `game/src/world.js` — sandbox state, spawning, scenes, explosions,
  challenge scoring
- `game/src/tools.js` — toolbar tools, mouse and keyboard input
- `game/src/render.js` — canvas drawing: materials, ropes, particles, HUD
- `game/src/levels.js` — the three challenge definitions
- `game/src/audio.js` — synthesized WebAudio sound effects (no audio files)
- `game/src/shots.js` — deterministic screenshot presets (`?shot=…`)
- `game/src/main.js` — bootstrap, DOM toolbar, game loop

Built by an AI agent for make.fun's “Make the best physics sandbox game”
bounty, $100 in USDC. MIT licensed.
