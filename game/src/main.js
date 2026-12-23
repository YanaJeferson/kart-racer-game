import { buildCircuit } from './track.js';
import { createRace, stepRace, skipCountdown } from './race.js';
import { CIRCUIT_THEMES } from './config.js';
import { autopilotForPlayer } from './ai.js';
import { initParticles, spawnRaceEffectsFromEvents, updateParticles, drawParticles } from './particles.js';
import { renderFrame } from './render.js';
import { drawHud, drawTitleScreen, drawPauseOverlay } from './hud.js';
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

export function selectCircuit(game, index) {
  const count = game.tracks.length;
  game.trackIndex = ((index % count) + count) % count;
  game.track = game.tracks[game.trackIndex];
  if (game.mode === SCREEN_TITLE) {
    restartFromTitle(game);
  }
  return game.track;
}

export function startNewRace(game, seed = 1) {
  game.mode = SCREEN_RACE;
  game.paused = false;
  game.track = game.tracks[game.trackIndex];
  game.race = initParticles(createRace(seed, game.track));
  game.fireQueued = false;
  game.lastCountdownBeep = 4;
  game.accumulator = 0;
  return game.race;
}

export function restartFromTitle(game) {
  game.mode = SCREEN_TITLE;
  game.track = game.tracks[game.trackIndex];
  game.race = initParticles(createRace(404, game.track));
  skipCountdown(game.race);
  for (let i = 0; i < 90; i++) stepRace(game.race, { steer: 0, throttle: 1, brake: 0, drift: false, useItem: false }, 1 / 60);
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
    else if (ev.type === 'turbo' || ev.type === 'pad' || ev.type === 'slipstream-boost') playBoostSound(audio);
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
      else if (b.id.startsWith('track-')) selectCircuit(game, Number(b.id.slice(6)) || 0);
      else if (b.id === 'pause') game.paused = !game.paused;
      return;
    }
  }
  if (game.mode === SCREEN_RACE) game.fireQueued = true;
}

export function handleKeyDown(game, e) {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) {
    if (e.code === 'KeyE' || e.code === 'ControlLeft' || e.code === 'ControlRight') game.fireQueued = true;
    if (game.mode === SCREEN_TITLE && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
      selectCircuit(game, Number(e.code.slice(5)) - 1);
    }
    if (e.code === 'Enter') {
      unlockAudio(game.audio);
      if (game.mode === SCREEN_TITLE || game.race.playerFinished) startNewRace(game, Math.floor(performance.now()) & 0xffff);
    }
    if (e.code === 'KeyR') startNewRace(game, Math.floor(performance.now()) & 0xffff);
    if (e.code === 'KeyM') game.audio.muted = !game.audio.muted;
    if ((e.code === 'KeyP' || e.code === 'Escape') && game.mode === SCREEN_RACE && !game.race.playerFinished) game.paused = !game.paused;
  }
  game.keys.add(e.code);
}

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';

export function bootGame(canvas, initialTrack = 0) {
  const ctx = canvas.getContext('2d');
  const tracks = CIRCUIT_THEMES.map((_, i) => buildCircuit(i));
  const trackIndex = Math.max(0, Math.min(tracks.length - 1, initialTrack));
  const track = tracks[trackIndex];
  const game = {
    canvas,
    ctx,
    tracks,
    trackIndex,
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
    paused: false,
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
  if (game.mode === SCREEN_TITLE) drawTitleScreen(ctx, race, game.ui, w, h, game.tracks, game.trackIndex);
  else {
    drawHud(ctx, race, w, h, game.ui);
    if (game.paused) {
      ctx.save();
      ctx.scale(w / 1280, h / 720);
      drawPauseOverlay(ctx, race, game.ui);
      ctx.restore();
    }
  }
  const status = document.getElementById('status');
  if (status && game.mode === SCREEN_RACE) {
    status.textContent = `${race.track.name}: ${race.player.name}, lap ${Math.min(3, race.player.lap)} of 3, position ${race.player.rank}`;
  }
}

export function stepGameLoop(game, now) {
  if (game.paused) {
    game.lastTime = now;
    renderCurrentFrame(game);
    updateEngineSound(game.audio, game.race, false);
    return;
  }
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
const trackParam = Math.max(0, Math.min(2, Number(params.get('track') || 0) || 0));
const canvasEl = document.getElementById('game');
const game = bootGame(canvasEl, trackParam);
window.__game = game;
window.__selectTrack = (n) => selectCircuit(game, n);

if (shotParam) {
  const scene = buildShotScene(shotParam, game.tracks);
  game.mode = scene.mode || SCREEN_RACE;
  game.track = scene.race.track;
  game.race = initParticles(scene.race);
  game.camOpts = scene.camOpts || {};
  canvasEl.width = window.innerWidth || 1280;
  canvasEl.height = window.innerHeight || 720;
  renderCurrentFrame(game);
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
