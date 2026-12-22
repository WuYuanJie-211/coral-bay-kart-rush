// 7 rival AI drivers for Coral Bay Kart Rush:
// Curvature-limited corner speed sqrt(18/k), scripted drifts on tight bends (R < 26 m),
// rule-based item usage, and strict AI-only linear rubber-banding (+6% behind / -4% ahead).

import { PHYSICS_CONFIG } from './config.js';
import { sampleTrackAtS, signedLoopDelta } from './track.js';

// Linear AI-only rubber-banding:
// 0 -> +6% as AI falls 40..120 m behind player; 0 -> -4% as AI leads 60..160 m ahead.
export function computeAiRubberBand(kart, playerKart) {
  if (!playerKart || kart.isPlayer) return 1.0;
  const deltaM = kart.totalDistanceM - playerKart.totalDistanceM;
  if (deltaM < -PHYSICS_CONFIG.aiRubberBehindStartM) {
    const frac = Math.min(
      1,
      (-deltaM - PHYSICS_CONFIG.aiRubberBehindStartM) /
        (PHYSICS_CONFIG.aiRubberBehindMaxM - PHYSICS_CONFIG.aiRubberBehindStartM),
    );
    return 1.0 + PHYSICS_CONFIG.aiRubberBehindMaxBonus * frac;
  }
  if (deltaM > PHYSICS_CONFIG.aiRubberAheadStartM) {
    const frac = Math.min(
      1,
      (deltaM - PHYSICS_CONFIG.aiRubberAheadStartM) /
        (PHYSICS_CONFIG.aiRubberAheadMaxM - PHYSICS_CONFIG.aiRubberAheadStartM),
    );
    return 1.0 - PHYSICS_CONFIG.aiRubberAheadMaxPenalty * frac;
  }
  return 1.0;
}

export function decideAiItemUse(kart, karts, track, dt) {
  if (!kart.heldItem || kart.spinTimer > 0) return false;
  kart.aiItemCooldown -= dt;
  if (kart.aiItemCooldown > 0) return false;

  const id = kart.heldItem.id;
  if (id === 'NITRO') {
    const seg = sampleTrackAtS(track, kart.s);
    return Math.abs(seg.curvature) < 0.015;
  }
  if (id === 'MISSILE') {
    for (const rival of karts) {
      if (rival.id === kart.id) continue;
      const ahead = signedLoopDelta(track, kart.s, rival.s);
      if (ahead >= 15 && ahead <= 120) return true;
    }
    return false;
  }
  if (id === 'OIL') {
    for (const rival of karts) {
      if (rival.id === kart.id) continue;
      const behind = signedLoopDelta(track, rival.s, kart.s);
      if (behind >= 4 && behind <= 20) return true;
    }
    return false;
  }
  return false;
}

export function computeAiControls(kart, track, karts, playerKart, dt, rng) {
  const segNow = sampleTrackAtS(track, kart.s);
  const segLook = sampleTrackAtS(track, kart.s + 16);

  // Target lateral racing line (hug inside apex on bends, occasional Cove Cutoff shortcut!)
  if (segNow.s > 470 && segNow.s < 490) {
    kart.aiWantShortcut = kart.boostTimer > 0 || rng.nextFloat() < 0.30;
  }

  let targetX = kart.lanePref;
  if (segLook.hasShortcut && kart.aiWantShortcut) {
    targetX = 5.4;
  } else if (Math.abs(segLook.curvature) > 0.015) {
    targetX = Math.sign(segLook.curvature) * 2.8 + kart.lanePref * 0.35;
  }

  const dx = targetX - kart.x;
  const steer = Math.max(-1, Math.min(1, dx * 0.42));

  // Curvature corner speed limit sqrt(18 / |k|)
  const absK = Math.abs(segLook.curvature);
  const cornerSpeed = absK > 0.012 ? Math.sqrt(18 / absK) : PHYSICS_CONFIG.baseTopSpeedMs;
  const throttle = kart.speed > cornerSpeed + 3 ? 0.72 : 1.0;
  const drift = absK > 0.036 && kart.speed > 26; // R < 27m -> deliberate corner drift
  const useItem = decideAiItemUse(kart, karts, track, dt);

  return {
    throttle,
    brake: 0,
    steer,
    drift,
    useItem,
    paceMult: computeAiRubberBand(kart, playerKart),
  };
}
