import { RACER_DEFS, TOTAL_LAPS, RACER_COUNT, KART_STATS } from './config.js';
import { makeRng, clamp, mod } from './utils.js';
import { buildCircuit } from './track.js';
import { createKart, stepKart, kartSegmentDelta, updateSlipstreamDraft } from './kart.js';
import { updateItemBoxes, updateProjectiles, useHeldItem } from './items.js';
import { RivalDriverAI, autopilotForPlayer } from './ai.js';

export function createRace(seed = 7, track = null) {
  const circuit = track || buildCircuit();
  const rng = makeRng(seed);
  const karts = RACER_DEFS.map((def, i) => createKart(def, i, i === 0));
  const race = {
    track: circuit,
    karts,
    player: karts[0],
    ai: karts.map((k) => (k.isPlayer ? null : new RivalDriverAI(k, rng))),
    rng,
    time: 0,
    startedAt: 0,
    phase: 'countdown',
    countdown: 3.4,
    orbs: [],
    slicks: [],
    petals: [],
    events: [],
    standings: karts.slice(),
    playerFinished: false,
    finishShownAt: 0,
    screenShake: 0,
    lapBannerTime: 0,
    lastPlayerLap: 1,
  };
  placeOnGrid(race);
  return race;
}

export function placeOnGrid(race) {
  const { track } = race;
  // Front rows get the AI rivals; the player starts from the back row for a comeback race.
  const gridOrder = race.karts.filter((k) => !k.isPlayer).concat([race.player]);
  for (let i = 0; i < gridOrder.length; i++) {
    const kart = gridOrder[i];
    const slot = track.gridSlots[Math.min(i, track.gridSlots.length - 1)];
    kart.s = slot.s;
    kart.x = slot.x;
    kart.speed = 0;
    kart.lap = 1;
    kart.lapDist = -(track.startS - slot.s) - i * 4;
    kart.finished = false;
    kart.finishTime = 0;
    kart.item = null;
    kart.rouletteTime = 0;
    kart.shield = false;
    kart.spinTime = 0;
    kart.boostTime = 0;
  }
  computeStandings(race);
}

export function startRaceNow(race) {
  race.phase = 'racing';
  race.countdown = 0;
  race.startedAt = race.time;
}

export function skipCountdown(race) {
  race.countdown = 0;
  race.phase = 'racing';
  race.startedAt = race.time;
}

export function stepRace(race, playerInput, dt) {
  race.events.length = 0;
  race.time += dt;
  race.screenShake = Math.max(0, race.screenShake - dt * 2.5);
  race.lapBannerTime = Math.max(0, race.lapBannerTime - dt);

  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) startRaceNow(race);
    for (const k of race.karts) {
      k.wheelSpin += (playerInput && k.isPlayer && playerInput.throttle > 0 ? 30 : 6) * dt;
    }
    return race;
  }

  for (let i = 0; i < race.karts.length; i++) {
    const kart = race.karts[i];
    let input;
    if (kart.isPlayer) {
      input = kart.finished
        ? autopilotForPlayer(kart, race, dt)
        : (playerInput || { steer: 0, throttle: 1, brake: 0, drift: false, useItem: false });
    } else {
      input = race.ai[i].step(race, dt);
    }
    stepKart(kart, input, race, dt);
    updateSlipstreamDraft(kart, race, dt);
    if (input.useItem) useHeldItem(kart, race);
    updateKartLapProgress(race, kart, dt);
    if (kart.drifting && kart.spinTime <= 0) recordDriftSkidMark(race, kart);
  }

  resolveKartContacts(race, dt);
  updateItemBoxes(race, dt);
  updateProjectiles(race, dt);
  computeStandings(race);

  if (race.player.lap > race.lastPlayerLap && !race.player.finished) {
    race.lapBannerTime = 2.2;
    race.lastPlayerLap = race.player.lap;
    race.events.push({ type: 'lap', lap: race.player.lap });
  }
  return race;
}

export function updateLapProgress(race, kart, dt) {
  updateKartLapProgress(race, kart, dt);
}

function updateKartLapProgress(race, kart, dt) {
  const L = race.track.length;
  kart.lapDist = (kart.lapDist ?? 0) + kart.speed * dt;
  kart.lap = clamp(Math.floor(Math.max(0, kart.lapDist) / L) + 1, 1, TOTAL_LAPS + 1);
  if (!kart.finished && kart.lapDist >= L * TOTAL_LAPS) {
    finishKart(race, kart);
  }
}

export function updateCheckpoints(race) {
  // The circuit runs on an ordered one-way centreline, so lap progress is checkpoint-consistent.
  computeStandings(race);
}

function finishKart(race, kart) {
  kart.finished = true;
  kart.finishTime = race.time - race.startedAt;
  race.events.push({ type: 'finish', kart });
  if (kart === race.player && !race.playerFinished) {
    race.playerFinished = true;
    race.finishShownAt = race.time;
  }
}

function resolveKartContacts(race, dt) {
  const L = race.track.length;
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i];
      const b = race.karts[j];
      const ds = kartSegmentDelta(a.s, b.s, L);
      if (Math.abs(ds) > KART_STATS.kartLength * 0.62) continue;
      const dx = (b.x - a.x) * 2000;
      if (Math.abs(dx) > 980) continue;
      const push = (980 - Math.abs(dx)) * 0.0012;
      const dir = dx >= 0 ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
      const avg = (a.speed + b.speed) * 0.5;
      a.speed += (avg - a.speed) * 0.25 * dt * 60;
      b.speed += (avg - b.speed) * 0.25 * dt * 60;
    }
  }
}

export function computeStandings(race) {
  const sorted = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return (b.lapDist ?? 0) - (a.lapDist ?? 0);
  });
  race.standings = sorted;
  sorted.forEach((k, idx) => { k.rank = idx + 1; });
  return sorted;
}

export function racePositionOf(kart) {
  return kart.rank || 1;
}

export function finishRace(race) {
  computeStandings(race);
  return race.standings;
}

export function positionLabel(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function recordDriftSkidMark(race, kart) {
  if (!race.skidMarks) race.skidMarks = [];
  const last = race.skidMarks[race.skidMarks.length - 1];
  if (!last || kart.s !== last.s) {
    race.skidMarks.push({ s: kart.s, x: kart.x, life: 6, seg: Math.floor(kart.s / 200) });
    if (race.skidMarks.length > 600) race.skidMarks.shift();
  }
}

export function racerAheadDelta(kart, race) {
  return mod(kart.s, race.track.length) / RACER_COUNT;
}
