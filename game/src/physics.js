// Arcade kart physics: steering, hop-into-drift with 3 spark tiers, mini-turbo boosts,
// surface grip/off-road drag, single-spin hit handling with invulnerability, and lap counting.

import { DRIFT_TIERS, PHYSICS_CONFIG, RACE_CONFIG, TOTAL_LAPS } from './config.js';
import { evaluateSurfaceAt, pointAtProgress } from './track.js';

export function createKartState(racerDef, gridSlot, track) {
  // Staggered 2-by-3 starting grid just behind the Start/Finish gantry
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -1 : 1;
  const backProgress = 1 - (0.018 + row * 0.016);
  const ref = pointAtProgress(track, backProgress);
  const lateral = col * 42;

  return {
    id: racerDef.id,
    name: racerDef.name,
    number: racerDef.number,
    isPlayer: racerDef.isPlayer,
    body: racerDef.body,
    accent: racerDef.accent,
    trim: racerDef.trim,
    helmet: racerDef.helmet,
    visor: racerDef.visor,
    aiSkill: racerDef.aiSkill,
    lineOffset: racerDef.lineOffset,

    x: ref.x + ref.nx * lateral,
    y: ref.y + ref.ny * lateral,
    vx: 0,
    vy: 0,
    heading: ref.angle,
    speed: 0,
    steerVisual: 0,

    // Drift & boost state
    drifting: false,
    driftDir: 0,
    driftTime: 0,
    driftTier: 0,
    driftSlipAngle: 0,
    hopTimer: 0,
    hopHeight: 0,
    boostTimer: 0,
    boostPower: 0,
    boostLabel: '',
    padCooldown: 0,

    // Item & hit state
    heldItem: null,
    shieldTimer: 0,
    spinTimer: 0,
    spinTotal: 0,
    spinAngle: 0,
    invulnTimer: 0,

    // Race progress & timing
    sampleIndex: ref.index,
    trackProgress: 0,
    lastProgress: backProgress,
    maxCheckpoint: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    lapStartTime: 0,
    bestLapTime: Infinity,
    rank: gridSlot + 1,
    totalScore: -0.02 - row * 0.015,
    surface: 'road',

    // AI intent memory
    aiWantShortcut: false,
    aiItemDelay: 0.8,
  };
}

export function triggerBoost(kart, speedBonus, duration, label = 'BOOST!') {
  kart.boostPower = Math.max(kart.boostPower, speedBonus);
  kart.boostTimer = Math.max(kart.boostTimer, duration);
  if (label) kart.boostLabel = label;
}

export function triggerSpinOut(kart, events) {
  if (kart.shieldTimer > 0 || kart.invulnTimer > 0 || kart.spinTimer > 0) {
    return false;
  }
  kart.spinTimer = PHYSICS_CONFIG.spinDuration;
  kart.spinTotal = PHYSICS_CONFIG.spinDuration;
  kart.spinAngle = 0;
  kart.invulnTimer = PHYSICS_CONFIG.spinDuration + PHYSICS_CONFIG.spinInvulnDuration;
  kart.drifting = false;
  kart.driftDir = 0;
  kart.driftTime = 0;
  kart.driftTier = 0;
  kart.driftSlipAngle = 0;
  kart.boostTimer = 0;
  kart.speed *= 0.36;
  kart.vx *= 0.36;
  kart.vy *= 0.36;
  if (events) {
    events.push({ type: 'spin', kartId: kart.id, x: kart.x, y: kart.y, isPlayer: kart.isPlayer });
  }
  return true;
}

export function updateDriftCharge(kart, controls, dt, events) {
  const wantsDrift = controls.drift && controls.throttle > 0.1 && kart.speed >= PHYSICS_CONFIG.driftMinSpeed;

  if (!kart.drifting) {
    if (wantsDrift && Math.abs(controls.steer) > 0.12 && kart.spinTimer <= 0) {
      kart.drifting = true;
      kart.driftDir = controls.steer > 0 ? 1 : -1;
      kart.driftTime = 0;
      kart.driftTier = 0;
      kart.hopTimer = 0.18;
      if (events) {
        events.push({ type: 'hop', kartId: kart.id, x: kart.x, y: kart.y, isPlayer: kart.isPlayer });
      }
    }
    kart.driftSlipAngle *= Math.max(0, 1 - dt * 11);
    return;
  }

  // Release drift -> award mini/super/ultra turbo if charged
  if (!wantsDrift || kart.speed < PHYSICS_CONFIG.driftMinSpeed * 0.75 || kart.spinTimer > 0) {
    if (kart.driftTier > 0) {
      const tier = DRIFT_TIERS[kart.driftTier - 1];
      triggerBoost(kart, tier.boostSpeed, tier.boostDuration, tier.label);
      if (events) {
        events.push({
          type: 'boost',
          kartId: kart.id,
          x: kart.x,
          y: kart.y,
          tier: tier.id,
          color: tier.sparkColor,
          label: tier.label,
          isPlayer: kart.isPlayer,
        });
      }
    }
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftTime = 0;
    kart.driftTier = 0;
    return;
  }

  // Charge faster when turning into the apex
  const intoTurn = controls.steer * kart.driftDir > 0.15 ? 1.24 : 0.85;
  kart.driftTime += dt * intoTurn;
  let newTier = 0;
  for (const tier of DRIFT_TIERS) {
    if (kart.driftTime >= tier.minTime) newTier = tier.id;
  }
  kart.driftTier = newTier;
  const targetSlip = kart.driftDir * (0.28 + Math.min(0.14, kart.driftTime * 0.08));
  kart.driftSlipAngle += (targetSlip - kart.driftSlipAngle) * Math.min(1, dt * 10);
}

