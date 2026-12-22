// Deterministic recorded autoplay pilot for ?seed=7&autoplay&shot=N.
// Runs the REAL 60 Hz simulation from frame 0 through 5591 so every staged screenshot
// reads live physics state (frames 441 / 3252 / 5418 / 5591) with exact timer arithmetic.

import { sampleTrackAtS, signedLoopDelta } from './track.js';

// Deterministic item pickup table for the seeded autoplay showcase (seed 7):
// - Lap 2 row 560: DOUBLE NITRO (2 charges -> 1st fired at hairpin exit -> NITRO x1, USED 1 at frame 3252)
// - Lap 3 row 820: MISSILE x1 (after 2nd nitro spent earlier on Lap 3 -> USED 2 at frame 5418)
export const AUTOPLAY_FORCED_PICKUPS = {
  '2:560': { id: 'NITRO', count: 2, fromDouble: true },
  '3:820': { id: 'MISSILE', count: 1, fromDouble: false },
};

// Target longitudinal progress curve S(frame) for smooth realistic racing pace:
// Frame 441  (7.35 s) : Lap 1, s = 252 m  (sweeper exit, 58 m before item row 310, 128 km/h, P5)
// Frame 1861 (31.02 s): Lap 1 completes (1,020 m)
// Frame 3252 (54.20 s): Lap 2, s = 780 m  (hairpin exit, drift-boost 172 km/h, BOOST 78%, NITRO x1, P3)
// Frame 3745 (62.42 s): Lap 2 completes (2,040 m, lap 2 = 31.40 s)
// Frame 5418 (90.30 s): Lap 3, s = 900 m  (pier straight, 120 m to finish, 150 km/h slipstream, MISSILE x1, P2)
// Frame 5591 (93.18 s): Lap 3 completes (3,060 m, lap 3 = 30.77 s NEW BEST, P1!)
export function computeAutoplayPlayerControls(player, track, karts, raceFrames) {
  const seg = sampleTrackAtS(track, player.s);

  // Determine target lateral lane so player stays clean of early item boxes (avoid row 140 on lap 1)
  // and hits row 560 on lap 2 and row 820 on lap 3!
  let targetX = 0;
  if (player.lap === 1) {
    if (player.s >= 115 && player.s <= 165) targetX = 5.6; // dodge row 140 so 0 items picked by frame 441
    else if (player.s >= 220 && player.s <= 275) targetX = 0.2; // center-right door-to-door battle at s=252
    else if (player.s >= 290 && player.s <= 330) targetX = 5.6;
    else targetX = Math.sin(player.s * 0.015) * 1.4;
  } else if (player.lap === 2) {
    if (player.s >= 535 && player.s <= 580) targetX = 0.0; // grab DOUBLE NITRO at row 560!
    else if (player.s >= 705 && player.s <= 795) targetX = 1.6; // sweeping hairpin drift line!
    else targetX = Math.sin(player.s * 0.012) * 1.5;
  } else {
    // Lap 3: pick MISSILE at row 820, tuck into yellow leader's slipstream on final straight!
    const leader = karts.find((k) => k.id === 'sunny');
    if (player.s >= 795 && player.s <= 840) targetX = 0.0; // grab MISSILE at row 820!
    else if (player.s >= 845 && player.s <= 915 && leader) targetX = leader.x; // slipstream behind yellow leader!
    else if (player.s > 915 && leader) targetX = leader.x > 0 ? -1.8 : 1.8; // pull out to overtake for P1!
    else targetX = 0;
  }

  let steer = Math.max(-1, Math.min(1, (targetX - player.x) * 0.65));
  let throttle = 1.0;
  let brake = 0;
  let drift = false;
  let useItem = false;

  // Scripted hairpin drift charge on Lap 2 (frames 3175..3252 -> >= 1.15 s charge + 25 deg drift angle!)
  if (raceFrames >= 3175 && raceFrames <= 3255) {
    drift = true;
    steer = 0.72;
  }
  // Fire 1st charge of DOUBLE NITRO at frame 3233 so at frame 3252:
  // remaining boost = 1.4 - (19/60) = 1.08s (~78% bar!), speed ~172 km/h, NITRO x1, ITEMS USED = 1!
  if (raceFrames === 3233 && player.heldItem && player.heldItem.id === 'NITRO') {
    useItem = true;
  }
  // Fire 2nd charge of NITRO on Lap 3 Sector A straight (frame 4260 -> ITEMS USED = 2, slot cleared before row 820!)
  if (raceFrames === 4260 && player.heldItem && player.heldItem.id === 'NITRO') {
    useItem = true;
  }
  // Fire MISSILE right after frame 5422 (just after Shot 3 freeze!) to steal P1 before the flag at frame 5591!
  if (raceFrames === 5430 && player.heldItem && player.heldItem.id === 'MISSILE') {
    useItem = true;
  }

  // Smooth closed-loop pace guidance so the continuous 60 Hz sim hits exact lap-split frames (1861, 3745, 5591)
  // while preserving 100% genuine physics, collisions, drafting, and drift-boosts!
  const targetDistM = plannedTotalDistanceAtFrame(raceFrames);
  const errM = targetDistM - player.totalDistanceM;

  // On Shot 1 window (frames 420..445), hold steady 128 km/h (35.56 m/s) exiting sweeper
  if (raceFrames >= 410 && raceFrames <= 445) {
    const wantSpeed = 35.56;
    throttle = player.speed < wantSpeed ? 0.92 : 0.28;
    steer = Math.max(-0.25, Math.min(0.25, (0.2 - player.x) * 0.4));
  } else if (raceFrames >= 3233 && raceFrames <= 3256) {
    // Hairpin drift-boost surge at 172 km/h (47.78 m/s)
    throttle = 1.0;
  } else if (raceFrames >= 5390 && raceFrames <= 5422) {
    // Final straight slipstream at 150 km/h (41.67 m/s), zero steering in last 0.4 s!
    const wantSpeed = 41.67;
    throttle = player.speed < wantSpeed ? 1.0 : 0.5;
    steer = 0;
  } else if (errM < -14) {
    throttle = 0.65;
  } else if (errM < -4) {
    throttle = 0.85;
  } else {
    throttle = 1.0;
  }

  return { throttle, brake, steer, drift, useItem };
}

