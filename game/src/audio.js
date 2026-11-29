// audio.js — tiny synthesized sound effects through WebAudio. No audio
// files are shipped; every sound is an oscillator burst made at runtime.
// The context is created on the first user gesture, so headless runs and
// the screenshot presets stay silent.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (AC) ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function blip(freq, dur, type, gain, slideTo) {
  if (muted || !ctx) return;
  try {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Audio is decoration; never break the game over it.
  }
}

function noiseBurst(dur, gain, lowpass) {
  if (muted || !ctx) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start();
  } catch {
    // Decoration only.
  }
}

export const sfx = {
  thud(strength) {
    blip(90 + Math.random() * 40, 0.09, 'sine', Math.min(0.25, 0.05 + strength / 4000), 55);
  },
  pop() {
    blip(520, 0.08, 'square', 0.12, 880);
  },
  snap() {
    noiseBurst(0.12, 0.3, 2400);
    blip(180, 0.1, 'triangle', 0.2, 70);
  },
  boom() {
    noiseBurst(0.7, 0.6, 900);
    blip(120, 0.6, 'sine', 0.5, 32);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => blip(f, 0.22, 'triangle', 0.2), i * 110);
    });
  },
  click() {
    blip(700, 0.04, 'square', 0.06);
  },
};
