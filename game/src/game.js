// Core Solaris GP game simulation, race state machine, particle/skidmark FX,
// smooth look-ahead camera, and deterministic scenario setup for testing & capture.

import {
  DRIFT_TIERS,
  FIXED_DT,
  ITEM_TYPES,
  RACE_CONFIG,
  RACER_ROSTER,
  TOTAL_LAPS,
} from './config.js';
import { computeAiControls } from './ai.js';
import { activateKartItem, checkItemBoxPickups, stepItemsAndHazards } from './items.js';
import { createKartState, resolveKartCollisions, stepKartPhysics, triggerBoost, triggerSpinOut } from './physics.js';
import { createSeededRng } from './random.js';
import { buildCoralSunwayTrack, pointAtProgress } from './track.js';

export function createKartRaceGame(seed = 7, sound = null) {
  const track = buildCoralSunwayTrack();
  let rng = createSeededRng(seed);

  const state = {
    seed,
    phase: 'title', // 'title' | 'countdown' | 'racing' | 'finished'
    paused: false,
    elapsed: 0,
    raceTime: 0,
    countdownTimer: RACE_CONFIG.countdownSeconds,
    lastCountdownInt: 4,
    bannerText: '',
    bannerSubtext: '',
    bannerColor: '#ffb703',
    bannerTimer: 0,
    camera: { x: 1460, y: 465, zoom: 1.0, shake: 0 },
    karts: [],
    projectiles: [],
    hazards: [],
    ripples: [],
    particles: [],
    skidmarks: [],
    confetti: [],
    nextEntityId: 1,
    activeButtons: [],
    frozenForShot: false,
    shotLabel: null,
  };

  function resetRace(nextPhase = 'countdown', newSeed = state.seed) {
    state.seed = newSeed;
    rng = createSeededRng(newSeed);
    state.phase = nextPhase;
    state.paused = false;
    state.raceTime = 0;
    state.countdownTimer = RACE_CONFIG.countdownSeconds;
    state.lastCountdownInt = 4;
    state.bannerText = '';
    state.bannerSubtext = '';
    state.bannerTimer = 0;
    state.projectiles = [];
    state.hazards = [];
    state.ripples = [];
    state.particles = [];
    state.skidmarks = [];
    state.confetti = [];
    state.nextEntityId = 1;
    state.frozenForShot = false;

    // Reset all item boxes
    for (const box of track.itemBoxes) {
      box.respawnTimer = 0;
    }

    // Build 6 racers on the starting grid (Player starts P1 front-left or P4? Put player P1 on pole or P2 for thrilling pack view!)
    // Placing SOL in grid slot 0 (pole position!) puts the player right behind the checkered gantry with 5 colorful rivals stacked tightly behind/beside!
    state.karts = RACER_ROSTER.map((def, idx) => createKartState(def, idx, track));

    const player = getPlayerKart();
    state.camera.x = player.x + 110;
    state.camera.y = player.y + 10;
    state.camera.zoom = 1.04;
    state.camera.shake = 0;
  }

  function getPlayerKart() {
    return state.karts.find((k) => k.isPlayer) || state.karts[0];
  }

  function setBanner(text, subtext = '', color = '#ffb703', duration = 1.5) {
    state.bannerText = text;
    state.bannerSubtext = subtext;
    state.bannerColor = color;
    state.bannerTimer = duration;
  }

  function spawnParticle(p) {
    if (state.particles.length > 260) state.particles.shift();
    state.particles.push(p);
  }

  function emitDriftSparks(kart) {
    const tier = kart.driftTier > 0 ? DRIFT_TIERS[kart.driftTier - 1] : null;
    const color = tier ? tier.sparkColor : '#ffe999';
    const core = tier ? tier.coreColor : '#ffffff';
    const count = tier ? 2 + tier.id : 1;
    const backX = kart.x - Math.cos(kart.heading) * 18;
    const backY = kart.y - Math.sin(kart.heading) * 18;
    const rightX = -Math.sin(kart.heading);
    const rightY = Math.cos(kart.heading);

    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? 1 : -1) * 11;
      const spread = rng.range(-0.65, 0.65);
      const speed = rng.range(95, 220);
      const a = kart.heading + Math.PI + spread - kart.driftDir * 0.35;
      spawnParticle({
        x: backX + rightX * side,
        y: backY + rightY * side,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: tier ? rng.range(3.2, 6.2) : rng.range(2.2, 4.0),
        color: i === 0 ? core : color,
        life: rng.range(0.18, 0.34),
        maxLife: 0.34,
        kind: 'spark',
      });
    }
  }

  function emitBoostFlame(kart) {
    const backX = kart.x - Math.cos(kart.heading) * 23;
    const backY = kart.y - Math.sin(kart.heading) * 23;
    const rightX = -Math.sin(kart.heading);
    const rightY = Math.cos(kart.heading);
    for (const side of [-7, 7]) {
      spawnParticle({
        x: backX + rightX * side,
        y: backY + rightY * side,
        vx: -Math.cos(kart.heading) * rng.range(120, 210) + rng.range(-25, 25),
        vy: -Math.sin(kart.heading) * rng.range(120, 210) + rng.range(-25, 25),
        size: rng.range(5.5, 9.5),
        color: kart.shieldTimer > 0 ? '#ffd60a' : rng.nextFloat() < 0.5 ? '#ff7b00' : '#00f5d4',
        life: 0.16,
        maxLife: 0.16,
        kind: 'flame',
      });
    }
  }

  function emitBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const sp = rng.range(70, 210);
      spawnParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rng.range(4, 7.5),
        color,
        life: rng.range(0.28, 0.55),
        maxLife: 0.55,
        kind: 'burst',
      });
    }
  }

  function spawnConfettiWave(count = 95) {
    const colors = ['#ff3838', '#ffb703', '#00c6ff', '#00e676', '#ff4ecd', '#ffffff'];
    for (let i = 0; i < count; i++) {
      state.confetti.push({
        x: rng.range(0, 1280),
        y: rng.range(-220, 420),
        vx: rng.range(-48, 48),
        vy: rng.range(75, 165),
        w: rng.range(7, 13),
        h: rng.range(5, 9),
        rot: rng.range(0, Math.PI * 2),
        vrot: rng.range(-5, 5),
        color: colors[i % colors.length],
      });
    }
  }

  function sortRankings() {
    const sorted = [...state.karts].sort((a, b) => b.totalScore - a.totalScore);
    for (let i = 0; i < sorted.length; i++) {
      sorted[i].rank = i + 1;
    }
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'pickup') {
        emitBurst(ev.x, ev.y, '#00e5ff', 14);
        if (ev.isPlayer) {
          const spec = ITEM_TYPES[ev.item];
          setBanner(spec.name, 'PRESS E / SHIFT TO USE', spec.color, 1.35);
          if (sound) sound.playItemPickup();
        }
      } else if (ev.type === 'boost') {
        emitBurst(ev.x, ev.y, ev.color || '#ff9f1c', 12);
        if (ev.isPlayer) {
          state.camera.shake = Math.max(state.camera.shake, 5.5);
          if (ev.label) setBanner(ev.label, '', ev.color || '#ff9f1c', 0.9);
          if (sound) sound.playBoostWhoosh(ev.tier || 2);
        }
      } else if (ev.type === 'orb_fire') {
        if (ev.isPlayer && sound) sound.playOrbLaunch();
      } else if (ev.type === 'spin') {
        emitBurst(ev.x, ev.y, '#fff3b0', 18);
        if (ev.isPlayer) {
          state.camera.shake = 10;
          setBanner('SPIN OUT!', 'SHIELD RECOVERING', '#ff4757', 0.95);
          if (sound) sound.playSpinOut();
        }
      } else if (ev.type === 'lap' && ev.isPlayer) {
        const isFinal = ev.lap === TOTAL_LAPS;
        setBanner(isFinal ? 'FINAL LAP!' : `LAP ${ev.lap} / ${TOTAL_LAPS}`, isFinal ? 'PUSH FOR 1ST!' : '', isFinal ? '#ff4757' : '#00c6ff', 1.6);
        if (sound) sound.playLapChime(isFinal);
      } else if (ev.type === 'finish' && ev.isPlayer) {
        state.phase = 'finished';
        sortRankings();
        spawnConfettiWave(110);
        const player = getPlayerKart();
        if (sound) sound.playFinishFanfare(player.rank === 1);
      }
    }
  }

  function stepSimulation(dt, playerControls) {
    state.elapsed += dt;

    if (state.paused || state.frozenForShot) return;

    if (state.bannerTimer > 0) {
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    }

    // Update confetti in finish screen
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
      const player = getPlayerKart();
      state.camera.x = player.x + 125;
      state.camera.y = player.y + 8;
      state.camera.zoom = 1.05;
      if (sound) sound.updateEngineSound(0, false, false, false);
      return;
    }

    if (state.phase === 'countdown') {
      state.countdownTimer = Math.max(0, state.countdownTimer - dt);
      const ceilSec = Math.ceil(state.countdownTimer);
      if (ceilSec < state.lastCountdownInt && ceilSec >= 1) {
        state.lastCountdownInt = ceilSec;
        if (sound) sound.playCountdownBeep(false);
      }
      if (state.countdownTimer <= 0) {
        state.phase = 'racing';
        setBanner('GO!', 'SUNBURST START!', '#00e676', 1.1);
        if (sound) sound.playCountdownBeep(true);
      }
      const player = getPlayerKart();
      state.camera.x += (player.x + 115 - state.camera.x) * Math.min(1, dt * 6);
      state.camera.y += (player.y + 8 - state.camera.y) * Math.min(1, dt * 6);
      state.camera.zoom += (1.03 - state.camera.zoom) * Math.min(1, dt * 4);
      if (sound) sound.updateEngineSound(0.18, false, false, false);
      return;
    }

    if (state.phase === 'racing' || state.phase === 'finished') {
      if (state.phase === 'racing') {
        state.raceTime += dt;
      }

      const events = [];
      const player = getPlayerKart();

      for (const kart of state.karts) {
        let ctrl;
        if (kart.isPlayer && state.phase === 'racing') {
          ctrl = playerControls;
        } else {
          ctrl = computeAiControls(kart, track, state.karts, player, dt, rng);
        }

        if (ctrl.useItem && kart.heldItem) {
          activateKartItem(kart, state.karts, state, events);
        }

        stepKartPhysics(kart, ctrl, track, dt, state.raceTime, events);

        // Drift skidmarks & sparks
        if (kart.drifting && kart.surface === 'road') {
          emitDriftSparks(kart);
          const backX = kart.x - Math.cos(kart.heading) * 14;
          const backY = kart.y - Math.sin(kart.heading) * 14;
          const rightX = -Math.sin(kart.heading);
          const rightY = Math.cos(kart.heading);
          if (state.skidmarks.length > 360) state.skidmarks.splice(0, 2);
          state.skidmarks.push(
            { x: backX + rightX * 10, y: backY + rightY * 10, alpha: 0.42 },
            { x: backX - rightX * 10, y: backY - rightY * 10, alpha: 0.42 },
          );
        }

        if (kart.boostTimer > 0 || kart.shieldTimer > 0) {
          emitBoostFlame(kart);
        }
      }

      resolveKartCollisions(state.karts, events);
      checkItemBoxPickups(state.karts, track, rng, dt, events);
      stepItemsAndHazards(state, state.karts, track, dt, events);
      sortRankings();
      handleEvents(events);

      // Step particles & skidmark fade
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        if (p.life <= 0) state.particles.splice(i, 1);
      }
      for (let i = state.skidmarks.length - 1; i >= 0; i--) {
        state.skidmarks[i].alpha -= dt * 0.055;
        if (state.skidmarks[i].alpha <= 0.02) state.skidmarks.splice(i, 1);
      }

      // Smooth look-ahead camera with speed-responsive zoom
      const lookDist = Math.min(135, Math.max(40, player.speed * 0.24));
      const targetCamX = player.x + Math.cos(player.heading) * lookDist;
      const targetCamY = player.y + Math.sin(player.heading) * lookDist;
      state.camera.x += (targetCamX - state.camera.x) * Math.min(1, dt * 6.5);
      state.camera.y += (targetCamY - state.camera.y) * Math.min(1, dt * 6.5);
      const speedZoom = player.boostTimer > 0 ? 0.94 : 1.0 - Math.min(0.06, Math.max(0, player.speed / 540) * 0.05);
      state.camera.zoom += (speedZoom - state.camera.zoom) * Math.min(1, dt * 4.2);
      state.camera.shake = Math.max(0, state.camera.shake - dt * 28);

      if (sound) {
        sound.updateEngineSound(
          Math.abs(player.speed) / 540,
          player.drifting,
          player.boostTimer > 0 || player.shieldTimer > 0,
          state.phase === 'racing',
        );
      }
    }
  }

  function startRace() {
    if (state.phase === 'title') {
      state.phase = 'countdown';
      state.countdownTimer = RACE_CONFIG.countdownSeconds;
      state.lastCountdownInt = 4;
    } else if (state.phase === 'finished') {
      resetRace('countdown', state.seed + 1);
    }
  }

  // Deterministic live-simulation scenario builder for reproducible real browser screenshots
  function applyShotPreset(shotName) {
    state.shotLabel = shotName;
    if (shotName === 'grid') {
      resetRace('countdown', state.seed);
      state.countdownTimer = 1.65; // Amber/Red starting lights dramatic beat
      state.elapsed = 1.4;
      const player = getPlayerKart();
      // Frame all 6 grid karts, checkered gantry, cheering grandstands, beach & ocean cleanly
      state.camera.x = player.x + 125;
      state.camera.y = player.y + 18;
      state.camera.zoom = 0.94;
      // Add subtle revving exhaust puffs behind grid karts
      for (const k of state.karts) {
        const bx = k.x - Math.cos(k.heading) * 26;
        const by = k.y - Math.sin(k.heading) * 26;
        for (let i = 0; i < 3; i++) {
          spawnParticle({
            x: bx + rng.range(-8, 2),
            y: by + rng.range(-9, 9),
            vx: -30,
            vy: 0,
            size: rng.range(4, 7),
            color: 'rgba(245, 250, 255, 0.72)',
            life: 0.25,
            maxLife: 0.35,
            kind: 'smoke',
          });
        }
      }
      state.frozenForShot = true;
      return;
    }

    if (shotName === 'drift') {
      // Mid-race Lap 2 sweeping around Canyon Cove with shortcut + Item Prisms + blazing drift sparks!
      resetRace('racing', state.seed);
      state.raceTime = 41.35;
      state.elapsed = 41.35;
      const placements = [
        { idx: 0, prog: 0.625, offset: -36, lap: 2, speed: 525, item: 'TURBO_POD' }, // Player SOL drifting hard into Turn 4!
        { idx: 1, prog: 0.650, offset: 22, lap: 2, speed: 495, item: 'RIPPLE_ORB' },
        { idx: 2, prog: 0.602, offset: 30, lap: 2, speed: 510, item: null },
        { idx: 3, prog: 0.578, offset: -22, lap: 2, speed: 480, item: 'FOAM_SLICK' },
        { idx: 4, prog: 0.72, offset: 0, lap: 2, speed: 545, item: null, onShortcut: true },
        { idx: 5, prog: 0.535, offset: 14, lap: 2, speed: 470, item: 'SUN_SHIELD' },
      ];
      placeKartsForPreset(placements);

      const player = getPlayerKart();
      player.drifting = true;
      player.driftDir = 1;
      player.driftTime = 1.52;
      player.driftTier = 2;
      player.driftSlipAngle = 0.42;
      player.boostTimer = 0.28;
      player.boostPower = 140;

      // Item box row prominently visible just ahead through the sweeping hairpin
      const sBox = pointAtProgress(track, 0.674);
      for (let i = 0; i < 4; i++) {
        const lane = -58 + i * 38;
        track.itemBoxes[i].x = sBox.x + sBox.nx * lane;
        track.itemBoxes[i].y = sBox.y + sBox.ny * lane;
        track.itemBoxes[i].respawnTimer = 0;
      }

      // Authentic twin drift rubber tracks curving behind player
      for (let step = 0; step < 26; step++) {
        const t = step / 26;
        const backSample = pointAtProgress(track, 0.625 - t * 0.036);
        const rx = backSample.x + backSample.nx * (-36 + t * 18);
        const ry = backSample.y + backSample.ny * (-36 + t * 18);
        state.skidmarks.push({ x: rx + backSample.nx * 10, y: ry + backSample.ny * 10, alpha: 0.46 * (1 - t * 0.55) });
        state.skidmarks.push({ x: rx - backSample.nx * 10, y: ry - backSample.ny * 10, alpha: 0.46 * (1 - t * 0.55) });
      }
      for (let i = 0; i < 32; i++) emitDriftSparks(player);
      for (let i = 0; i < 10; i++) emitBoostFlame(player);

      sortRankings();
      setBanner('SUPER DRIFT!', 'COVE CUTOFF AHEAD', '#ff8c1a', 1.2);
      state.camera.x = player.x + 25;
      state.camera.y = player.y - 95;
      state.camera.zoom = 0.93;
      state.frozenForShot = true;
      return;
    }

    if (shotName === 'action') {
      // Dramatic Lap 3 comeback item clash: clean sightlines showing Ripple Orb hit + spin-out + Turbo surge + Foam Slick + Item Prisms ahead!
      resetRace('racing', state.seed);
      state.raceTime = 78.64;
      state.elapsed = 78.64;
      const placements = [
        { idx: 0, prog: 0.214, offset: -36, lap: 3, speed: 695, item: 'SUN_SHIELD' }, // SOL blazing inside on Turbo + Sun Shield!
        { idx: 1, prog: 0.228, offset: 22, lap: 3, speed: 270, item: null },           // MIRA spinning out cleanly from Ripple Orb!
        { idx: 2, prog: 0.272, offset: -22, lap: 3, speed: 515, item: 'TURBO_POD' },   // KAI ahead dodging incoming Ripple Orb!
        { idx: 3, prog: 0.184, offset: 26, lap: 3, speed: 505, item: 'RIPPLE_ORB' },   // ZARA swerving around Foam Slick!
        { idx: 4, prog: 0.166, offset: -34, lap: 3, speed: 492, item: null },
        { idx: 5, prog: 0.145, offset: 18, lap: 3, speed: 485, item: 'FOAM_SLICK' },
      ];
      placeKartsForPreset(placements);

      // Shift this row's item boxes cleanly further down the straight (prog 0.256) so they never overlap MIRA's spin silhouette
      const sBox = pointAtProgress(track, 0.254);
      for (let i = 0; i < 4; i++) {
        const lane = -58 + i * 38;
        track.itemBoxes[i].x = sBox.x + sBox.nx * lane;
        track.itemBoxes[i].y = sBox.y + sBox.ny * lane;
        track.itemBoxes[i].respawnTimer = 0;
      }

      const player = getPlayerKart();
      triggerBoost(player, 235, 1.15, 'TURBO POD!');
      player.shieldTimer = 2.4;

      // Rival MIRA hit by Ripple Orb -> crisp single spin-out + cyan shockwave ring!
      const mira = state.karts[1];
      triggerSpinOut(mira, []);
      mira.spinTimer = 0.36;
      mira.spinAngle = Math.PI * 0.92;
      state.ripples.push({ x: mira.x, y: mira.y, radius: 56, maxRadius: 92, life: 0.24, maxLife: 0.42, color: '#00e5ff' });
      emitBurst(mira.x, mira.y, '#00e5ff', 22);

      // Active homing Ripple Orb streaking along the road toward KAI ahead
      const orbPt = pointAtProgress(track, 0.244);
      state.projectiles.push({
        id: 'orb-shot',
        ownerId: player.id,
        targetId: state.karts[2].id,
        x: orbPt.x + orbPt.nx * -18,
        y: orbPt.y + orbPt.ny * -18,
        angle: orbPt.angle,
        speed: 820,
        radius: 18,
        life: 2.2,
        pulse: 3.1,
        bounces: 0,
      });

      // Glowing sea-foam slick hazard dropped cleanly in the midfield lane
      const slickPt = pointAtProgress(track, 0.197);
      state.hazards.push({
        id: 'foam-shot',
        ownerId: player.id,
        x: slickPt.x + slickPt.nx * 36,
        y: slickPt.y + slickPt.ny * 36,
        radius: 28,
        life: 14,
        armTimer: 0,
        wobble: 1.2,
      });

      for (let i = 0; i < 22; i++) emitBoostFlame(player);
      sortRankings();
      setBanner('FINAL LAP!', 'RIPPLE ORB HIT!', '#00e5ff', 1.4);
      state.camera.x = (player.x + mira.x) * 0.5 + 20;
      state.camera.y = (player.y + mira.y) * 0.5 + 32;
      state.camera.zoom = 0.94;
      state.frozenForShot = true;
      return;
    }

    if (shotName === 'finish') {
      // Crossing the checkered Start/Finish arch in 1ST PLACE with unobstructed view of winning kart + gantry on left, podium card on right!
      resetRace('finished', state.seed);
      state.raceTime = 94.28;
      state.elapsed = 94.28;
      const placements = [
        { idx: 0, prog: 0.020, offset: -12, lap: 3, speed: 580, item: null, finished: true, finishTime: 93.84, bestLap: 29.72 },
        { idx: 1, prog: 0.996, offset: 36, lap: 3, speed: 525, item: null, finished: true, finishTime: 94.61, bestLap: 30.18 },
        { idx: 2, prog: 0.980, offset: -40, lap: 3, speed: 510, item: null, finished: true, finishTime: 95.34, bestLap: 30.55 },
        { idx: 3, prog: 0.962, offset: 18, lap: 3, speed: 495, item: null, finished: true, finishTime: 96.42, bestLap: 31.02 },
        { idx: 4, prog: 0.944, offset: -26, lap: 3, speed: 488, item: null, finished: true, finishTime: 97.85, bestLap: 31.49 },
        { idx: 5, prog: 0.928, offset: 42, lap: 3, speed: 480, item: null, finished: true, finishTime: 99.12, bestLap: 32.10 },
      ];
      placeKartsForPreset(placements);
      const player = getPlayerKart();
      triggerBoost(player, 180, 0.9, '');
      for (let i = 0; i < 18; i++) emitBoostFlame(player);
      sortRankings();
      spawnConfettiWave(125);
      for (const c of state.confetti) {
        c.y = rng.range(10, 680);
      }
      // Pan camera right so the checkered gantry & SOL crossing 1st sit cleanly in the left half while podium sits on right!
      state.camera.x = player.x + 175;
      state.camera.y = player.y + 8;
      state.camera.zoom = 0.96;
      state.frozenForShot = true;
    }
  }

  function placeKartsForPreset(specs) {
    for (const sp of specs) {
      const kart = state.karts[sp.idx];
      if (!kart) continue;
      if (sp.onShortcut) {
        const pt = track.shortcutSamples[Math.floor(track.shortcutSamples.length * 0.48)];
        kart.x = pt.x;
        kart.y = pt.y;
        kart.heading = pt.angle;
        kart.surface = 'shortcut';
      } else {
        const s = pointAtProgress(track, sp.prog);
        kart.x = s.x + s.nx * sp.offset;
        kart.y = s.y + s.ny * sp.offset;
        kart.heading = s.angle;
        kart.sampleIndex = s.index;
        kart.surface = 'road';
      }
      kart.speed = sp.speed;
      kart.vx = Math.cos(kart.heading) * sp.speed;
      kart.vy = Math.sin(kart.heading) * sp.speed;
      kart.lap = sp.lap;
      kart.maxCheckpoint = Math.floor(sp.prog * RACE_CONFIG.checkpointCount);
      kart.trackProgress = sp.prog;
      kart.lastProgress = sp.prog;
      kart.heldItem = sp.item || null;
      if (sp.finished) {
        kart.finished = true;
        kart.finishTime = sp.finishTime;
        kart.bestLapTime = sp.bestLap;
        kart.totalScore = TOTAL_LAPS + 1 + Math.max(0, 1000 - sp.finishTime) * 0.0001;
      } else {
        kart.totalScore = (sp.lap - 1) + sp.prog;
      }
    }
  }

  resetRace('title', seed);

  return {
    track,
    state,
    FIXED_DT,
    resetRace,
    startRace,
    stepSimulation,
    getPlayerKart,
    applyShotPreset,
  };
}
