// shots.js — screenshot presets for the bounty. `?shot=collapse|motion|toolbar`
// builds a scene, runs the physics a fixed number of steps, then freezes
// it, so a screenshot always catches the game mid-action: a tower coming
// down, parts in motion, or a bridge half built with the toolbar showing.
// Seeded randomness keeps the frame identical every run.

import { loadScene, spawnBall, spawnBox, spawnPlank, spawnWheel, spawnBomb, spawnRope, WORLD_W, FLOOR_Y } from './world.js';
import { updateWorld } from './world.js';

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const STEP = 1 / 60;

function preStep(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) updateWorld(world, STEP);
  world.paused = true; // freeze the frame exactly here
}

// The wrecking ball swings into the tower: caught mid-collapse.
function shotCollapse(world) {
  loadScene(world, 'tower');
  // Nudge the hanging ball sideways so it swings into the crates.
  const ball = world.bodies.find((b) => b.kind === 'wrecking');
  if (ball) { ball.x = 470; ball.y = 300; ball.vx = 60; }
  spawnBomb(world, 700, FLOOR_Y - 40);
  preStep(world, 1.35);
}

// Balls, a wheel and a plank seesaw all in motion.
function shotMotion(world) {
  loadScene(world, 'goal');
  const rand = seededRandom(7);
  for (let i = 0; i < 5; i++) {
    const b = spawnBall(world, 120 + rand() * 500, 80 + rand() * 200, 15 + rand() * 12);
    b.vx = (rand() - 0.5) * 260;
    b.vy = rand() * 120;
  }
  spawnWheel(world, 560, 260, 26);
  spawnBox(world, 700, 180, 40);
  preStep(world, 0.9);
}

// A bridge half built across the gap, test ball rolling onto it.
function shotToolbar(world) {
  loadScene(world, 'bridge');
  // Two planks already laid, ends overlapping on the ledges but stacked
  // at different heights so they touch without interpenetrating. Each
  // plank bears on the left ledge, the centre pier, or the right ledge.
  const p1 = spawnPlank(world, 570, FLOOR_Y - 14, 0.02, 200);
  const p2 = spawnPlank(world, 720, FLOOR_Y - 31, -0.02, 200);
  p1.breakable = false; p2.breakable = false;
  spawnRope(world, 570, FLOOR_Y - 22, 720, FLOOR_Y - 39, p1, p2);
  const ball = spawnBall(world, 300, FLOOR_Y - 60, 22);
  ball.vx = 380;
  preStep(world, 0.7);
}

export const SHOTS = { collapse: shotCollapse, motion: shotMotion, toolbar: shotToolbar };

export function applyShot(world, params) {
  const name = params.get('shot');
  if (!name || !SHOTS[name]) return false;
  const seed = Number(params.get('seed') ?? 1);
  const savedRandom = Math.random;
  Math.random = seededRandom(seed);
  try {
    SHOTS[name](world);
  } finally {
    Math.random = savedRandom;
  }
  return true;
}