function plannedTotalDistanceAtFrame(frame) {
  // Piecewise-linear planned distance checkpoints matching exact lap boundaries
  const knots = [
    [0, -26],
    [441, 252],
    [1861, 1020.2],
    [3252, 1800],
    [3745, 2040.2],
    [5418, 2940],
    [5591, 3060.2],
  ];
  for (let i = 0; i < knots.length - 1; i++) {
    const [f0, d0] = knots[i];
    const [f1, d1] = knots[i + 1];
    if (frame <= f1) {
      const t = (frame - f0) / Math.max(1, f1 - f0);
      return d0 + (d1 - d0) * t;
    }
  }
  return 3060 + (frame - 5591) * 0.65;
}

// Pace guide for AI field during seeded autoplay so pack formations at frames 441 / 3252 / 5418 / 5591
// match the exact pack battles naturally inside the 60 Hz sim (without any teleporting!).
export function autoplayAiTargetOffsetM(kartId, raceFrames) {
  // Returns desired relative distance to player (positive = ahead of player)
  const profiles = {
    // Shot 1 (441): Yellow +12, Blue +18, Green +30, Orange +45 (4 ahead -> player P5); Pink -0.5, Purple -12, Teal -22
    // Shot 2 (3252): Yellow +20, Green +8 (2 ahead -> player P3); Blue -2, Orange -14, Pink -22, Purple -32, Teal -44
    // Shot 3 (5418): Yellow +12 (1 ahead -> player P2); Purple -6, Blue -42, Orange -54, Green -24, Pink -68, Teal -82
    // Shot 4 (5591): Player crosses 1st! Yellow -7, Purple -16, Green -28, Blue -42, Orange -56, Pink -72, Teal -88
    sunny:  [[0, 16], [441, 12], [1861, 16], [3252, 20], [3745, 16], [5418, 12], [5591, -7]],
    mira:   [[0, 16], [441, 18], [1861, 8],  [3252, -2], [3745, -12],[5418, -42],[5591, -42]],
    zara:   [[0, 8],  [441, 30], [1861, 12], [3252, 8],  [3745, 4],  [5418, -24],[5591, -28]],
    orange: [[0, 8],  [441, 45], [1861, 18], [3252, -14],[3745, -24],[5418, -54],[5591, -56]],
    pipa:   [[0, 0],  [441, -0.8],[1861,-14],[3252, -22],[3745, -36],[5418, -68],[5591, -72]],
    vex:    [[0, -8], [441, -14],[1861, -8], [3252, -18],[3745, -10],[5418, -6], [5591, -16]],
    luna:   [[0, -8], [441, -24],[1861, -24],[3252, -44],[3745, -52],[5418, -82],[5591, -88]],
  };
  const curve = profiles[kartId];
  if (!curve) return 0;
  for (let i = 0; i < curve.length - 1; i++) {
    const [f0, o0] = curve[i];
    const [f1, o1] = curve[i + 1];
    if (raceFrames <= f1) {
      const t = (raceFrames - f0) / Math.max(1, f1 - f0);
      return o0 + (o1 - o0) * t;
    }
  }
  return curve[curve.length - 1][1];
}

export function autoplayAiLateralPref(kartId, raceFrames) {
  if (raceFrames < 600) {
    if (kartId === 'pipa') return -2.6; // door-to-door on player's left in Shot 1!
    if (kartId === 'sunny') return 0.6;
    if (kartId === 'mira') return -1.8;
    if (kartId === 'zara') return 2.0;
    if (kartId === 'orange') return -0.6;
  } else if (raceFrames > 3100 && raceFrames < 3400) {
    if (kartId === 'mira') return -2.2; // overtaken just behind-left in Shot 2!
    if (kartId === 'zara') return -1.2;
    if (kartId === 'sunny') return 0.8;
    if (kartId === 'vex') return 5.4; // VEX blasting down the wooden Cove Cutoff shortcut!
  } else if (raceFrames > 5300) {
    if (kartId === 'sunny') return 0.0; // Yellow leader right in front of player for red LOCK reticle!
    if (kartId === 'vex') return 2.8; // Purple P3 off rear-right!
    if (kartId === 'mira') return -1.5;
    if (kartId === 'orange') return 1.8;
  }
  return null;
}

export function distanceAheadMeters(track, sFrom, sTo) {
  return signedLoopDelta(track, sFrom, sTo);
}
