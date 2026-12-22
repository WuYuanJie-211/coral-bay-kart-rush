// Fixed 60 Hz deterministic kart physics for Coral Bay Kart Rush:
// Base top speed 40 m/s (144 km/h), slipstream 155.5 km/h (+8%), nitro cap 180 km/h,
// hop-and-hold 2-level drift charge mini-turbo, wall clamp 9 m, kart circle collisions,
// single-spin hit handling, and exact frame-integer lap splits.

import {
  PHYSICS_CONFIG,
  RACE_CONFIG,
  TOTAL_LAPS,
  TRACK_CONFIG,
} from './config.js';
import { sampleTrackAtS, signedLoopDelta, wrapS } from './track.js';

export function createKartState(racerDef, gridSlot, track) {
  // 2x4 starting grid behind Start/Finish gantry (player KAI in slot 4 => P5!)
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -1 : 1;
  const startS = wrapS(track, track.totalLen - (10 + row * RACE_CONFIG.gridRowPitchM));
  const startX = col * RACE_CONFIG.gridLateralM;

  return {
    id: racerDef.id,
    name: racerDef.name,
    number: racerDef.number,
    isPlayer: racerDef.isPlayer,
    body: racerDef.body,
    shade: racerDef.shade,
    stripe: racerDef.stripe,
    helmet: racerDef.helmet,
    aiSkill: racerDef.aiSkill,
    lanePref: racerDef.lanePref,

    // Track-space kinematics (exact meters & m/s)
    s: startS,
    x: startX,
    vx: 0,
    speed: 0, // m/s
    speedKmh: 0,
    topSpeedReachedKmh: 0,
    steerVisual: 0,

    // Drift, hop, slipstream & boost state
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftLevel: 0,
    driftAngleDeg: 0,
    hopTimer: 0,
    hopHeight: 0,
    drafting: false,
    draftFactor: 0,
    boostTimer: 0,
    boostMaxDuration: 1.0,
    boostBonusMs: 0,
    boostPct: 0,
    padCooldown: 0,

    // Items & spin state
    heldItem: null, // null or { id: 'NITRO'|'DOUBLE'|'MISSILE'|'OIL', count: number }
    itemsUsed: 0,
    spinTimer: 0,
    spinTotal: 0,
    spinAngle: 0,
    invulnTimer: 0,

    // Exact frame-based lap timing
    lap: 1,
    passedMidpoint: false,
    lapStartFrame: 0,
    lapFrames: [], // completed lap frame durations
    bestLapFrames: Infinity,
    finished: false,
    finishFrame: 0,
    totalDistanceM: -(10 + row * RACE_CONFIG.gridRowPitchM),
    rank: gridSlot + 1,

    // Stuck & AI memory
    stuckTimer: 0,
    respawnTimer: 0,
    aiItemCooldown: 1.2,
    aiWantShortcut: false,
    lockTargetId: null,
  };
}

export function triggerBoost(kart, bonusMs, duration, overrideMaxDuration = null) {
  kart.boostBonusMs = Math.max(kart.boostBonusMs, bonusMs);
  kart.boostTimer = Math.max(kart.boostTimer, duration);
  kart.boostMaxDuration = overrideMaxDuration ?? Math.max(kart.boostMaxDuration, kart.boostTimer);
  kart.boostPct = Math.min(100, Math.round((kart.boostTimer / Math.max(0.1, kart.boostMaxDuration)) * 100));
}

export function triggerSpinOut(kart, duration, events) {
  if (kart.invulnTimer > 0 || kart.spinTimer > 0) return false;
  kart.spinTimer = duration;
  kart.spinTotal = duration;
  kart.spinAngle = 0;
  kart.invulnTimer = duration + PHYSICS_CONFIG.spinInvulnDuration;
  kart.drifting = false;
  kart.driftDir = 0;
  kart.driftCharge = 0;
  kart.driftLevel = 0;
  kart.driftAngleDeg = 0;
  kart.boostTimer = 0;
  kart.boostBonusMs = 0;
  kart.boostPct = 0;
  kart.speed = Math.min(kart.speed, PHYSICS_CONFIG.postHitDropMs);
  kart.speedKmh = Math.max(0, kart.speed * 3.6);
  if (events) {
    events.push({ type: 'spin', kartId: kart.id, s: kart.s, x: kart.x, isPlayer: kart.isPlayer });
  }
  return true;
}