export function stepKartPhysics(kart, controls, track, dt, raceTime, events) {
  // Timers
  if (kart.invulnTimer > 0) kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);
  if (kart.shieldTimer > 0) kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  if (kart.padCooldown > 0) kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  if (kart.boostTimer > 0) {
    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
    if (kart.boostTimer === 0) kart.boostPower = 0;
  }

  if (kart.hopTimer > 0) {
    kart.hopTimer = Math.max(0, kart.hopTimer - dt);
    const p = 1 - kart.hopTimer / 0.18;
    kart.hopHeight = Math.sin(p * Math.PI) * 11;
  } else {
    kart.hopHeight = 0;
  }

  // Single 360-degree spin-out animation when hit
  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    const t = 1 - kart.spinTimer / (kart.spinTotal || PHYSICS_CONFIG.spinDuration);
    kart.spinAngle = t * Math.PI * 2;
    if (kart.spinTimer === 0) kart.spinAngle = 0;
  }

  const surfaceInfo = evaluateSurfaceAt(track, kart.x, kart.y, kart.sampleIndex);
  kart.surface = surfaceInfo.surface;
  kart.sampleIndex = surfaceInfo.projection.index;

  const isShielded = kart.shieldTimer > 0;
  const isBoosting = kart.boostTimer > 0 || isShielded;
  const isSpinning = kart.spinTimer > 0;

  // Drift update
  updateDriftCharge(kart, isSpinning ? { throttle: 0, steer: 0, drift: false } : controls, dt, events);

  // Max speed & acceleration based on surface and active boosts
  let topSpeed = PHYSICS_CONFIG.maxSpeed;
  if (!kart.isPlayer) {
    topSpeed *= kart.aiSkill;
  }
  if (!isBoosting) {
    if (kart.surface === 'grass') topSpeed *= PHYSICS_CONFIG.offroadSpeedCap;
    else if (kart.surface === 'sand') topSpeed *= PHYSICS_CONFIG.sandSpeedCap;
  }
  if (kart.boostTimer > 0) topSpeed += kart.boostPower;
  if (isShielded) topSpeed += 155;

  // Steering angular rate
  kart.steerVisual += (controls.steer - kart.steerVisual) * Math.min(1, dt * 12);
  const speedRatio = Math.min(1, Math.abs(kart.speed) / 220);
  if (!isSpinning && speedRatio > 0.04) {
    let turnRate = PHYSICS_CONFIG.steerRate * speedRatio * (kart.speed >= 0 ? 1 : -1);
    if (kart.drifting) {
      // Drift arc: always curves in driftDir, adjustable by steering deeper or counter-steering
      const steerMod =
        controls.steer * kart.driftDir >= 0
          ? 0.68 + Math.abs(controls.steer) * 0.72
          : PHYSICS_CONFIG.driftCounterFactor;
      kart.heading += kart.driftDir * turnRate * PHYSICS_CONFIG.driftSteerBonus * steerMod * dt;
    } else {
      kart.heading += controls.steer * turnRate * dt;
    }
  }

  // Forward velocity integration
  const fwdX = Math.cos(kart.heading);
  const fwdY = Math.sin(kart.heading);
  const rightX = -fwdY;
  const rightY = fwdX;

  let fwdSpeed = kart.vx * fwdX + kart.vy * fwdY;
  let latSpeed = kart.vx * rightX + kart.vy * rightY;

  if (!isSpinning) {
    if (controls.throttle > 0) {
      const boostAccel = isBoosting ? 1.85 : 1.0;
      fwdSpeed += controls.throttle * PHYSICS_CONFIG.accel * boostAccel * dt;
    } else if (controls.brake > 0) {
      if (fwdSpeed > 25) {
        fwdSpeed = Math.max(0, fwdSpeed - controls.brake * PHYSICS_CONFIG.brakeDecel * dt);
      } else {
        fwdSpeed = Math.max(PHYSICS_CONFIG.reverseMax, fwdSpeed - controls.brake * 280 * dt);
      }
    } else {
      const drag = PHYSICS_CONFIG.coastDrag * dt;
      if (Math.abs(fwdSpeed) <= drag) fwdSpeed = 0;
      else fwdSpeed -= Math.sign(fwdSpeed) * drag;
    }
  } else {
    fwdSpeed *= Math.max(0, 1 - dt * 2.4);
  }

  // Off-road drag slows excess speed smoothly when not boosting
  if (fwdSpeed > topSpeed) {
    const excessDrag = (kart.surface === 'grass' || kart.surface === 'sand') && !isBoosting
      ? PHYSICS_CONFIG.offroadDrag
      : 320;
    fwdSpeed = Math.max(topSpeed, fwdSpeed - excessDrag * dt);
  }

  // Lateral grip: tighter on road, looser during drift
  const grip = kart.drifting ? PHYSICS_CONFIG.driftLateralGrip : PHYSICS_CONFIG.normalLateralGrip;
  latSpeed *= Math.max(0, 1 - grip * dt);

  kart.vx = fwdX * fwdSpeed + rightX * latSpeed;
  kart.vy = fwdY * fwdSpeed + rightY * latSpeed;
  kart.speed = fwdSpeed;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Keep karts on the sunlit island (soft guardrail boundary well outside road curbs)
  const proj = surfaceInfo.projection;
  const maxOffRoad = track.halfWidth + 145;
  if (proj.distance > maxOffRoad && surfaceInfo.shortcut.distance > track.shortcutHalfWidth + 75) {
    const pullX = (proj.sample.x - kart.x) / (proj.distance || 1);
    const pullY = (proj.sample.y - kart.y) / (proj.distance || 1);
    kart.x = proj.sample.x - pullX * maxOffRoad;
    kart.y = proj.sample.y - pullY * maxOffRoad;
    kart.vx = kart.vx * PHYSICS_CONFIG.wallBounceSpeedKeep + pullX * 95;
    kart.vy = kart.vy * PHYSICS_CONFIG.wallBounceSpeedKeep + pullY * 95;
  }

  // Boost pad triggers
  if (kart.padCooldown <= 0) {
    for (const pad of track.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52) {
        triggerBoost(kart, PHYSICS_CONFIG.boostPadSpeedBonus, PHYSICS_CONFIG.boostPadDuration, pad.isShortcut ? 'COVE BOOST!' : 'BOOST PAD!');
        kart.padCooldown = 0.55;
        if (events) {
          events.push({
            type: 'boost',
            kartId: kart.id,
            x: kart.x,
            y: kart.y,
            tier: 2,
            color: '#00f5d4',
            label: pad.isShortcut ? 'COVE BOOST!' : 'BOOST PAD!',
            isPlayer: kart.isPlayer,
          });
        }
        break;
      }
    }
  }

  // Update checkpoints and lap counter
  updateLapProgress(kart, surfaceInfo.projection.progress, raceTime, events);
}

