// Procedural Web Audio sound synthesizer for Coral Bay Kart Rush.
// Unlocked cleanly on first user gesture; silent and zero-cost in headless browsers.

export function createSoundEngine() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let driftGain = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlockAudio() {
    const audio = ensureContext();
    if (!audio || engineOsc) return;
    try {
      engineOsc = audio.createOscillator();
      engineGain = audio.createGain();
      const filter = audio.createBiquadFilter();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 70;
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      engineGain.gain.value = 0.0001;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(audio.destination);
      engineOsc.start();

      const noiseLen = audio.sampleRate;
      const noiseBuf = audio.createBuffer(1, noiseLen, audio.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
      const noiseSrc = audio.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;
      const band = audio.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1850;
      band.Q.value = 2.4;
      driftGain = audio.createGain();
      driftGain.gain.value = 0.0001;
      noiseSrc.connect(band);
      band.connect(driftGain);
      driftGain.connect(audio.destination);
      noiseSrc.start();
    } catch {
      engineOsc = null;
    }
  }

  function playTone(freq, duration, type = 'triangle', volume = 0.12, endFreq = freq) {
    if (muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function updateEngineSound(speedRatio, isDrifting, isBoosting, isRacing) {
    if (!ctx || !engineOsc || !engineGain || !driftGain) return;
    const now = ctx.currentTime;
    if (muted || !isRacing) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      driftGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }
    const targetFreq = 66 + Math.max(0, speedRatio) * 118 + (isBoosting ? 44 : 0);
    engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    engineGain.gain.setTargetAtTime(0.032 + Math.min(0.026, speedRatio * 0.026), now, 0.06);
    driftGain.gain.setTargetAtTime(isDrifting ? 0.044 : 0.0001, now, 0.04);
  }

  function playCountdownBeep(isGo) {
    if (isGo) {
      playTone(523.25, 0.22, 'triangle', 0.16, 783.99);
      playTone(659.25, 0.26, 'sine', 0.12, 1046.5);
    } else {
      playTone(440, 0.16, 'triangle', 0.13);
    }
  }

  function playItemPickup() {
    playTone(587.33, 0.09, 'sine', 0.11, 880);
    setTimeout(() => playTone(880, 0.14, 'triangle', 0.11, 1174.66), 65);
  }

  function playBoostWhoosh(level = 2) {
    const startFreq = 220 + level * 75;
    playTone(startFreq, 0.34, 'sawtooth', 0.09, startFreq * 2.15);
    playTone(startFreq * 1.5, 0.28, 'triangle', 0.08, startFreq * 2.6);
  }

  function playMissileLaunch() {
    playTone(720, 0.20, 'sawtooth', 0.11, 260);
  }

  function playOilDrop() {
    playTone(260, 0.14, 'sine', 0.10, 140);
  }

  function playSpinOut() {
    playTone(460, 0.32, 'sawtooth', 0.11, 125);
  }

  function playLapChime(isFinalLap) {
    playTone(523.25, 0.12, 'triangle', 0.12);
    setTimeout(() => playTone(659.25, 0.12, 'triangle', 0.12), 95);
    if (isFinalLap) {
      setTimeout(() => playTone(1046.5, 0.24, 'triangle', 0.14), 190);
    }
  }

  function playFinishFanfare(won) {
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [440, 523.25, 659.25];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.26, 'triangle', 0.13), idx * 105);
    });
  }

  function toggleMute() {
    muted = !muted;
    if (muted && engineGain && driftGain && ctx) {
      engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
      driftGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlockAudio,
    updateEngineSound,
    playCountdownBeep,
    playItemPickup,
    playBoostWhoosh,
    playMissileLaunch,
    playOilDrop,
    playSpinOut,
    playLapChime,
    playFinishFanfare,
    toggleMute,
    isMuted,
  };
}
