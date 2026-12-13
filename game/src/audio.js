// Emberfall Tactics — tiny WebAudio synth: bowstring, steel, cinder, chime.
// No assets; every sound is a few oscillators and a noise burst.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.1, filterFreq = 1200, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noise(0.05, 0.03, 500); },
  bow() { noise(0.12, 0.08, 2400); tone(320, 0.1, 'sine', 0.05, 140); },
  slash() { noise(0.14, 0.12, 3000); tone(180, 0.12, 'sawtooth', 0.05, 70); },
  fire() { noise(0.35, 0.14, 700); tone(120, 0.3, 'sawtooth', 0.06, 45); },
  heal() { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.1); tone(1046, 0.3, 'sine', 0.06, null, 0.2); },
  miss() { noise(0.1, 0.05, 1800); },
  hurt() { tone(140, 0.15, 'square', 0.07, 80); },
  death() { tone(220, 0.4, 'triangle', 0.1, 55); noise(0.3, 0.06, 400, 0.05); },
  turn() { tone(392, 0.14, 'triangle', 0.08); tone(587, 0.2, 'triangle', 0.08, null, 0.12); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.2)); },
};