export function updateLapProgress(kart, progress, raceTime, events) {
  const cpCount = RACE_CONFIG.checkpointCount;
  const cpIndex = Math.floor(progress * cpCount);

  // Advance sequential checkpoints (allow skipping 1-2 via shortcut!)
  if (cpIndex > kart.maxCheckpoint && cpIndex <= kart.maxCheckpoint + 3) {
    kart.maxCheckpoint = cpIndex;
  }

  // Crossing the Start/Finish line forward after clearing >= 60% of checkpoints
  if (kart.lastProgress > 0.82 && progress < 0.18 && kart.maxCheckpoint >= Math.floor(cpCount * 0.6)) {
    const lapTime = raceTime - kart.lapStartTime;
    if (lapTime > 4 && lapTime < kart.bestLapTime) {
      kart.bestLapTime = lapTime;
    }
    kart.lapStartTime = raceTime;
    kart.maxCheckpoint = 0;

    if (kart.lap >= TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = raceTime;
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

  kart.lastProgress = progress;
  kart.trackProgress = progress;
  if (kart.finished) {
    kart.totalScore = TOTAL_LAPS + 1 + Math.max(0, 1000 - kart.finishTime) * 0.0001;
  } else {
    // Handle initial pre-start wrap cleanly (karts start at progress ~0.95 behind start line)
    const effectiveProgress = kart.lap === 1 && kart.maxCheckpoint === 0 && progress > 0.78
      ? progress - 1
      : progress;
    kart.totalScore = (kart.lap - 1) + effectiveProgress;
  }
}

export function resolveKartCollisions(karts, events) {
  const minDist = PHYSICS_CONFIG.kartRadius * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.52;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Sun Shield bumps rivals into a single spin-out!
        if (a.shieldTimer > 0 && b.shieldTimer <= 0) {
          triggerSpinOut(b, events);
        } else if (b.shieldTimer > 0 && a.shieldTimer <= 0) {
          triggerSpinOut(a, events);
        }

        const relVx = b.vx - a.vx;
        const relVy = b.vy - a.vy;
        const sepVel = relVx * nx + relVy * ny;
        if (sepVel < 0) {
          const impulse = -sepVel * 0.65 + 32;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }
}
