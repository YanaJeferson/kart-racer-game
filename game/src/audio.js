// Procedural WebAudio synthesizer for engine hum and original sound effects (no audio files).
export function createAudioEngine() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
    muted: false,
  };
}

export function unlockAudio(audio) {
  if (!audio) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audio.ctx) {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 70;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start();
      Object.assign(audio, { ctx, master, engineOsc: osc, engineGain: gain, engineFilter: filter });
    }
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  } catch {
    // Audio is a bonus; never break gameplay if a browser blocks AudioContext.
  }
  return audio.ctx;
}

export function updateEngineSound(audio, race, active) {
  if (!audio || !audio.ctx || !audio.engineOsc) return;
  const ctx = audio.ctx;
  const player = race.player;
  const ratio = Math.min(1.6, player.speed / player.stats.maxSpeed);
  const targetFreq = 58 + ratio * 118 + (player.boostTime > 0 ? 34 : 0);
  const targetGain = active && !audio.muted && !player.finished ? 0.09 : 0;
  audio.engineOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.06);
  audio.engineFilter.frequency.setTargetAtTime(320 + ratio * 900, ctx.currentTime, 0.08);
  audio.engineGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
}

function tone(audio, freq, dur, type = 'sine', volume = 0.25, delay = 0, slideTo = null) {
  if (!audio || !audio.ctx || audio.muted) return;
  const ctx = audio.ctx;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(volume, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

export function playPickupSound(audio) {
  tone(audio, 660, 0.1, 'triangle', 0.25, 0, 990);
  tone(audio, 1320, 0.12, 'sine', 0.18, 0.06);
}

export function playBoostSound(audio) {
  tone(audio, 180, 0.35, 'sawtooth', 0.2, 0, 620);
  tone(audio, 540, 0.22, 'triangle', 0.14, 0.05, 1080);
}

export function playHitSound(audio) {
  tone(audio, 240, 0.28, 'square', 0.22, 0, 70);
  tone(audio, 140, 0.3, 'sawtooth', 0.2, 0.04, 50);
}

export function playCountdownBeep(audio, go = false) {
  if (go) tone(audio, 880, 0.45, 'triangle', 0.3);
  else tone(audio, 440, 0.16, 'square', 0.2);
}

export function playLapChime(audio) {
  tone(audio, 660, 0.12, 'triangle', 0.22, 0);
  tone(audio, 880, 0.18, 'triangle', 0.24, 0.12);
}

export function playFanfare(audio) {
  const notes = [523, 659, 784, 1046];
  notes.forEach((n, i) => tone(audio, n, i === 3 ? 0.6 : 0.16, 'triangle', 0.28, i * 0.14));
}
