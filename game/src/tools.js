// tools.js — the player's hands: the build/spawn toolbar, mouse placement
// and dragging, keyboard shortcuts, and the gravity / pause / clear
// controls. Tools are plain data so the DOM toolbar and the shortcuts
// share one list.

import {
  spawnBall, spawnBox, spawnPlank, spawnWheel, spawnBomb,
  spawnRope, spawnSpring, clearDynamic, loadScene, WORLD_W, WORLD_H,
} from './world.js';
import { sfx, ensureAudio } from './audio.js';

export const TOOLS = [
  { id: 'grab', key: '1', label: 'Grab', hint: 'Drag parts around, fling them' },
  { id: 'ball', key: '2', label: 'Ball', hint: 'Click to drop a bouncy ball' },
  { id: 'box', key: '3', label: 'Box', hint: 'Click to drop a crate' },
  { id: 'plank', key: '4', label: 'Plank', hint: 'Click to place, drag to angle a plank' },
  { id: 'wheel', key: '5', label: 'Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', key: '6', label: 'Rope', hint: 'Drag from one point to another to string a rope' },
  { id: 'spring', key: '7', label: 'Spring', hint: 'Click two parts to join them with a spring' },
  { id: 'bomb', key: '8', label: 'Bomb', hint: 'Click to plant a bomb — it blows in 2 seconds' },
  { id: 'erase', key: '9', label: 'Erase', hint: 'Click a part to remove it' },
];

export function createToolState(world) {
  return {
    world,
    active: 'grab',
    plankAngle: 0,
    plankStart: null,
    ropeStart: null,
    springFirst: null,
    mouse: { x: 0, y: 0, down: false },
    ghost: null,
    ropeDrag: null,
  };
}

export function setTool(state, id) {
  state.active = id;
  state.plankStart = null;
  state.ropeStart = null;
  state.springFirst = null;
  state.ghost = null;
  state.ropeDrag = null;
  sfx.click();
}

function bodyAt(world, x, y, maxDist = 60) {
  let best = null, bestD = maxDist;
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    const reach = b.shape === 'circle' ? b.r + 14 : b.r * 0.7 + 14;
    if (d < Math.min(bestD, reach)) { best = b; bestD = d; }
  }
  return best;
}

function nearestBody(world, x, y) {
  let best = null, bestD = Infinity;
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { best = b; bestD = d; }
  }
  return bestD < 120 ? best : null;
}

export function onPointerDown(state, x, y) {
  const world = state.world;
  ensureAudio();
  state.mouse.down = true;
  state.mouse.x = x; state.mouse.y = y;
  const tool = state.active;
  if (tool === 'grab') {
    const b = bodyAt(world, x, y);
    if (b) {
      world.grab = { body: b, mx: x, my: y, ox: b.x - x, oy: b.y - y };
      sfx.pop();
    }
  } else if (tool === 'ball') {
    spawnBall(world, x, y, 14 + Math.random() * 14);
    sfx.pop();
  } else if (tool === 'box') {
    spawnBox(world, x, y, 36 + Math.random() * 20);
    sfx.pop();
  } else if (tool === 'plank') {
    state.plankStart = { x, y };
  } else if (tool === 'wheel') {
    spawnWheel(world, x, y, 20 + Math.random() * 12);
    sfx.pop();
  } else if (tool === 'rope') {
    state.ropeStart = { x, y };
    state.ropeDrag = { x1: x, y1: y, x2: x, y2: y };
  } else if (tool === 'spring') {
    const b = nearestBody(world, x, y);
    if (b) {
      if (!state.springFirst) {
        state.springFirst = b;
        world.toast = { text: 'Spring: now click a second part', until: world.time + 2.5 };
      } else if (state.springFirst !== b) {
        spawnSpring(world, state.springFirst, b, 0, 0, 0, 0);
        state.springFirst = null;
        sfx.pop();
      }
    }
  } else if (tool === 'bomb') {
    spawnBomb(world, x, y);
    sfx.pop();
  } else if (tool === 'erase') {
    const b = bodyAt(world, x, y, 80);
    if (b) {
      b.dead = true;
      // Snip any rope or spring holding the erased part.
      for (const c of world.constraints) {
        if (c.a === b || c.b === b) c.dead = true;
      }
      sfx.snap();
    }
  }
}

