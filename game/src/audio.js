// Synthesised sound, no audio files: an engine hum that follows speed, a
// skid hiss while drifting, countdown beeps and a finish fanfare. Everything
// is created lazily on the first user gesture, so loading the page is silent,
// and every call is guarded so a browser without audio still plays.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 90;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;
      engineOsc.connect(filter);
      engineOsc2.connect(g2);
      g2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();

      // Skid: looped white noise through a bandpass.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.22, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + dur + 0.02);
    } catch {
      // Sound is garnish; a failed beep never stops the game.
    }
  }

  return {
    /** Call from a user gesture; resumes the context if the tab was hidden. */
    ensure() {
      const ok = ensure();
      if (ok && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ok;
    },
    /** Engine pitch and volume follow speed 0..1. */
    setEngine(speed01, on) {
      if (!ctx || !engineOsc || muted) return;
      try {
        const t = ctx.currentTime;
        const freq = 55 + speed01 * 165;
        engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
        engineOsc2.frequency.setTargetAtTime(freq * 1.5, t, 0.08);
        engineGain.gain.setTargetAtTime(on ? 0.05 + speed01 * 0.05 : 0, t, 0.1);
      } catch {
        // Ignore audio errors.
      }
    },
    /** Skid hiss on while the car slides. */
    setSkid(on) {
      if (!ctx || !skidGain) return;
      try {
        skidGain.gain.setTargetAtTime(on && !muted ? 0.06 : 0, ctx.currentTime, 0.05);
      } catch {
        // Ignore audio errors.
      }
    },
    countdownBeep(final) {
      beep(final ? 1320 : 880, 0, final ? 0.5 : 0.18);
    },
    finishFanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => beep(freq, i * 0.13, 0.3));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain && ctx) {
        try {
          engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
          if (skidGain) skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        } catch {
          // Ignore audio errors.
        }
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
