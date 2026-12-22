// Main entrypoint for Solaris GP: mounts full-bleed canvas, wires input/audio/renderer,
// runs fixed-timestep race loop, and supports deterministic ?shot= browser capture.

import { createSoundEngine } from './audio.js';
import { createKartRaceGame } from './game.js';
import { createInputController } from './input.js';
import { createGameRenderer } from './renderer.js';

const canvas = document.getElementById('race-canvas');
const srStatus = document.getElementById('sr-status');

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed')) || 7;

const sound = createSoundEngine();
const game = createKartRaceGame(seedParam, sound);
const renderer = createGameRenderer(canvas);

function syncCanvasResolution() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(640, Math.round(window.innerWidth * dpr));
  const h = Math.max(480, Math.round(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

syncCanvasResolution();
window.addEventListener('resize', syncCanvasResolution);

function hitTestButtons(px, py) {
  for (const btn of game.state.activeButtons) {
    if (px >= btn.x && px <= btn.x + btn.w && py >= btn.y && py <= btn.y + btn.h) {
      if (btn.id === 'start') {
        game.startRace();
        announce('Race starting! Get ready.');
        return true;
      }
      if (btn.id === 'restart') {
        game.resetRace('countdown', game.state.seed + 1);
        announce('New race starting.');
        return true;
      }
      if (btn.id === 'mute') {
        sound.toggleMute();
        return true;
      }
      if (btn.id === 'pause') {
        game.state.paused = !game.state.paused;
        return true;
      }
    }
  }
  return false;
}

function announce(msg) {
  if (srStatus) srStatus.textContent = msg;
}

const input = createInputController(canvas, {
  onUserGesture: () => sound.unlockAudio(),
  onCanvasClick: (x, y) => hitTestButtons(x, y),
  onConfirm: () => {
    if (game.state.phase === 'title' || game.state.phase === 'finished') {
      game.startRace();
    }
  },
  onRestart: () => {
    game.resetRace('countdown', game.state.seed + 1);
    announce('Restarted race.');
  },
  onTogglePause: () => {
    if (game.state.phase === 'racing') {
      game.state.paused = !game.state.paused;
    }
  },
  onToggleMute: () => {
    sound.toggleMute();
  },
});

if (shotParam) {
  game.applyShotPreset(shotParam);
}

// Read-only telemetry hook for automated testing and screenshot verification
window.__KART_SHOT__ = {
  getState: () => {
    const p = game.getPlayerKart();
    return {
      phase: game.state.phase,
      shot: game.state.shotLabel,
      lap: p.lap,
      rank: p.rank,
      speed: Math.round(p.speed),
      heldItem: p.heldItem,
      drifting: p.drifting,
      driftTier: p.driftTier,
      raceTime: Number(game.state.raceTime.toFixed(2)),
      ready: true,
    };
  },
};

let accumulator = 0;
let lastFrameMs = performance.now();

function frameLoop(nowMs) {
  const delta = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  if (!game.state.frozenForShot) {
    accumulator += delta;
    const player = game.getPlayerKart();
    const playerScreen = renderer.worldToScreen(player.x, player.y, game.state.camera);
    while (accumulator >= game.FIXED_DT) {
      const controls = input.samplePlayerControls(playerScreen, player.heading);
      game.stepSimulation(game.FIXED_DT, controls);
      accumulator -= game.FIXED_DT;
    }
  }

  renderer.renderFrame(game, sound.isMuted());
  requestAnimationFrame(frameLoop);
}

// Render initial frame synchronously so headless capture sees immediate crisp output
renderer.renderFrame(game, sound.isMuted());
requestAnimationFrame(frameLoop);
