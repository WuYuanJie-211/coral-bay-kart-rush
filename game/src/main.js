// Main entrypoint for Coral Bay Kart Rush: mounts full-bleed canvas, wires input/audio/renderer,
// runs fixed 60 Hz race loop, and supports deterministic ?seed=7&autoplay&shot=N replay capture.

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

function announce(msg) {
  if (srStatus) srStatus.textContent = msg;
}

function hitTestButtons(px, py) {
  for (const btn of game.state.activeButtons) {
    if (px >= btn.x && px <= btn.x + btn.w && py >= btn.y && py <= btn.y + btn.h) {
      if (btn.id === 'start') {
        game.startRace();
        announce('Coral Bay Kart Rush starting! Get ready.');
        return true;
      }
      if (btn.id === 'restart') {
        game.resetRace('countdown', game.state.seed + 1, false);
        announce('New race starting.');
        return true;
      }
      if (btn.id === 'mute') {
        sound.toggleMute();
        return true;
      }
    }
  }
  return false;
}

const input = createInputController(canvas, {
  onUserGesture: () => sound.unlockAudio(),
  onCanvasClick: (x, y) => hitTestButtons(x, y),
  onConfirm: () => {
    if (game.state.phase === 'title' || game.state.phase === 'finished') {
      game.startRace();
    }
  },
  onRespawn: () => {
    if (game.state.phase === 'finished') {
      game.resetRace('countdown', game.state.seed + 1, false);
    } else {
      game.respawnPlayerOnCenterline();
    }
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
  game.runAutoplayToShot(shotParam);
}

// Read-only telemetry hook for automated testing and screenshot verification
window.__KART_SHOT__ = {
  getState: () => game.getTelemetry(),
};

let accumulator = 0;
let lastFrameMs = performance.now();

function frameLoop(nowMs) {
  const delta = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  if (!game.state.frozenForShot) {
    accumulator += delta;
    while (accumulator >= game.FIXED_DT) {
      const controls = input.samplePlayerControls();
      game.stepSimulation(game.FIXED_DT, controls);
      accumulator -= game.FIXED_DT;
    }
  }

  renderer.renderFrame(game, sound.isMuted());
  requestAnimationFrame(frameLoop);
}

renderer.renderFrame(game, sound.isMuted());
requestAnimationFrame(frameLoop);