export function updateSlipstream(karts, track, dt) {
  for (const kart of karts) {
    let inWake = false;
    if (kart.spinTimer <= 0 && kart.speed >= 22) {
      for (const other of karts) {
        if (other.id === kart.id) continue;
        const aheadM = signedLoopDelta(track, kart.s, other.s);
        if (aheadM > 1.8 && aheadM <= PHYSICS_CONFIG.slipstreamMaxDistM) {
          if (Math.abs(other.x - kart.x) <= PHYSICS_CONFIG.slipstreamMaxLatM) {
            inWake = true;
            break;
          }
        }
      }
    }
    kart.drafting = inWake;
    if (inWake) {
      kart.draftFactor = Math.min(1, kart.draftFactor + dt * 1.8);
    } else {
      kart.draftFactor = Math.max(0, kart.draftFactor - dt * 2.2);
    }
  }
}

export function updateDriftState(kart, controls, dt, events) {
  const wantsDrift = controls.drift && controls.throttle > 0.1 && kart.speed >= 18 && kart.spinTimer <= 0;

  if (!kart.drifting) {
    if (wantsDrift && Math.abs(controls.steer) > 0.1) {
      kart.drifting = true;
      kart.driftDir = controls.steer > 0 ? 1 : -1;
      kart.driftCharge = 0;
      kart.driftLevel = 0;
      kart.hopTimer = PHYSICS_CONFIG.driftHopDuration;
      if (events) {
        events.push({ type: 'hop', kartId: kart.id, isPlayer: kart.isPlayer });
      }
    }
    kart.driftAngleDeg += (0 - kart.driftAngleDeg) * Math.min(1, dt * 12);
    return;
  }

  if (!wantsDrift || kart.speed < 14) {
    // Release drift -> award mini-turbo if charged!
    if (kart.driftLevel === 2) {
      triggerBoost(kart, PHYSICS_CONFIG.driftL2BonusMs, PHYSICS_CONFIG.driftL2Duration, PHYSICS_CONFIG.driftL2Duration);
      if (events) events.push({ type: 'boost', kartId: kart.id, level: 2, label: 'SUPER DRIFT!', isPlayer: kart.isPlayer });
    } else if (kart.driftLevel === 1) {
      triggerBoost(kart, PHYSICS_CONFIG.driftL1BonusMs, PHYSICS_CONFIG.driftL1Duration, PHYSICS_CONFIG.driftL1Duration);
      if (events) events.push({ type: 'boost', kartId: kart.id, level: 1, label: 'MINI TURBO!', isPlayer: kart.isPlayer });
    }
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftCharge = 0;
    kart.driftLevel = 0;
    return;
  }

  const intoTurn = controls.steer * kart.driftDir > 0.1 ? 1.15 : 0.92;
  kart.driftCharge += dt * intoTurn;
  if (kart.driftCharge >= PHYSICS_CONFIG.driftL2Time) kart.driftLevel = 2;
  else if (kart.driftCharge >= PHYSICS_CONFIG.driftL1Time) kart.driftLevel = 1;
  else kart.driftLevel = 0;

  const targetAngle = kart.driftDir * Math.min(PHYSICS_CONFIG.driftMaxAngleDeg, 18 + kart.driftCharge * 8.5);
  kart.driftAngleDeg += (targetAngle - kart.driftAngleDeg) * Math.min(1, dt * 9);
}

