import { TOTAL_LAPS, RACER_COUNT, ITEM_TYPES, ITEM_DEFS, GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { fillPanel, drawOutlinedText, formatRaceTime, ordinal, clamp } from './utils.js';
import { drawItemIcon } from './sprites.js';
import { itemDisplayIconType, itemDef } from './items.js';

const W = 1280;
const H = 720;

export function drawHud(ctx, race, width, height, ui = { buttons: [] }) {
  ctx.save();
  ctx.scale(width / W, height / H);
  ui.buttons.length = 0;

  drawLapCounter(ctx, race, 20, 18);
  drawMinimap(ctx, race, 20, H - 214, 224, 192);
  if (!race.playerFinished) {
    drawPositionPanel(ctx, race, W - 284, 18);
    drawItemSlot(ctx, race, W - 180, H - 198);
    drawSpeedometer(ctx, race, W - 372, H - 114);
  }

  // Drift charge / boost meter tucked neatly below the lap panel.
  const player = race.player;
  if (!race.playerFinished && (player.drifting || player.boostTime > 0 || player.inSlipstream)) {
    const tier = player.drifting ? Math.max(1, player.driftTier) : 0;
    const colors = ['#58c7ff', '#ff9d2e', '#d56bff'];
    const showDrift = player.boostTime <= 0 && player.drifting;
    const showDraft = player.boostTime <= 0 && !showDrift && player.inSlipstream;
    const col = player.boostTime > 0 ? '#ff9d2e' : showDraft ? '#4dffdd' : colors[tier - 1];
    fillPanel(ctx, 20, 140, 268, 34, 12, 'rgba(10,20,38,0.86)', col, 3);
    drawOutlinedText(ctx, player.boostTime > 0 ? 'BOOST' : showDraft ? 'DRAFT' : `DRIFT ${tier}`, 34, 158, 17, col, 'left');
    fillPanel(ctx, 118, 150, 156, 14, 6, 'rgba(255,255,255,0.15)', null);
    const frac = player.boostTime > 0 ? clamp(player.boostTime / 2.1, 0, 1) : showDraft ? clamp((player.slipstreamCharge || 0) / 1.1, 0.05, 1) : clamp(player.driftTime / 2.6, 0.05, 1);
    ctx.fillStyle = col;
    ctx.fillRect(121, 153, Math.max(12, 150 * frac), 8);
  }

  // Countdown lights and GO banner.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    const label = n > 3 ? 'READY' : String(n);
    const colors = { 3: '#ff4b3e', 2: '#ffb52e', 1: '#ffd83d' };
    ctx.fillStyle = 'rgba(10,18,32,0.7)';
    ctx.beginPath(); ctx.arc(W / 2, 268, 86, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = colors[n] || '#58c7ff'; ctx.stroke();
    drawOutlinedText(ctx, label, W / 2, 270, label === 'READY' ? 48 : 106, colors[n] || '#58c7ff');
    drawOutlinedText(ctx, 'SOLARA GARDENS · 3 LAPS', W / 2, 382, 22, '#ffffff');
  } else if (race.time - race.startedAt < 1.3) {
    drawOutlinedText(ctx, 'GO!', W / 2, 264, 120, '#4dff88', 'center', 'rgba(8,40,20,0.9)', 10, 900);
  }

  if (race.lapBannerTime > 0 && !race.playerFinished) {
    const isFinal = race.player.lap === TOTAL_LAPS;
    fillPanel(ctx, W / 2 - 210, 134, 420, 58, 16, 'rgba(12,20,38,0.86)', isFinal ? '#ff5b4d' : '#ffd83d', 4);
    drawOutlinedText(ctx, isFinal ? 'FINAL LAP!' : `LAP ${race.player.lap} OF ${TOTAL_LAPS}`, W / 2, 164, 34, isFinal ? '#ffd83d' : '#ffffff');
  }

  if (player.spinTime > 0 && !race.playerFinished) {
    drawOutlinedText(ctx, 'SPUN OUT!', W / 2, 216, 42, '#ffd83d', 'center', '#3d1020', 7);
  }

  if (race.playerFinished) {
    drawResultsPanel(ctx, race, ui);
  } else {
    // Small control reminder strip on the top edge (compact, never covering the track).
    fillPanel(ctx, W / 2 - 268, H - 26, 536, 22, 9, 'rgba(10,20,38,0.72)', null);
    drawOutlinedText(ctx, 'Arrows / WASD steer · Space drift · E item · R restart', W / 2, H - 14, 13, '#dceaff', 'center', 'rgba(0,0,0,0)', 0, 700);
  }
  ctx.restore();
}

export function drawLapCounter(ctx, race, x, y) {
  const player = race.player;
  const lap = Math.min(TOTAL_LAPS, player.lap);
  fillPanel(ctx, x, y, 268, 112, 16, 'rgba(10,20,38,0.86)', '#58c7ff', 4);
  drawOutlinedText(ctx, 'LAP', x + 22, y + 28, 22, '#9ce6ff', 'left');
  drawOutlinedText(ctx, `${lap}/${TOTAL_LAPS}`, x + 76, y + 34, 44, '#ffffff', 'left');
  if (lap === TOTAL_LAPS) {
    fillPanel(ctx, x + 170, y + 14, 84, 28, 8, '#ff5b4d', null);
    drawOutlinedText(ctx, 'FINAL', x + 212, y + 29, 16, '#ffffff');
  }
  drawOutlinedText(ctx, race.track.name.toUpperCase(), x + 18, y + 76, 18, '#ffd83d', 'left');
  drawOutlinedText(ctx, formatRaceTime(race.time - race.startedAt), x + 18, y + 98, 17, '#d7e8ff', 'left');
}

export function drawPositionPanel(ctx, race, x, y) {
  const rank = race.player.rank || 1;
  fillPanel(ctx, x, y, 264, 112, 16, 'rgba(10,20,38,0.86)', '#ffd83d', 4);
  drawOutlinedText(ctx, 'POSITION', x + 20, y + 26, 20, '#ffd83d', 'left');
  drawOutlinedText(ctx, ordinal(rank), x + 20, y + 76, 56, rank === 1 ? '#ffd83d' : '#ffffff', 'left');
  drawOutlinedText(ctx, `of ${RACER_COUNT}`, x + 178, y + 80, 24, '#9ce6ff', 'left');
}

export function drawItemSlot(ctx, race, x, y) {
  const player = race.player;
  fillPanel(ctx, x, y, 160, 180, 18, 'rgba(10,20,38,0.86)', '#9ce6ff', 3);
  drawOutlinedText(ctx, 'ITEM', x + 80, y + 20, 18, '#9ce6ff');
  const boxX = x + 24, boxY = y + 34, boxS = 112;
  const type = itemDisplayIconType(player, race.time);
  const def = itemDef(type);
  fillPanel(ctx, boxX, boxY, boxS, boxS, 14, def ? 'rgba(30,50,88,0.95)' : 'rgba(22,32,52,0.95)', def ? def.color : 'rgba(255,255,255,0.3)', 4);
  drawItemIcon(ctx, type, x + 80, boxY + 56, 78);
  if (player.rouletteTime > 0) {
    drawOutlinedText(ctx, 'ROLLING', x + 80, y + 164, 16, '#ffd83d');
  } else if (type) {
    drawOutlinedText(ctx, def.short, x + 80, y + 164, 20, def.accent);
    drawOutlinedText(ctx, '[E]', x + 80, boxY + boxS - 10, 13, '#ffffff');
  } else {
    drawOutlinedText(ctx, 'PICK UP', x + 80, y + 164, 15, 'rgba(255,255,255,0.6)');
  }
  if (player.shield) {
    fillPanel(ctx, x, y - 40, 160, 32, 10, 'rgba(15,70,110,0.92)', '#58e6ff', 2);
    drawOutlinedText(ctx, 'SHIELD ON', x + 80, y - 23, 15, '#b8f6ff');
  }
}

export function drawSpeedometer(ctx, race, x, y) {
  const player = race.player;
  const kmh = Math.round(player.speed * 0.012);
  const boosting = player.boostTime > 0;
  fillPanel(ctx, x, y, 176, 96, 16, 'rgba(10,20,38,0.86)', boosting ? '#ff9d2e' : '#58c7ff', 3);
  drawOutlinedText(ctx, String(kmh), x + 76, y + 44, 50, boosting ? '#ffb84d' : '#ffffff', 'center');
  drawOutlinedText(ctx, 'KM/H', x + 136, y + 52, 18, '#9ce6ff');
  fillPanel(ctx, x + 16, y + 78, 144, 10, 5, 'rgba(255,255,255,0.14)', null);
  ctx.fillStyle = boosting ? '#ff9d2e' : '#58c7ff';
  ctx.fillRect(x + 18, y + 80, Math.min(140, (kmh / 200) * 140), 6);
}

export function drawMinimap(ctx, race, x, y, w, h) {
  fillPanel(ctx, x, y, w, h, 16, 'rgba(10,20,38,0.84)', '#2ee6a8', 3);
  drawOutlinedText(ctx, 'CIRCUIT', x + 14, y + 18, 15, '#2ee6a8', 'left');
  drawOutlinedText(ctx, 'gold=shortcut', x + w - 12, y + 18, 12, race.track.style.accent || '#ffd83d', 'right');
  const cx = x + w / 2;
  const cy = y + h / 2 + 8;
  const scale = Math.min(w - 46, h - 58);
  const toX = (u) => cx + u * scale;
  const toY = (v) => cy + v * scale;

  const pts = race.track.minimapPoints;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(toX(p.u), toY(p.v)); else ctx.lineTo(toX(p.u), toY(p.v)); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = '#e8f6ff';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Highlight this circuit's shortcut stretch on the circuit map.
  const scStartS = race.track.shortcutStartS || 0;
  const scFrac = ((scStartS % race.track.length) + race.track.length) % race.track.length / race.track.length;
  const p0 = Math.floor(scFrac * pts.length) % pts.length;
  ctx.beginPath();
  for (let k = 0; k <= 8; k++) {
    const p = pts[(p0 + k) % pts.length];
    if (k === 0) ctx.moveTo(toX(p.u), toY(p.v)); else ctx.lineTo(toX(p.u), toY(p.v));
  }
  ctx.strokeStyle = race.track.style.accent || '#ffd83d';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Start/finish tick on the outline.
  const startPt = pts[0];
  if (startPt) {
    ctx.fillStyle = '#ffd83d';
    ctx.beginPath(); ctx.arc(toX(startPt.u), toY(startPt.v), 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // Shortcut indicator on minimap (small dotted accent segment).
  for (const k of race.karts) {
    const frac = ((k.s % race.track.length) + race.track.length) % race.track.length / race.track.length;
    const pi = Math.floor(frac * pts.length) % pts.length;
    const p = pts[pi];
    const px = toX(p.u), py = toY(p.v);
    if (k.isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0b1424'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
}

export function drawResultsPanel(ctx, race, ui = { buttons: [] }) {
  const player = race.player;
  const rank = player.rank;
  const placeColor = rank === 1 ? '#ffd83d' : rank <= 3 ? '#7ef3ff' : '#ffffff';

  // Compact finish badge card (leaves the centre view of the track open).
  fillPanel(ctx, 24, 150, 412, 204, 20, 'rgba(10,20,38,0.9)', placeColor, 5);
  drawOutlinedText(ctx, 'FINISH!', 48, 182, 26, '#ffd83d', 'left');
  drawOutlinedText(ctx, `${ordinal(rank)} PLACE`, 48, 234, 50, placeColor, 'left');
  drawOutlinedText(ctx, `Time ${formatRaceTime(player.finishTime || (race.time - race.startedAt))}`, 48, 282, 21, '#d7e8ff', 'left');
  drawOutlinedText(ctx, 'Press R or click: Race again', 48, 324, 19, '#9ce6ff', 'left');

  // Standings table on the right.
  const sx = 816, sy = 90, sw = 444;
  fillPanel(ctx, sx, sy, sw, 568, 20, 'rgba(10,20,38,0.88)', '#ffd83d', 4);
  drawOutlinedText(ctx, 'FINAL STANDINGS', sx + 22, sy + 30, 26, '#ffd83d', 'left');
  drawOutlinedText(ctx, race.track.name.toUpperCase(), sx + 22, sy + 58, 16, '#9ce6ff', 'left');
  const rowStart = sy + 80;
  for (let i = 0; i < race.standings.length; i++) {
    const k = race.standings[i];
    const ry = rowStart + i * 58;
    fillPanel(ctx, sx + 14, ry, sw - 28, 50, 10, k.isPlayer ? 'rgba(255,190,40,0.26)' : 'rgba(255,255,255,0.06)', k.isPlayer ? '#ffd83d' : null, 2.5);
    drawOutlinedText(ctx, ordinal(i + 1), sx + 28, ry + 25, 22, i === 0 ? '#ffd83d' : '#ffffff', 'left');
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(sx + 98, ry + 25, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    drawOutlinedText(ctx, k.isPlayer ? `${k.name} (YOU)` : k.name, sx + 116, ry + 25, 22, '#ffffff', 'left');
    const t = k.finished ? formatRaceTime(k.finishTime) : `LAP ${Math.min(TOTAL_LAPS, k.lap)}`;
    drawOutlinedText(ctx, t, sx + sw - 24, ry + 25, 17, '#d7e8ff', 'right');
  }
  ui.buttons.push({ id: 'restart', x: 24, y: 150, w: 412, h: 204 });
}

export function drawPauseOverlay(ctx, race, ui) {
  fillPanel(ctx, W / 2 - 190, 196, 380, 150, 20, 'rgba(10,20,38,0.92)', '#ffd83d', 5);
  drawOutlinedText(ctx, 'PAUSED', W / 2, 242, 44, '#ffd83d');
  drawOutlinedText(ctx, 'Press P or Esc to resume', W / 2, 292, 20, '#ffffff');
  drawOutlinedText(ctx, 'R restart · M sound', W / 2, 320, 17, '#9ce6ff');
  ui.buttons.push({ id: 'pause', x: W / 2 - 190, y: 196, w: 380, h: 150 });
}

export function drawTitleScreen(ctx, race, ui, width, height, tracks = null, selectedTrack = 0) {
  ctx.save();
  ctx.scale(width / W, height / H);
  ui.buttons.length = 0;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(10,22,44,0.62)');
  g.addColorStop(0.45, 'rgba(10,22,44,0.15)');
  g.addColorStop(1, 'rgba(10,22,44,0.82)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Floral wheel emblem behind title.
  ctx.save();
  ctx.translate(W / 2, 118);
  const petals = ['#ff4fa3', '#ffd83d', '#2ee6a8', '#58c7ff', '#ff7a1a', '#b44cff'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.fillStyle = petals[i];
    ctx.beginPath(); ctx.arc(Math.cos(a) * 250, Math.sin(a) * 46, 18, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  drawOutlinedText(ctx, GAME_TITLE, W / 2, 94, 92, '#ffd83d', 'center', '#26112e', 14, 900);
  drawOutlinedText(ctx, `${GAME_SUBTITLE}  ·  3 ORIGINAL CIRCUITS`, W / 2, 164, 26, '#ffffff', 'center', '#132338', 6, 800);

  fillPanel(ctx, 476, 198, 328, 70, 20, '#ff7a1a', '#fff3b0', 5);
  drawOutlinedText(ctx, 'START RACE', W / 2, 234, 36, '#ffffff', 'center', '#5a1c00', 6, 900);
  ui.buttons.push({ id: 'start', x: 476, y: 198, w: 328, h: 70 });
  drawOutlinedText(ctx, 'or press ENTER', W / 2, 290, 18, '#ffffff');

  // Three-circuit selector cards (click or keys 1, 2, 3).
  const themeList = tracks ? tracks.map((t, i) => ({ name: t.name.toUpperCase(), tag: t.tagline, accent: t.style.accent, road: t.style.rumbleA, idx: i })) : [];
  if (themeList.length) {
    themeList.forEach((t) => {
      const x = 106 + t.idx * 364;
      const sel = t.idx === selectedTrack;
      fillPanel(ctx, x, 314, 340, 88, 16, sel ? 'rgba(30,44,76,0.95)' : 'rgba(12,22,40,0.86)', sel ? '#ffd83d' : 'rgba(255,255,255,0.35)', sel ? 5 : 2.5);
      ctx.fillStyle = t.road;
      ctx.fillRect(x + 14, 328, 12, 60);
      drawOutlinedText(ctx, `${t.idx + 1} · ${t.name}`, x + 38, 342, 20, sel ? '#ffd83d' : '#ffffff', 'left');
      drawOutlinedText(ctx, t.tag, x + 38, 372, 14, '#d7e8ff', 'left');
      ui.buttons.push({ id: `track-${t.idx}`, x, y: 314, w: 340, h: 88 });
    });
  }

  // Racer colour strip.
  race.karts.forEach((k, i) => {
    const x = W / 2 - 315 + i * 90;
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(x, 428, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    drawOutlinedText(ctx, k.name, x, 450, 15, '#ffffff');
  });

  // Controls card.
  fillPanel(ctx, 24, H - 228, 590, 204, 18, 'rgba(10,20,38,0.9)', '#58c7ff', 3);
  drawOutlinedText(ctx, 'HOW TO PLAY', 48, H - 200, 22, '#9ce6ff', 'left');
  const lines = [
    ['ARROWS / WASD', 'Steer & brake (kart auto-accelerates)'],
    ['SPACE / SHIFT', 'Hold while turning to drift; release for turbo'],
    ['E / CTRL / CLICK', 'Use item   ·   R restart   ·   M sound'],
  ];
  lines.forEach(([key, text], i) => {
    drawOutlinedText(ctx, key, 48, H - 162 + i * 38, 19, '#ffd83d', 'left');
    drawOutlinedText(ctx, text, 224, H - 162 + i * 38, 18, '#ffffff', 'left');
  });
  drawOutlinedText(ctx, 'Slipstream behind rivals for free boost!', 48, H - 40, 16, '#7ef3ff', 'left');

  // Item legend card.
  fillPanel(ctx, W - 614, H - 228, 590, 204, 18, 'rgba(10,20,38,0.9)', '#2ee6a8', 3);
  drawOutlinedText(ctx, 'ITEM BOX POWER-UPS', W - 590, H - 200, 22, '#7ef3ff', 'left');
  const items = [ITEM_TYPES.TURBO, ITEM_TYPES.ORB, ITEM_TYPES.SLICK, ITEM_TYPES.SHIELD];
  items.forEach((t, i) => {
    const cx = W - 540 + i * 140;
    drawItemIcon(ctx, t, cx, H - 138, 72);
    drawOutlinedText(ctx, ITEM_DEFS[t].short, cx, H - 84, 19, ITEM_DEFS[t].accent);
    const sub = ['Turbo burst', 'Homing hit', 'Trap slick', 'Blocks hits'][i];
    drawOutlinedText(ctx, sub, cx, H - 58, 15, '#ffffff');
  });
  void ITEM_DEFS;
  ctx.restore();
}
