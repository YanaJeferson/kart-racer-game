import { KART_STATS, DRIFT_CONFIG, BOOST_CONFIG, SEG_LEN, SLIPSTREAM_CONFIG } from './config.js';
import { clamp, mod, lerp } from './utils.js';
import { findSegment, trackCurveAt, isOnShortcutLane } from './track.js';

export function createKart(def, index, isPlayer = false) {
  return {
    id: index,
    name: def.name,
    color: def.color,
    light: def.light,
    dark: def.dark,
    helmet: def.helmet,
    accent: def.accent,
    isPlayer,
    s: 0,
    x: 0,
    prevS: 0,
    speed: 0,
    steerVisual: 0,
    leanVisual: 0,
    driftDir: 0,
    driftTime: 0,
    drifting: false,
    boostTime: 0,
    boostKind: '',
    item: null,
    rouletteTime: 0,
    shield: false,
    shieldTime: 0,
    spinTime: 0,
    spinDuration: 0.85,
    spinAngle: 0,
    invulnTime: 0,
    offroad: false,
    onShortcut: false,
    onBoostPad: false,
    hitFlash: 0,
    lap: 1,
    nextCp: 1,
    lastSegIndex: 0,
    finished: false,
    finishTime: 0,
    rank: index + 1,
    aiTimer: 0,
    aiLane: 0,
    aiSkill: 1,
    aiDriftHold: 0,
    wheelSpin: 0,
    bumpPhase: index * 1.37,
    stats: { ...KART_STATS },
  };
}

export function applyDrift(kart, input, dt) {
  const speedRatio = kart.speed / kart.stats.maxSpeed;
  const holdingDrift = Boolean(input.drift) && speedRatio >= DRIFT_CONFIG.minSpeedRatio && kart.spinTime <= 0;
  if (holdingDrift && kart.drifting && Math.abs(input.steer) > 0.2 && input.steer !== kart.driftDir) {
    // Allow switching drift direction mid-slide only if charge is still low.
    if (kart.driftTime < 0.35) kart.driftDir = Math.sign(input.steer);
  }
  if (holdingDrift && (!kart.drifting) && Math.abs(input.steer) > 0.25) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftTime = 0;
  }
  if (kart.drifting) {
    if (!holdingDrift) {
      releaseDriftBoost(kart);
    } else {
      const steerBonus = input.steer * kart.driftDir > 0.2 ? 1.35 : 0.75;
      kart.driftTime += dt * DRIFT_CONFIG.chargeRate * steerBonus;
    }
  }
  const tier = driftTierOf(kart);
  kart.driftTier = tier;
  return kart.drifting;
}

export function driftTierOf(kart) {
  let tier = 0;
  for (let i = 0; i < DRIFT_CONFIG.tierTimes.length; i++) {
    if (kart.driftTime >= DRIFT_CONFIG.tierTimes[i]) tier = i + 1;
  }
  return tier;
}

export function releaseDriftBoost(kart) {
  const tier = driftTierOf(kart);
  if (kart.drifting && tier > 0) {
    kart.boostTime = Math.max(kart.boostTime, DRIFT_CONFIG.boostTimes[tier - 1]);
    kart.boostKind = `drift${tier}`;
  }
  kart.drifting = false;
  kart.driftTime = 0;
  kart.driftDir = 0;
  kart.driftTier = 0;
}

export function spinOutKart(kart, duration = 0.85) {
  kart.spinDuration = duration;
  kart.spinTime = duration;
  kart.spinAngle = 0;
  kart.speed *= 0.45;
  kart.drifting = false;
  kart.driftTime = 0;
  kart.hitFlash = 1;
}

export function hitKartWithItem(kart, sourceKind, race) {
  if (kart.invulnTime > 0 || kart.spinTime > 0) return 'ignored';
  if (kart.shield) {
    kart.shield = false;
    kart.shieldTime = 0;
    kart.invulnTime = 1.3;
    race.events.push({ type: 'shield-pop', s: kart.s, x: kart.x, kart });
    return 'blocked';
  }
  spinOutKart(kart, sourceKind === 'slick' ? 0.78 : 0.92);
  kart.invulnTime = kart.spinDuration + 1.35;
  race.events.push({ type: 'hit', kind: sourceKind, s: kart.s, x: kart.x, kart });
  return 'hit';
}

export function respawnKart(kart, track) {
  const seg = findSegment(track, kart.s);
  kart.x = clamp(kart.x, -0.9, 0.9);
  if (Math.abs(seg.curve) > 2) kart.x = 0;
  kart.speed = kart.stats.maxSpeed * 0.35;
  kart.spinTime = 0;
}

