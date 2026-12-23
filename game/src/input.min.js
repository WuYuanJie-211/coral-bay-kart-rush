// Unified keyboard + mouse input controller for Coral Bay Kart Rush.
// Keyboard: W/Up throttle, S/Down brake, A/D or Left/Right steer, Space/Shift drift,
// E/Ctrl/X item, Enter start/restart, P pause, R respawn centerline, M mute.
// Mouse: Click UI buttons, hold left button to steer & accelerate, right-click for item.

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  let itemPressedLatch = false;
  let pointerDriving = false;
  let pointerNormX = 0;

  function onKeyDown(ev) {
    const code = ev.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      ev.preventDefault();
    }
    if (callbacks.onUserGesture) callbacks.onUserGesture();

    if (!keys.has(code)) {
      if (code === 'KeyE' || code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyX') {
        itemPressedLatch = true;
      }
      if (code === 'KeyR' && callbacks.onRespawn) callbacks.onRespawn();
      if (code === 'KeyP' && callbacks.onTogglePause) callbacks.onTogglePause();
      if (code === 'KeyM' && callbacks.onToggleMute) callbacks.onToggleMute();
      if (code === 'Enter' && callbacks.onConfirm) callbacks.onConfirm();
    }
    keys.add(code);
  }

  function onKeyUp(ev) {
    keys.delete(ev.code);
  }

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const rx = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: rx * canvas.width,
      y: ry * canvas.height,
      normX: (rx - 0.5) * 2,
    };
  }

  function onPointerDown(ev) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    const pos = toCanvasCoords(ev);
    pointerNormX = pos.normX;

    if (ev.button === 2) {
      itemPressedLatch = true;
      return;
    }

    if (callbacks.onCanvasClick && callbacks.onCanvasClick(pos.x, pos.y)) {
      return;
    }
    pointerDriving = true;
  }

  function onPointerMove(ev) {
    const pos = toCanvasCoords(ev);
    pointerNormX = pos.normX;
  }

  function onPointerUp() {
    pointerDriving = false;
  }

  function onContextMenu(ev) {
    ev.preventDefault();
  }

  function onBlur() {
    keys.clear();
    pointerDriving = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function samplePlayerControls() {
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyZ');

    let throttle = up ? 1 : 0;
    let brake = down ? 1 : 0;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);

    if (pointerDriving && steer === 0 && throttle === 0) {
      throttle = 1;
      steer = Math.max(-1, Math.min(1, pointerNormX * 1.45));
    }

    const useItem = itemPressedLatch;
    itemPressedLatch = false;

    return { throttle, brake, steer, drift, useItem };
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  return { samplePlayerControls, destroy };
}
