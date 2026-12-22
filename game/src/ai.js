// AI racing controller: follows apex-hugging lines, drifts through corners,
// attempts the Canyon Cove Cutoff when boosted, and uses comeback items tactically.

import { projectPointOntoTrack } from './track.js';

function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function pickAiRacingTarget(kart, track) {
  const n = track.samples.length;
  const prog = kart.trackProgress;

  // Attempt the Canyon Cove Cutoff when holding a boost item, boosting, or skilled
  const approachingShortcut = prog >= 0.56 && prog <= 0.76;
  if (approachingShortcut && (kart.aiWantShortcut || kart.boostTimer > 0.2 || kart.shieldTimer > 0)) {
    const sc = track.shortcutSamples;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < sc.length; i++) {
      const d = Math.hypot(sc[i].x - kart.x, sc[i].y - kart.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < sc.length - 4) {
      const targetPt = sc[Math.min(sc.length - 1, bestIdx + 6)];
      return { x: targetPt.x, y: targetPt.y, sharpCorner: false, onShortcut: true };
    }
  }

  // Standard racing line look-ahead along optimal apex spline
  const lookAheadSteps = 11;
  const targetIdx = (kart.sampleIndex + lookAheadSteps) % n;
  const s = track.samples[targetIdx];
  const farS = track.samples[(kart.sampleIndex + 18) % n];

  const offset = s.idealOffset * 0.72 + kart.lineOffset * 0.65;
  const x = s.x + s.nx * offset;
  const y = s.y + s.ny * offset;

  const curveDelta = Math.abs(wrapAngle(farS.angle - s.angle));
  return { x, y, sharpCorner: curveDelta > 0.42, onShortcut: false };
}

export function applyRubberBandPace(kart, playerKart) {
  if (!playerKart || kart.isPlayer) return 1.0;
  const gap = kart.totalScore - playerKart.totalScore;
  if (gap > 0.24) return 0.90;
  if (gap > 0.12) return 0.95;
  if (gap < -0.22) return 1.07;
  if (gap < -0.10) return 1.03;
  return 1.0;
}

export function decideAiItemUsage(kart, karts, dt) {
  if (!kart.heldItem || kart.spinTimer > 0) return false;
  kart.aiItemDelay -= dt;
  if (kart.aiItemDelay > 0) return false;

  if (kart.heldItem === 'TURBO_POD' || kart.heldItem === 'SUN_SHIELD') {
    return true;
  }
  if (kart.heldItem === 'FOAM_SLICK') {
    for (const rival of karts) {
      if (rival.id === kart.id) continue;
      if (Math.hypot(rival.x - kart.x, rival.y - kart.y) < 185) return true;
    }
    return kart.aiItemDelay < -1.4;
  }
  if (kart.heldItem === 'RIPPLE_ORB') {
    for (const rival of karts) {
      if (rival.id === kart.id) continue;
      const dist = Math.hypot(rival.x - kart.x, rival.y - kart.y);
      if (dist < 420 && rival.totalScore >= kart.totalScore - 0.03) return true;
    }
    return kart.aiItemDelay < -2.0;
  }
  return false;
}

export function computeAiControls(kart, track, karts, playerKart, dt, rng) {
  // Refresh shortcut decision once per lap near turn 3 exit
  if (kart.trackProgress > 0.52 && kart.trackProgress < 0.56) {
    const canCut = kart.heldItem === 'TURBO_POD' || kart.heldItem === 'SUN_SHIELD' || rng.nextFloat() < 0.28;
    kart.aiWantShortcut = canCut;
  }

  const target = pickAiRacingTarget(kart, track);
  const desiredAngle = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desiredAngle - kart.heading);

  const steer = Math.max(-1, Math.min(1, diff * 2.1));
  const pace = applyRubberBandPace(kart, playerKart);
  const throttle = target.sharpCorner && Math.abs(diff) > 0.72 ? 0.82 * pace : Math.min(1.04, pace);
  const drift = target.sharpCorner && Math.abs(diff) > 0.36 && kart.speed > 310;
  const useItem = decideAiItemUsage(kart, karts, dt);

  // Subtle obstacle avoidance for Foam Slicks
  let adjustSteer = steer;
  const proj = projectPointOntoTrack(track, kart.x, kart.y, kart.sampleIndex);
  if (proj.distance > track.halfWidth * 0.92 && !target.onShortcut) {
    adjustSteer = Math.max(-1, Math.min(1, steer * 1.15));
  }

  return {
    throttle: Math.min(1, throttle),
    brake: 0,
    steer: adjustSteer,
    drift,
    useItem,
  };
}
