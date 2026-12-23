import { SEG_LEN, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH, DRAW_DISTANCE, TRACK_STYLE, ITEM_DEFS } from './config.js';
import { clamp, lerp, mod, roundRectPath, drawOutlinedText } from './utils.js';
import { findSegment, trackHeightAt, projectPoint, exponentialFog } from './track.js';
import { buildKartSprite, getItemBoxSprite, getPropSprite, drawKartOnScreen } from './sprites.js';
import { itemDisplayIconType, itemDef } from './items.js';

export function renderFrame(ctx, race, width, height, camOpts = {}) {
  const track = race.track;
  const player = race.player;
  const camOffsetZ = camOpts.cameraS !== undefined ? camOpts.cameraS - player.s : (camOpts.camOffsetZ ?? -1150);
  const position = mod(player.s + camOffsetZ, track.length);
  const baseSegment = findSegment(track, position);
  const basePercent = (mod(position, SEG_LEN)) / SEG_LEN;
  const lateralX = camOpts.x ?? player.x;
  const camHeight = (camOpts.heightScale ?? 1) * CAMERA_HEIGHT;
  const playerY = trackHeightAt(track, mod(player.s - 200, track.length));

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  drawSkyAndHorizon(ctx, race, width, height, track.style);

  // Group drift skid marks by road segment for the road pass.
  const marksBySeg = new Map();
  for (const m of race.skidMarks || []) {
    if (m.life <= 0) continue;
    const segIdx = mod(Math.floor(m.s / SEG_LEN), track.count);
    if (!marksBySeg.has(segIdx)) marksBySeg.set(segIdx, []);
    marksBySeg.get(segIdx).push(m);
  }

  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  let maxy = height;
  const baseIdx = baseSegment.index;

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = track.segments[mod(baseIdx + n, track.count)];
    const looped = seg.index < baseIdx;
    const cameraZ = position - (looped ? track.length : 0);
    projectPoint(seg.p1, lateralX * ROAD_WIDTH - x, playerY + camHeight, cameraZ, CAMERA_DEPTH, width, height, ROAD_WIDTH);
    projectPoint(seg.p2, lateralX * ROAD_WIDTH - x - dx, playerY + camHeight, cameraZ, CAMERA_DEPTH, width, height, ROAD_WIDTH);
    x += dx;
    dx += seg.curve;
    seg.clip = maxy;
    seg.visible = false;
    seg.viewN = n;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    drawRoadSegment(ctx, seg, width, height, track.style, marksBySeg.get(seg.index));
    seg.visible = true;
    maxy = seg.p2.screen.y;
  }

  drawTracksideSprites(ctx, race, width, height, camOpts);
  if (!camOpts.hidePlayerKart && !camOpts.drawPlayerInWorld) drawPlayerKart(ctx, race, width, height, camOpts);
  drawBoostSpeedLines(ctx, player, width, height, race.time);
  ctx.restore();
}

