import { TOTAL_LAPS, SEG_LEN } from './config.js';
import { mod, clamp } from './utils.js';
import { createRace, skipCountdown, stepRace, computeStandings } from './race.js';
import { useHeldItem, dropSlickTrap } from './items.js';
import { autopilotForPlayer } from './ai.js';
import { spawnRaceEffectsFromEvents, spawnFinishConfetti, updateParticles, spawnHitBurst } from './particles.js';

export const SHOT_NAMES = ['grid', 'race', 'items', 'finish'];

export function buildShotScene(name, tracks) {
  const list = Array.isArray(tracks) ? tracks : [tracks];
  const t0 = list[0];
  const t1 = list[1] || list[0];
  const t2 = list[2] || list[0];
  if (name === 'grid') return buildGridScene(t0);
  if (name === 'race') return buildRaceScene(t1);
  if (name === 'items') return buildItemsScene(t2);
  return buildFinishScene(t0);
}

// Pick a scenic straight-ish stretch far from any overhead gantry so HUD/banners read cleanly.
function findScenicStraight(track, preferredFraction) {
  let bestIdx = Math.floor(track.count * preferredFraction);
  let bestScore = Infinity;
  for (let i = 0; i < track.count; i++) {
    const seg = track.segments[i];
    if (seg.gantry || seg.checker) continue;
    let curveSum = 0;
    let propPenalty = 0;
    for (let k = -14; k <= 40; k++) {
      const s = track.segments[mod(i + k, track.count)];
      curveSum += Math.abs(s.curve);
      if (k >= -8 && k <= 14) {
        for (const p of s.props) if (p.type === 'chevron' || p.type === 'chevronL' || p.type === 'lamp') propPenalty += 60;
      }
    }
    curveSum += propPenalty;
    const fracDiff = Math.abs(i / track.count - preferredFraction);
    const score = curveSum + fracDiff * 160;
    if (score < bestScore) { bestScore = score; bestIdx = i; }
  }
  return bestIdx;
}

function setRacerOnTrack(kart, track, s, laneX, lapDistValue, speedRatio = 0.95) {
  kart.s = mod(s, track.length);
  kart.x = laneX;
  kart.speed = kart.stats.maxSpeed * speedRatio;
  kart.lapDist = lapDistValue;
  kart.lap = Math.min(TOTAL_LAPS, Math.max(1, Math.floor(Math.max(0, lapDistValue) / track.length) + 1));
  kart.spinTime = 0;
  kart.invulnTime = 0;
}

function buildGridScene(track) {
  const race = createRace(301, track);
  skipCountdown(race);
  race.startedAt = race.time - 2.4; // GO banner already faded; karts still on their grid boxes.
  race.lastPlayerLap = 1;
  race.player.speed = 0;
  for (const idx of [track.startIndex + 8, track.startIndex + 16, track.startIndex + 44]) {
    for (const b of track.segments[idx].boxes) b.cooldown = 0;
  }
  computeStandings(race);
  return {
    name: 'grid',
    race,
    mode: 'race',
    camOpts: { camOffsetZ: -4300, x: 0, heightScale: 1.12, playerScale: 0.24, playerScreenOffsetX: -150, playerYOffset: 12 },
  };
}

