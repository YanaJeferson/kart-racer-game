import { SEG_LEN, ROAD_WIDTH, DRAW_DISTANCE, FOG_DENSITY, ITEM_ORDER } from './config.js';
import { clamp, mod, makeRng, lerp } from './utils.js';

const CONTROL_POINTS = [
  [0, -9800], [5400, -10200], [10200, -7600], [12600, -2200],
  [9300, 2300], [12800, 6500], [8800, 10900], [2400, 9000],
  [-1700, 11600], [-8100, 9400], [-10800, 3800], [-6200, 600],
  [-9800, -2600], [-6400, -7600],
];

const START_INDEX = 34;
export const START_SEG_INDEX = START_INDEX;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function sampleClosedSpline(points, count) {
  const dense = [];
  const spans = points.length;
  const perSpan = 240;
  for (let s = 0; s < spans; s++) {
    const p0 = points[(s - 1 + spans) % spans];
    const p1 = points[s];
    const p2 = points[(s + 1) % spans];
    const p3 = points[(s + 2) % spans];
    for (let k = 0; k < perSpan; k++) dense.push(catmullRom(p0, p1, p2, p3, k / perSpan));
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    while (j < dense.length - 1 && cum[j + 1] < target) j++;
    const spanLen = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / spanLen;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    out.push({ x: lerp(a[0], b[0], f), z: lerp(a[1], b[1], f) });
  }
  return out;
}

function makeSegment(index, y1, y2) {
  return {
    index,
    curve: 0,
    p1: { world: { x: 0, y: y1, z: index * SEG_LEN }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } },
    p2: { world: { x: 0, y: y2, z: (index + 1) * SEG_LEN }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } },
    clip: 0,
    visible: false,
    props: [],
    boxes: [],
    pads: [],
    checker: false,
    gantry: false,
    bannerText: '',
    gridBox: null,
    shortcut: false,
    gapLeft: false,
    archLeft: false,
  };
}

function addBoostPad(seg, x, w = 0.46) {
  seg.pads.push({ x, w });
}

function decorateTrack(track, rng) {
  const { segments, count } = track;
  // Start/finish checkers and the big start gantry just behind it so racers drive under it.
  for (let k = -1; k <= 1; k++) segments[mod(START_INDEX + k, count)].checker = true;
  segments[START_INDEX].gantry = true;
  segments[START_INDEX].bannerText = 'START · FINISH';
  // Two scenic overhead arches further round.
  for (const [idx, label] of [[Math.floor(count * 0.28), 'SOLARA BLOOM GP'], [Math.floor(count * 0.66), 'DRIFT FESTIVAL']]) {
    segments[idx].gantry = true;
    segments[idx].bannerText = label;
  }
  // Item box rows: 4 lanes each, generous spacing, plus two right after the start straight.
  const boxIndices = new Set([START_INDEX + 8, START_INDEX + 16, START_INDEX + 44]);
  for (let k = 0; k < 24; k++) boxIndices.add(mod(Math.floor(70 + (k * (count - 140)) / 24), count - 20));
  for (const idx of boxIndices) {
    for (const lane of [-0.86, -0.34, 0.34, 0.86]) {
      segments[idx].boxes.push({ x: lane, cooldown: 0, phase: (lane + idx) * 0.7, laneOverride: true });
    }
  }
  // Boost pads on straights and trackside edges.
  for (let k = 0; k < 30; k++) {
    const idx = mod(Math.floor(48 + (k * (count - 90)) / 30), count - 8);
    const lane = k % 2 === 0 ? 0.45 : -0.45;
    addBoostPad(segments[idx], lane, 0.44);
  }
  // Shortcut: a carved left-side fast lane behind a barrier gap, full of boost pads and shortcut signs.
  const sStart = Math.floor(count * 0.21);
  const sLen = Math.floor(count * 0.065);
  for (let k = -4; k < sLen + 4; k++) {
    const seg = segments[mod(sStart + k, count)];
    seg.gapLeft = true;
    seg.shortcut = k >= 0 && k < sLen;
    if (seg.shortcut && k % 11 === 4) addBoostPad(seg, -1.42, 0.4);
  }
  segments[mod(sStart - 10, count)].archLeft = true;
  for (let k = 0; k < 5; k++) {
    const seg = segments[mod(sStart + k * 14, count)];
    seg.props.push({ type: 'chevron', offset: -2.05, variant: 2 });
  }
  for (let idx = 0; idx < count; idx++) {
    const seg = segments[idx];
    const props = seg.props;
    if (idx % 4 === 0) {
      props.push({ type: 'bloom', offset: -1.9 - (idx % 3) * 0.35, variant: idx % 4 });
      props.push({ type: 'bloom', offset: 1.95 + (idx % 4) * 0.3, variant: (idx + 1) % 4 });
    }
    if (idx % 11 === 3) {
      props.push({ type: 'tree', offset: -2.8 - (idx % 5) * 0.25, variant: idx % 3 });
      props.push({ type: 'tree', offset: 2.75 + (idx % 6) * 0.22, variant: (idx + 1) % 3 });
    }
    if (idx % 17 === 5 && Math.abs(seg.curve) > 0.9) {
      const dir = seg.curve > 0 ? 1 : -1;
      props.push({ type: dir > 0 ? 'chevron' : 'chevronL', offset: dir > 0 ? 1.55 : -1.55, variant: 0 });
    }
    if (idx % 23 === 9) {
      props.push({ type: 'lamp', offset: -1.45, variant: 0 });
      props.push({ type: 'lamp', offset: 1.45, variant: 1 });
    }
  }
  void rng;
}

