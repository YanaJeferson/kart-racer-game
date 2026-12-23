import { SEG_LEN } from './config.js';
import { mod, clamp } from './utils.js';

export function initParticles(race) {
  race.worldBursts = race.worldBursts || [];
  race.confetti = race.confetti || [];
  return race;
}

export function spawnHitBurst(race, s, x, kind = 'orb') {
  if (!race.worldBursts) race.worldBursts = [];
  race.worldBursts.push({ s, x, kind, life: 0.75, maxLife: 0.75, seed: race.rng() * 1000 });
}

export function spawnDriftSparks(race, kart) {
  race.worldBursts.push({ s: kart.s, x: kart.x, kind: 'spark', life: 0.3, maxLife: 0.3, seed: race.rng() * 1000 });
}

export function spawnBoostFlames(race, kart) {
  race.worldBursts.push({ s: kart.s, x: kart.x, kind: 'boost', life: 0.4, maxLife: 0.4, seed: race.rng() * 1000 });
}

export function spawnFinishConfetti(race, count = 140) {
  if (!race.confetti) race.confetti = [];
  const colors = ['#ff4fa3', '#ffd83d', '#2ee6a8', '#58c7ff', '#ff7a1a', '#b44cff'];
  for (let i = 0; i < count; i++) {
    race.confetti.push({
      x: race.rng(),
      y: race.rng() * 1.05 - 0.12,
      vx: (race.rng() - 0.5) * 0.05,
      vy: 0.18 + race.rng() * 0.22,
      size: 6 + race.rng() * 8,
      color: colors[i % colors.length],
      rot: race.rng() * Math.PI,
      vr: (race.rng() - 0.5) * 8,
    });
  }
}

export function spawnRaceEffectsFromEvents(race) {
  for (const ev of race.events) {
    if (ev.type === 'hit') {
      spawnHitBurst(race, ev.s, ev.x, ev.kind);
      if (ev.kart.isPlayer) race.screenShake = 1;
    } else if (ev.type === 'shield-pop') {
      spawnHitBurst(race, ev.s, ev.x, 'shield');
    } else if (ev.type === 'orb-burst') {
      spawnHitBurst(race, ev.s, ev.x, 'orb');
    } else if (ev.type === 'finish' && ev.kart.isPlayer) {
      spawnFinishConfetti(race, 170);
    }
  }
}

export function updateParticles(race, dt) {
  if (race.skidMarks) {
    for (let i = race.skidMarks.length - 1; i >= 0; i--) {
      race.skidMarks[i].life -= dt;
      if (race.skidMarks[i].life <= 0) race.skidMarks.splice(i, 1);
    }
  }
  for (let i = (race.worldBursts?.length ? race.worldBursts.length - 1 : -1); i >= 0; i--) {
    race.worldBursts[i].life -= dt;
    if (race.worldBursts[i].life <= 0) race.worldBursts.splice(i, 1);
  }
  for (const c of race.confetti || []) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
}

export function drawParticles(ctx, race, width, height) {
  for (const b of race.worldBursts || []) {
    const idx = mod(Math.floor(b.s / SEG_LEN), race.track.count);
    const seg = race.track.segments[idx];
    if (!seg || !seg.visible) continue;
    const p = seg.p1.screen;
    const cx = p.x + b.x * p.w;
    const cy = p.y - p.scale * 300 * (height / 2);
    const prog = 1 - b.life / b.maxLife;
    const r = p.scale * (190 + prog * 560) * (height / 2);
    ctx.save();
    ctx.globalAlpha = clamp((1 - prog) * 0.85, 0, 1);
    if (b.kind === 'orb') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + b.seed;
        ctx.fillStyle = i % 2 === 0 ? '#e6a6ff' : '#ffd83d';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(2, r * 0.18), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#f5d0ff';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.stroke();
    } else if (b.kind === 'shield') {
      ctx.strokeStyle = '#9ef4ff';
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    } else if (b.kind === 'spark' || b.kind === 'boost') {
      ctx.fillStyle = b.kind === 'boost' ? '#ffb52e' : '#58c7ff';
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, r * 0.3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  for (const c of race.confetti || []) {
    if (c.y > 1.1) continue;
    ctx.save();
    ctx.translate(c.x * width, c.y * height);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size * 0.3, c.size, c.size * 0.6);
    ctx.restore();
  }
}