function buildRaceScene(track) {
  const race = createRace(77, track);
  skipCountdown(race);
  race.lapBannerTime = 0;
  const dt = 1 / 60;
  const L = track.length;

  // Scenic stretch on Cinder Mesa with the pack centred in frame.
  const idxStraight = findScenicStraight(track, 0.42);
  const baseS = idxStraight * SEG_LEN;
  const player = race.player;
  setRacerOnTrack(player, track, baseS, -0.12, L * 1.2, 0.98);
  player.lap = 2;
  race.time = 39.5;
  race.startedAt = 4.1;

  const rivals = race.karts.filter((k) => !k.isPlayer);
  const offsets = [4200, 7200, 10500, 5600, 13400, -6000, -13000];
  const lanes = [-0.48, 0.42, -0.2, 0.55, 0.15, -0.4, 0.4];
  rivals.forEach((k, i) => {
    setRacerOnTrack(k, track, baseS + offsets[i], lanes[i], L * 1.2 + offsets[i], 0.95);
  });
  // Two rivals ahead with strong positions so player sits 3rd.
  rivals[0].lapDist = player.lapDist + 7200;
  rivals[1].lapDist = player.lapDist + 4200;
  computeStandings(race);

  // A rival ahead drifts with sparks; another has an item trail (slicks further ahead).
  rivals[0].drifting = true;
  rivals[0].driftDir = -1;
  rivals[0].driftTime = 1.4;
  rivals[2].drifting = true;
  rivals[2].driftDir = 1;
  rivals[2].driftTime = 0.9;
  for (let k = 0; k < 2; k++) {
    race.slicks.push({ s: mod(baseS + 9800 + k * 1400, L), x: k === 0 ? -0.88 : 0.86, ownerKart: rivals[6], age: 2 });
  }
  // Hide item boxes close to the camera in this shot and keep clear mid-distance rows.
  for (let off = 0; off < track.count; off++) {
    const seg = track.segments[mod(Math.floor(baseS / SEG_LEN) + off, track.count)];
    if (seg.boxes.length === 0) continue;
    const ahead = off * SEG_LEN;
    for (const b of seg.boxes) b.cooldown = (ahead >= 9000 && ahead <= 26000) ? 0 : 5;
  }

  // Give the player a real Blaze Pod turbo so boost flames and speed read clearly.
  player.item = 'turbo';
  useHeldItem(player, race);
  // Run real physics/AI steps briefly so rivals steer naturally on the stretch while keeping boost.
  for (let i = 0; i < 8; i++) {
    const input = autopilotForPlayer(player, race, dt);
    input.useItem = false;
    player.boostTime = Math.max(player.boostTime, 1.2);
    stepRace(race, input, dt);
    updateParticles(race, dt);
  }
  race.lapBannerTime = 0;
  // Re-seat rivals cleanly in view so nobody gets hidden behind item boxes.
  const finalOffsets = [3600, 6400, 9200, 5200, 12800, -5200, -11000];
  const finalLanes = [-0.14, 0.48, -0.52, -0.62, 0.34, -0.4, 0.4];
  rivals.forEach((k, i) => { k.s = mod(player.s + finalOffsets[i], L); k.x = finalLanes[i]; });
  player.drifting = true;
  player.driftDir = 1;
  player.steerVisual = 0.38;
  rivals[3].drifting = true; rivals[3].driftDir = -1; rivals[3].driftTime = 1.5;
  rivals[4].drifting = true; rivals[4].driftDir = 1; rivals[4].driftTime = 0.85;
  rivals[0].boostTime = 0.9; rivals[0].boostKind = 'pad';
  player.lap = 2;
  player.lapDist = L * 1.2;
  rivals.forEach((k, i) => { k.lapDist = i === 0 ? player.lapDist + 2200 : player.lapDist - (3500 + i * 1400); });
  // Lay visible drift skid marks behind the pack so drifting reads on the asphalt.
  race.skidMarks = [];
  const allMoving = [player, ...rivals.slice(0, 4)];
  for (const k of allMoving) {
    for (let back = 2; back <= 34; back++) {
      race.skidMarks.push({ s: mod(k.s - back * SEG_LEN * 1.6, L), x: k.x - (k.driftDir || 0) * 0.12, life: 4, seg: 0 });
    }
  }
  player.item = 'turbo';
  player.driftTier = 2;
  player.driftTime = 1.4;
  player.rouletteTime = 0;
  player.boostTime = 1.4;
  player.boostKind = 'turbo';
  computeStandings(race);
  return { name: 'race', race, mode: 'race', camOpts: { camOffsetZ: -1150, heightScale: 1.03 } };
}

