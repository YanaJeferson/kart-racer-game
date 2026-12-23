import { ITEM_TYPES, ITEM_ORDER, ITEM_DEFS, SEG_LEN } from './config.js';
import { clamp, mod, lerp } from './utils.js';
import { findSegment } from './track.js';
import { kartSegmentDelta, hitKartWithItem } from './kart.js';

const BOX_COOLDOWN = 4.5;
const BOX_HALF_WIDTH = 0.34;

export function rollItemForPosition(position, rng = Math.random) {
  const r = rng();
  if (position <= 1) {
    // Leader gets defence and traps; comebacks come from behind.
    if (r < 0.14) return ITEM_TYPES.TURBO;
    if (r < 0.38) return ITEM_TYPES.ORB;
    if (r < 0.86) return ITEM_TYPES.SLICK;
    return ITEM_TYPES.SHIELD;
  }
  if (position <= 3) {
    if (r < 0.26) return ITEM_TYPES.TURBO;
    if (r < 0.62) return ITEM_TYPES.ORB;
    if (r < 0.84) return ITEM_TYPES.SLICK;
    return ITEM_TYPES.SHIELD;
  }
  if (position <= 5) {
    if (r < 0.34) return ITEM_TYPES.TURBO;
    if (r < 0.74) return ITEM_TYPES.ORB;
    if (r < 0.86) return ITEM_TYPES.SLICK;
    return ITEM_TYPES.SHIELD;
  }
  // Back of the pack: Blaze Pod and Seeker Bloom make comebacks happen.
  if (r < 0.52) return ITEM_TYPES.TURBO;
  if (r < 0.9) return ITEM_TYPES.ORB;
  return ITEM_TYPES.SHIELD;
}

export function updateItemBoxes(race, dt) {
  const track = race.track;
  for (const seg of track.segments) {
    for (const box of seg.boxes) {
      if (box.cooldown > 0) box.cooldown = Math.max(0, box.cooldown - dt);
    }
  }
  // Inspect only segments near each kart so item pickups stay cheap per frame.
  for (const kart of race.karts) {
    if (kart.spinTime > 0 || kart.item || kart.rouletteTime > 0) continue;
    const baseIdx = mod(Math.floor(kart.s / SEG_LEN), track.count);
    for (let off = -1; off <= 1; off++) {
      const seg = track.segments[mod(baseIdx + off, track.count)];
      if (!seg || seg.boxes.length === 0) continue;
      const segCenter = seg.index * SEG_LEN + SEG_LEN * 0.5;
      const ds = kartSegmentDelta(kart.s, segCenter, track.length);
      if (Math.abs(ds) > kart.speed * dt + 230) continue;
      for (const box of seg.boxes) {
        if (box.cooldown <= 0 && Math.abs(kart.x - box.x) < BOX_HALF_WIDTH) {
          box.cooldown = BOX_COOLDOWN;
          if (kart.isPlayer) kart.rouletteTime = 0.72;
          else kart.item = rollItemForPosition(kart.rank, race.rng);
          race.events.push({ type: 'box', s: kart.s, x: box.x, kart });
          break;
        }
      }
    }
  }
  for (const kart of race.karts) {
    if (kart.rouletteTime === 0 && kart._hadRoulette && !kart.item) {
      kart._hadRoulette = false;
      kart.item = rollItemForPosition(kart.rank, race.rng);
      race.events.push({ type: 'item-ready', item: kart.item, kart });
    }
    if (kart.rouletteTime > 0) kart._hadRoulette = true;
  }
}

export function useHeldItem(kart, race) {
  if (!kart.item || kart.spinTime > 0) return false;
  const type = kart.item;
  kart.item = null;
  if (type === ITEM_TYPES.TURBO) {
    kart.boostTime = Math.max(kart.boostTime, 2.1);
    kart.boostKind = 'turbo';
    race.events.push({ type: 'turbo', kart, s: kart.s, x: kart.x });
  } else if (type === ITEM_TYPES.ORB) {
    const target = findOrbTarget(kart, race);
    race.orbs.push({ owner: kart.id, s: kart.s, prevS: kart.s, x: kart.x, speed: 16800, life: 6.5, targetId: target ? target.id : -1, age: 0 });
    race.events.push({ type: 'orb-fire', kart, s: kart.s, x: kart.x });
  } else if (type === ITEM_TYPES.SLICK) {
    dropSlickTrap(kart, race);
  } else if (type === ITEM_TYPES.SHIELD) {
    kart.shield = true;
    kart.shieldTime = 9;
    race.events.push({ type: 'shield-up', kart, s: kart.s, x: kart.x });
  }
  return true;
}

