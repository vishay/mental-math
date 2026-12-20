/* Numera — Synthesized Web Audio Feedback */
window.Numera = window.Numera || {};

(function (N) {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0, freqEnd = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function correct(streak = 1) {
    // Gentle ascending pentatonic pitch shift with streak
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
    const idx = Math.min(notes.length - 1, Math.max(0, streak - 1));
    const base = notes[idx];
    tone(base, 0.11, 'triangle', 0.075, 0);
    if (streak >= 5) {
      tone(base * 1.25, 0.12, 'sine', 0.045, 0.045);
    }
  }

  function wrong() {
    tone(190, 0.14, 'sawtooth', 0.035, 0, 130);
    tone(155, 0.16, 'triangle', 0.05, 0.03, 110);
  }

  function tick() {
    tone(880, 0.045, 'sine', 0.03, 0);
  }

  function click() {
    tone(420, 0.035, 'triangle', 0.03, 0, 320);
  }

  function finish() {
    tone(523.25, 0.22, 'triangle', 0.065, 0);
    tone(659.25, 0.22, 'triangle', 0.06, 0.08);
    tone(783.99, 0.32, 'triangle', 0.065, 0.16);
    tone(1046.5, 0.42, 'sine', 0.05, 0.25);
  }

  function start() {
    tone(440, 0.08, 'triangle', 0.05, 0);
    tone(659.25, 0.12, 'triangle', 0.06, 0.06);
  }

  N.audio = {
    setEnabled,
    correct,
    wrong,
    tick,
    click,
    finish,
    start
  };
})(window.Numera);