function buildItemsScene(track) {
  const race = createRace(515, track);
  skipCountdown(race);
  race.lapBannerTime = 0;
  const dt = 1 / 60;
  const L = track.length;

  const idxStraight = findScenicStraight(track, 0.58);
  const baseS = idxStraight * SEG_LEN;
  const player = race.player;
  setRacerOnTrack(player, track, baseS, -0.05, L * 1.35, 0.9);
  player.lap = 2;
  race.time = 26.0;
  race.startedAt = 0.6;

  const rivals = race.karts.filter((k) => !k.isPlayer);
  const offsets = [4300, 7400, 10600, 2500, -2000, -3600, -5600];
  const lanes = [0.18, -0.46, 0.55, -0.64, 0.5, 0.35, -0.35];
  rivals.forEach((k, i) => setRacerOnTrack(k, track, baseS + offsets[i], lanes[i], L * 1.35 + offsets[i] - 1200, 0.86));

  // Player activates a real Prism Shield; rival ahead boosts; another drops Gel Slick.
  player.item = 'shield';
  useHeldItem(player, race);
  rivals[2].item = 'turbo';
  useHeldItem(rivals[2], race);
  dropSlickTrap(rivals[3], race);

  // Player fires a real Seeker Bloom at the rival directly ahead.
  player.item = 'orb';
  useHeldItem(player, race);
  let connected = false;
  for (let i = 0; i < 180; i++) {
    const input = autopilotForPlayer(player, race, dt);
    input.useItem = false;
    stepRace(race, input, dt);
    spawnRaceEffectsFromEvents(race);
    updateParticles(race, dt);
    if (race.events.some((e) => e.type === 'hit' && !e.kart.isPlayer)) { connected = true; break; }
  }
  // Brief spin settle so the spinning kart with orbiting stars sits cleanly mid-track.
  const spinning = race.karts.find((k) => !k.isPlayer && k.spinTime > 0);
  if (spinning) {
    spinning.spinningHold = true;
    spinning.speed = player.speed * 0.75;
    for (let k = 0; k < 5; k++) {
      stepRace(race, { steer: clamp((-0.05 - player.x) * 2, -1, 1), throttle: 1, brake: 0, drift: false, useItem: false, pace: 1.0 }, dt);
      spawnRaceEffectsFromEvents(race);
      updateParticles(race, dt);
    }
  }
  void connected;
  // Stage a second live Seeker Bloom mid-flight down an open lane right before the render.
  player.item = 'orb';
  useHeldItem(player, race);
  const myOrb = race.orbs[race.orbs.length - 1];
  if (myOrb) {
    myOrb.s = mod(player.s + 2500, L);
    myOrb.prevS = myOrb.s;
    myOrb.x = 0.56;
    myOrb.life = 5;
    myOrb.targetId = -1;
  }
  // Park two clean slicks in open lanes ahead so the trap item also reads at a glance.
  race.slicks.length = 0;
  race.slicks.push({ s: mod(player.s + 5600, L), x: -0.72, ownerKart: rivals[5], age: 2 });
  race.slicks.push({ s: mod(player.s + 9200, L), x: 0.62, ownerKart: rivals[6], age: 2 });

  player.lap = 2;
  player.lapDist = L * 1.35;
  // Spread rival lanes cleanly in frame: spinning kart ahead-left, others on right/center without crowding player.
  const laneFix = [0.38, -0.42, 0.62, -0.22, 0.72, -0.62, 0.52];
  const offsetFix = [4300, 6800, 9600, 5600, -5200, -9800, -15000];
  race.karts.forEach((k, i) => {
    if (k.isPlayer) return;
    const ri = rivals.indexOf(k);
    k.lanePreferred = laneFix[ri % laneFix.length];
    if (!k.spinningHold) {
      k.s = mod(player.s + offsetFix[ri % offsetFix.length], L);
      k.x = laneFix[ri % laneFix.length];
    } else {
      k.s = mod(player.s + 3800, L);
      k.x = -0.58;
    }
    k.lapDist = player.lapDist + (k === rivals[0] ? 5200 : k === rivals[1] ? 2800 : -(i * 2400 + 1500));
  });
  player.rouletteTime = 0;
  player.item = 'slick';
  player.shield = true;
  player.shieldTime = 6;
  race.lapBannerTime = 0;
  computeStandings(race);
  return { name: 'items', race, mode: 'race', camOpts: { camOffsetZ: -1250, heightScale: 1.02, x: player.x } };
}

