// physics.js — a small original 2D rigid-body engine for Tumbleworks.
// Bodies are circles or rectangles. Gravity, impulse collisions with
// restitution and friction, distance constraints (pins, ropes, springs),
// and breakable planks. No dependencies, no network.

let nextId = 1;

export function makeCircle(x, y, r, opts = {}) {
  const mass = opts.mass ?? (r * r * 0.012);
  return {
    id: nextId++, shape: 'circle', kind: opts.kind ?? 'ball',
    x, y, vx: opts.vx ?? 0, vy: opts.vy ?? 0,
    angle: opts.angle ?? 0, angVel: opts.angVel ?? 0,
    r, w: r * 2, h: r * 2,
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia: mass * r * r * 0.5,
    invInertia: opts.static ? 0 : 2 / (mass * r * r),
    rest: opts.rest ?? 0.35, fric: opts.fric ?? 0.45,
    static: !!opts.static, color: opts.color ?? '#e8b64c',
    material: opts.material ?? 'rubber', health: opts.health ?? Infinity,
    breakable: !!opts.breakable, fuse: opts.fuse ?? null,
    homeX: x, homeY: y, dead: false, born: 0,
  };
}

export function makeRect(x, y, w, h, opts = {}) {
  const mass = opts.mass ?? (w * h * 0.004);
  return {
    id: nextId++, shape: 'rect', kind: opts.kind ?? 'box',
    x, y, vx: opts.vx ?? 0, vy: opts.vy ?? 0,
    angle: opts.angle ?? 0, angVel: opts.angVel ?? 0,
    r: Math.hypot(w, h) / 2, w, h,
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia: mass * (w * w + h * h) / 12,
    invInertia: opts.static ? 0 : 12 / (mass * (w * w + h * h)),
    rest: opts.rest ?? 0.15, fric: opts.fric ?? 0.6,
    static: !!opts.static, color: opts.color ?? '#c97b3d',
    material: opts.material ?? 'wood', health: opts.health ?? Infinity,
    breakable: !!opts.breakable, fuse: opts.fuse ?? null,
    homeX: x, homeY: y, dead: false, born: 0,
  };
}

// Corners of a rectangle body in world space.
export function rectCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  return [
    { x: b.x + (-hw * c - -hh * s), y: b.y + (-hw * s + -hh * c) },
    { x: b.x + (hw * c - -hh * s), y: b.y + (hw * s + -hh * c) },
    { x: b.x + (hw * c - hh * s), y: b.y + (hw * s + hh * c) },
    { x: b.x + (-hw * c - hh * s), y: b.y + (-hw * s + hh * c) },
  ];
}

function pointInRect(px, py, b) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

function projectRect(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const v = p.x * ax + p.y * ay;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

// Resolve one contact: normal impulse with restitution, tangent friction,
// and a positional push-out so shapes do not sink into each other.
// Returns the normal impulse magnitude (used for impact sounds / damage).
function resolveContact(a, b, nx, ny, px, py, pen) {
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const invMassSum = a.invMass + b.invMass
    + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (invMassSum === 0) return 0;

  const rvx = (b.vx + -b.angVel * rby) - (a.vx + -a.angVel * ray);
  const rvy = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
  const vn = rvx * nx + rvy * ny;
  const e = vn < -60 ? Math.max(a.rest, b.rest) : 0;
  let j = -(1 + e) * vn / invMassSum;
  if (j < 0) j = 0;
  const jx = j * nx, jy = j * ny;
  if (!a.static) {
    a.vx -= jx * a.invMass; a.vy -= jy * a.invMass;
    a.angVel -= a.invInertia * (rax * jy - ray * jx);
  }
  if (!b.static) {
    b.vx += jx * b.invMass; b.vy += jy * b.invMass;
    b.angVel += b.invInertia * (rbx * jy - rby * jx);
  }
  // Friction, clamped by the normal impulse.
  const tx = -ny, ty = nx;
  const rvx2 = (b.vx + -b.angVel * rby) - (a.vx + -a.angVel * ray);
  const rvy2 = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
  const vt = rvx2 * tx + rvy2 * ty;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / invMassSum;
  jt = Math.max(-mu * j, Math.min(mu * j, jt));
  if (!a.static) {
    a.vx -= jt * tx * a.invMass; a.vy -= jt * ty * a.invMass;
    a.angVel -= a.invInertia * (rax * jt * ty - ray * jt * tx);
  }
  if (!b.static) {
    b.vx += jt * tx * b.invMass; b.vy += jt * ty * b.invMass;
    b.angVel += b.invInertia * (rbx * jt * ty - rby * jt * tx);
  }
  // Positional correction (split impulse, Baumgarte style).
  const percent = 0.7, slop = 0.4;
  const corr = Math.max(pen - slop, 0) / (a.invMass + b.invMass) * percent;
  if (!a.static) { a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass; }
  if (!b.static) { b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass; }
  return j;
}

function collideCircleCircle(a, b, onHit) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return;
  const nx = dx / dist, ny = dy / dist;
  const j = resolveContact(a, b, nx, ny, a.x + nx * a.r, a.y + ny * a.r, min - dist);
  onHit(a, b, j);
}