export function stepKartPhysics(kart, controls, track, dt, raceFrames, events, aiPaceMult = 1.0) {
  if (kart.invulnTimer > 0) kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);
  if (kart.padCooldown > 0) kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  if (kart.respawnTimer > 0) {
    kart.respawnTimer = Math.max(0, kart.respawnTimer - dt);
    kart.speed = 0;
    kart.speedKmh = 0;
    kart.x *= 0.85;
    return;
  }

  if (kart.hopTimer > 0) {
    kart.hopTimer = Math.max(0, kart.hopTimer - dt);
    const p = 1 - kart.hopTimer / PHYSICS_CONFIG.driftHopDuration;
    kart.hopHeight = Math.sin(p * Math.PI) * 0.48;
  } else {
    kart.hopHeight = 0;
  }

  // Exact single 360-degree spin-out animation when hit
  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    const frac = 1 - kart.spinTimer / Math.max(0.01, kart.spinTotal);
    kart.spinAngle = frac * Math.PI * 2;
    if (kart.spinTimer === 0) kart.spinAngle = 0;
  }

  if (kart.boostTimer > 0) {
    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
    if (kart.boostTimer === 0) {
      kart.boostBonusMs = 0;
      kart.boostPct = 0;
    } else {
      kart.boostPct = Math.min(100, Math.max(1, Math.round((kart.boostTimer / Math.max(0.1, kart.boostMaxDuration)) * 100)));
    }
  } else {
    kart.boostPct = 0;
  }

  const seg = sampleTrackAtS(track, kart.s);
  const onShortcut = seg.hasShortcut && kart.x >= 3.2 && kart.x <= 8.4;
  const offRoad = !onShortcut && Math.abs(kart.x) > track.offroadLimit;
  const isBoosting = kart.boostTimer > 0;
  const isSpinning = kart.spinTimer > 0;

  updateDriftState(kart, isSpinning ? { throttle: 0, steer: 0, drift: false } : controls, dt, events);

  // Speed cap calculation: 40 m/s base, 43.2 m/s slipstream, 50 m/s nitro cap
  let maxSpeed = PHYSICS_CONFIG.baseTopSpeedMs;
  if (!kart.isPlayer) {
    // AI rubber-banding (+6% behind / -4% ahead) strictly AI-only
    maxSpeed *= kart.aiSkill * aiPaceMult;
  }
  if (kart.draftFactor > 0.05) {
    maxSpeed = Math.min(PHYSICS_CONFIG.slipstreamCapMs, maxSpeed * (1 + PHYSICS_CONFIG.slipstreamBonusFrac * kart.draftFactor));
  }
  if (isBoosting) {
    const decayFrac = 0.45 + 0.55 * (kart.boostTimer / Math.max(0.1, kart.boostMaxDuration));
    maxSpeed = Math.min(PHYSICS_CONFIG.nitroCapMs, Math.max(maxSpeed, PHYSICS_CONFIG.baseTopSpeedMs + kart.boostBonusMs * decayFrac));
  } else if (offRoad) {
    maxSpeed = Math.min(maxSpeed, PHYSICS_CONFIG.offroadCapMs);
  }

  // Forward acceleration & braking
  if (!isSpinning) {
    if (controls.throttle > 0) {
      const accelBoost = isBoosting ? 1.85 : kart.drafting ? 1.25 : 1.0;
      kart.speed += controls.throttle * PHYSICS_CONFIG.accelMs2 * accelBoost * dt;
    } else if (controls.brake > 0) {
      if (kart.speed > 1.5) {
        kart.speed = Math.max(0, kart.speed - controls.brake * PHYSICS_CONFIG.brakeMs2 * dt);
      } else {
        kart.speed = Math.max(PHYSICS_CONFIG.reverseCapMs, kart.speed - controls.brake * 18 * dt);
      }
    } else {
      const drag = PHYSICS_CONFIG.coastDecelMs2 * dt;
      if (Math.abs(kart.speed) <= drag) kart.speed = 0;
      else kart.speed -= Math.sign(kart.speed) * drag;
    }
  } else {
    kart.speed = Math.max(4, kart.speed - 22 * dt);
  }

  // Smooth cap clamping (off-road slows quicker)
  if (kart.speed > maxSpeed) {
    const decel = offRoad && !isBoosting ? 28 : 18;
    kart.speed = Math.max(maxSpeed, kart.speed - decel * dt);
  }

  // Lateral steering + centrifugal corner pull
  kart.steerVisual += (controls.steer - kart.steerVisual) * Math.min(1, dt * 12);
  const speedScale = 0.35 + 0.65 * Math.min(1, Math.abs(kart.speed) / 30);
  if (!isSpinning) {
    let targetVx = controls.steer * PHYSICS_CONFIG.lateralSpeedMax * speedScale;
    if (kart.drifting) {
      const driftBias = kart.driftDir * 4.2 + controls.steer * 10.5;
      targetVx = driftBias * speedScale;
    }
    const centrifugal = -seg.curvature * kart.speed * kart.speed * 0.24;
    const gripFactor = kart.drifting ? 0.14 : 1 - PHYSICS_CONFIG.lateralGrip;
    kart.vx += (targetVx + centrifugal - kart.vx) * Math.min(1, dt * (8 + gripFactor * 16));
  } else {
    kart.vx *= Math.max(0, 1 - dt * 5);
  }

  // Integrate lateral and longitudinal movement (capped <= 1.15 m/frame to prevent teleports)
  kart.x += kart.vx * dt;
  const ds = Math.max(-0.5, Math.min(1.15, kart.speed * dt));
  const prevS = kart.s;
  kart.s = wrapS(track, prevS + ds);
  kart.totalDistanceM += ds;

  // Wall clamp at +-9.0 m with 30% speed scrub
  if (Math.abs(kart.x) > track.wallClamp) {
    kart.x = Math.sign(kart.x) * track.wallClamp;
    kart.vx *= -0.25;
    kart.speed *= PHYSICS_CONFIG.wallSpeedKeep;
  }

  // Boost pads (including golden Cove Cutoff shortcut pad)
  if (kart.padCooldown <= 0) {
    for (const pad of track.boostPads) {
      const dsPad = Math.abs(signedLoopDelta(track, kart.s, pad.s));
      if (dsPad <= pad.length * 0.5 && Math.abs(kart.x - pad.x) <= pad.width * 0.72) {
        triggerBoost(kart, 10.0, 0.95, 0.95);
        kart.padCooldown = 0.6;
        if (events) {
          events.push({ type: 'boost', kartId: kart.id, level: 2, label: pad.isShortcut ? 'COVE BOOST!' : 'BOOST PAD!', isPlayer: kart.isPlayer });
        }
        break;
      }
    }
  }

  // Lap counting: must pass mid-circuit (420..720 m) before crossing s = 0 forward counts a lap!
  if (kart.s >= 420 && kart.s <= 720) {
    kart.passedMidpoint = true;
  }
  if (prevS > 950 && kart.s < 90 && kart.passedMidpoint) {
    kart.passedMidpoint = false;
    const lapDurFrames = Math.max(1, raceFrames - kart.lapStartFrame);
    kart.lapFrames.push(lapDurFrames);
    if (lapDurFrames < kart.bestLapFrames) {
      kart.bestLapFrames = lapDurFrames;
    }
    kart.lapStartFrame = raceFrames;

    if (kart.lap >= TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishFrame = raceFrames;
      if (events) {
        events.push({ type: 'finish', kartId: kart.id, rank: kart.rank, isPlayer: kart.isPlayer });
      }
    } else if (!kart.finished) {
      kart.lap += 1;
      if (events) {
        events.push({ type: 'lap', kartId: kart.id, lap: kart.lap, isPlayer: kart.isPlayer });
      }
    }
  }

  kart.speedKmh = Math.max(0, kart.speed * 3.6);
  if (kart.speedKmh > kart.topSpeedReachedKmh) {
    kart.topSpeedReachedKmh = kart.speedKmh;
  }

  // AI stuck recovery after 2.5 s below 3 m/s
  if (!kart.isPlayer) {
    if (kart.speed < 3.0) {
      kart.stuckTimer += dt;
      if (kart.stuckTimer >= 2.5) {
        kart.x *= 0.2;
        kart.speed = 18;
        kart.stuckTimer = 0;
      }
    } else {
      kart.stuckTimer = 0;
    }
  }
}

export function resolveKartCollisions(karts, track) {
  const minDist = PHYSICS_CONFIG.kartCollisionRadius * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const ds = signedLoopDelta(track, a.s, b.s);
      const dx = b.x - a.x;
      const dist = Math.hypot(ds, dx);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const overlap = (minDist - dist) * 0.52;
        a.x = Math.max(-track.wallClamp, Math.min(track.wallClamp, a.x - nx * overlap));
        b.x = Math.max(-track.wallClamp, Math.min(track.wallClamp, b.x + nx * overlap));

        // 20% longitudinal speed transfer on contact
        const avg = (a.speed + b.speed) * 0.5;
        a.speed = a.speed * 0.8 + avg * 0.2;
        b.speed = b.speed * 0.8 + avg * 0.2;
      }
    }
  }
}
