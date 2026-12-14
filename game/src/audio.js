// Synthesized WebAudio sound: no audio files, everything is oscillators
// and filtered noise. Starts lazily on the first user gesture.
let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, freq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.12),
  move: () => { noise(0.12, 0.08, 500); tone(220, 0.1, 'sine', 0.05, 180); },
  sword: () => { noise(0.16, 0.22, 2600); tone(880, 0.14, 'sawtooth', 0.06, 220); },
  bow: () => { noise(0.1, 0.14, 3400); tone(1200, 0.12, 'sine', 0.07, 500); },
  magic: () => { tone(520, 0.3, 'sine', 0.14, 1560); tone(1040, 0.26, 'triangle', 0.08, 2080, 0.05); },
  hit: () => { noise(0.14, 0.24, 700); tone(140, 0.16, 'square', 0.1, 70); },
  crit: () => { noise(0.2, 0.3, 1800); tone(1560, 0.22, 'sawtooth', 0.1, 390); },
  miss: () => noise(0.12, 0.1, 2000),
  heal: () => { tone(523, 0.22, 'sine', 0.12); tone(659, 0.22, 'sine', 0.12, null, 0.1); tone(784, 0.3, 'sine', 0.12, null, 0.2); },
  die: () => tone(330, 0.45, 'triangle', 0.16, 55),
  level: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.14, null, i * 0.1)),
  turn: () => { tone(392, 0.14, 'triangle', 0.12); tone(587, 0.2, 'triangle', 0.12, null, 0.11); },
  enemy: () => { tone(196, 0.2, 'sawtooth', 0.08); tone(147, 0.28, 'sawtooth', 0.08, null, 0.13); },
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.15, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, null, i * 0.17)),
  denied: () => tone(160, 0.12, 'square', 0.08, 120),
};
