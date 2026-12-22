// Unified keyboard + mouse input controller for Solaris GP.
// Keyboard: WASD / Arrows to drive, Space / Z to drift, E / Shift / X for item, P pause, R restart, M mute.
// Mouse: Click UI buttons, or hold left mouse button on the track to steer & accelerate (right-click for item).

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  let itemPressedLatch = false;
  let pointerDriving = false;
  let pointerX = 0;
  let pointerY = 0;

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
      if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') {
        itemPressedLatch = true;
      }
      if (code === 'KeyR' && callbacks.onRestart) callbacks.onRestart();
      if (code === 'KeyP' && callbacks.onTogglePause) callbacks.onTogglePause();
      if (code === 'KeyM' && callbacks.onToggleMute) callbacks.onToggleMute();
      if ((code === 'Enter' || code === 'Space') && callbacks.onConfirm) callbacks.onConfirm();
    }
    keys.add(code);
  }

  function onKeyUp(ev) {
    keys.delete(ev.code);
  }

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  }

  function onPointerDown(ev) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    const pos = toCanvasCoords(ev);
    pointerX = pos.x;
    pointerY = pos.y;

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
    pointerX = pos.x;
    pointerY = pos.y;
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

  function samplePlayerControls(kartScreenPos, kartHeading) {
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const drift = keys.has('Space') || keys.has('KeyZ');

    let throttle = up ? 1 : 0;
    let brake = down ? 1 : 0;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);

    // Mouse steering when holding pointer on canvas (no conflicting keyboard steer)
    if (pointerDriving && steer === 0 && throttle === 0 && kartScreenPos) {
      const dx = pointerX - kartScreenPos.x;
      const dy = pointerY - kartScreenPos.y;
      if (Math.hypot(dx, dy) > 24) {
        const desired = Math.atan2(dy, dx);
        let diff = desired - kartHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 1.85));
        throttle = 1;
      }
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