function collideCircleRect(circle, rect, onHit) {
  // Work in the rectangle's local frame.
  const c = Math.cos(-rect.angle), s = Math.sin(-rect.angle);
  const dx = circle.x - rect.x, dy = circle.y - rect.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = rect.w / 2, hh = rect.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const inside = lx === cx && ly === cy;
  let ddx = lx - cx, ddy = ly - cy;
  let dist = Math.hypot(ddx, ddy);
  if (!inside && dist >= circle.r) return;
  let nx, ny, pen;
  if (inside) {
    // Push out along the smallest penetration axis.
    const px = hw - Math.abs(lx), py = hh - Math.abs(ly);
    if (px < py) { nx = lx >= 0 ? 1 : -1; ny = 0; pen = px + circle.r; }
    else { nx = 0; ny = ly >= 0 ? 1 : -1; pen = py + circle.r; }
  } else {
    nx = ddx / dist; ny = ddy / dist; pen = circle.r - dist;
  }
  // Rotate the normal back to world space.
  const c2 = Math.cos(rect.angle), s2 = Math.sin(rect.angle);
  const wnx = nx * c2 - ny * s2, wny = nx * s2 + ny * c2;
  const px = rect.x + (cx * c2 - cy * s2);
  const py = rect.y + (cx * s2 + cy * c2);
  const j = resolveContact(rect, circle, wnx, wny, px, py, pen);
  onHit(rect, circle, j);
}

function collideRectRect(a, b, onHit) {
  const ca = rectCorners(a), cb = rectCorners(b);
  const axes = [];
  for (const [c, s] of [[Math.cos(a.angle), Math.sin(a.angle)], [Math.cos(b.angle), Math.sin(b.angle)]]) {
    axes.push({ x: -s, y: c });
    axes.push({ x: c, y: s });
  }
  let minOverlap = Infinity, minAxis = null;
  for (const ax of axes) {
    const pa = projectRect(ca, ax.x, ax.y);
    const pb = projectRect(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < minOverlap) { minOverlap = overlap; minAxis = ax; }
  }
  // Normal points from A to B.
  let nx = minAxis.x, ny = minAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: vertices of one rectangle inside the other.
  const points = [];
  for (const p of ca) if (pointInRect(p.x, p.y, b)) points.push(p);
  for (const p of cb) if (pointInRect(p.x, p.y, a)) points.push(p);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep at most two contact points, the deepest ones.
  let jMax = 0;
  for (const p of points.slice(0, 2)) {
    const j = resolveContact(a, b, nx, ny, p.x, p.y, minOverlap);
    if (j > jMax) jMax = j;
  }
  onHit(a, b, jMax);
}

export function collidePair(a, b, onHit) {
  if (a.static && b.static) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.hypot(dx, dy) > a.r + b.r + 4) return;
  if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, onHit);
  else if (a.shape === 'circle' && b.shape === 'rect') collideCircleRect(a, b, onHit);
  else if (a.shape === 'rect' && b.shape === 'circle') collideCircleRect(b, a, onHit);
  else collideRectRect(a, b, onHit);
}

