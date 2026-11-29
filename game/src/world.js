// world.js — the sandbox state: bodies, constraints, particles, scenes,
// explosions, and the three challenge goals. Everything the player builds
// lives here; the engine in physics.js only moves it.

import { makeCircle, makeRect, makeConstraint, stepWorld } from './physics.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const FLOOR_Y = 660;
export const MAX_BODIES = 220;

export function createWorld() {
  const world = {
    bodies: [],
    constraints: [],
    particles: [],
    gravity: { x: 0, y: 980 },
    gravityMode: 'on', // on | off | reverse
    paused: false,
    time: 0,
    shake: 0,
    score: 0,
    stars: { tower: 0, goal: 0, bridge: 0 },
    challenge: 'free', // free | tower | goal | bridge
    challengeState: {},
    grab: null,
    onHit: () => {},
    explode: (b) => explodeBody(world, b),
    stats: { spawned: 0, broken: 0, explosions: 0 },
  };
  world.onHit = (a, b, impulse) => onImpact(world, a, b, impulse);
  return world;
}

function onImpact(world, a, b, impulse) {
  if (impulse < 40) return;
  // Sparks and dust at hard hits, scaled by impact strength.
  const n = Math.min(6, Math.floor(impulse / 90));
  const px = (a.x + b.x) / 2, py = (a.y + b.y) / 2;
  for (let i = 0; i < n; i++) {
    world.particles.push({
      x: px, y: py,
      vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220 - 60,
      life: 0.35 + Math.random() * 0.3, max: 0.65,
      size: 2 + Math.random() * 3, color: '#ffd27a', kind: 'spark',
    });
  }
  // Breakable planks crack under heavy blows and split in two.
  for (const body of [a, b]) {
    if (body.breakable && !body.static && impulse > 260) {
      body.health -= impulse;
      if (body.health <= 0 && !body.dead) breakPlank(world, body);
    }
  }
  if (impulse > 500) world.shake = Math.min(10, world.shake + impulse / 200);
}

function breakPlank(world, body) {
  body.dead = true;
  world.stats.broken++;
  const halves = body.shape === 'rect' && body.w >= 60
    ? [
        { w: body.w / 2, dx: -body.w / 4, dy: 0 },
        { w: body.w / 2, dx: body.w / 4, dy: 0 },
      ]
    : null;
  if (halves) {
    for (const h of halves) {
      const c = Math.cos(body.angle), s = Math.sin(body.angle);
      const half = makeRect(
        body.x + h.dx * c - h.dy * s, body.y + h.dx * s + h.dy * c,
        h.w, body.h,
        { angle: body.angle, vx: body.vx + (Math.random() - 0.5) * 80, vy: body.vy - 60,
          color: body.color, material: 'wood', rest: 0.2, fric: 0.6 },
      );
      world.bodies.push(half);
    }
  }
  for (let i = 0; i < 14; i++) {
    world.particles.push({
      x: body.x + (Math.random() - 0.5) * body.w, y: body.y + (Math.random() - 0.5) * body.h,
      vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 260,
      life: 0.5 + Math.random() * 0.5, max: 1,
      size: 2 + Math.random() * 4, color: '#b07a3e', kind: 'debris',
    });
  }
}

function explodeBody(world, body) {
  if (body.dead) return;
  body.dead = true;
  world.stats.explosions++;
  world.shake = 14;
  const R = 190;
  for (const other of world.bodies) {
    if (other.dead || other.static || other === body) continue;
    const dx = other.x - body.x, dy = other.y - body.y;
    const d = Math.hypot(dx, dy);
    if (d < R && d > 1) {
      const force = (1 - d / R) * 1400;
      other.vx += (dx / d) * force;
      other.vy += (dy / d) * force - 220;
      other.angVel += (Math.random() - 0.5) * 12;
    }
  }
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 520;
    world.particles.push({
      x: body.x, y: body.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.4 + Math.random() * 0.7, max: 1.1,
      size: 2 + Math.random() * 5,
      color: ['#ff9d2e', '#ffd27a', '#ff5b2e', '#8a8f98'][i % 4],
      kind: i % 3 === 0 ? 'smoke' : 'spark',
    });
  }
  // The blast snaps weak ropes and pins nearby.
  for (const con of world.constraints) {
    const wa = con.a ? { x: con.a.x, y: con.a.y } : { x: con.ax, y: con.ay };
    if (Math.hypot(wa.x - body.x, wa.y - body.y) < R) con.dead = true;
  }
}

// ---- spawning -----------------------------------------------------------

function trimBodies(world) {
  const dyn = world.bodies.filter((b) => !b.static);
  if (dyn.length <= MAX_BODIES) return;
  dyn.sort((a, b) => a.born - b.born);
  for (const b of dyn.slice(0, dyn.length - MAX_BODIES)) b.dead = true;
  world.bodies = world.bodies.filter((b) => !b.dead);
}

