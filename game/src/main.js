import { buildCircuit } from './track.js';
import { createRace, stepRace, skipCountdown } from './race.js';
import { GAME_TITLE as DRIFT_BLOOM_TITLE } from './config.js';
import { autopilotForPlayer } from './ai.js';
import { initParticles, spawnRaceEffectsFromEvents, updateParticles, drawParticles } from './particles.js';
import { renderFrame } from './render.js';
import { drawHud, drawTitleScreen } from './hud.js';
import {
  createAudioEngine,
  unlockAudio,
  updateEngineSound,
  playPickupSound,
  playBoostSound,
  playHitSound,
  playCountdownBeep,
  playFanfare,
  playLapChime,
} from './audio.js';
import { buildShotScene } from './shots.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';

export function readPlayerInput(keys, fireQueued) {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: up ? 1 : 1,
    brake: down ? 1 : 0,
    drift,
    useItem: Boolean(fireQueued),
  };
}

export function startNewRace(game, seed = 1) {
  game.mode = SCREEN_RACE;
  game.race = initParticles(createRace(seed, game.track));
  game.fireQueued = false;
  game.lastCountdownBeep = 4;
  game.accumulator = 0;
  return game.race;
}

export function restartFromTitle(game) {
  game.mode = SCREEN_TITLE;
  game.race = initParticles(createRace(404, game.track));
  skipCountdown(game.race);
  for (let i = 0; i < 120; i++) stepRace(game.race, { steer: 0, throttle: 1, brake: 0, drift: false, useItem: false }, 1 / 60);
}

export function resizeCanvas(game) {
  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  if (game.canvas.width !== w || game.canvas.height !== h) {
    game.canvas.width = w;
    game.canvas.height = h;
  }
}

export function playEventSounds(game) {
  const audio = game.audio;
  const race = game.race;
  for (const ev of race.events) {
    if (ev.type === 'box' || ev.type === 'item-ready') playPickupSound(audio);
    else if (ev.type === 'turbo' || ev.type === 'pad') playBoostSound(audio);
    else if (ev.type === 'hit') playHitSound(audio);
    else if (ev.type === 'lap') playLapChime(audio);
    else if (ev.type === 'finish' && ev.kart.isPlayer) playFanfare(audio);
  }
  if (race.phase === 'countdown') {
    const c = Math.ceil(race.countdown);
    if (c <= 3 && c >= 1 && c !== game.lastCountdownBeep) {
      game.lastCountdownBeep = c;
      playCountdownBeep(audio, false);
    }
  } else if (game.lastCountdownBeep !== 0) {
    game.lastCountdownBeep = 0;
    playCountdownBeep(audio, true);
  }
}

export function handleCanvasClick(game, clientX, clientY) {
  unlockAudio(game.audio);
  const rect = game.canvas.getBoundingClientRect();
  const lx = ((clientX - rect.left) / Math.max(1, rect.width)) * 1280;
  const ly = ((clientY - rect.top) / Math.max(1, rect.height)) * 720;
  for (const b of game.ui.buttons) {
    if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
      if (b.id === 'start' || b.id === 'restart') startNewRace(game, Math.floor(performance.now()) & 0xffff);
      return;
    }
  }
  if (game.mode === SCREEN_RACE) game.fireQueued = true;
}

export function handleKeyDown(game, e) {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) {
    if (e.code === 'KeyE' || e.code === 'ControlLeft' || e.code === 'ControlRight') game.fireQueued = true;
    if (e.code === 'Enter') {
      unlockAudio(game.audio);
      if (game.mode === SCREEN_TITLE || game.race.playerFinished) startNewRace(game, Math.floor(performance.now()) & 0xffff);
    }
    if (e.code === 'KeyR') startNewRace(game, Math.floor(performance.now()) & 0xffff);
    if (e.code === 'KeyM') game.audio.muted = !game.audio.muted;
  }
  game.keys.add(e.code);
}

export function bootGame(canvas) {
  const ctx = canvas.getContext('2d');
  const track = buildCircuit();
  const game = {
    canvas,
    ctx,
    track,
    race: initParticles(createRace(202, track)),
    mode: SCREEN_TITLE,
    keys: new Set(),
    ui: { buttons: [] },
    fireQueued: false,
    lastTime: 0,
    accumulator: 0,
    audio: createAudioEngine(),
    lastCountdownBeep: 4,
    camOpts: null,
  };
  skipCountdown(game.race);
  window.addEventListener('resize', () => resizeCanvas(game));
  window.addEventListener('keydown', (e) => handleKeyDown(game, e));
  window.addEventListener('keyup', (e) => game.keys.delete(e.code));
  window.addEventListener('blur', () => game.keys.clear());
  canvas.addEventListener('mousedown', (e) => handleCanvasClick(game, e.clientX, e.clientY));
  resizeCanvas(game);
  return game;
}

export function renderCurrentFrame(game) {
  const { ctx, canvas, race } = game;
  const w = canvas.width, h = canvas.height;
  renderFrame(ctx, race, w, h, game.camOpts || {});
  drawParticles(ctx, race, w, h);
  if (game.mode === SCREEN_TITLE) drawTitleScreen(ctx, race, game.ui, w, h);
  else drawHud(ctx, race, w, h, game.ui);
  const status = document.getElementById('status');
  if (status && game.mode === SCREEN_RACE) {
    status.textContent = `${race.player.name}: lap ${Math.min(3, race.player.lap)} of 3, position ${race.player.rank}`;
  }
}

export function stepGameLoop(game, now) {
  const dtReal = game.lastTime ? Math.min(0.05, (now - game.lastTime) / 1000) : 1 / 60;
  game.lastTime = now;
  game.accumulator += dtReal;
  const step = 1 / 60;
  let steps = 0;
  while (game.accumulator >= step && steps < 4) {
    game.accumulator -= step;
    steps++;
    if (game.mode === SCREEN_TITLE) {
      const input = autopilotForPlayer(game.race.player, game.race, step);
      input.useItem = false;
      stepRace(game.race, input, step);
    } else {
      const input = readPlayerInput(game.keys, game.fireQueued);
      game.fireQueued = false;
      stepRace(game.race, input, step);
      spawnRaceEffectsFromEvents(game.race);
    }
    updateParticles(game.race, step);
  }
  if (game.mode === SCREEN_RACE) {
    playEventSounds(game);
    updateEngineSound(game.audio, game.race, true);
  } else {
    updateEngineSound(game.audio, game.race, false);
  }
  renderCurrentFrame(game);
}

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed') || 1);
const canvasEl = document.getElementById('game');
const game = bootGame(canvasEl);
window.__game = game;

if (shotParam) {
  const scene = buildShotScene(shotParam, game.track);
  game.mode = scene.mode || SCREEN_RACE;
  game.race = initParticles(scene.race);
  game.race.worldBursts = scene.race.worldBursts || [];
  game.race.confetti = scene.race.confetti || [];
  game.camOpts = scene.camOpts || {};
  // Deterministic fixed-resolution screenshot canvas (1280x720 unless resized).
  canvasEl.width = window.innerWidth || 1280;
  canvasEl.height = window.innerHeight || 720;
  renderCurrentFrame(game);
  // Re-render once so any one-frame allocations settle.
  renderCurrentFrame(game);
  window.__shotName = shotParam;
  window.__shotReady = true;
} else {
  window.addEventListener('keydown', () => unlockAudio(game.audio), { once: true });
  requestAnimationFrame(function loop(now) {
    stepGameLoop(game, now);
    requestAnimationFrame(loop);
  });
}

void seedParam;
void DRIFT_BLOOM_TITLE;