// A distance constraint between two anchor points (local offsets on each
// body, or null for a fixed world point). stiffness 1 = rigid pin,
// lower values behave like a spring; breakForce snaps it under load.
export function makeConstraint(a, b, ax, ay, bx, by, opts = {}) {
  const wa = anchorWorld(a, ax, ay);
  const wb = anchorWorld(b, bx, by);
  return {
    a, b, ax, ay, bx, by,
    rest: opts.rest ?? Math.hypot(wb.x - wa.x, wb.y - wa.y),
    stiff: opts.stiff ?? 1,
    damp: opts.damp ?? 0,
    breakForce: opts.breakForce ?? Infinity,
    dead: false, kind: opts.kind ?? 'pin',
  };
}

export function anchorWorld(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function solveConstraint(con, dt) {
  const a = con.a, b = con.b;
  const wa = anchorWorld(a, con.ax, con.ay);
  const wb = anchorWorld(b, con.bx, con.by);
  let dx = wb.x - wa.x, dy = wb.y - wa.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return 0;
  dx /= dist; dy /= dist;
  const diff = (dist - con.rest) / dist;
  const invA = a ? a.invMass : 0;
  const invB = b ? b.invMass : 0;
  const sum = invA + invB;
  if (sum === 0) return 0;
  // Positional correction, scaled by stiffness.
  const k = con.stiff * 0.5;
  if (a) { a.x += dx * diff * k * (invA / sum) * dist * 0.5 * 2; a.y += dy * diff * k * (invA / sum) * dist * 0.5 * 2; }
  if (b) { b.x -= dx * diff * k * (invB / sum) * dist * 0.5 * 2; b.y -= dy * diff * k * (invB / sum) * dist * 0.5 * 2; }
  // Damping along the axis, for springs.
  if (con.damp > 0) {
    const avx = a ? a.vx : 0, avy = a ? a.vy : 0;
    const bvx = b ? b.vx : 0, bvy = b ? b.vy : 0;
    const rel = (bvx - avx) * dx + (bvy - avy) * dy;
    const imp = -rel * con.damp / sum;
    if (a) { a.vx -= imp * dx * invA; a.vy -= imp * dy * invA; }
    if (b) { b.vx += imp * dx * invB; b.vy += imp * dy * invB; }
  }
  return Math.abs(diff) * dist;
}

export function stepWorld(world, dt) {
  const g = world.gravity; // {x, y} px/s^2, 0 when gravity is off
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    b.vy += g.y * dt;
    b.vx += g.x * dt;
    // Light air drag so things settle instead of sliding forever.
    b.vx *= 0.9995; b.vy *= 0.9995; b.angVel *= 0.9985;
  }
  // Constraints first, so ropes and pins hold before contacts push apart.
  for (let i = 0; i < 2; i++) {
    for (const con of world.constraints) {
      if (con.dead) continue;
      const strain = solveConstraint(con, dt);
      if (strain > con.breakForce) con.dead = true;
    }
  }
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.angVel * dt;
  }
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      collidePair(a, b, world.onHit);
    }
  }
  // Mouse grab spring: a soft constraint from the pointer to a body.
  if (world.grab) {
    const { body, mx, my, ox, oy } = world.grab;
    if (!body.dead) {
      const k = 0.12;
      body.vx += ((mx + ox) - body.x) * k;
      body.vy += ((my + oy) - body.y) * k;
      body.vx *= 0.82; body.vy *= 0.82;
      body.angVel *= 0.9;
    }
  }
  // Fuse countdowns for bombs.
  for (const b of bodies) {
    if (b.dead) continue;
    if (b.fuse !== null && b.fuse !== undefined) {
      b.fuse -= dt;
      if (b.fuse <= 0) world.explode(b);
    }
  }
  world.bodies = bodies.filter((b) => !b.dead);
  world.constraints = world.constraints.filter((c) => !c.dead);
}