function buildFinishScene(track) {
  const race = createRace(909, track);
  skipCountdown(race);
  race.lapBannerTime = 0;
  race.time = 68.4;
  race.startedAt = 11.9;
  const L = track.length;
  const dt = 1 / 60;

  const startS = track.startS;
  const player = race.player;
  const aheadToLine = 6800;
  player.s = mod(startS - aheadToLine, L);
  player.x = -0.06;
  player.speed = player.stats.maxSpeed * 1.06;
  player.lapDist = L * TOTAL_LAPS - aheadToLine;
  player.lap = TOTAL_LAPS;

  const offsets = [1800, 3900, 6200, 8800, 11200, 13600, 16200];
  race.karts.filter((k) => !k.isPlayer).forEach((k, i) => {
    const behind = offsets[i];
    k.s = mod(startS - (aheadToLine + behind), L);
    k.x = [-0.5, 0.48, -0.25, 0.32, -0.62, 0.6, 0.05][i];
    k.speed = player.stats.maxSpeed * 0.95;
    k.lapDist = player.lapDist - behind;
    k.lap = TOTAL_LAPS;
  });
  computeStandings(race);

  for (let i = 0; i < 300 && !player.finished; i++) {
    const input = { steer: 0, throttle: 1, brake: 0, drift: false, useItem: false, pace: 1.08 };
    stepRace(race, input, dt);
    spawnRaceEffectsFromEvents(race);
    updateParticles(race, dt);
  }
  // Celebration framing after the real crossing: winner just past the line, pack trailing behind on both flanks.
  player.s = mod(startS + 900, L);
  player.x = -0.08;
  player.speed = player.stats.maxSpeed * 0.9;
  player.spinTime = 0;
  player.drifting = false;
  player.boostTime = 1.1;
  player.boostKind = 'turbo';
  player.rouletteTime = 0;
  player.item = null;
  player.shield = false;
  const trail = [
    { b: 380, x: 0.68 }, { b: 680, x: -0.68 }, { b: 1120, x: 0.72 }, { b: 1520, x: -0.72 },
    { b: 1950, x: 0.56 }, { b: 2300, x: -0.56 }, { b: 1350, x: 0.42 },
  ];
  race.karts.filter((k) => !k.isPlayer).forEach((k, i) => {
    k.s = mod(startS - trail[i].b, L);
    k.x = trail[i].x;
    k.speed = player.stats.maxSpeed * 0.85;
    k.spinTime = 0;
    k.boostTime = i % 2 === 0 ? 0.7 : 0;
    k.boostKind = 'pad';
    k.lap = TOTAL_LAPS;
    k.lapDist = player.lapDist - (trail[i].b + 900);
  });
  player.rank = 1;
  race.standings = [player, ...race.karts.filter((k) => !k.isPlayer)];
  race.standings.forEach((k, idx) => { k.rank = idx + 1; });
  if (race.worldBursts) race.worldBursts.length = 0;
  // Keep item boxes clear of the finish line in the finish pose.
  for (const seg of track.segments) {
    const d = Math.abs(seg.index - track.startIndex);
    if (d < 22 || d > track.count - 22) for (const b of seg.boxes) b.cooldown = 6;
  }
  spawnFinishConfetti(race, 210);
  updateParticles(race, 0.15);
  return {
    name: 'finish',
    race,
    mode: 'race',
    camOpts: { cameraS: mod(startS - 7600, L), drawPlayerInWorld: true, heightScale: 1.06, x: 0 },
  };
}

export { SEG_LEN, spawnHitBurst };
