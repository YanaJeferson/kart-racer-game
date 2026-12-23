export const SEG_LEN = 200;
export const ROAD_WIDTH = 2000;
export const CAMERA_HEIGHT = 1060;
export const CAMERA_DEPTH = 1 / Math.tan((32 * Math.PI) / 180);
export const DRAW_DISTANCE = 210;
export const FOG_DENSITY = 3.2;

export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

export const KART_STATS = {
  maxSpeed: 11600,
  accel: 5600,
  brake: 9800,
  coast: 2200,
  handling: 2.05,
  offroadFactor: 0.52,
  centrifugal: 0.62,
  kartLength: 560,
  wallLimit: 1.92,
};

export const DRIFT_CONFIG = {
  minSpeedRatio: 0.4,
  chargeRate: 1.05,
  tierTimes: [0.75, 1.6, 2.6],
  boostTimes: [0.9, 1.5, 2.3],
  sparkColors: ['#58c7ff', '#ff9d2e', '#d56bff'],
};

export const BOOST_CONFIG = {
  padDuration: 1.1,
  turboDuration: 2.1,
  speedMultiplier: 1.42,
  accelMultiplier: 2.2,
};

export const ITEM_TYPES = {
  TURBO: 'turbo',
  ORB: 'orb',
  SLICK: 'slick',
  SHIELD: 'shield',
};

export const ITEM_ORDER = ['turbo', 'orb', 'slick', 'shield'];

export const ITEM_DEFS = {
  turbo: { name: 'Blaze Pod', short: 'TURBO', color: '#ff8a1e', accent: '#ffe680', kindLabel: 'BOOST' },
  orb: { name: 'Seeker Bloom', short: 'ORB', color: '#b44cff', accent: '#f3c6ff', kindLabel: 'HOMING' },
  slick: { name: 'Gel Slick', short: 'SLICK', color: '#2ee6a8', accent: '#c6ffea', kindLabel: 'TRAP' },
  shield: { name: 'Prism Shield', short: 'AEGIS', color: '#33c4ff', accent: '#d9f6ff', kindLabel: 'GUARD' },
};

export const RACER_DEFS = [
  { name: 'Sol', color: '#ff7a1a', light: '#ffc46b', dark: '#a83200', helmet: '#ffe066', accent: '#ffffff' },
  { name: 'Mira', color: '#2f7bff', light: '#86b8ff', dark: '#123a94', helmet: '#d9ecff', accent: '#ffd166' },
  { name: 'Bram', color: '#18b95a', light: '#7df2ab', dark: '#0b6b31', helmet: '#fff6d6', accent: '#ffe066' },
  { name: 'Kiko', color: '#9b4dff', light: '#cfa6ff', dark: '#4d159e', helmet: '#f3e6ff', accent: '#7ef3ff' },
  { name: 'Zed', color: '#00c4d6', light: '#7ef2ff', dark: '#00626e', helmet: '#12313a', accent: '#ffe066' },
  { name: 'Luma', color: '#ff4fa3', light: '#ffa6d2', dark: '#9c1156', helmet: '#fff0f7', accent: '#fff275' },
  { name: 'Puck', color: '#8ce600', light: '#d2ff7a', dark: '#487d00', helmet: '#203000', accent: '#ffffff' },
  { name: 'Onyx', color: '#ff3b4e', light: '#ff8e98', dark: '#8a0c19', helmet: '#ffffff', accent: '#111111' },
];

export const TRACK_NAME = 'SOLARA GARDENS';
export const GAME_TITLE = 'DRIFT BLOOM';
export const GAME_SUBTITLE = 'GRAND PRIX';

export const TRACK_STYLE = {
  skyTop: '#3f9bff',
  skyMid: '#9fdcff',
  skyBottom: '#ffefc9',
  sun: '#fff6c9',
  grassA: '#35b24a',
  grassB: '#2ea542',
  vergeA: '#7ed957',
  vergeB: '#72cc4e',
  roadA: '#5b6372',
  roadB: '#545c6a',
  rumbleA: '#ff4b3e',
  rumbleB: '#fff7ea',
  lane: '#fff3b0',
  dirtA: '#e6b263',
  dirtB: '#dc9f4e',
  fog: '#cdeaff',
};

export const SHOT_FILE_PLAN = [
  { file: '1-grid.jpg', scene: 'grid' },
  { file: '2-race.jpg', scene: 'race' },
  { file: '3-items.jpg', scene: 'items' },
  { file: '4-finish.jpg', scene: 'finish' },
];