export function buildCircuit() {
  const count = 1320;
  const pts = sampleClosedSpline(CONTROL_POINTS, count);
  const rng = makeRng(90210);
  const segments = [];
  const headings = [];
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    headings.push(Math.atan2(b.x - a.x, b.z - a.z));
  }
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const t1 = (i + 1) / count;
    const y1 = 780 * Math.sin(2 * Math.PI * t) + 340 * Math.sin(6 * Math.PI * t + 1.1) + 160 * Math.sin(10 * Math.PI * t + 2.3);
    const y2 = 780 * Math.sin(2 * Math.PI * t1) + 340 * Math.sin(6 * Math.PI * t1 + 1.1) + 160 * Math.sin(10 * Math.PI * t1 + 2.3);
    const seg = makeSegment(i, y1, y2);
    let dh = headings[(i + 1) % count] - headings[i];
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    seg.curve = clamp(dh * 185, -6.5, 6.5);
    seg.heading = headings[i];
    seg.mapX = pts[i].x;
    seg.mapZ = pts[i].z;
    segments.push(seg);
  }
  // Minimap normalised outline from the closed spline points.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const span = Math.max(maxX - minX, maxZ - minZ);
  const minimapPoints = [];
  for (let i = 0; i < count; i += 6) {
    minimapPoints.push({ u: (pts[i].x - (minX + maxX) / 2) / span, v: (pts[i].z - (minZ + maxZ) / 2) / span });
  }
  const track = {
    name: 'Solara Gardens',
    segments,
    count,
    length: count * SEG_LEN,
    startIndex: START_INDEX,
    startS: START_INDEX * SEG_LEN,
    minimapPoints,
    gridSlots: computeGridSlots(count, START_INDEX),
  };
  decorateTrack(track, rng);
  // Painted starting-grid slots on the asphalt (clear visual grid behind the finish line).
  for (const slot of track.gridSlots) {
    const idx = mod(Math.floor(slot.s / SEG_LEN), count);
    segments[idx].gridBox = { x: slot.x, w: 0.44 };
    segments[mod(idx - 1, count)].gridBox = { x: slot.x, w: 0.44 };
  }
  return track;
}

export function computeGridSlots(count, startIndex) {
  // Staggered two-column grid behind the start line; index 0 is pole, index 7 is the player (back row).
  const rows = [
    { r: 0, xs: [-0.68, 0.12] },
    { r: 1, xs: [-0.12, 0.68] },
    { r: 2, xs: [-0.68, 0.12] },
    { r: 3, xs: [0.62, -0.24] },
  ];
  const slots = [];
  for (const row of rows) {
    const back = (row.r + 1) * 1040 + 620;
    slots.push({ s: startIndex * SEG_LEN - back, x: row.xs[0] });
    slots.push({ s: startIndex * SEG_LEN - back, x: row.xs[1] });
  }
  void count;
  return slots;
}

export function findSegment(track, s) {
  const idx = mod(Math.floor(s / SEG_LEN), track.count);
  return track.segments[idx];
}

export function trackHeightAt(track, s) {
  const seg = findSegment(track, s);
  const pct = ((s % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  return lerp(seg.p1.world.y, seg.p2.world.y, pct);
}

export function trackCurveAt(track, s) {
  const seg = findSegment(track, s);
  return seg.curve;
}

export function isOnShortcutLane(track, s, lateralX) {
  const seg = findSegment(track, s);
  return seg.shortcut && lateralX < -0.96 && lateralX > -1.88;
}

export function exponentialFog(distanceRatio, density = FOG_DENSITY) {
  return 1 / Math.pow(Math.E, distanceRatio * distanceRatio * density);
}

export function projectPoint(point, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  const cz = point.camera.z > 1 ? point.camera.z : 1;
  point.screen.scale = cameraDepth / cz;
  point.screen.x = Math.round(width / 2 + (point.screen.scale * point.camera.x * width) / 2);
  point.screen.y = Math.round(height / 2 - (point.screen.scale * point.camera.y * height) / 2);
  point.screen.w = Math.round((point.screen.scale * roadWidth * width) / 2);
}

export function drawDistance() {
  return DRAW_DISTANCE;
}