export function stepKart(kart, input, race, dt) {
  const track = race.track;
  kart.prevS = kart.s;
  const seg = findSegment(track, kart.s);

  kart.invulnTime = Math.max(0, kart.invulnTime - dt);
  kart.hitFlash = Math.max(0, kart.hitFlash - dt * 3);
  if (kart.rouletteTime > 0) kart.rouletteTime = Math.max(0, kart.rouletteTime - dt);
  if (kart.shieldTime > 0) {
    kart.shieldTime = Math.max(0, kart.shieldTime - dt);
    if (kart.shieldTime === 0) kart.shield = false;
  }

  if (kart.spinTime > 0) {
    kart.spinTime = Math.max(0, kart.spinTime - dt);
    kart.spinAngle = (1 - kart.spinTime / kart.spinDuration) * Math.PI * 2;
    kart.speed = Math.max(kart.speed - 6800 * dt, kart.stats.maxSpeed * 0.28);
  } else {
    applyDrift(kart, input, dt);
    const speedRatio = kart.speed / kart.stats.maxSpeed;
    const driftLateral = kart.drifting ? kart.driftDir * 0.62 * clamp(kart.driftTime * 2, 0.3, 1) : 0;
    const lateralVel = input.steer * kart.stats.handling * clamp(speedRatio * 1.25, 0, 1.15) + driftLateral;
    const curve = trackCurveAt(track, kart.s);
    kart.x += lateralVel * dt;
    kart.x -= curve * speedRatio * 0.215 * dt;
    kart.steerVisual = lerp(kart.steerVisual, input.steer * 0.5 + (kart.drifting ? kart.driftDir * 0.55 : 0), Math.min(1, dt * 10));
  }

  const onShortcut = isOnShortcutLane(track, kart.s, kart.x);
  kart.onShortcut = onShortcut;
  const offroadNow = Math.abs(kart.x) > 1.02 && !onShortcut && kart.boostTime <= 0 && kart.spinTime <= 0;
  kart.offroad = offroadNow;

  if (kart.boostTime > 0) kart.boostTime = Math.max(0, kart.boostTime - dt);

  const paceScale = typeof input.pace === 'number' ? input.pace : 1;
  const maxBoostSpeed = kart.stats.maxSpeed * BOOST_CONFIG.speedMultiplier * paceScale;
  let targetMax = (kart.boostTime > 0 ? maxBoostSpeed : kart.stats.maxSpeed) * paceScale;
  if (offroadNow) targetMax = kart.stats.maxSpeed * kart.stats.offroadFactor;

  if (kart.spinTime <= 0) {
    const throttle = input.brake > 0 ? 0 : 1;
    if (input.brake > 0) {
      kart.speed -= kart.stats.brake * dt;
    } else if (kart.speed < targetMax) {
      const accel = kart.stats.accel * (kart.boostTime > 0 ? BOOST_CONFIG.accelMultiplier : 1) * (input.throttle > 0 ? 1.12 : 1);
      kart.speed = Math.min(targetMax, kart.speed + accel * dt * throttle);
    } else {
      kart.speed = Math.max(targetMax, kart.speed - 4200 * dt);
    }
  }

  // Boost pads on the road surface (and on the shortcut strip).
  let padHit = false;
  for (const pad of seg.pads) {
    if (Math.abs(kart.x - pad.x) < pad.w * 0.65 + 0.12) {
      padHit = true;
      break;
    }
  }
  kart.onBoostPad = padHit;
  if (padHit && kart.spinTime <= 0) {
    if (kart.boostTime < 0.65) {
      race.events.push({ type: 'pad', s: kart.s, x: kart.x, kart });
    }
    kart.boostTime = Math.max(kart.boostTime, BOOST_CONFIG.padDuration);
    kart.boostKind = 'pad';
  }

  // Guardrail limits: keep inside track corridor; shortcut strip reaches out to -1.88.
  const minX = seg.gapSide < 0 ? -1.86 : -KART_STATS.wallLimit;
  const maxX = seg.gapSide > 0 ? 1.86 : KART_STATS.wallLimit;
  if (kart.x < minX) {
    kart.x = minX;
    kart.speed *= Math.pow(0.7, dt * 10);
    kart.hitWall = true;
  } else if (kart.x > maxX) {
    kart.x = maxX;
    kart.speed *= Math.pow(0.7, dt * 10);
    kart.hitWall = true;
  } else {
    kart.hitWall = false;
  }

  kart.s = mod(kart.s + kart.speed * dt, track.length);
  kart.lastSegIndex = seg.index;
  kart.wheelSpin += kart.speed * dt * 0.02;
  kart.bumpPhase += dt * (6 + kart.speed / 900);
}

export function updateSlipstreamDraft(kart, race, dt) {
  const L = race.track.length;
  let drafting = false;
  if (kart.spinTime <= 0 && kart.speed > kart.stats.maxSpeed * 0.7) {
    for (const other of race.karts) {
      if (other === kart) continue;
      const ahead = mod(other.s - kart.s, L);
      if (ahead > SLIPSTREAM_CONFIG.minGap && ahead < SLIPSTREAM_CONFIG.maxGap && Math.abs(other.x - kart.x) < SLIPSTREAM_CONFIG.laneTolerance) {
        drafting = true;
        break;
      }
    }
  }
  kart.inSlipstream = drafting;
  if (drafting) {
    kart.slipstreamCharge = (kart.slipstreamCharge || 0) + dt;
    if (kart.slipstreamCharge >= SLIPSTREAM_CONFIG.chargeTime) {
      kart.slipstreamCharge = 0;
      kart.boostTime = Math.max(kart.boostTime, SLIPSTREAM_CONFIG.boostDuration);
      kart.boostKind = 'slipstream';
      race.events.push({ type: 'slipstream-boost', s: kart.s, x: kart.x, kart });
    }
  } else {
    kart.slipstreamCharge = Math.max(0, (kart.slipstreamCharge || 0) - dt * 1.5);
  }
}

export function lateralWorldX(kart) {
  return kart.x * 2000;
}

export function kartSegmentDelta(a, b, trackLength) {
  let d = mod(b - a, trackLength);
  if (d > trackLength / 2) d -= trackLength;
  return d;
}

export function placeKartBehind(kart, track, segmentsBack, laneX = 0) {
  kart.s = mod(kart.s - segmentsBack * SEG_LEN, track.length);
  kart.x = laneX;
}
