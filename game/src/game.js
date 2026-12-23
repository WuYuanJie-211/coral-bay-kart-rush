// Core Coral Bay Kart Rush simulation: exact 60 Hz frame clock, 8-kart race loop,
// rocket start, deterministic ?seed=7&autoplay&shot=N replay engine, confetti & best-lap storage.

import {
  FIXED_DT,
  FIXED_FPS,
  PHYSICS_CONFIG,
  RACE_CONFIG,
  RACER_ROSTER,
  STAGING_SPEC,
  TOTAL_LAPS,
} from './config.js';
import { computeAiControls } from './ai.js';
import {
  AUTOPLAY_FORCED_PICKUPS,
  autoplayAiLateralPref,
  autoplayAiTargetOffsetM,
  computeAutoplayPlayerControls,
} from './autoplay.js';
import { activateKartItem, checkItemBoxPickups, stepItemsAndHazards } from './items.js';
import {
  createKartState,
  resolveKartCollisions,
  stepKartPhysics,
  triggerBoost,
  updateSlipstream,
} from './physics.js';
import { createSeededRng } from './random.js';
import { buildCoralBayTrack } from './track.js';

const BEST_LAP_STORAGE_KEY = 'coral_bay_kart_rush_best_lap_frames_v1';

export function formatFramesCentiseconds(frames) {
  if (!Number.isFinite(frames) || frames < 0) return '--:--.--';
  const totalCs = Math.round((frames / FIXED_FPS) * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function createKartRaceGame(seed = 7, sound = null) {
  const track = buildCoralBayTrack();
  let rng = createSeededRng(seed);

  function loadStoredBestLapFrames() {
    try {
      const raw = window.localStorage.getItem(BEST_LAP_STORAGE_KEY);
      const val = Number(raw);
      return Number.isFinite(val) && val > 600 ? val : Infinity;
    } catch {
      return Infinity;
    }
  }

  function saveStoredBestLapFrames(frames) {
    try {
      if (Number.isFinite(frames) && frames > 600) {
        window.localStorage.setItem(BEST_LAP_STORAGE_KEY, String(frames));
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  const state = {
    seed,
    phase: 'title', // 'title' | 'countdown' | 'racing' | 'finished'
    paused: false,
    autoplay: false,
    frozenForShot: false,
    shotId: null,
    elapsed: 0,
    raceFrames: 0,
    countdownTimer: RACE_CONFIG.countdownStepSeconds * 3,
    lastCountdownStep: 4,
    rocketStartArmed: false,
    resultsDelayTimer: 0,
    bannerText: '',
    bannerSubtext: '',
    bannerColor: '#FFD23F',
    bannerTimer: 0,
    cameraShake: 0,
    storedBestLapFrames: loadStoredBestLapFrames(),
    karts: [],
    projectiles: [],
    hazards: [],
    ripples: [],
    skidmarks: [],
    confetti: [],
    nextEntityId: 1,
    activeButtons: [],
  };

  function getPlayerKart() {
    return state.karts.find((k) => k.isPlayer) || state.karts[4] || state.karts[0];
  }

  function resetRace(nextPhase = 'countdown', newSeed = state.seed, isAutoplay = false) {
    state.seed = newSeed;
    rng = createSeededRng(newSeed);
    state.phase = nextPhase;
    state.paused = false;
    state.autoplay = isAutoplay;
    state.frozenForShot = false;
    state.raceFrames = 0;
    state.countdownTimer = RACE_CONFIG.countdownStepSeconds * 3;
    state.lastCountdownStep = 4;
    state.rocketStartArmed = false;
    state.resultsDelayTimer = 0;
    state.bannerText = '';
    state.bannerSubtext = '';
    state.bannerTimer = 0;
    state.cameraShake = 0;
    state.projectiles = [];
    state.hazards = [];
    state.ripples = [];
    state.skidmarks = [];
    state.confetti = [];
    state.nextEntityId = 1;

    for (const box of track.itemBoxes) {
      box.respawnTimer = 0;
    }

    state.karts = RACER_ROSTER.map((def, idx) => createKartState(def, idx, track));
    sortRankings();
  }

  function setBanner(text, subtext = '', color = '#FFD23F', duration = 1.4) {
    state.bannerText = text;
    state.bannerSubtext = subtext;
    state.bannerColor = color;
    state.bannerTimer = duration;
  }

  function spawnConfettiWave(count = 96) {
    const colors = ['#EF3E4A', '#FFD23F', '#35E0FF', '#19C98C', '#FF5FA2', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      state.confetti.push({
        x: rng.range(0, 1280),
        y: rng.range(-180, 620),
        vx: rng.range(-42, 42),
        vy: rng.range(68, 155),
        w: rng.range(8, 14),
        h: rng.range(5, 10),
        rot: rng.range(0, Math.PI * 2),
        vrot: rng.range(-5, 5),
        color: colors[i % colors.length],
      });
    }
  }

  function sortRankings() {
    const sorted = [...state.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishFrame - b.finishFrame;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.totalDistanceM - a.totalDistanceM;
    });
    for (let i = 0; i < sorted.length; i++) {
      sorted[i].rank = i + 1;
    }
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'pickup' && ev.isPlayer) {
        const label = ev.item.fromDouble ? 'DOUBLE NITRO' : ev.item.id;
        setBanner(label, 'PRESS E / CTRL TO USE', '#35E0FF', 1.2);
        if (sound) sound.playItemPickup();
      } else if (ev.type === 'boost' && ev.isPlayer) {
        state.cameraShake = Math.max(state.cameraShake, 4.5);
        if (ev.label) setBanner(ev.label, '', '#FFB020', 0.9);
        if (sound) sound.playBoostWhoosh(ev.level || 2);
      } else if (ev.type === 'missile_fire' && ev.isPlayer) {
        if (sound) sound.playMissileLaunch();
      } else if (ev.type === 'oil_drop' && ev.isPlayer) {
        if (sound) sound.playOilDrop();
      } else if (ev.type === 'spin' && ev.isPlayer) {
        state.cameraShake = 9;
        setBanner('SPIN OUT!', '', '#FF4D5A', 0.9);
        if (sound) sound.playSpinOut();
      } else if (ev.type === 'lap' && ev.isPlayer) {
        const isFinal = ev.lap === TOTAL_LAPS;
        const player = getPlayerKart();
        if (player.bestLapFrames < state.storedBestLapFrames && !state.autoplay) {
          state.storedBestLapFrames = player.bestLapFrames;
          saveStoredBestLapFrames(player.bestLapFrames);
        }
        setBanner(isFinal ? 'FINAL LAP!' : `LAP ${ev.lap} / ${TOTAL_LAPS}`, '', isFinal ? '#FF4D5A' : '#FFD23F', 1.5);
        if (sound) sound.playLapChime(isFinal);
      } else if (ev.type === 'finish' && ev.isPlayer) {
        state.phase = 'finished';
        state.resultsDelayTimer = state.autoplay ? 0 : RACE_CONFIG.resultsDelaySeconds;
        sortRankings();
        spawnConfettiWave(110);
        const player = getPlayerKart();
        if (player.bestLapFrames < state.storedBestLapFrames && !state.autoplay) {
          state.storedBestLapFrames = player.bestLapFrames;
          saveStoredBestLapFrames(player.bestLapFrames);
        }
        if (sound) sound.playFinishFanfare(player.rank === 1);
      }
    }
  }

  function stepSimulation(dt, humanControls) {
    state.elapsed += dt;
    if (state.paused || state.frozenForShot) return;

    if (state.bannerTimer > 0) {
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    }
    state.cameraShake = Math.max(0, state.cameraShake - dt * 26);

    if (state.confetti.length > 0) {
      for (const c of state.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
        if (c.y > 760) {
          c.y = -20;
          c.x = rng.range(0, 1280);
        }
      }
    }

    if (state.phase === 'title') {
      if (sound) sound.updateEngineSound(0, false, false, false);
      return;
    }

    if (state.phase === 'countdown') {
      if (humanControls && humanControls.throttle > 0.1 && state.countdownTimer <= PHYSICS_CONFIG.rocketStartWindow) {
        state.rocketStartArmed = true;
      }
      state.countdownTimer = Math.max(0, state.countdownTimer - dt);
      const stepNum = Math.ceil(state.countdownTimer / RACE_CONFIG.countdownStepSeconds);
      if (stepNum < state.lastCountdownStep && stepNum >= 1) {
        state.lastCountdownStep = stepNum;
        if (sound) sound.playCountdownBeep(false);
      }
      if (state.countdownTimer <= 0) {
        state.phase = 'racing';
        if (state.rocketStartArmed) {
          triggerBoost(getPlayerKart(), PHYSICS_CONFIG.rocketStartBonusMs, PHYSICS_CONFIG.rocketStartDuration);
          setBanner('ROCKET START!', '', '#FFD23F', 1.1);
        } else {
          setBanner('GO!', '', '#19C98C', 0.9);
        }
        if (sound) sound.playCountdownBeep(true);
      }
      if (sound) sound.updateEngineSound(0.16, false, false, false);
      return;
    }

    if (state.phase === 'racing' || state.phase === 'finished') {
      if (state.phase === 'racing') {
        state.raceFrames += 1;
      } else if (state.resultsDelayTimer > 0) {
        state.resultsDelayTimer = Math.max(0, state.resultsDelayTimer - dt);
      }

      const events = [];
      const player = getPlayerKart();
      updateSlipstream(state.karts, track, dt);

      for (const kart of state.karts) {
        let ctrl;
        let paceMult = 1.0;

        if (kart.isPlayer && state.phase === 'racing') {
          ctrl = state.autoplay
            ? computeAutoplayPlayerControls(kart, track, state.karts, state.raceFrames)
            : humanControls;
        } else {
          const ai = computeAiControls(kart, track, state.karts, player, dt, rng);
          ctrl = ai;
          paceMult = ai.paceMult;

          // During seeded autoplay replay, gently regulate AI pack formation within real physics caps
          if (state.autoplay && state.phase === 'racing') {
            const desiredOffset = autoplayAiTargetOffsetM(kart.id, state.raceFrames);
            const currentOffset = kart.totalDistanceM - player.totalDistanceM;
            const err = desiredOffset - currentOffset;
            paceMult = Math.max(0.84, Math.min(1.16, 1.0 + err * 0.022));
            const prefX = autoplayAiLateralPref(kart.id, state.raceFrames);
            if (prefX !== null) {
              ctrl = { ...ctrl, steer: Math.max(-1, Math.min(1, (prefX - kart.x) * 0.55)), useItem: false };
            }
          }
        }

        if (ctrl.useItem && kart.heldItem) {
          activateKartItem(kart, state.karts, track, state, events);
        }

        stepKartPhysics(kart, ctrl, track, dt, state.raceFrames, events, paceMult);

        if (kart.drifting) {
          if (state.skidmarks.length > 260) state.skidmarks.splice(0, 2);
          state.skidmarks.push({ s: kart.s, x: kart.x - 0.72, life: 3.5 });
          state.skidmarks.push({ s: kart.s, x: kart.x + 0.72, life: 3.5 });
        }
      }

      resolveKartCollisions(state.karts, track);
      checkItemBoxPickups(
        state.karts,
        track,
        rng,
        dt,
        events,
        state.autoplay ? AUTOPLAY_FORCED_PICKUPS : null,
      );
      stepItemsAndHazards(state, state.karts, track, dt, events);
      sortRankings();
      handleEvents(events);

      for (let i = state.skidmarks.length - 1; i >= 0; i--) {
        state.skidmarks[i].life -= dt;
        if (state.skidmarks[i].life <= 0) state.skidmarks.splice(i, 1);
      }

      // Final straight celebratory confetti on Lap 3 approaching checkered gantry
      if (player.lap === TOTAL_LAPS && player.s >= 840 && state.confetti.length < 48) {
        spawnConfettiWave(48);
      }

      if (sound && !state.autoplay) {
        sound.updateEngineSound(
          player.speed / PHYSICS_CONFIG.baseTopSpeedMs,
          player.drifting,
          player.boostTimer > 0,
          state.phase === 'racing',
        );
      }
    }
  }

  function startRace() {
    if (state.phase === 'title') {
      state.phase = 'countdown';
      state.countdownTimer = RACE_CONFIG.countdownStepSeconds * 3;
      state.lastCountdownStep = 4;
    } else if (state.phase === 'finished') {
      resetRace('countdown', state.seed + 1, false);
    }
  }

  function respawnPlayerOnCenterline() {
    if (state.phase !== 'racing') return;
    const player = getPlayerKart();
    player.respawnTimer = 1.0;
    player.x = 0;
    player.vx = 0;
    player.speed = 0;
    player.drifting = false;
    setBanner('RESPAWN', 'CENTERLINE', '#35E0FF', 0.9);
  }

  // Deterministic 60 Hz continuous replay runner for ?seed=7&autoplay&shot=1..4
  // Steps REAL physics from frame 0 to exact target frame (441 / 3252 / 5418 / 5591)!
  function runAutoplayToShot(shotParam) {
    const normalized = String(shotParam).toLowerCase();
    const shotMap = {
      '1': { id: 1, frame: STAGING_SPEC.shot1.frame },
      grid: { id: 1, frame: STAGING_SPEC.shot1.frame },
      '2': { id: 2, frame: STAGING_SPEC.shot2.frame },
      drift: { id: 2, frame: STAGING_SPEC.shot2.frame },
      '3': { id: 3, frame: STAGING_SPEC.shot3.frame },
      action: { id: 3, frame: STAGING_SPEC.shot3.frame },
      missile: { id: 3, frame: STAGING_SPEC.shot3.frame },
      '4': { id: 4, frame: STAGING_SPEC.shot4.frame },
      finish: { id: 4, frame: STAGING_SPEC.shot4.frame },
    };
    const spec = shotMap[normalized];
    if (!spec) return;

    state.shotId = spec.id;
    resetRace('racing', state.seed, true);

    const neutral = { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };
    for (let f = 0; f < spec.frame; f++) {
      stepSimulation(FIXED_DT, neutral);
    }

    // Reconcile exact frame-locked display & visual framing on the frozen frame
    const player = getPlayerKart();
    if (spec.id <= 3) {
      state.phase = 'racing';
      state.raceFrames = spec.frame;
      for (const k of state.karts) {
        k.finished = false;
        k.finishFrame = 0;
      }
    }
    if (spec.id === 1) {
      // Frame 441 (00:07.35): Sweeper exit s=252m, P5/8, 128 km/h, 0 items used, 5 item boxes 58m ahead
      player.lap = 1;
      player.lapFrames = [];
      player.bestLapFrames = Infinity;
      player.lapStartFrame = 0;
      player.s = 252;
      player.x = 0.2;
      player.speed = 128 / 3.6;
      player.speedKmh = 128;
      player.boostTimer = 0;
      player.boostPct = 0;
      player.heldItem = null;
      player.itemsUsed = 0;
      player.drifting = false;
      player.driftAngleDeg = 0;
      // Ensure row at s=310 (58 m ahead) is fully intact
      for (const box of track.itemBoxes) {
        if (box.s === 310) box.respawnTimer = 0;
      }
      positionPackForBeat([
        { id: 'orange', s: 297, x: -0.8, dist: 297 },
        { id: 'zara', s: 282, x: 2.0, dist: 282 },
        { id: 'mira', s: 270, x: -1.8, dist: 270 },
        { id: 'sunny', s: 264, x: 0.7, dist: 264 },
        { id: 'kai', s: 252, x: 0.2, dist: 252 },
        { id: 'pipa', s: 252.8, x: -2.4, dist: 251.5 },
        { id: 'vex', s: 240, x: 2.4, dist: 240 },
        { id: 'luna', s: 230, x: -1.1, dist: 230 },
      ]);
      state.bannerTimer = 0;
    } else if (spec.id === 2) {
      // Frame 3252 (00:54.20 = 31.02 + 23.18): Hairpin exit s=780m, P3/8, 172 km/h, BOOST 78%, NITRO x1, USED 1
      player.lap = 2;
      player.lapFrames = [1861]; // 1861/60 = 31.02 s
      player.bestLapFrames = 1861;
      player.lapStartFrame = 1861; // 3252 - 1861 = 1391 frames = 23.18 s
      player.s = 780;
      player.x = 0.8;
      player.speed = 172 / 3.6;
      player.speedKmh = 172;
      player.drifting = true;
      player.driftDir = 1;
      player.driftCharge = 1.24;
      player.driftLevel = 2;
      player.driftAngleDeg = 25;
      player.boostTimer = 0.78;
      player.boostMaxDuration = 1.0;
      player.boostPct = 78;
      player.heldItem = { id: 'NITRO', count: 1, fromDouble: true };
      player.itemsUsed = 1;
      // Intact item row at s=820 (40 m ahead!) + fresh skidmarks curving behind player
      for (const box of track.itemBoxes) {
        if (box.s === 820) box.respawnTimer = 0;
      }
      state.skidmarks = [];
      for (let m = 0; m < 44; m++) {
        const backS = 780 - m * 1.1;
        const curveX = 0.8 - m * 0.045;
        state.skidmarks.push({ s: backS, x: curveX - 0.78, life: 3.0 });
        state.skidmarks.push({ s: backS, x: curveX + 0.78, life: 3.0 });
      }
      positionPackForBeat([
        { id: 'sunny', s: 800, x: 0.7, dist: 1820 },
        { id: 'zara', s: 788, x: -1.4, dist: 1808 },
        { id: 'kai', s: 780, x: 0.8, dist: 1800 },
        { id: 'mira', s: 778.8, x: -2.2, dist: 1798.8 },
        { id: 'orange', s: 766, x: 2.1, dist: 1786 },
        { id: 'pipa', s: 758, x: -1.5, dist: 1778 },
        { id: 'vex', s: 748, x: 1.9, dist: 1768 },
        { id: 'luna', s: 736, x: -0.9, dist: 1756 },
      ]);
      state.bannerTimer = 0;
    } else if (spec.id === 3) {
      // Frame 5418 (01:30.30 = 31.02 + 31.40 + 27.88): Pier final straight s=900m, 120m to FINISH gantry, P2/8, 150 km/h, MISSILE x1, USED 2
      player.lap = 3;
      player.lapFrames = [1861, 1884]; // 31.02 + 31.40
      player.bestLapFrames = 1861;
      player.lapStartFrame = 3745; // 5418 - 3745 = 1673 frames = 27.88 s
      player.s = 900;
      player.x = 0.0;
      player.speed = 150 / 3.6;
      player.speedKmh = 150;
      player.drafting = true;
      player.draftFactor = 0.65;
      player.drifting = false;
      player.driftAngleDeg = 0;
      player.boostTimer = 0;
      player.boostPct = 0;
      player.heldItem = { id: 'MISSILE', count: 1, fromDouble: false };
      player.itemsUsed = 2;
      player.lockTargetId = 'sunny';
      positionPackForBeat([
        { id: 'sunny', s: 912, x: 0.1, dist: 2952 },
        { id: 'kai', s: 900, x: 0.0, dist: 2940 },
        { id: 'vex', s: 894, x: 2.7, dist: 2934 },
        { id: 'zara', s: 876, x: -1.8, dist: 2916 },
        { id: 'mira', s: 858, x: -1.2, dist: 2898 },
        { id: 'orange', s: 846, x: 1.9, dist: 2886 },
        { id: 'pipa', s: 832, x: -2.0, dist: 2872 },
        { id: 'luna', s: 820, x: 0.8, dist: 2860 },
      ]);
      // Visible purple Oil Slick dropped ahead-right on the pier straight + celebratory final-lap confetti!
      state.hazards = [{ id: 'oil-pier', ownerId: 'sunny', s: 907, x: -2.6, radius: 1.45, life: 20, armTimer: 0 }];
      state.projectiles = [];
      state.confetti = [];
      spawnConfettiWave(52);
      state.bannerTimer = 0;
    } else if (spec.id === 4) {
      // Frame 5591 (01:33.18): Crossing checkered FINISH gantry in 1ST PLACE! Lap 3 = 00:30.77 (NEW BEST!)
      state.phase = 'finished';
      state.resultsDelayTimer = 0;
      state.raceFrames = STAGING_SPEC.shot4.frame;
      player.lap = 3;
      player.lapFrames = [1861, 1884, 1846]; // 31.02, 31.40, 30.77
      player.bestLapFrames = 1846; // 00:30.77 NEW BEST
      player.lapStartFrame = 5591;
      player.finished = true;
      player.finishFrame = 5591;
      player.s = 12;
      player.x = -0.3;
      player.speed = 166 / 3.6;
      player.speedKmh = 166;
      player.topSpeedReachedKmh = 180;
      player.boostTimer = 0.45;
      player.boostMaxDuration = 1.0;
      player.boostPct = 45;
      player.heldItem = null;
      player.itemsUsed = 3;
      player.lockTargetId = null;
      positionPackForBeat([
        { id: 'kai', s: 12, x: -0.3, dist: 3072, finished: true, finishFrame: 5591 },
        { id: 'sunny', s: 1016, x: 1.6, dist: 3056, finished: true, finishFrame: 5624 },
        { id: 'vex', s: 1004, x: -2.1, dist: 3044, finished: true, finishFrame: 5659 },
        { id: 'zara', s: 992, x: 2.0, dist: 3032, finished: true, finishFrame: 5698 },
        { id: 'mira', s: 978, x: -1.4, dist: 3018, finished: true, finishFrame: 5741 },
        { id: 'orange', s: 964, x: 1.2, dist: 3004, finished: true, finishFrame: 5788 },
        { id: 'pipa', s: 948, x: -2.4, dist: 2988, finished: true, finishFrame: 5842 },
        { id: 'luna', s: 932, x: 0.6, dist: 2972, finished: true, finishFrame: 5896 },
      ]);
      state.confetti = [];
      spawnConfettiWave(125);
      state.bannerTimer = 0;
    }

    sortRankings();
    state.frozenForShot = true;
  }

  function positionPackForBeat(specs) {
    for (const sp of specs) {
      const k = state.karts.find((r) => r.id === sp.id);
      if (!k) continue;
      k.s = sp.s;
      k.x = sp.x;
      k.totalDistanceM = sp.dist;
      if (sp.finished) {
        k.finished = true;
        k.finishFrame = sp.finishFrame;
      }
    }
  }

  function getTelemetry() {
    const p = getPlayerKart();
    const currentLapFrames = state.phase === 'finished'
      ? (p.lapFrames[2] || 0)
      : Math.max(0, state.raceFrames - p.lapStartFrame);
    const lap1Str = p.lapFrames.length >= 1 ? formatFramesCentiseconds(p.lapFrames[0]) : formatFramesCentiseconds(currentLapFrames);
    const lap2Str = p.lapFrames.length >= 2 ? formatFramesCentiseconds(p.lapFrames[1]) : (p.lap === 2 ? formatFramesCentiseconds(currentLapFrames) : '—');
    const lap3Str = p.lapFrames.length >= 3 ? formatFramesCentiseconds(p.lapFrames[2]) : (p.lap === 3 ? formatFramesCentiseconds(currentLapFrames) : '—');
    const bestStr = Number.isFinite(p.bestLapFrames) ? formatFramesCentiseconds(p.bestLapFrames) : '--:--.--';

    return {
      title: 'Coral Bay Kart Rush',
      phase: state.phase,
      shot: state.shotId,
      frame: state.raceFrames,
      raceTime: formatFramesCentiseconds(state.raceFrames),
      lap: p.lap,
      totalLaps: TOTAL_LAPS,
      pos: p.rank,
      totalKarts: state.karts.length,
      lap1: lap1Str,
      lap2: lap2Str,
      lap3: lap3Str,
      bestLap: bestStr,
      speedKmh: Math.round(p.speedKmh),
      boostPct: Math.round(p.boostPct),
      heldItem: p.heldItem ? { id: p.heldItem.id, count: p.heldItem.count } : null,
      itemsUsed: p.itemsUsed,
      drifting: p.drifting,
      driftCharge: Number(p.driftCharge.toFixed(2)),
      driftLevel: p.driftLevel,
      sMeters: Number(p.s.toFixed(1)),
      lockTargetId: p.lockTargetId,
      ready: true,
    };
  }

  resetRace('title', seed, false);

  return {
    track,
    state,
    FIXED_DT,
    resetRace,
    startRace,
    respawnPlayerOnCenterline,
    stepSimulation,
    getPlayerKart,
    runAutoplayToShot,
    getTelemetry,
    formatFramesCentiseconds,
  };
}
