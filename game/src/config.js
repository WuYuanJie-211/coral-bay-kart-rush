// Locked configuration for Coral Bay Kart Rush:
// Bright toy-plastic coastal palette (zero pure black; deep navy ink #141B34),
// 1,020 m circuit, 8 karts (player starts P5 chasing yellow leader), exact physics & item odds.

export const GAME_TITLE = 'Coral Bay Kart Rush';
export const GAME_TITLE_UPPER = 'CORAL BAY KART RUSH';
export const TRACK_NAME = 'CORAL BAY GP';
export const TOTAL_LAPS = 3;
export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;

export const TRACK_CONFIG = {
  lengthMeters: 1020,
  segmentLength: 4, // 255 segments * 4 m = 1,020 m
  roadHalfWidth: 6.0, // 12 m road width
  kerbWidth: 2.0, // 2 m kerbs each side (6..8 m)
  offroadLimit: 8.0, // beyond 8 m speed capped at 20 m/s
  wallClamp: 9.0, // hard wall clamp at 9 m from centerline
  itemRowPositions: [140, 310, 560, 820],
  itemBoxesPerRow: 5,
  itemBoxRespawnSeconds: 2.5,
  shortcutStartS: 495,
  shortcutEndS: 605,
};

// Bright toy-style daylight coastal palette (zero pure black anywhere; deep navy ink #141B34)
export const PALETTE = {
  ink: '#141B34',
  inkPanel: 'rgba(20, 27, 52, 0.78)',
  inkShadow: 'rgba(20, 27, 52, 0.24)',
  skyTop: '#4DC8F7',
  skyHorizon: '#E0F7FF',
  cloudMain: '#FFFFFF',
  cloudShade: '#E2F4FF',
  seaDeep: '#3CC5F2',
  seaLight: '#7EE6FA',
  seaFoam: '#FFFFFF',
  grassLight: '#84EC78',
  grassDark: '#6EDE66',
  sandLight: '#FFE9A8',
  sandDark: '#FAD67A',
  cliffLight: '#F7C28F',
  cliffDark: '#E6A06A',
  boardwalk: '#F8D294',
  boardwalkDark: '#E3AF62',
  roadMain: '#798BA2',
  roadAlt: '#8597AE',
  roadHaze: '#CFEFFA',
  roadEdge: '#FFFFFF',
  skidMark: '#4F5C6E',
  kerbRed: '#FF4D5A',
  kerbWhite: '#FFFFFF',
  flameOuter: '#FF5A2A',
  flameInner: '#FFB020',
  sparkL1: '#3AD8FF',
  sparkL2: '#FFB020',
  hudWhite: '#FFFFFF',
  hudYellow: '#FFD23F',
  hudCyan: '#35E0FF',
  hudRed: '#FF4D5A',
  hudGreen: '#19C98C',
};

export const PHYSICS_CONFIG = {
  baseTopSpeedMs: 40.0, // 144.0 km/h
  slipstreamCapMs: 43.1944, // 155.5 km/h (+8% cap)
  nitroCapMs: 50.0, // 180.0 km/h
  offroadCapMs: 20.0, // 72.0 km/h beyond 8 m
  reverseCapMs: -12.0,
  accelMs2: 20.0,
  brakeMs2: 45.0,
  coastDecelMs2: 11.5,
  steerRate: 2.4,
  lateralSpeedMax: 13.5,
  lateralGrip: 0.86,
  wallSpeedKeep: 0.70, // 30% speed scrub on wall hit
  kartCollisionRadius: 1.6,
  driftHopDuration: 0.12,
  driftMaxAngleDeg: 28,
  driftL1Time: 0.55,
  driftL1Duration: 0.45,
  driftL1BonusMs: 6.0,
  driftL2Time: 1.15,
  driftL2Duration: 0.90,
  driftL2BonusMs: 10.0,
  slipstreamMaxDistM: 12.0,
  slipstreamMaxLatM: 1.5,
  slipstreamBonusFrac: 0.08,
  rocketStartWindow: 0.35,
  rocketStartDuration: 0.60,
  rocketStartBonusMs: 7.5,
  missileSpinDuration: 0.90,
  oilSpinDuration: 0.70,
  spinInvulnDuration: 1.25,
  postHitDropMs: 8.0,
  aiRubberBehindStartM: 40,
  aiRubberBehindMaxM: 120,
  aiRubberBehindMaxBonus: 0.06, // +6% AI behind player
  aiRubberAheadStartM: 60,
  aiRubberAheadMaxM: 160,
  aiRubberAheadMaxPenalty: 0.04, // -4% AI ahead of player
};

