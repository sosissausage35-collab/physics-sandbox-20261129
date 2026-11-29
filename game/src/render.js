// render.js — everything drawn on the canvas: the sky and yard, each body
// by its material (wood grain, crate boards, rubber shine, wheel spokes),
// ropes and springs, particles, and the in-canvas HUD (score, challenge
// progress, toasts). The DOM toolbar lives in index.html, not here.

import { WORLD_W, WORLD_H, FLOOR_Y } from './world.js';
import { rectCorners, anchorWorld } from './physics.js';
import { challengeById } from './levels.js';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#8ec8e8');
  sky.addColorStop(0.55, '#cfe8d8');
  sky.addColorStop(1, '#e8d8a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun and soft clouds.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(1080, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [x, y, s] of [[180, 110, 1], [520, 70, 0.7], [860, 150, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40 * s, y + 8, 46 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9dbb8a';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.quadraticCurveTo(220, 520, 480, FLOOR_Y);
  ctx.quadraticCurveTo(760, 560, 1020, FLOOR_Y);
  ctx.quadraticCurveTo(1180, 600, 1280, FLOOR_Y);
  ctx.lineTo(1280, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.closePath(); ctx.fill();
  // Yard grid, faint, so placements read precisely.
  ctx.strokeStyle = 'rgba(60,70,50,0.10)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD_W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FLOOR_Y); ctx.stroke();
  }
  for (let y = 0; y <= FLOOR_Y; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke();
  }
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  if (b.shape === 'circle') {
    if (b.material === 'wheel' || b.material === 'wrecking') {
      // Tyre with spokes, or a chained wrecking ball.
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b2f36';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * b.r * 0.45, Math.sin(a) * b.r * 0.45);
        ctx.lineTo(Math.cos(a) * b.r * 0.92, Math.sin(a) * b.r * 0.92);
        ctx.stroke();
      }
      if (b.material === 'wrecking') {
        ctx.fillStyle = '#c8ccd4';
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (b.material === 'bomb') {
      ctx.fillStyle = '#2b2f36';
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5b2e';
      const flick = 3 + Math.sin(performance.now() / 60) * 1.5;
      ctx.beginPath(); ctx.arc(0, -b.r - 2, flick, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a8f98';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -b.r); ctx.lineTo(4, -b.r - 6); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(b.r * 0.9)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    } else {
      // Rubber ball: radial shine and a highlight.
      const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, b.color);
      g.addColorStop(1, shade(b.color, -40));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    const hw = b.w / 2, hh = b.h / 2;
    if (b.material === 'wood') {
      ctx.fillStyle = b.color;
      roundRectPath(ctx, -hw, -hh, b.w, b.h, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,50,10,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-hw + 4, 0); ctx.lineTo(hw - 4, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-hw + 4, -hh / 2); ctx.lineTo(hw - 4, -hh / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-hw + 4, hh / 2); ctx.lineTo(hw - 4, hh / 2); ctx.stroke();
      // Nail dots at the ends.
      ctx.fillStyle = 'rgba(60,35,5,0.7)';
      ctx.beginPath(); ctx.arc(-hw + 8, 0, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hw - 8, 0, 2, 0, Math.PI * 2); ctx.fill();
      if (b.breakable && b.health < 420) {
        // Crack lines show a plank is about to give way.
        ctx.strokeStyle = 'rgba(40,20,0,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(6, 0); ctx.lineTo(-2, hh); ctx.stroke();
      }
    } else if (b.material === 'crate') {
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(60,30,5,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-hw + 2, -hh + 2, b.w - 4, b.h - 4);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-hw, -hh); ctx.lineTo(hw, hh); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hw, -hh); ctx.lineTo(-hw, hh); ctx.stroke();
    } else if (b.material === 'goal') {
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
    } else {
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, b.w, b.h);
    }
  }
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawConstraint(ctx, con) {
  const wa = anchorWorld(con.a, con.ax, con.ay);
  const wb = anchorWorld(con.b, con.bx, con.by);
  if (con.kind === 'spring') {
    // Zigzag coil between the anchors.
    const dx = wb.x - wa.x, dy = wb.y - wa.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    ctx.strokeStyle = '#c22e2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wa.x, wa.y);
    const coils = 7;
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? -9 : 9);
      ctx.lineTo(wa.x + dx * t + px * off, wa.y + dy * t + py * off);
    }
    ctx.lineTo(wb.x, wb.y);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#8a6f4d';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(wa.x, wa.y); ctx.lineTo(wb.x, wb.y); ctx.stroke();
    // Rope beads along the line.
    ctx.fillStyle = '#d8c49a';
    const segs = Math.max(2, Math.round(Math.hypot(wb.x - wa.x, wb.y - wa.y) / 22));
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      ctx.beginPath();
      ctx.arc(wa.x + (wb.x - wa.x) * t, wa.y + (wb.y - wa.y) * t, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.max);
    ctx.globalAlpha = alpha;
    if (p.kind === 'smoke') {
      ctx.fillStyle = '#8a8f98';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'debris') {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawGoalZone(ctx, world) {
  const z = world.challengeState.goalZone;
  if (!z) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(216,76,76,0.9)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 3;
  ctx.strokeRect(z.x, z.y, z.w, z.h);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(216,76,76,0.9)';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', z.x + z.w / 2, z.y - 8);
  ctx.restore();
}

