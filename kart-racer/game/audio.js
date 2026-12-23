// Tiny WebAudio synth: engine hum, pickups, hits and a finish jingle.
// No audio files, everything is oscillators so the game stays offline.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  if (engineGain) engineGain.gain.value = muted ? 0 : 0.05;
}

export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function startEngine() {
  if (!ensure() || engineOsc) return;
  engineOsc = ctx.createOscillator();
  engineGain = ctx.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 60;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  engineGain.gain.value = muted ? 0 : 0.05;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function enginePitch(speedRatio, drifting) {
  if (!engineOsc || !ctx) return;
  const target = 55 + Math.abs(speedRatio) * 165 + (drifting ? 28 : 0);
  engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
}

function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
  if (!ensure() || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  count(final) { tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.14); },
  pickup() { tone(660, 0.12, 'sine', 0.18); tone(990, 0.16, 'sine', 0.16, 0.08); },
  boost() { tone(220, 0.5, 'sawtooth', 0.14, 0, 880); },
  spin() { tone(700, 0.55, 'triangle', 0.2, 0, 140); },
  horn() { tone(392, 0.22, 'square', 0.2); tone(494, 0.3, 'square', 0.18, 0.12); },
  lap() { tone(784, 0.14, 'sine', 0.16); tone(1047, 0.22, 'sine', 0.16, 0.12); },
  finish() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.18, i * 0.16));
  },
  click() { tone(520, 0.06, 'sine', 0.1); },
};