export function spawnBall(world, x, y, r = 20) {
  trimBodies(world);
  const b = makeCircle(x, y, r, {
    color: pick(['#e8b64c', '#4cc2e8', '#e84c6d', '#7ddc7a', '#b78ae8']),
    material: 'rubber', rest: 0.55, fric: 0.35,
  });
  b.born = world.time;
  world.bodies.push(b);
  world.stats.spawned++;
  return b;
}

export function spawnBox(world, x, y, size = 44) {
  trimBodies(world);
  const b = makeRect(x, y, size, size, {
    color: pick(['#c97b3d', '#8a6f4d', '#a8542e', '#7a9e4d']),
    material: 'crate', rest: 0.12, fric: 0.65,
  });
  b.born = world.time;
  world.bodies.push(b);
  world.stats.spawned++;
  return b;
}

export function spawnPlank(world, x, y, angle = 0, len = 130) {
  trimBodies(world);
  const b = makeRect(x, y, len, 16, {
    angle, color: '#b07a3e', material: 'wood',
    rest: 0.15, fric: 0.7, breakable: true, health: 420,
  });
  b.born = world.time;
  world.bodies.push(b);
  world.stats.spawned++;
  return b;
}

export function spawnWheel(world, x, y, r = 26) {
  trimBodies(world);
  const b = makeCircle(x, y, r, {
    color: '#3d4450', material: 'wheel', rest: 0.25, fric: 0.9, kind: 'wheel',
  });
  b.born = world.time;
  world.bodies.push(b);
  world.stats.spawned++;
  return b;
}

export function spawnBomb(world, x, y) {
  trimBodies(world);
  const b = makeCircle(x, y, 18, {
    color: '#2b2f36', material: 'bomb', rest: 0.3, fric: 0.5,
    kind: 'bomb', fuse: 2.2,
  });
  b.born = world.time;
  world.bodies.push(b);
  world.stats.spawned++;
  return b;
}

// A rope: a chain of small beads pinned together, anchored at both ends
// (an end may be a body, a fixed world point, or left free).
export function spawnRope(world, x1, y1, x2, y2, anchorA = null, anchorB = null) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(3, Math.min(16, Math.round(dist / 26)));
  let prev = null;
  let prevLocal = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 12;
    const bead = makeCircle(x, y, 5, {
      color: '#d8c49a', material: 'rope', rest: 0.05, fric: 0.4, mass: 0.6,
    });
    bead.born = world.time;
    world.bodies.push(bead);
    if (i === 0 && anchorA) {
      world.constraints.push(makeConstraint(anchorA, bead, 0, 0, 0, 0, { stiff: 1, kind: 'rope' }));
    } else if (i === 0 && !anchorA) {
      bead.invMass = 0; bead.static = true; // free end hangs from the sky
    }
    if (prev) {
      world.constraints.push(makeConstraint(prev, bead, 0, 0, 0, 0, {
        stiff: 0.95, kind: 'rope', breakForce: 26,
      }));
    }
    prev = bead;
    prevLocal = { x, y };
  }
  if (anchorB) {
    world.constraints.push(makeConstraint(prev, anchorB, 0, 0, 0, 0, { stiff: 1, kind: 'rope' }));
  } else {
    prev.invMass = 0; prev.static = true;
  }
  world.stats.spawned++;
  return prev;
}