export function onPointerMove(state, x, y) {
  const world = state.world;
  state.mouse.x = x; state.mouse.y = y;
  if (world.grab) {
    world.grab.mx = x;
    world.grab.my = y;
  }
  if (state.active === 'plank' && state.plankStart) {
    const dx = x - state.plankStart.x, dy = y - state.plankStart.y;
    state.plankAngle = Math.atan2(dy, dx);
    const len = Math.min(220, Math.max(60, Math.hypot(dx, dy)));
    state.ghost = {
      shape: 'rect', x: state.plankStart.x + dx / 2, y: state.plankStart.y + dy / 2,
      w: len, h: 16, angle: state.plankAngle,
    };
  } else if (state.active === 'rope' && state.ropeStart) {
    state.ropeDrag = { x1: state.ropeStart.x, y1: state.ropeStart.y, x2: x, y2: y };
  } else if (['ball', 'box', 'wheel', 'bomb'].includes(state.active)) {
    const r = state.active === 'ball' ? 20 : state.active === 'box' ? 22 : state.active === 'wheel' ? 26 : 18;
    state.ghost = { shape: 'circle', x, y, r };
  } else {
    state.ghost = null;
  }
}

export function onPointerUp(state, x, y) {
  const world = state.world;
  state.mouse.down = false;
  if (world.grab) {
    // Fling: the grab spring already gave the body velocity; just let go.
    world.grab = null;
  }
  if (state.active === 'plank' && state.plankStart) {
    const dx = x - state.plankStart.x, dy = y - state.plankStart.y;
    const len = Math.hypot(dx, dy);
    if (len > 24) {
      spawnPlank(world, state.plankStart.x + dx / 2, state.plankStart.y + dy / 2,
        Math.atan2(dy, dx), Math.min(220, Math.max(60, len)));
      sfx.pop();
    }
    state.plankStart = null;
    state.ghost = null;
  }
  if (state.active === 'rope' && state.ropeStart) {
    const dx = x - state.ropeStart.x, dy = y - state.ropeStart.y;
    if (Math.hypot(dx, dy) > 40) {
      const a = nearestBody(world, state.ropeStart.x, state.ropeStart.y);
      const b = nearestBody(world, x, y);
      spawnRope(world, state.ropeStart.x, state.ropeStart.y, x, y, a, b);
      sfx.pop();
    }
    state.ropeStart = null;
    state.ropeDrag = null;
  }
}

export function cycleGravity(world) {
  if (world.gravityMode === 'on') {
    world.gravityMode = 'off';
    world.gravity = { x: 0, y: 0 };
  } else if (world.gravityMode === 'off') {
    world.gravityMode = 'reverse';
    world.gravity = { x: 0, y: -980 };
  } else {
    world.gravityMode = 'on';
    world.gravity = { x: 0, y: 980 };
  }
  return world.gravityMode;
}

export function handleKey(state, key) {
  const world = state.world;
  const tool = TOOLS.find((t) => t.key === key);
  if (tool) { setTool(state, tool.id); return tool.id; }
  if (key === ' ' || key === 'p' || key === 'P') {
    world.paused = !world.paused;
    return 'pause';
  }
  if (key === 'g' || key === 'G') return cycleGravity(world);
  if (key === 'c' || key === 'C') { clearDynamic(world); return 'clear'; }
  if (key === 'r' || key === 'R') { loadScene(world, world.challenge); return 'reset'; }
  if (key === 'Escape') { setTool(state, 'grab'); return 'grab'; }
  return null;
}

export function clampToWorld(x, y) {
  return {
    x: Math.max(8, Math.min(WORLD_W - 8, x)),
    y: Math.max(8, Math.min(WORLD_H - 8, y)),
  };
}
