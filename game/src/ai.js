import { SEG_LEN } from './config.js';
import { clamp, mod } from './utils.js';
import { trackCurveAt, findSegment } from './track.js';
import { kartSegmentDelta, releaseDriftBoost } from './kart.js';

export class RivalDriverAI {
  constructor(kart, rng) {
    this.kart = kart;
    this.rng = rng;
    kart.aiLane = (rng() - 0.5) * 0.7;
    kart.aiTimer = 1.5 + rng() * 2.5;
    kart.skillPace = 0.955 + rng() * 0.07;
  }

  step(race, dt) {
    const kart = this.kart;
    return driveRivalWithAutopilot(kart, race, dt, this);
  }
}

export function planRacingLine(kart, track, lookSegments) {
  const aheadS = kart.s + lookSegments * SEG_LEN;
  const cNear = trackCurveAt(track, kart.s + SEG_LEN * 6);
  const cFar = trackCurveAt(track, aheadS);
  const curve = cNear * 0.6 + cFar * 0.4;
  const inside = curve > 0 ? 0.34 : -0.34;
  const target = clamp(kart.aiLane * 0.5 + inside + curve * 0.09, -0.82, 0.82);
  return { target, curve };
}

export function avoidTrackHazards(kart, track, baseTarget) {
  let target = baseTarget;
  const lookUnits = 2600 + kart.speed * 0.32;
  for (const seg of track.segments) {
    // cheap index window via index distance below in caller instead
    void seg;
  }
  return target;
}

function hazardAdjustedTarget(kart, race, target) {
  const L = race.track.length;
  for (const slick of race.slicks) {
    const d = mod(slick.s - kart.s, L);
    if (d > 0 && d < 2800) {
      const laneGap = kart.x - slick.x;
      if (Math.abs(laneGap) < 0.52) {
        target = slick.x + (laneGap >= 0 ? 0.68 : -0.68);
      }
    }
  }
  return clamp(target, -0.88, 0.88);
}

export function chooseItemForPosition(kart, race) {
  if (!kart.item || kart.spinTime > 0) return false;
  const type = kart.item;
  const L = race.track.length;
  if (type === 'turbo') {
    const curve = Math.abs(trackCurveAt(race.track, kart.s + 1400));
    return curve < 3.4 || kart.rank >= 4;
  }
  if (type === 'orb') {
    for (const other of race.karts) {
      if (other === kart) continue;
      const ahead = mod(other.s - kart.s, L);
      if (ahead > 400 && ahead < 17000 && Math.abs(other.x - kart.x) < 0.8) return true;
    }
    return false;
  }
  if (type === 'slick') {
    for (const other of race.karts) {
      if (other === kart) continue;
      const behind = mod(kart.s - other.s, L);
      if (behind > 500 && behind < 6000) return true;
    }
    return false;
  }
  if (type === 'shield') {
    return !kart.shield && (kart.rank >= 2 || race.time - race.startedAt > 8);
  }
  return false;
}

export function driveRivalWithAutopilot(kart, race, dt, memory) {
  const track = race.track;
  const mem = memory || kart;
  const lookSegs = 9 + Math.floor(kart.speed / 1100);
  const plan = planRacingLine(kart, track, lookSegs);
  const target = hazardAdjustedTarget(kart, race, plan.target);
  const curveHere = trackCurveAt(track, kart.s + 1200);
  const speedRatio = kart.speed / kart.stats.maxSpeed;

  // Rivals drift on sustained bends to build mini-turbos.
  let wantDrift = false;
  let steer;
  if (kart.drifting) {
    const stillBendy = Math.abs(curveHere) > 0.85 && speedRatio > 0.55;
    const fullCharge = kart.driftTime > 1.7;
    if (!stillBendy || fullCharge || kart.spinTime > 0) {
      wantDrift = false;
    } else {
      wantDrift = true;
    }
    steer = clamp((target - kart.x) * 2.2 + kart.driftDir * 0.55, -1, 1);
    if (!wantDrift && kart.drifting) releaseDriftBoost(kart);
  } else {
    wantDrift = Math.abs(curveHere) > 2.1 && speedRatio > 0.8 && Math.sign(curveHere) !== 0;
    steer = clamp((target - kart.x) * 2.5 + curveHere * 0.085, -1, 1);
    if (wantDrift) steer = Math.sign(curveHere) * 0.9;
  }

  // Collect nearby item boxes when the item slot is empty.
  const segNow = findSegment(track, kart.s);
  const segNext = track.segments[mod(segNow.index + 2, track.count)];
  if (!kart.item && segNext && segNext.boxes.some((b) => b.cooldown <= 0)) {
    const open = segNext.boxes.find((b) => b.cooldown <= 0);
    if (open) steer = clamp(steer + (open.x - kart.x) * 1.8, -1, 1);
  }

  // Rubber-band gently so the pack stays exciting without feeling scripted.
  const player = race.player;
  const gapToPlayer = kartSegmentDelta(player.s + (player.lap - 1) * track.length, kart.s + (kart.lap - 1) * track.length, track.length);
  const skill = mem.skillPace || kart.skillPace || 1;
  let pace = skill;
  if (kart.rank > player.rank) pace = skill + clamp((kart.rank - player.rank) * 0.012, 0, 0.045);
  else pace = skill - clamp((player.rank - kart.rank) * 0.004, 0, 0.012);
  void gapToPlayer;

  mem.aiTimer = (mem.aiTimer ?? 1.5) - dt;
  let useItem = false;
  if (mem.aiTimer <= 0) {
    useItem = chooseItemForPosition(kart, race);
    mem.aiTimer = 1.4 + (mem.rng ? mem.rng() : Math.random()) * 2.2;
  }

  return { steer, throttle: 1, brake: 0, drift: wantDrift, useItem, pace };
}

export function autopilotForPlayer(player, race, dt) {
  const mem = (player._autopilot ||= { aiTimer: 1.0, skillPace: 1.05, aiLane: 0.12, driftHold: 0 });
  return driveRivalWithAutopilot(player, race, dt, mem);
}