// A spring between two bodies (or world points): soft, bouncy, visible.
export function spawnSpring(world, bodyA, bodyB, ax, ay, bx, by) {
  const con = makeConstraint(bodyA, bodyB, ax, ay, bx, by, {
    stiff: 0.18, damp: 0.6, kind: 'spring',
  });
  world.constraints.push(con);
  return con;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---- static scenery -----------------------------------------------------

export function addGround(world) {
  const ground = makeRect(WORLD_W / 2, FLOOR_Y + 30, WORLD_W + 80, 60, {
    static: true, color: '#4d5a3a', material: 'ground', fric: 0.9, rest: 0,
  });
  const left = makeRect(-20, WORLD_H / 2, 40, WORLD_H + 80, {
    static: true, color: '#3a4250', material: 'wall', fric: 0.4, rest: 0.2,
  });
  const right = makeRect(WORLD_W + 20, WORLD_H / 2, 40, WORLD_H + 80, {
    static: true, color: '#3a4250', material: 'wall', fric: 0.4, rest: 0.2,
  });
  const ceiling = makeRect(WORLD_W / 2, -30, WORLD_W + 80, 60, {
    static: true, color: '#3a4250', material: 'wall', fric: 0.4, rest: 0.2,
  });
  world.bodies.push(ground, left, right, ceiling);
  return ground;
}

export function clearDynamic(world) {
  for (const b of world.bodies) if (!b.static) b.dead = true;
  for (const c of world.constraints) c.dead = true;
  world.particles.length = 0;
  world.bodies = world.bodies.filter((b) => !b.dead);
  world.constraints = [];
  world.challengeState = {};
}

// ---- preset scenes ------------------------------------------------------

function buildTower(world) {
  const baseX = 880, baseY = FLOOR_Y;
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const count = rows - r;
    for (let i = 0; i < count; i++) {
      const x = baseX + (i - (count - 1) / 2) * 46;
      const y = baseY - 23 - r * 46;
      const box = spawnBox(world, x, y, 44);
      box.homeX = x; box.homeY = y;
    }
  }
  // A wrecking ball on a rope, ready to swing.
  const anchor = { x: 560, y: 90 };
  const ball = makeCircle(560, 330, 34, {
    color: '#3d4450', material: 'wrecking', rest: 0.2, fric: 0.5, kind: 'wrecking',
    mass: 26,
  });
  ball.born = world.time;
  world.bodies.push(ball);
  const ropeLen = Math.hypot(ball.x - anchor.x, ball.y - anchor.y);
  world.constraints.push(makeConstraint(null, ball, anchor.x, anchor.y, 0, 0, {
    rest: ropeLen, stiff: 1, kind: 'rope',
  }));
  world.challengeState.towerBlocks = world.bodies
    .filter((b) => b.material === 'crate')
    .map((b) => b.id);
  world.challengeState.towerTotal = world.challengeState.towerBlocks.length;
}

function buildGoalScene(world) {
  // A goal basket: two posts and a backboard on the right.
  const gx = 1120, gy = 470;
  const postL = makeRect(gx - 55, gy - 30, 12, 110, { static: true, color: '#d84c4c', material: 'goal', fric: 0.3 });
  const postR = makeRect(gx + 55, gy - 30, 12, 110, { static: true, color: '#d84c4c', material: 'goal', fric: 0.3 });
  const board = makeRect(gx + 72, gy - 70, 12, 120, { static: true, color: '#e8e8e8', material: 'goal', fric: 0.3 });
  const rim = makeRect(gx, gy + 26, 122, 10, { static: true, color: '#d84c4c', material: 'goal', fric: 0.2 });
  world.bodies.push(postL, postR, board, rim);
  world.challengeState.goalZone = { x: gx - 55, y: gy - 80, w: 110, h: 100 };
  // A seesaw and a ramp to play with.
  const pivot = makeRect(420, FLOOR_Y - 14, 26, 28, { static: true, color: '#6b7280', material: 'wall' });
  const plank = spawnPlank(world, 420, FLOOR_Y - 42, 0.12, 260);
  plank.breakable = false;
  world.bodies.push(pivot);
  spawnBall(world, 300, 200, 22);
  spawnBall(world, 210, 140, 18);
  spawnBox(world, 640, 500, 44);
  world.challengeState.goalTimer = 0;
}

function buildBridgeScene(world) {
  // A gap in the floor with two ledges; the player bridges it.
  const gapX0 = 480, gapX1 = 800;
  const leftLedge = makeRect((gapX0 - 40) / 2 + 20, FLOOR_Y + 30, gapX0, 60, {
    static: true, color: '#4d5a3a', material: 'ground', fric: 0.9, rest: 0,
  });
  const rightLedge = makeRect(gapX1 + (WORLD_W - gapX1) / 2, FLOOR_Y + 30, WORLD_W - gapX1, 60, {
    static: true, color: '#4d5a3a', material: 'ground', fric: 0.9, rest: 0,
  });
  // Remove the default full-width ground for this scene.
  world.bodies = world.bodies.filter((b) => b.material !== 'ground' || b.static === false);
  world.bodies.push(leftLedge, rightLedge);
  // A stone pier in the middle of the gap: a real bridge needs a bearing
  // under each plank end, and the pier splits the pit into two short spans.
  const pier = makeRect(640, FLOOR_Y + 30, 70, 60, {
    static: true, color: '#6b7280', material: 'wall', fric: 0.9, rest: 0,
  });
  world.bodies.push(pier);
  world.challengeState.gap = { x0: gapX0, x1: gapX1 };
  world.challengeState.bridgeTimer = 0;
  // A few planks lying ready on the left ledge, spaced so they do not overlap.
  spawnPlank(world, 140, FLOOR_Y - 10, 0.05, 130);
  spawnPlank(world, 280, FLOOR_Y - 10, -0.04, 130);
  spawnPlank(world, 415, FLOOR_Y - 10, 0.02, 130);
  spawnBall(world, 120, FLOOR_Y - 60, 22);
}

