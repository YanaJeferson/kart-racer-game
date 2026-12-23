import { ITEM_DEFS } from './config.js';
import { clamp } from './utils.js';

const spriteCache = new Map();

export function buildKartSprite(def) {
  const key = `kart:${def.name}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = makeCanvas(280, 196);
  const ctx = c.getContext('2d');

  // Ground shadow.
  ctx.fillStyle = 'rgba(10,16,28,0.34)';
  ctx.beginPath();
  ctx.ellipse(140, 172, 112, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  const tire = (x, y, w, h) => {
    ctx.fillStyle = '#151922';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.fillStyle = '#2b3140';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 5, y + 8 + i * 15, w - 10, 4);
    ctx.fillStyle = '#68738a';
    roundRect(ctx, x + w * 0.3, y + h * 0.3, w * 0.4, h * 0.4, 4);
    ctx.fill();
  };
  // Front wheels peeking ahead, rear wheels broad in the back.
  tire(62, 64, 30, 52);
  tire(188, 64, 30, 52);
  tire(26, 106, 50, 68);
  tire(204, 106, 50, 68);

  // Side pods.
  const bodyGrad = ctx.createLinearGradient(0, 40, 0, 160);
  bodyGrad.addColorStop(0, def.light);
  bodyGrad.addColorStop(0.42, def.color);
  bodyGrad.addColorStop(1, def.dark);
  ctx.fillStyle = def.dark;
  roundRect(ctx, 52, 96, 34, 44, 10); ctx.fill();
  roundRect(ctx, 194, 96, 34, 44, 10); ctx.fill();
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, 58, 92, 26, 36, 8); ctx.fill();
  roundRect(ctx, 196, 92, 26, 36, 8); ctx.fill();

  // Chassis.
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, 84, 68, 112, 78, 18);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(20,24,40,0.55)';
  ctx.stroke();

  // Engine block behind seat.
  ctx.fillStyle = '#2c3242';
  roundRect(ctx, 102, 92, 76, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#4d566b';
  for (let i = 0; i < 4; i++) ctx.fillRect(110 + i * 15, 100, 8, 26);

  // Driver shoulders and helmet.
  ctx.fillStyle = def.color;
  roundRect(ctx, 100, 62, 80, 36, 16);
  ctx.fill();
  const helmGrad = ctx.createRadialGradient(128, 40, 6, 140, 52, 32);
  helmGrad.addColorStop(0, '#ffffff');
  helmGrad.addColorStop(0.35, def.helmet);
  helmGrad.addColorStop(1, def.dark);
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(140, 50, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(15,20,35,0.6)';
  ctx.stroke();
  ctx.fillStyle = def.accent;
  ctx.fillRect(136, 24, 8, 26);
  ctx.fillStyle = '#182236';
  roundRect(ctx, 116, 45, 48, 13, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(140,220,255,0.6)';
  ctx.fillRect(121, 47, 38, 4);

  // Rear wing / spoiler with struts and endplates.
  ctx.fillStyle = '#222838';
  ctx.fillRect(104, 118, 8, 26);
  ctx.fillRect(168, 118, 8, 26);
  const wingGrad = ctx.createLinearGradient(0, 126, 0, 152);
  wingGrad.addColorStop(0, def.color);
  wingGrad.addColorStop(1, def.dark);
  ctx.fillStyle = wingGrad;
  roundRect(ctx, 58, 124, 164, 24, 8);
  ctx.fill();
  ctx.fillStyle = def.light;
  ctx.fillRect(68, 127, 144, 5);
  ctx.fillStyle = def.dark;
  roundRect(ctx, 50, 118, 14, 36, 4); ctx.fill();
  roundRect(ctx, 216, 118, 14, 36, 4); ctx.fill();

  // Rear bumper and number badge.
  ctx.fillStyle = '#1d2230';
  roundRect(ctx, 70, 148, 140, 18, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(140, 157, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#131826';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.number || (def.id !== undefined ? def.id + 1 : 1)), 140, 158);

  // Twin exhaust pipes.
  ctx.fillStyle = '#8c97ad';
  roundRect(ctx, 84, 150, 22, 16, 5); ctx.fill();
  roundRect(ctx, 174, 150, 22, 16, 5); ctx.fill();

  spriteCache.set(key, c);
  return c;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function getItemBoxSprite() {
  const key = 'box';
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = makeCanvas(160, 170);
  const ctx = c.getContext('2d');
  const glow = ctx.createRadialGradient(80, 86, 12, 80, 86, 78);
  glow.addColorStop(0, 'rgba(120,240,255,0.55)');
  glow.addColorStop(1, 'rgba(120,240,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 160, 170);

  // Top rhombus.
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.moveTo(80, 22); ctx.lineTo(130, 46); ctx.lineTo(80, 70); ctx.lineTo(30, 46); ctx.closePath(); ctx.fill();
  // Clean single-face cube with one bold "?" so boxes read at a glance in thumbnails.
  const g1 = ctx.createLinearGradient(30, 46, 80, 140);
  g1.addColorStop(0, '#4de2ff'); g1.addColorStop(1, '#1c6be0');
  ctx.fillStyle = g1;
  ctx.beginPath(); ctx.moveTo(26, 48); ctx.lineTo(112, 48); ctx.lineTo(112, 134); ctx.lineTo(26, 134); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2586ee';
  ctx.beginPath(); ctx.moveTo(112, 48); ctx.lineTo(134, 38); ctx.lineTo(134, 122); ctx.lineTo(112, 134); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9ef2ff';
  ctx.beginPath(); ctx.moveTo(26, 48); ctx.lineTo(46, 38); ctx.lineTo(134, 38); ctx.lineTo(112, 48); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e6fbff';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(26, 48); ctx.lineTo(112, 48); ctx.lineTo(112, 134); ctx.lineTo(26, 134); ctx.closePath(); ctx.stroke();

  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0b2d63';
  ctx.strokeText('?', 69, 94);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', 69, 94);

  spriteCache.set(key, c);
  return c;
}

export function getPropSprite(type, variant = 0, themeIndex = 0, palette = null) {
  const key = `prop:${type}:${variant}:${themeIndex}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = makeCanvas(200, 250);
  const ctx = c.getContext('2d');
  ctx.lineCap = 'round';
  if (type === 'shortcutsign') {
    // Tall roadside gantry sign with big legible SHORTCUT lettering and a bold arrow.
    c.width = 520; c.height = 360;
    ctx.clearRect(0, 0, 520, 360);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(246, 176, 28, 180);
    ctx.fillStyle = '#475569';
    ctx.fillRect(250, 176, 8, 180);
    ctx.fillStyle = '#0f9d58';
    roundRect(ctx, 16, 18, 488, 164, 22); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10;
    roundRect(ctx, 26, 28, 468, 144, 16); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SHORTCUT', 236, 100);
    // Bold arrow head on the right side of the board.
    ctx.fillStyle = '#fff59d';
    ctx.beginPath();
    ctx.moveTo(398, 62); ctx.lineTo(448, 62); ctx.lineTo(448, 44); ctx.lineTo(480, 100);
    ctx.lineTo(448, 156); ctx.lineTo(448, 138); ctx.lineTo(398, 138); ctx.closePath();
    ctx.fill();
  } else if (type === 'grandstand') {
    // Sleek stadium grandstand: tiered rows of tiny spectators, cantilever roof, clean banner fascia.
    c.width = 380; c.height = 220;
    ctx.clearRect(0, 0, 380, 220);
    ctx.fillStyle = '#1f293d';
    ctx.fillRect(20, 176, 340, 18);
    for (let r = 0; r < 5; r++) {
      const ty = 166 - r * 22;
      const inset = (4 - r) * 10;
      ctx.fillStyle = r % 2 === 0 ? '#35415a' : '#3e4b66';
      ctx.fillRect(26 + inset, ty - 16, 328 - inset * 2, 20);
      const crowd = ['#ff4fa3', '#ffd83d', '#2ee6a8', '#58c7ff', '#f8fafc', '#ff7a1a', '#b44cff'];
      for (let i = 0; i < 44 - inset / 2; i++) {
        const sx = 34 + inset + i * 7.2;
        ctx.fillStyle = crowd[(i + r * 3 + variant * 2) % crowd.length];
        ctx.fillRect(sx, ty - 14, 4.5, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(sx, ty - 16, 4.5, 3);
      }
    }
    // Cantilever roof canopy.
    ctx.fillStyle = '#142036';
    ctx.fillRect(44, 56, 8, 140);
    ctx.fillRect(328, 56, 8, 140);
    ctx.fillStyle = variant === 0 ? '#e63946' : '#1d8cf2';
    ctx.beginPath(); ctx.moveTo(10, 56); ctx.lineTo(58, 22); ctx.lineTo(324, 22); ctx.lineTo(370, 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(18, 51, 344, 6);
    // Front banner fascia with checkered corners.
    ctx.fillStyle = '#0e1628';
    ctx.fillRect(22, 180, 336, 26);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#0e1628';
      ctx.fillRect(26 + k * 7, 184, 7, 9);
      ctx.fillRect(316 + k * 7, 184, 7, 9);
      ctx.fillStyle = (k + 1) % 2 === 0 ? '#ffffff' : '#0e1628';
      ctx.fillRect(26 + k * 7, 193, 7, 9);
      ctx.fillRect(316 + k * 7, 193, 7, 9);
    }
    ctx.fillStyle = '#ffd83d';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('GRAND PRIX', 190, 193);
  } else if (type === 'bloom' && themeIndex === 2) {
    // Bioluminescent reef coral glow bloom.
    const pc = (palette || ['#00f5d4', '#f72585', '#4cc9f0', '#b5179e'])[variant % 4];
    ctx.fillStyle = '#164e63';
    ctx.fillRect(94, 112, 12, 126);
    const halo = ctx.createRadialGradient(100, 76, 8, 100, 76, 96);
    halo.addColorStop(0, pc); halo.addColorStop(1, 'rgba(0,245,212,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(100, 76, 96, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pc;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(100 + Math.cos(a) * 38, 76 + Math.sin(a) * 38, 28, 18, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e0ffff';
    ctx.beginPath(); ctx.arc(100, 76, 20, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'bloom') {
    const petalColors = palette || ['#ff4fa3', '#ff8a2b', '#b44cff', '#ffe14d'];
    const pc = petalColors[variant % petalColors.length];
    ctx.fillStyle = '#2c8f3c';
    ctx.fillRect(94, 110, 12, 128);
    ctx.beginPath(); ctx.ellipse(72, 180, 28, 12, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(118, 196, 28, 12, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pc;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(100 + Math.cos(a) * 42, 74 + Math.sin(a) * 42, 30, 22, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff1a8';
    ctx.beginPath(); ctx.arc(100, 74, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e09618';
    ctx.beginPath(); ctx.arc(100, 74, 15, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'tree' && themeIndex === 1) {
    // Cinder Mesa: red-rock canyon spire and saguaro cactus.
    ctx.fillStyle = variant % 2 === 0 ? '#a83c32' : '#c6533b';
    ctx.beginPath(); ctx.moveTo(56, 236); ctx.lineTo(70, 90); ctx.lineTo(88, 52); ctx.lineTo(118, 48); ctx.lineTo(136, 92); ctx.lineTo(148, 236); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,110,0.45)';
    ctx.fillRect(86, 62, 10, 160);
    ctx.fillStyle = '#2f8f4e';
    ctx.fillRect(136, 130, 12, 70);
    ctx.fillRect(126, 142, 12, 10);
    ctx.fillRect(126, 122, 10, 28);
  } else if (type === 'tree' && themeIndex === 2) {
    // Lumen Reef: glowing crystal spire cluster.
    const colors = ['#00f5d4', '#4cc9f0', '#b5179e'];
    for (let k = 0; k < 3; k++) {
      const ox = 100 + (k - 1) * 34;
      const h = 130 - Math.abs(k - 1) * 38;
      ctx.fillStyle = colors[(k + variant) % 3];
      ctx.beginPath(); ctx.moveTo(ox - 20, 232); ctx.lineTo(ox - 16, 232 - h * 0.6); ctx.lineTo(ox, 232 - h); ctx.lineTo(ox + 16, 232 - h * 0.6); ctx.lineTo(ox + 20, 232); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.moveTo(ox, 232 - h); ctx.lineTo(ox + 16, 232 - h * 0.6); ctx.lineTo(ox + 6, 232); ctx.closePath(); ctx.fill();
    }
  } else if (type === 'tree') {
    ctx.fillStyle = '#7c4a26';
    ctx.fillRect(88, 140, 24, 100);
    const greens = ['#16794a', '#1e9653', '#249f68'];
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = greens[(layer + variant) % 3];
      const w = 76 - layer * 18;
      const y = 130 - layer * 38;
      ctx.beginPath(); ctx.moveTo(100 - w, y); ctx.lineTo(100, y - 88); ctx.lineTo(100 + w, y); ctx.closePath(); ctx.fill();
    }
  } else if (type === 'lamp') {
    ctx.fillStyle = '#283147';
    ctx.fillRect(94, 60, 12, 184);
    ctx.fillStyle = '#ffe58a';
    ctx.beginPath(); ctx.arc(100, 48, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#283147'; ctx.lineWidth = 5; ctx.stroke();
  } else if (type === 'chevron' || type === 'chevronL') {
    ctx.fillStyle = '#2b3242';
    ctx.fillRect(94, 120, 12, 124);
    ctx.fillStyle = '#ffd83d';
    roundRect(ctx, 26, 36, 148, 92, 14); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#1d2230'; ctx.stroke();
    ctx.strokeStyle = '#1d2230'; ctx.lineWidth = 16;
    ctx.beginPath();
    if (type === 'chevronL') { ctx.moveTo(86, 60); ctx.lineTo(56, 82); ctx.lineTo(86, 104); }
    else { ctx.moveTo(114, 60); ctx.lineTo(144, 82); ctx.lineTo(114, 104); }
    ctx.stroke();
    ctx.beginPath();
    if (type === 'chevronL') { ctx.moveTo(128, 60); ctx.lineTo(98, 82); ctx.lineTo(128, 104); }
    else { ctx.moveTo(72, 60); ctx.lineTo(102, 82); ctx.lineTo(72, 104); }
    ctx.stroke();
    if (type === 'chevron' && variant === 2) {
      ctx.fillStyle = '#123c25';
      roundRect(ctx, 14, 4, 172, 30, 8); ctx.fill();
      ctx.fillStyle = '#9dffb8';
      ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SHORTCUT', 100, 20);
    }
  }
  spriteCache.set(key, c);
  return c;
}

export function drawItemIcon(ctx, type, x, y, size) {
  const def = ITEM_DEFS[type];
  if (!def) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - size * 0.32, y - size * 0.32, size * 0.64, size * 0.64);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  const r = size * 0.5;
  if (type === 'turbo') {
    // Flame pod: bright capsule with a flame burst.
    ctx.fillStyle = '#ff5b1a';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.bezierCurveTo(r * 0.9, -r * 0.2, r * 0.85, r * 0.85, 0, r * 0.85);
    ctx.bezierCurveTo(-r * 0.85, r * 0.85, -r * 0.9, -r * 0.2, 0, -r * 1.05);
    ctx.fill();
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.42, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'orb') {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#f7d8ff');
    g.addColorStop(0.5, def.color);
    g.addColorStop(1, '#4c0f8f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.42, -0.5, 0, Math.PI * 2); ctx.stroke();
  } else if (type === 'slick') {
    ctx.fillStyle = '#123f36';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.22, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.65, -r * 0.1, r * 0.55, r * 0.4, 0, r * 0.4);
    ctx.bezierCurveTo(-r * 0.55, r * 0.4, -r * 0.65, -r * 0.1, 0, -r);
    ctx.fill();
  } else if (type === 'shield') {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(51,196,255,0.65)');
    g.addColorStop(1, 'rgba(20,110,220,0.9)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e6fbff'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
  void clamp;
}

export function drawKartOnScreen(ctx, kart, cx, cy, width, height, opts = {}) {
  const sprite = buildKartSprite(kart);
  const x = cx - width / 2;
  const y = cy - height;
  if (opts.flames) {
    // Boost plumes jet outward and back from both exhausts so they read in frame.
    const t = opts.time || 0;
    for (const side of [-1, 1]) {
      const bx = cx + side * width * 0.3;
      const by = y + height * 0.82;
      const flicker = 1 + 0.18 * Math.sin(t * 60 + side * 3);
      const len = width * 0.36 * flicker * (opts.flames > 1 ? 1.2 : 1);
      const ex = bx + side * len;
      const ey = by + len * 0.32;
      const grad = ctx.createLinearGradient(bx, by, ex, ey);
      grad.addColorStop(0, '#fff7b0');
      grad.addColorStop(0.4, '#ff9d1f');
      grad.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx, by - height * 0.09);
      ctx.quadraticCurveTo((bx + ex) / 2, (by + ey) / 2 - height * 0.12, ex, ey);
      ctx.quadraticCurveTo((bx + ex) / 2, (by + ey) / 2 + height * 0.12, bx, by + height * 0.09);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b9f6ff';
      ctx.beginPath();
      ctx.moveTo(bx, by - height * 0.045);
      ctx.lineTo(bx + side * len * 0.45, ey);
      ctx.lineTo(bx, by + height * 0.045);
      ctx.closePath();
      ctx.fill();
    }
  }

  const t = opts.time || 0;
  if (opts.sparks) {
    // Tyre smoke behind the wheels (drawn before the kart body).
    for (let i = 0; i < 7; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = Math.sin(i * 4.3 + t * 22) * width * 0.12;
      const px = cx + side * width * 0.38 + spread - side * i * width * 0.025;
      const py = y + height * 0.94 + (i / 7) * height * 0.24;
      ctx.fillStyle = `rgba(240,246,255,${(0.5 - i * 0.06).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, width * (0.04 + i * 0.007), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(cx, y + height * 0.5);
  const spinScaleX = opts.spinScaleX !== undefined ? opts.spinScaleX : 1;
  ctx.scale(spinScaleX, 1);
  ctx.rotate(opts.tilt || 0);
  ctx.drawImage(sprite, -width / 2, -height * 0.5, width, height);
  ctx.restore();

  // Drift sparks around rear wheels.
  if (opts.sparks) {
    const colors = ['#58c7ff', '#ff9d2e', '#d56bff'];
    const sc = colors[clamp((opts.tier || 1) - 1, 0, 2)];
    for (let i = 0; i < 22; i++) {
      const seed = i * 12.9898 + t * 40;
      const spread = ((Math.sin(seed) * 0.5 + 0.5) * 2 - 1) * width * 0.46;
      const side = i % 2 === 0 ? -1 : 1;
      const px = cx + side * width * 0.36 + spread * 0.5;
      const py = y + height * 0.86 + (Math.cos(seed * 1.7) * 0.5 + 0.5) * height * 0.3;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : sc;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, width * 0.022 * (1 + (i % 3) * 0.3)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stars orbiting a spun-out kart.
  if (kart.spinTime > 0) {
    const t = opts.time || 0;
    for (let i = 0; i < 4; i++) {
      const a = t * 9 + (i * Math.PI) / 2;
      const sx = cx + Math.cos(a) * width * 0.34;
      const sy = y - height * 0.04 + Math.sin(a) * height * 0.08;
      drawStar(ctx, sx, sy, Math.max(3, width * 0.045), '#ffe14d');
    }
  }

  // Prism Shield bubble.
  if (kart.shield) {
    const g = ctx.createRadialGradient(cx - width * 0.15, y + height * 0.3, width * 0.05, cx, y + height * 0.5, width * 0.58);
    g.addColorStop(0, 'rgba(200,250,255,0.12)');
    g.addColorStop(0.8, 'rgba(60,210,255,0.22)');
    g.addColorStop(1, 'rgba(140,240,255,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, y + height * 0.52, width * 0.58, height * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,245,255,0.85)';
    ctx.lineWidth = Math.max(2, width * 0.012);
    ctx.stroke();
  }
}

function drawStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
