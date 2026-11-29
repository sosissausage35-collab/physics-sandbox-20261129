// main.js — bootstrap for Tumbleworks. Builds the world, the DOM toolbar
// and challenge bar, wires mouse and keyboard, and runs the fixed-step
// loop. A `?shot=` preset (see shots.js) freezes a staged scene for
// screenshots; otherwise the game starts in the free-build yard.

import { createWorld, loadScene, updateWorld, clearDynamic, WORLD_W, WORLD_H } from './world.js';
import { render } from './render.js';
import { createToolState, TOOLS, setTool, onPointerDown, onPointerMove, onPointerUp, handleKey, cycleGravity, clampToWorld } from './tools.js';
import { CHALLENGES, challengeById } from './levels.js';
import { applyShot } from './shots.js';
import { sfx, setMuted, isMuted, ensureAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = createWorld();
const tools = createToolState(world);
const params = new URLSearchParams(location.search);

// The canvas is a fixed 1280x720 world, scaled to the window.
function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = WORLD_W * dpr;
  canvas.height = WORLD_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * WORLD_W;
  const y = (e.clientY - rect.top) / rect.height * WORLD_H;
  return clampToWorld(x, y);
}

// ---- DOM toolbar ---------------------------------------------------------

const toolbar = document.getElementById('toolbar');
for (const tool of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.dataset.tool = tool.id;
  btn.title = `${tool.label} [${tool.key}] — ${tool.hint}`;
  btn.innerHTML = `<span class="tool-key">${tool.key}</span><span class="tool-label">${tool.label}</span>`;
  btn.addEventListener('click', () => {
    setTool(tools, tool.id);
    refreshToolbar();
  });
  toolbar.appendChild(btn);
}

const controlBar = document.getElementById('controls');
function addControl(label, title, onClick) {
  const btn = document.createElement('button');
  btn.className = 'control';
  btn.textContent = label;
  btn.title = title;
  btn.addEventListener('click', onClick);
  controlBar.appendChild(btn);
  return btn;
}
const gravityBtn = addControl('Gravity: On', 'Cycle gravity: on, off, reverse [G]', () => {
  const mode = cycleGravity(world);
  gravityBtn.textContent = `Gravity: ${mode === 'on' ? 'On' : mode === 'off' ? 'Off' : 'Reverse'}`;
  sfx.click();
});
const pauseBtn = addControl('Pause', 'Pause / resume [Space]', () => {
  world.paused = !world.paused;
  pauseBtn.textContent = world.paused ? 'Resume' : 'Pause';
  sfx.click();
});
const soundBtn = addControl('Sound: On', 'Mute / unmute sounds', () => {
  setMuted(!isMuted());
  soundBtn.textContent = isMuted() ? 'Sound: Off' : 'Sound: On';
});
addControl('Clear', 'Remove everything you built [C]', () => {
  clearDynamic(world);
  sfx.snap();
});
addControl('Reset scene', 'Rebuild the current challenge scene [R]', () => {
  loadScene(world, world.challenge);
  refreshChallenges();
  sfx.click();
});

// Challenge bar: one card per challenge, click to load its scene.
const challengeBar = document.getElementById('challenges');
for (const ch of CHALLENGES) {
  const card = document.createElement('button');
  card.className = 'challenge';
  card.dataset.challenge = ch.id;
  card.title = ch.goal;
  card.innerHTML = `<strong>${ch.name}</strong><span>${ch.blurb}</span>`;
  card.addEventListener('click', () => {
    ensureAudio();
    loadScene(world, ch.id);
    refreshChallenges();
    statusEl.textContent = `${ch.name}: ${ch.goal}`;
    sfx.click();
  });
  challengeBar.appendChild(card);
}

function refreshToolbar() {
  for (const btn of toolbar.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === tools.active);
  }
  const tool = TOOLS.find((t) => t.id === tools.active);
  document.getElementById('hint').textContent = tool
    ? `${tool.label} — ${tool.hint}  •  G gravity  •  Space pause  •  C clear  •  R reset`
    : '';
}

function refreshChallenges() {
  for (const card of challengeBar.querySelectorAll('.challenge')) {
    card.classList.toggle('active', card.dataset.challenge === world.challenge);
  }
  const ch = challengeById(world.challenge);
  document.getElementById('goal-line').textContent = ch.goal;
}

// ---- input ---------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  const p = toWorld(e);
  canvas.setPointerCapture(e.pointerId);
  onPointerDown(tools, p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  const p = toWorld(e);
  onPointerMove(tools, p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  const p = toWorld(e);
  onPointerUp(tools, p.x, p.y);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const result = handleKey(tools, e.key);
  if (result) {
    e.preventDefault();
    if (TOOLS.some((t) => t.id === result)) refreshToolbar();
    if (result === 'pause') pauseBtn.textContent = world.paused ? 'Resume' : 'Pause';
    if (result === 'on' || result === 'off' || result === 'reverse') {
      gravityBtn.textContent = `Gravity: ${result === 'on' ? 'On' : result === 'off' ? 'Off' : 'Reverse'}`;
    }
    if (result === 'reset') refreshChallenges();
  }
});

// ---- start ----------------------------------------------------------------

loadScene(world, 'free');
const shotTaken = applyShot(world, params);
refreshToolbar();
refreshChallenges();
statusEl.textContent = 'Tumbleworks physics sandbox. Pick a tool on the left, then click the yard to build.';

// Announce challenge wins with a sound.
let lastStars = 0;
function watchWins() {
  const total = Object.values(world.stars).reduce((a, b) => a + b, 0);
  if (total > lastStars) sfx.win();
  lastStars = total;
}

// Fixed-step loop: 120 Hz physics, render every frame.
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= 1 / 120) {
    updateWorld(world, 1 / 120);
    acc -= 1 / 120;
  }
  watchWins();
  render(ctx, world, { ghost: tools.ghost, ropeDrag: tools.ropeDrag });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
