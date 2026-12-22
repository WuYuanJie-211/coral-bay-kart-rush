// Central configuration, daylight coastal palette, racer roster, items, and physics tuning.

export const GAME_TITLE = 'SOLARIS GP';
export const TRACK_NAME = 'CORAL SUNWAY';
export const TOTAL_LAPS = 3;
export const FIXED_DT = 1 / 60;

export const WORLD_BOUNDS = {
  width: 3200,
  height: 2240,
};

export const PALETTE = {
  oceanDeep: '#189ab4',
  oceanMid: '#24b8d4',
  oceanShallow: '#58d8e8',
  oceanFoam: '#e9fbff',
  sandLight: '#fae1a5',
  sandWarm: '#f0c975',
  sandEdge: '#e0b158',
  grassLight: '#6ad156',
  grassStripe: '#5ec44b',
  grassShadow: '#46a33a',
  cliffTop: '#d98a5b',
  cliffShade: '#b86840',
  asphalt: '#3e4756',
  asphaltLight: '#495364',
  racingGroove: 'rgba(28, 33, 42, 0.34)',
  curbRed: '#ff3b30',
  curbWhite: '#fff9f0',
  curbShadow: 'rgba(20, 28, 40, 0.25)',
  boardwalk: '#d89d58',
  boardwalkDark: '#b37838',
  hudInk: '#132030',
  hudCream: '#fffdf7',
  hudGold: '#ffb703',
  hudCyan: '#00c6ff',
  hudCoral: '#ff4757',
};

export const PHYSICS_CONFIG = {
  maxSpeed: 540,
  reverseMax: -140,
  accel: 490,
  brakeDecel: 640,
  coastDrag: 175,
  steerRate: 2.55,
  driftSteerBonus: 1.38,
  driftCounterFactor: 0.42,
  driftMinSpeed: 240,
  driftLateralGrip: 3.1,
  normalLateralGrip: 10.5,
  offroadSpeedCap: 0.62,
  offroadDrag: 440,
  sandSpeedCap: 0.56,
  kartRadius: 21,
  wallBounceSpeedKeep: 0.72,
  spinDuration: 0.68,
  spinInvulnDuration: 1.55,
  boostPadSpeedBonus: 205,
  boostPadDuration: 0.68,
};

export const DRIFT_TIERS = [
  { id: 1, minTime: 0.45, boostSpeed: 135, boostDuration: 0.55, sparkColor: '#29e7ff', coreColor: '#ffffff', label: 'MINI TURBO' },
  { id: 2, minTime: 1.10, boostSpeed: 190, boostDuration: 0.92, sparkColor: '#ff8c1a', coreColor: '#fff4a8', label: 'SUPER TURBO' },
  { id: 3, minTime: 1.85, boostSpeed: 245, boostDuration: 1.30, sparkColor: '#ff2e97', coreColor: '#ffe0f5', label: 'ULTRA TURBO' },
];

export const RACER_ROSTER = [
  { id: 'sol', name: 'SOL', number: 1, isPlayer: true, body: '#ff3838', accent: '#ffffff', trim: '#b81414', helmet: '#ffd60a', visor: '#1a2738', aiSkill: 1.0, lineOffset: 0 },
  { id: 'mira', name: 'MIRA', number: 2, isPlayer: false, body: '#0077ff', accent: '#7cf3ff', trim: '#0049a8', helmet: '#ffffff', visor: '#10243d', aiSkill: 0.99, lineOffset: -18 },
  { id: 'kai', name: 'KAI', number: 3, isPlayer: false, body: '#ffb703', accent: '#1d3557', trim: '#c77d00', helmet: '#ff4757', visor: '#152236', aiSkill: 0.96, lineOffset: 18 },
  { id: 'zara', name: 'ZARA', number: 4, isPlayer: false, body: '#00c46a', accent: '#d8ff66', trim: '#007d42', helmet: '#ffd166', visor: '#142a22', aiSkill: 0.94, lineOffset: -28 },
  { id: 'vex', name: 'VEX', number: 5, isPlayer: false, body: '#a84cff', accent: '#ffd6ff', trim: '#661fb0', helmet: '#48f0c7', visor: '#1f1536', aiSkill: 0.92, lineOffset: 26 },
  { id: 'roco', name: 'ROCO', number: 6, isPlayer: false, body: '#ff7b00', accent: '#fff4d6', trim: '#b54a00', helmet: '#4cc9f0', visor: '#241a14', aiSkill: 0.90, lineOffset: -8 },
];

export const ITEM_TYPES = {
  TURBO_POD: {
    id: 'TURBO_POD',
    name: 'TURBO POD',
    shortName: 'TURBO',
    color: '#ff6b00',
    glow: '#ffd166',
    boostSpeed: 235,
    boostDuration: 1.35,
  },
  RIPPLE_ORB: {
    id: 'RIPPLE_ORB',
    name: 'RIPPLE ORB',
    shortName: 'ORB',
    color: '#00c6ff',
    glow: '#9bf6ff',
    speed: 820,
    lifetime: 3.4,
    radius: 17,
  },
  FOAM_SLICK: {
    id: 'FOAM_SLICK',
    name: 'FOAM SLICK',
    shortName: 'FOAM',
    color: '#20df99',
    glow: '#caffbf',
    radius: 26,
    lifetime: 18.0,
  },
  SUN_SHIELD: {
    id: 'SUN_SHIELD',
    name: 'SUN SHIELD',
    shortName: 'SHIELD',
    color: '#ffb703',
    glow: '#fff3b0',
    duration: 3.8,
    speedBonus: 155,
  },
};

export const RACE_CONFIG = {
  countdownSeconds: 3.0,
  itemBoxRespawnSeconds: 4.0,
  checkpointCount: 8,
  shortcutLabel: 'COVE CUTOFF',
};