function drawHud(ctx, world) {
  const ch = challengeById(world.challenge);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  // Score chip.
  ctx.fillStyle = 'rgba(20,28,36,0.72)';
  roundRectPath(ctx, 16, 14, 220, 64, 10); ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`Score ${world.score}`, 30, 24);
  ctx.fillStyle = '#e8f0f2';
  ctx.font = '14px sans-serif';
  ctx.fillText(`${ch.name}  •  ${world.bodies.filter((b) => !b.static).length} parts`, 30, 52);
  // Challenge progress bar.
  const prog = world.challengeState.progress ?? 0;
  if (world.challenge !== 'free') {
    ctx.fillStyle = 'rgba(20,28,36,0.72)';
    roundRectPath(ctx, 16, 88, 220, 54, 10); ctx.fill();
    ctx.fillStyle = '#e8f0f2';
    ctx.font = 'bold 13px sans-serif';
    const label = world.challengeState.done
      ? 'Challenge complete!'
      : `${ch.name} — ${Math.round(prog * 100)}%`;
    ctx.fillText(label, 30, 98);
    ctx.fillStyle = '#33414f';
    roundRectPath(ctx, 30, 120, 192, 10, 5); ctx.fill();
    ctx.fillStyle = world.challengeState.done ? '#7ddc7a' : '#ffd27a';
    if (prog > 0) { roundRectPath(ctx, 30, 120, 192 * Math.min(1, prog), 10, 5); ctx.fill(); }
  }
  // Toast message.
  if (world.toast && world.time < world.toast.until) {
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,28,36,0.75)';
    const w = ctx.measureText(world.toast.text).width + 36;
    roundRectPath(ctx, WORLD_W / 2 - w / 2, 90, w, 44, 12); ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(world.toast.text, WORLD_W / 2, 100);
  }
  ctx.restore();
}

export function render(ctx, world, view) {
  ctx.save();
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx);
  drawGoalZone(ctx, world);
  for (const con of world.constraints) {
    if (!con.dead) drawConstraint(ctx, con);
  }
  // Static bodies first, then dynamic ones on top.
  for (const b of world.bodies) if (b.static) drawBody(ctx, b);
  for (const b of world.bodies) if (!b.static && !b.dead) drawBody(ctx, b);
  drawParticles(ctx, world.particles);
  // Ghost preview of the part about to be placed.
  if (view.ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (view.ghost.shape === 'circle') {
      ctx.beginPath(); ctx.arc(view.ghost.x, view.ghost.y, view.ghost.r, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(view.ghost.x, view.ghost.y);
      ctx.rotate(view.ghost.angle);
      ctx.strokeRect(-view.ghost.w / 2, -view.ghost.h / 2, view.ghost.w, view.ghost.h);
      ctx.restore();
    }
    ctx.restore();
  }
  // Rope drag preview line.
  if (view.ropeDrag) {
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(view.ropeDrag.x1, view.ropeDrag.y1);
    ctx.lineTo(view.ropeDrag.x2, view.ropeDrag.y2);
    ctx.stroke();
    ctx.restore();
  }
  drawHud(ctx, world);
  ctx.restore();
}