// 8 distinct original racers; player KAI starts slot 4 (P5) chasing yellow leader SUNNY (#1)!
export const RACER_ROSTER = [
  { id: 'sunny', name: 'SUNNY', number: 1, isPlayer: false, body: '#FFC21F', shade: '#D99B00', stripe: '#FFFFFF', helmet: '#EF3E4A', aiSkill: 0.992, lanePref: -1.1 },
  { id: 'mira', name: 'MIRA', number: 2, isPlayer: false, body: '#2F7DF6', shade: '#1957BD', stripe: '#CFF3FF', helmet: '#FFFFFF', aiSkill: 0.980, lanePref: 1.4 },
  { id: 'zara', name: 'ZARA', number: 3, isPlayer: false, body: '#19C98C', shade: '#0D9465', stripe: '#FFF59D', helmet: '#FFD23F', aiSkill: 0.972, lanePref: -2.0 },
  { id: 'orange', name: 'ROCO', number: 4, isPlayer: false, body: '#FF8A3D', shade: '#D46017', stripe: '#FFF3D6', helmet: '#35E0FF', aiSkill: 0.964, lanePref: 2.1 },
  { id: 'kai', name: 'KAI', number: 5, isPlayer: true, body: '#EF3E4A', shade: '#B81F2C', stripe: '#FFFFFF', helmet: '#FFD23F', aiSkill: 1.000, lanePref: 0.0 },
  { id: 'pipa', name: 'PIPA', number: 6, isPlayer: false, body: '#FF5FA2', shade: '#C93273', stripe: '#FFFFFF', helmet: '#9AF2FF', aiSkill: 0.956, lanePref: -2.5 },
  { id: 'vex', name: 'VEX', number: 7, isPlayer: false, body: '#8B5CF6', shade: '#5E32C4', stripe: '#F3E8FF', helmet: '#3AD8FF', aiSkill: 0.948, lanePref: 2.4 },
  { id: 'luna', name: 'LUNA', number: 8, isPlayer: false, body: '#14B8C4', shade: '#0A838C', stripe: '#FFFFFF', helmet: '#FF8A3D', aiSkill: 0.940, lanePref: -0.6 },
];

export const ITEM_TYPES = {
  NITRO: {
    id: 'NITRO',
    label: 'NITRO',
    charges: 1,
    color: '#22D3FF',
    glow: '#B5F3FF',
    bonusMs: 10.0,
    duration: 1.4,
  },
  DOUBLE: {
    id: 'DOUBLE',
    label: 'NITRO',
    pickupLabel: 'DOUBLE NITRO',
    charges: 2,
    color: '#22D3FF',
    glow: '#FFD23F',
    bonusMs: 10.0,
    duration: 1.4,
  },
  MISSILE: {
    id: 'MISSILE',
    label: 'MISSILE',
    charges: 1,
    color: '#FF3355',
    glow: '#FFB3C1',
    speedMs: 58.0,
    lockRangeM: 60.0,
    lifeSeconds: 2.5,
  },
  OIL: {
    id: 'OIL',
    label: 'OIL',
    charges: 1,
    color: '#6D28D9',
    glow: '#D8B4FE',
    dropBehindM: 3.0,
    lifeSeconds: 25.0,
    radiusM: 1.45,
  },
};

export const ITEM_ODDS_BY_BAND = {
  front: [
    { value: 'OIL', weight: 40 },
    { value: 'NITRO', weight: 40 },
    { value: 'DOUBLE', weight: 20 },
  ],
  mid: [
    { value: 'NITRO', weight: 35 },
    { value: 'DOUBLE', weight: 20 },
    { value: 'MISSILE', weight: 25 },
    { value: 'OIL', weight: 20 },
  ],
  back: [
    { value: 'DOUBLE', weight: 35 },
    { value: 'MISSILE', weight: 35 },
    { value: 'NITRO', weight: 20 },
    { value: 'OIL', weight: 10 },
  ],
};

export const RACE_CONFIG = {
  countdownStepSeconds: 0.8,
  gridRowPitchM: 8.0,
  gridLateralM: 2.8,
  resultsDelaySeconds: 1.0,
};

// Exact locked frame staging checkpoints (100% live sim verified by scripts/validate.mjs)
export const STAGING_SPEC = {
  seed: 7,
  shot1: { frame: 441, time: '00:07.35', lap: 1, pos: 5, speedKmh: 128, boostPct: 0, item: null, itemsUsed: 0 },
  shot2: { frame: 3252, time: '00:54.20', lap: 2, pos: 3, lap1: '00:31.02', lap2: '00:23.18', best: '00:31.02', speedKmh: 172, boostPct: 78, itemId: 'NITRO', itemCount: 1, itemsUsed: 1 },
  shot3: { frame: 5418, time: '01:30.30', lap: 3, pos: 2, lap1: '00:31.02', lap2: '00:31.40', lap3: '00:27.88', best: '00:31.02', speedKmh: 150, boostPct: 0, itemId: 'MISSILE', itemCount: 1, itemsUsed: 2 },
  shot4: { frame: 5591, time: '01:33.18', lap: 3, pos: 1, lap3: '00:30.77', best: '00:30.77' },
};