export function findOrbTarget(kart, race) {
  const L = race.track.length;
  let best = null;
  let bestD = Infinity;
  for (const other of race.karts) {
    if (other === kart || other.spinTime > 0) continue;
    const ahead = mod(other.s - kart.s, L);
    if (ahead < L * 0.5 && ahead > 200 && ahead < bestD) {
      bestD = ahead;
      best = other;
    }
  }
  return best;
}

export function updateProjectiles(race, dt) {
  const L = race.track.length;
  for (let i = race.orbs.length - 1; i >= 0; i--) {
    const orb = race.orbs[i];
    orb.prevS = orb.s;
    orb.life -= dt;
    orb.age += dt;
    const owner = race.karts[orb.owner];
    let target = race.karts[orb.targetId];
    if (!target || target === owner || target.spinTime > 0 || orb.age > 0.6) {
      target = findNearestAheadOfOrb(orb, owner, race);
      orb.targetId = target ? target.id : -1;
    }
    if (target) {
      orb.x = lerp(orb.x, target.x, Math.min(1, dt * 3.6));
      orb.x = clamp(orb.x, -1.75, 1.75);
    }
    orb.s = mod(orb.s + orb.speed * dt, L);
    let hit = false;
    for (const kart of race.karts) {
      if (kart === owner && orb.age < 0.35) continue;
      const rel = kartSegmentDelta(orb.prevS, kart.s, L);
      const travelled = orb.speed * dt;
      if (rel >= -300 && rel <= travelled + 300 && Math.abs(kart.x - orb.x) < 0.34) {
        hitKartWithItem(kart, 'orb', race);
        race.events.push({ type: 'orb-burst', s: kart.s, x: orb.x, kart });
        hit = true;
        break;
      }
    }
    if (hit || orb.life <= 0) {
      race.events.push({ type: 'orb-pop', s: orb.s, x: orb.x });
      race.orbs.splice(i, 1);
    }
  }
  // Seeker blooms leave a faint trail of petals for readability.
  for (const orb of race.orbs) {
    if (race.rng() < 0.6) race.petals.push({ s: orb.s, x: orb.x, life: 0.45 });
  }
  for (let i = race.petals.length - 1; i >= 0; i--) {
    race.petals[i].life -= dt;
    if (race.petals[i].life <= 0) race.petals.splice(i, 1);
  }

  for (let i = race.slicks.length - 1; i >= 0; i--) {
    const slick = race.slicks[i];
    slick.age += dt;
    let consumed = false;
    for (const kart of race.karts) {
      if (kart === slick.ownerKart && slick.age < 1.1) continue;
      const rel = kartSegmentDelta(slick.s - SEG_LEN, kart.s, L);
      if (Math.abs(rel) < SEG_LEN * 1.1 + kart.speed * dt && Math.abs(kart.x - slick.x) < 0.32) {
        if (kart.invulnTime <= 0 && kart.spinTime <= 0) {
          hitKartWithItem(kart, 'slick', race);
          consumed = true;
          break;
        }
      }
    }
    if (consumed || slick.age > 24) race.slicks.splice(i, 1);
  }
}

function findNearestAheadOfOrb(orb, owner, race) {
  const L = race.track.length;
  let best = null;
  let bestD = 24000;
  for (const kart of race.karts) {
    if (kart === owner || kart.spinTime > 0) continue;
    const ahead = mod(kart.s - orb.s, L);
    if (ahead < bestD) { bestD = ahead; best = kart; }
  }
  return best;
}

export function dropSlickTrap(kart, race) {
  race.slicks.push({ s: mod(kart.s - 820, race.track.length), x: kart.x, ownerKart: kart, age: 0 });
  race.events.push({ type: 'slick-drop', kart, s: kart.s, x: kart.x });
}

export function itemDisplayIconType(kart, raceTime) {
  if (kart.rouletteTime > 0) {
    const idx = Math.floor(raceTime * 18) % ITEM_ORDER.length;
    return ITEM_ORDER[idx];
  }
  return kart.item;
}

export function itemDef(type) {
  return type ? ITEM_DEFS[type] : null;
}

export function onRoadItemSegment(track, s) {
  return findSegment(track, s);
}