export function loadScene(world, name) {
  world.challenge = name;
  world.challengeState = {};
  // Keep only the walls/ceiling, rebuild ground per scene.
  world.bodies = world.bodies.filter((b) => b.material === 'wall');
  world.constraints = [];
  world.particles.length = 0;
  if (name === 'bridge') {
    buildBridgeScene(world);
  } else {
    addGround(world);
    if (name === 'tower') buildTower(world);
    else if (name === 'goal') buildGoalScene(world);
    else buildFreeScene(world);
  }
}

function buildFreeScene(world) {
  // A little plank house, a ramp, and a hanging wrecking ball: a sandbox
  // that is already mid-play the moment it opens.
  const hx = 950;
  spawnBox(world, hx - 60, FLOOR_Y - 22, 44);
  spawnBox(world, hx + 60, FLOOR_Y - 22, 44);
  spawnPlank(world, hx, FLOOR_Y - 60, 0, 190);
  spawnPlank(world, hx - 46, FLOOR_Y - 108, 0.6, 120);
  spawnPlank(world, hx + 46, FLOOR_Y - 108, -0.6, 120);
  spawnBall(world, hx, FLOOR_Y - 90, 18);
  const ramp = makeRect(300, FLOOR_Y - 60, 260, 18, {
    angle: -0.32, static: true, color: '#8a6f4d', material: 'wood', fric: 0.5,
  });
  world.bodies.push(ramp);
  spawnBall(world, 180, 300, 20);
  spawnBall(world, 240, 220, 16);
  spawnWheel(world, 430, FLOOR_Y - 30, 26);
  const anchor = { x: 620, y: 80 };
  const ball = makeCircle(700, 300, 30, {
    color: '#3d4450', material: 'wrecking', rest: 0.2, fric: 0.5, kind: 'wrecking', mass: 22,
  });
  ball.born = world.time;
  world.bodies.push(ball);
  world.constraints.push(makeConstraint(null, ball, anchor.x, anchor.y, 0, 0, {
    rest: Math.hypot(ball.x - anchor.x, ball.y - anchor.y), stiff: 1, kind: 'rope',
  }));
}

// ---- challenges ---------------------------------------------------------

export function updateChallenges(world, dt) {
  const cs = world.challengeState;
  if (world.challenge === 'tower' && cs.towerBlocks) {
    let moved = 0;
    for (const id of cs.towerBlocks) {
      const b = world.bodies.find((x) => x.id === id);
      if (!b) { moved++; continue; }
      const d = Math.hypot(b.x - b.homeX, b.y - b.homeY);
      if (d > 60 || Math.abs(b.angle) > 0.7) moved++;
    }
    cs.progress = moved / cs.towerTotal;
    if (cs.progress >= 0.7 && !cs.done) {
      cs.done = true;
      world.stars.tower = 3;
      awardPoints(world, 300, 'Tower toppled!');
    }
  } else if (world.challenge === 'goal' && cs.goalZone) {
    const z = cs.goalZone;
    const inside = world.bodies.some((b) =>
      b.shape === 'circle' && b.material === 'rubber' &&
      b.x > z.x && b.x < z.x + z.w && b.y > z.y && b.y < z.y + z.h &&
      Math.hypot(b.vx, b.vy) < 120);
    cs.goalTimer = inside ? (cs.goalTimer ?? 0) + dt : 0;
    cs.progress = Math.min(1, (cs.goalTimer ?? 0) / 1);
    if (cs.goalTimer >= 1 && !cs.done) {
      cs.done = true;
      world.stars.goal = 3;
      awardPoints(world, 300, 'Goal! Ball in the basket!');
    }
  } else if (world.challenge === 'bridge' && cs.gap) {
    const { x0, x1 } = cs.gap;
    const crossed = world.bodies.some((b) =>
      b.shape === 'circle' && (b.material === 'rubber' || b.material === 'wheel') &&
      b.x > x1 + 20 && b.y > FLOOR_Y - 80 && Math.hypot(b.vx, b.vy) < 200);
    cs.bridgeTimer = crossed ? (cs.bridgeTimer ?? 0) + dt : 0;
    cs.progress = Math.min(1, (cs.bridgeTimer ?? 0) / 1);
    if (cs.bridgeTimer >= 1 && !cs.done) {
      cs.done = true;
      world.stars.bridge = 3;
      awardPoints(world, 400, 'Bridge holds! Cart crossed the gap!');
    }
  }
}

function awardPoints(world, pts, message) {
  world.score += pts;
  world.toast = { text: message, until: world.time + 3 };
}

// ---- main step ----------------------------------------------------------

export function updateWorld(world, dt) {
  if (world.paused) return;
  const sub = 2;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) stepWorld(world, h);
  world.time += dt;
  updateChallenges(world, dt);
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
}
