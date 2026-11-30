// Emberfall Vale — WebAudio synthesis only (no audio files, no network).
// Day plucks, night drone, chop thock, pickup chime, wolf howl, fire crackle.
// Created lazily on the first user gesture; M toggles mute.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let crackleNodes = null;
let currentMode = 'day';

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() { return muted; }

// One short oscillator blip with an envelope.
function blip(freq, dur, type, vol, when = 0, slideTo = null) {
  const c = ensureCtx();
  if (!c || !master) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function playChop() {
  blip(140, 0.09, 'square', 0.22, 0, 70);
  blip(320, 0.05, 'triangle', 0.12);
}

export function playPickup() {
  blip(660, 0.09, 'sine', 0.18);
  blip(990, 0.14, 'sine', 0.16, 0.07);
}

export function playEat() {
  blip(300, 0.08, 'sine', 0.2, 0, 420);
  blip(360, 0.08, 'sine', 0.16, 0.1, 480);
}

export function playBuild() {
  blip(220, 0.1, 'triangle', 0.22, 0, 180);
  blip(440, 0.12, 'triangle', 0.18, 0.09);
  blip(660, 0.16, 'sine', 0.14, 0.18);
}

export function playHurt() {
  blip(180, 0.22, 'sawtooth', 0.22, 0, 60);
}

export function playWolfBite() {
  blip(90, 0.18, 'sawtooth', 0.28, 0, 45);
  blip(220, 0.1, 'square', 0.14, 0.02, 110);
}

export function playHowl() {
  // A rising, wavering howl: two detuned sines sliding up and down.
  const c = ensureCtx();
  if (!c || !master) return;
  const t = c.currentTime;
  for (const detune of [0, 7]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(380 + detune, t);
    o.frequency.linearRampToValueAtTime(640 + detune, t + 0.55);
    o.frequency.linearRampToValueAtTime(520 + detune, t + 1.1);
    o.frequency.linearRampToValueAtTime(700 + detune, t + 1.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.25);
    g.gain.linearRampToValueAtTime(0.07, t + 1.1);
    g.gain.linearRampToValueAtTime(0, t + 1.6);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 1.7);
  }
}

export function playClick() { blip(880, 0.05, 'sine', 0.12); }
export function playCoin() {
  blip(1046, 0.1, 'sine', 0.15);
  blip(1318, 0.16, 'sine', 0.13, 0.08);
}
export function playDawn() {
  [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.35, 'sine', 0.13, i * 0.11));
}

// Looping fire crackle: filtered noise, started when a campfire burns.
export function startCrackle() {
  const c = ensureCtx();
  if (!c || !master || crackleNodes) return;
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filt = c.createBiquadFilter();
  filt.type = 'bandpass';
  filt.frequency.value = 1400;
  filt.Q.value = 0.6;
  const g = c.createGain();
  g.gain.value = 0.05;
  src.connect(filt);
  filt.connect(g);
  g.connect(master);
  src.start();
  crackleNodes = { src, g };
}

export function stopCrackle() {
  if (!crackleNodes) return;
  try { crackleNodes.src.stop(); } catch (e) { /* already stopped */ }
  crackleNodes = null;
}

// Generative music: day = bright plucks on a pentatonic ladder, night = low drone,
// dusk = sparse warm notes. The timer keeps running; mode switches the pattern.
const DAY_SCALE = [262, 294, 330, 392, 440, 523, 587];
export function startMusic(mode) {
  const c = ensureCtx();
  if (!c) return;
  currentMode = mode;
  if (musicTimer) return;
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    if (currentMode === 'night') {
      if (step % 8 === 0) blip(55, 2.4, 'sine', 0.10);
      if (step % 8 === 4) blip(82, 2.0, 'sine', 0.06);
      if (step % 16 === 12) blip(220, 0.5, 'triangle', 0.04);
    } else if (currentMode === 'dusk') {
      if (step % 2 === 0) blip(DAY_SCALE[(step * 3 + 1) % DAY_SCALE.length], 0.5, 'triangle', 0.07);
      if (step % 8 === 0) blip(131, 1.6, 'sine', 0.07);
    } else {
      if (step % 2 === 0) {
        const n = DAY_SCALE[Math.floor(Math.random() * DAY_SCALE.length)];
        blip(n, 0.42, 'triangle', 0.08);
      }
      if (step % 8 === 6) blip(DAY_SCALE[0] / 2, 1.2, 'sine', 0.06);
    }
    step++;
  }, 420);
}

export function setMusicMode(mode) { currentMode = mode; }