export function drawSkyAndHorizon(ctx, race, width, height, style = TRACK_STYLE) {
  const sky = style.skyKind || 'day';
  const g = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  g.addColorStop(0, style.skyTop);
  g.addColorStop(0.55, style.skyMid);
  g.addColorStop(1, style.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  const curveShift = mod(race.player.s * 0.00012 + race.player.x * 6, 1000);
  const horizon = height * 0.5;

  if (sky === 'reef') {
    // Twilight reef stars and a bright rising moon.
    for (let i = 0; i < 48; i++) {
      const sx = mod(i * 173.7 + curveShift * 0.4, width);
      const sy = 16 + ((i * 61) % Math.round(horizon - 40));
      ctx.fillStyle = i % 5 === 0 ? '#00f5d4' : 'rgba(230,250,255,0.85)';
      ctx.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    const mx = width * 0.76;
    const my = height * 0.16;
    const halo = ctx.createRadialGradient(mx, my, 16, mx, my, 150);
    halo.addColorStop(0, 'rgba(210,252,255,0.85)');
    halo.addColorStop(0.4, 'rgba(80,230,230,0.25)');
    halo.addColorStop(1, 'rgba(80,230,230,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 160, my - 160, 320, 320);
    ctx.fillStyle = '#e6ffff';
    ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.fill();
  } else {
    // Sun with warm halo (larger and lower over the canyon at sunset).
    const sunX = width * (sky === 'sunset' ? 0.58 : 0.74) - (curveShift % 260) * 0.3;
    const sunY = height * (sky === 'sunset' ? 0.31 : 0.18);
    const sunR = sky === 'sunset' ? 62 : 38;
    const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 170);
    halo.addColorStop(0, sky === 'sunset' ? 'rgba(255,214,130,0.85)' : 'rgba(255,250,210,0.95)');
    halo.addColorStop(0.35, sky === 'sunset' ? 'rgba(255,140,80,0.35)' : 'rgba(255,240,180,0.4)');
    halo.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 180, sunY - 180, 360, 360);
    ctx.fillStyle = style.sun || '#fff6c9';
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();

    if (sky === 'day') {
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      for (let i = 0; i < 7; i++) {
        const cx = mod(i * 260 + race.player.s * 0.018, width + 320) - 160;
        const cy = 40 + ((i * 53) % 110);
        const s = 0.8 + (i % 3) * 0.35;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 70 * s, 22 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - 36 * s, cy + 8 * s, 44 * s, 18 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 42 * s, cy + 6 * s, 48 * s, 19 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (sky === 'sunset') {
    // Flat-topped canyon mesas in two parallax layers.
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer === 0 ? style.hillFar : style.hillNear;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 60);
      const step = layer === 0 ? 150 : 110;
      const off = mod(curveShift * (layer === 0 ? 5 : 9), step);
      for (let sx = -off - step; sx <= width + step; sx += step) {
        const h1 = 38 + ((Math.abs(Math.round(sx)) * 13) % 65) + layer * 14;
        ctx.lineTo(sx, horizon);
        ctx.lineTo(sx + step * 0.2, horizon - h1);
        ctx.lineTo(sx + step * 0.65, horizon - h1 * 1.05);
        ctx.lineTo(sx + step * 0.85, horizon);
      }
      ctx.lineTo(width, horizon + 60);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  // Distant hills silhouette.
  ctx.fillStyle = style.hillFar || '#7cc79b';
  ctx.beginPath();
  ctx.moveTo(0, horizon + 30);
  for (let sx = 0; sx <= width; sx += 24) {
    const y = horizon - 26 - 32 * Math.sin((sx + curveShift * 4) * 0.006) - 18 * Math.cos((sx + curveShift * 4) * 0.013);
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, horizon + 60);
  ctx.lineTo(0, horizon + 60);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = style.hillNear || '#5bb57f';
  ctx.beginPath();
  ctx.moveTo(0, horizon + 40);
  for (let sx = 0; sx <= width; sx += 20) {
    const y = horizon - 6 - 18 * Math.sin((sx + curveShift * 7) * 0.011 + 2) - 10 * Math.cos((sx + curveShift * 7) * 0.021);
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, horizon + 70);
  ctx.lineTo(0, horizon + 70);
  ctx.closePath();
  ctx.fill();
}

function quad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function lateralBand(ctx, p1, p2, a, b, hScaleA, hScaleB, height, color) {
  const s1 = p1.scale * height / 2;
  const s2 = p2.scale * height / 2;
  const x1l = p1.x + a * p1.w;
  const x1r = p1.x + b * p1.w;
  const x2l = p2.x + a * p2.w;
  const x2r = p2.x + b * p2.w;
  const y1 = p1.y - (hScaleA || 0) * s1;
  const y2 = p2.y - (hScaleB || 0) * s2;
  quad(ctx, x1l, y1, x1r, y1, x2r, y2, x2l, y2, color);
}

export function drawRoadSegment(ctx, seg, width, height, style = TRACK_STYLE, marks = null) {
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const even = seg.index % 2 === 0;

  // Grass / terrain band across the full viewport.
  quad(ctx, 0, p2.y, width, p2.y, width, p1.y, 0, p1.y, even ? style.grassA : style.grassB);
  // Verge shoulders.
  lateralBand(ctx, p1, p2, -1.42, -1.1, 0, 0, height, even ? style.vergeA : style.vergeB);
  lateralBand(ctx, p1, p2, 1.1, 1.42, 0, 0, height, even ? style.vergeA : style.vergeB);

  // Shortcut dirt lane on this circuit's shortcut side.
  if (seg.shortcut || seg.gapSide !== 0) {
    const lo = seg.gapSide < 0 ? -1.86 : 1.0;
    const hi = seg.gapSide < 0 ? -1.0 : 1.86;
    lateralBand(ctx, p1, p2, lo, hi, 0, 0, height, seg.shortcut ? (even ? style.dirtA : style.dirtB) : style.vergeA);
    if (seg.shortcut && even) {
      lateralBand(ctx, p1, p2, seg.gapSide < 0 ? -1.86 : 1.8, seg.gapSide < 0 ? -1.8 : 1.86, 0.01, 0.01, height, style.accent);
    }
  }

  // Road surface.
  lateralBand(ctx, p1, p2, -1.0, 1.0, 0, 0, height, even ? style.roadA : style.roadB);
  // Rumble curbs.
  const rumble = even ? style.rumbleA : style.rumbleB;
  lateralBand(ctx, p1, p2, -1.12, -1.0, 0, 0, height, rumble);
  lateralBand(ctx, p1, p2, 1.0, 1.12, 0, 0, height, rumble);

  // Lane dashes.
  if (even) {
    lateralBand(ctx, p1, p2, -0.035, 0.035, 0, 0, height, style.lane);
  }

  // Drift tyre marks left on the asphalt.
  if (marks && marks.length) {
    for (const m of marks) {
      ctx.globalAlpha = clamp(m.life / 6, 0, 1) * 0.42;
      for (const side of [-1, 1]) {
        const tx = m.x + side * 0.14;
        lateralBand(ctx, p1, p2, tx - 0.03, tx + 0.03, 0.003, 0.003, height, '#141824');
      }
    }
    ctx.globalAlpha = 1;
  }

  // Checkered start/finish line across the whole road.
  if (seg.checker) {
    const cells = 16;
    for (let c = 0; c < cells; c++) {
      const a = -1 + (2 * c) / cells;
      const b = -1 + (2 * (c + 1)) / cells;
      lateralBand(ctx, p1, p2, a, b, 0.002, 0.002, height, c % 2 === 0 ? '#ffffff' : '#161b26');
    }
  }

  // Starting-grid painted boxes on the asphalt.
  if (seg.gridBox) {
    const gx = seg.gridBox.x, gw = seg.gridBox.w;
    lateralBand(ctx, p1, p2, gx - gw, gx + gw, 0.008, 0.008, height, '#fffbe6');
    lateralBand(ctx, p1, p2, gx - gw + 0.08, gx + gw - 0.08, 0.012, 0.012, height, 'rgba(120,160,210,0.22)');
  }

  // Boost pads: bright chevron strips painted on the road.
  for (const pad of seg.pads) {
    lateralBand(ctx, p1, p2, pad.x - pad.w, pad.x + pad.w, 0.004, 0.004, height, even ? '#ff9d2e' : '#ffbe3d');
    lateralBand(ctx, p1, p2, pad.x - pad.w * 0.7, pad.x + pad.w * 0.7, 0.006, 0.006, height, '#fff2b2');
  }

  // Guardrails: tall, colour-blocked rails that make track edges unmistakable (with shortcut gap).
  const railA = style.rumbleA;
  if (seg.gapSide >= 0) drawGuardrail(ctx, p1, p2, -1.17, -1.11, height, even ? railA : style.rumbleB);
  if (seg.gapSide <= 0) drawGuardrail(ctx, p1, p2, 1.11, 1.17, height, even ? railA : style.rumbleB);
  if (seg.gapSide !== 0 && !seg.shortcut) {
    const lo = seg.gapSide < 0 ? -1.86 : 1.11;
    const hi = seg.gapSide < 0 ? -1.11 : 1.86;
    lateralBand(ctx, p1, p2, lo, hi, 0.003, 0.003, height, style.accent);
  }

  // Atmospheric haze in the distance.
  const fogAlpha = clamp((1 - seg.fog) * 0.85, 0, 0.85);
  if (fogAlpha > 0.01) {
    ctx.fillStyle = style.fog || 'rgba(205,234,255,0.9)';
    ctx.globalAlpha = fogAlpha;
    ctx.fillRect(0, p2.y, width, Math.max(1, p1.y - p2.y));
    ctx.globalAlpha = 1;
  }
}

function drawGuardrail(ctx, p1, p2, a, b, height, color) {
  const railWorldH = 300;
  const h1 = p1.scale * railWorldH * (height / 2);
  const h2 = p2.scale * railWorldH * (height / 2);
  const x1a = p1.x + a * p1.w, x1b = p1.x + b * p1.w;
  const x2a = p2.x + a * p2.w, x2b = p2.x + b * p2.w;
  quad(ctx, x1a, p1.y - h1, x1b, p1.y - h1, x2b, p2.y - h2, x2a, p2.y - h2, color);
}

function clipHeight(bottomY, h, clipY) {
  if (clipY === undefined || clipY <= 0) return h;
  const maxVisible = clipY - (bottomY - h);
  return clamp(Math.min(h, maxVisible), 0, h);
}

export function drawTracksideSprites(ctx, race, width, height, camOpts = {}) {
  void camOpts;
  const track = race.track;
  const player = race.player;
  const kartsBySeg = new Map();
  for (const k of race.karts) {
    if (k === player && !camOpts.drawPlayerInWorld) continue;
    const idx = mod(Math.floor(k.s / SEG_LEN), track.count);
    if (!kartsBySeg.has(idx)) kartsBySeg.set(idx, []);
    kartsBySeg.get(idx).push(k);
  }
  const slicksBySeg = new Map();
  for (const s of race.slicks) {
    const idx = mod(Math.floor(s.s / SEG_LEN), track.count);
    if (!slicksBySeg.has(idx)) slicksBySeg.set(idx, []);
    slicksBySeg.get(idx).push(s);
  }
  const orbsBySeg = new Map();
  for (const o of race.orbs) {
    const idx = mod(Math.floor(o.s / SEG_LEN), track.count);
    if (!orbsBySeg.has(idx)) orbsBySeg.set(idx, []);
    orbsBySeg.get(idx).push(o);
  }
  for (const pt of race.petals) {
    const idx = mod(Math.floor(pt.s / SEG_LEN), track.count);
    const seg = track.segments[idx];
    if (seg && seg.visible && seg.p1.screen.scale > 0) {
      const s = seg.p1.screen;
      const r = Math.max(1.2, (s.scale * 65 * width) / 2);
      ctx.fillStyle = `rgba(235,170,255,${clamp(pt.life * 1.6, 0, 1).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(s.x + pt.x * s.w, s.y - r * 6, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Iterate visible road segments from farthest to nearest (painter's order).
  const visible = [];
  for (const seg of track.segments) if (seg.visible) visible.push(seg);
  visible.sort((a, b) => b.viewN - a.viewN);

  const drawnLabels = [];
  const gantryBands = [];
  for (const seg of visible) {
    if (seg.gantry) {
      const p = seg.p1.screen;
      const span = 2.6 * p.w;
      if (span >= 8) gantryBands.push({ x: p.x - span / 2, y: p.y - p.scale * 2520 * (height / 2), w: span, h: p.scale * (2520 - 1760) * (height / 2) + 8 });
    }
  }
  for (const seg of visible) {
    const p1 = seg.p1.screen;
    const clipY = seg.clip;
    // Props.
    for (const prop of seg.props) {
      const spr = getPropSprite(prop.type, prop.variant, track.themeIndex, track.flowerPalette);
      const worldW = prop.type === 'shortcutsign' ? 2900 : prop.type === 'grandstand' ? 3600 : prop.type === 'lamp' ? 640 : prop.type === 'chevron' || prop.type === 'chevronL' ? 1250 : prop.type === 'bloom' ? 1550 : 2100;
      const w = (p1.scale * worldW * width) / 2;
      const h = (w * spr.height) / spr.width;
      if (h < 2 || w < 2) continue;
      const bottom = p1.y + h * 0.04;
      const visH = clipHeight(bottom, h, clipY);
      if (visH < h * 0.3) continue;
      const dx = p1.x + prop.offset * p1.w - w / 2;
      const dy = bottom - h;
      ctx.drawImage(spr, 0, 0, spr.width, (spr.height * visH) / h, dx, dy, w, visH);
    }

      // Item boxes (glowing floating cubes with ? faces).
    const activeBoxes = seg.boxes.filter((b) => b.cooldown <= 0);
    if (activeBoxes.length) {
      const boxSpr = getItemBoxSprite();
      for (const box of activeBoxes) {
        const bob = Math.sin(race.time * 4.2 + box.phase) * 48;
        const w = (p1.scale * 1080 * width) / 2;
        const h = w * 1.04;
        if (w < 3) continue;
        const cy = p1.y - (p1.scale * (330 + bob) * height) / 2;
        if (cy - h > clipY) continue;
        const cx = p1.x + box.x * p1.w;
        ctx.drawImage(boxSpr, cx - w / 2, cy - h / 2, w, h);
      }
    }

    // Gel Slick traps on the asphalt.
    for (const slick of slicksBySeg.get(seg.index) || []) {
      const rx = Math.max(2, (p1.scale * 560 * width) / 2);
      const cx = p1.x + slick.x * p1.w;
      ctx.fillStyle = '#0f3d33';
      ctx.beginPath(); ctx.ellipse(cx, p1.y - rx * 0.06, rx, rx * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2ee6a8';
      ctx.lineWidth = Math.max(1, rx * 0.09);
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,255,200,0.35)';
      ctx.beginPath(); ctx.ellipse(cx - rx * 0.25, p1.y - rx * 0.1, rx * 0.35, rx * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Rival karts on this segment, farthest within the segment first.
    const karts = (kartsBySeg.get(seg.index) || []).slice().sort((a, b) => {
      const pa = mod(a.s, SEG_LEN), pb = mod(b.s, SEG_LEN);
      return pb - pa;
    });
    for (const kart of karts) {
      const p2 = seg.p2.screen;
      const frac = mod(kart.s, SEG_LEN) / SEG_LEN;
      const baseX = lerp(p1.x, p2.x, frac);
      const baseY = lerp(p1.y, p2.y, frac);
      const wHalf = lerp(p1.w, p2.w, frac);
      const scale = lerp(p1.scale, p2.scale, frac);
      const kw = (scale * 1120 * width) / 2;
      const kh = kw * (196 / 280);
      if (kw < 2.5) continue;
      const cx = baseX + kart.x * wHalf;
      const bottom = baseY + kh * 0.04;
      if (bottom - kh > clipY) continue;
      const tier = kart.driftTier || 0;
      drawKartOnScreen(ctx, kart, cx, bottom, kw, kh, {
        flames: kart.boostTime > 0 ? (kart.boostKind === 'pad' ? 1.2 : 1) : 0,
        sparks: kart.drifting,
        tier: tier || 1,
        spinScaleX: kart.spinTime > 0 ? Math.cos(kart.spinAngle) : 1,
        tilt: kart.steerVisual * 0.1,
        time: race.time,
      });
      if (kw > 88 && kart.spinTime <= 0) {
        const fs = clamp(kw * 0.12, 11, 17);
        ctx.font = `bold ${Math.round(fs)}px sans-serif`;
        const tw = ctx.measureText(kart.name).width + 16;
        const lx = cx - tw / 2;
        const ly = bottom - kh - fs - 8;
        const rBox = { x: lx, y: ly, w: tw, h: fs + 6 };
        const hits = (r) => lx < r.x + r.w + 6 && lx + tw + 6 > r.x && ly < r.y + r.h + 3 && ly + fs + 6 > r.y;
        const overlaps = drawnLabels.some(hits) || gantryBands.some(hits);
        void rBox;
        if (!overlaps) {
          drawnLabels.push({ x: lx, y: ly, w: tw, h: fs + 6 });
          ctx.fillStyle = 'rgba(15,22,38,0.78)';
          roundRectPath(ctx, lx, ly, tw, fs + 6, 6);
          ctx.fill();
          ctx.fillStyle = kart.color;
          ctx.fillRect(lx + 3, ly + 3, 4, fs);
          drawOutlinedText(ctx, kart.name, lx + tw / 2 + 3, ly + (fs + 6) / 2, fs, '#ffffff', 'center', 'rgba(0,0,0,0.4)', 2, 700);
        }
      }
    }

    // Flying Seeker Bloom orbs.
    for (const orb of orbsBySeg.get(seg.index) || []) {
      const r = Math.max(3, (p1.scale * 155 * width) / 2);
      const cx = p1.x + orb.x * p1.w;
      const cy = p1.y - Math.max(r * 1.5, (p1.scale * 240 * height) / 2);
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.4);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#d88bff');
      g.addColorStop(0.7, '#9b2dff');
      g.addColorStop(1, 'rgba(155,45,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffe6ff';
      ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.25, r * 0.45, race.time * 6, 0, Math.PI * 2); ctx.stroke();
    }

    if (seg.shortcutGantry) drawShortcutLaneArch(ctx, seg, width, height, track.style, track.shortcutSide);
    if (seg.gantry) drawBannerGantry(ctx, seg, width, height, race.time, track.style);
  }
}

function drawShortcutLaneArch(ctx, seg, width, height, style, side) {
  const p = seg.p1.screen;
  const scale = p.scale;
  const a = side < 0 ? -1.92 : 0.94;
  const b = side < 0 ? -0.94 : 1.92;
  const xA = p.x + a * p.w;
  const xB = p.x + b * p.w;
  const span = xB - xA;
  if (span < 10) return;
  const roadY = p.y;
  const topY = roadY - scale * 2140 * (height / 2);
  const botY = roadY - scale * 1620 * (height / 2);
  const beamH = botY - topY;
  const legW = Math.max(2, span * 0.045);
  ctx.fillStyle = '#0b3d2e';
  ctx.fillRect(xA, topY, legW, Math.min(height - topY, roadY - topY));
  ctx.fillRect(xB - legW, topY, legW, Math.min(height - topY, roadY - topY));
  ctx.fillStyle = '#0f9d58';
  ctx.fillRect(xA - legW * 0.3, topY, span + legW * 0.6, beamH);
  ctx.strokeStyle = '#eafff3';
  ctx.lineWidth = Math.max(1.5, beamH * 0.06);
  ctx.strokeRect(xA - legW * 0.3, topY, span + legW * 0.6, beamH);
  const fontSize = Math.min(beamH * 0.62, (span * 0.88) / 8.5);
  if (fontSize > 7) drawOutlinedText(ctx, 'SHORTCUT', xA + span / 2, topY + beamH * 0.5, fontSize, '#ffffff', 'center', '#073322', Math.max(1.5, fontSize * 0.16), 900);
  void style;
}

function drawBannerGantry(ctx, seg, width, height, time, style = TRACK_STYLE) {
  const p = seg.p1.screen;
  const scale = p.scale;
  const xL = p.x - 1.3 * p.w;
  const xR = p.x + 1.3 * p.w;
  const span = xR - xL;
  if (span < 8) return;
  const topY = p.y - scale * 2520 * (height / 2);
  const botY = p.y - scale * 1760 * (height / 2);
  const beamH = botY - topY;
  const legW = Math.max(3, span * 0.022);
  ctx.fillStyle = '#203048';
  ctx.fillRect(xL, topY, legW, Math.min(p.y - topY, height - topY));
  ctx.fillRect(xR - legW, topY, legW, Math.min(p.y - topY, height - topY));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(xL, topY, legW * 0.4, Math.min(p.y - topY, height - topY));
  ctx.fillRect(xR - legW, topY, legW * 0.4, Math.min(p.y - topY, height - topY));

  // Cross beam with checkered ends and bold banner text.
  ctx.fillStyle = style.beam || '#e63946';
  ctx.fillRect(xL - legW * 0.3, topY, span + legW * 0.6, beamH);
  const bandW = span * 0.13;
  const squares = 5;
  const sqH = Math.max(2, beamH / squares);
  for (let r = 0; r < squares; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#151b28';
      const yy = topY + r * sqH;
      ctx.fillRect(xL + c * (bandW / 3), yy, bandW / 3 + 0.5, sqH + 0.5);
      ctx.fillRect(xR - bandW + c * (bandW / 3), yy, bandW / 3 + 0.5, sqH + 0.5);
    }
  }
  const fontSize = Math.max(9, Math.min(beamH * 0.58, (span - bandW * 2.2) / (seg.bannerText.length * 0.52)));
  if (fontSize > 7) {
    drawOutlinedText(ctx, seg.bannerText, xL + span / 2, topY + beamH * 0.5, fontSize, '#ffffff', 'center', '#3b0d14', Math.max(2, fontSize * 0.18), 900);
  }
  // Festive pennant bunting under the beam.
  const flags = Math.floor(span / Math.max(12, beamH * 0.65));
  const colors = ['#ffd83d', '#2ee6a8', '#58c7ff', '#ff4fa3'];
  for (let i = 0; i < flags; i++) {
    const fx = xL + span * 0.14 + (i / Math.max(1, flags)) * span * 0.72;
    const fw = span * 0.72 / Math.max(1, flags);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(fx, botY); ctx.lineTo(fx + fw * 0.85, botY); ctx.lineTo(fx + fw * 0.42, botY + beamH * 0.45); ctx.closePath();
    ctx.fill();
  }
  void time;
}

export function drawPlayerKart(ctx, race, width, height, camOpts = {}) {
  const player = race.player;
  const shake = race.screenShake > 0 ? race.screenShake * 9 : 0;
  const bounce = player.offroad ? Math.sin(player.bumpPhase) * 3.2 : Math.sin(player.bumpPhase) * 0.8;
  const cx = width * 0.5 + (camOpts.playerScreenOffsetX || 0) + player.steerVisual * -18 + (shake ? Math.sin(race.time * 80) * shake : 0);
  const bottomY = height - height * 0.055 + bounce + (camOpts.playerYOffset || 0);
  const kw = width * (camOpts.playerScale || 0.3);
  const kh = kw * (196 / 280);
  const tier = player.drifting ? Math.max(1, player.driftTier) : 1;

  // Contact shadow.
  ctx.fillStyle = 'rgba(8,12,24,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, bottomY - kh * 0.06, kw * 0.42, kh * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();

  drawKartOnScreen(ctx, player, cx, bottomY, kw, kh, {
    flames: player.boostTime > 0 ? 1.3 : 0,
    sparks: player.drifting && player.spinTime <= 0,
    tier,
    spinScaleX: player.spinTime > 0 ? Math.cos(player.spinAngle) : 1,
    tilt: player.steerVisual * 0.12 + (player.drifting ? player.driftDir * 0.13 : 0),
    time: race.time,
  });

  // Boost read: bright flame burst ring and tire marks when drifting.
  if (player.boostTime > 0) {
    ctx.strokeStyle = 'rgba(255,214,90,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, bottomY - kh * 0.2, kw * 0.46, kh * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  void buildKartSprite;
}

function drawBoostSpeedLines(ctx, player, width, height, time) {
  if (player.boostTime <= 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? 0 : 1;
    const y = ((i * 97 + time * 900) % height);
    const len = 70 + (i % 5) * 24;
    const x0 = side === 0 ? 0 : width;
    const x1 = side === 0 ? len : width - len;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y + (y - height / 2) * 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

export { itemDisplayIconType, itemDef, ITEM_DEFS };
