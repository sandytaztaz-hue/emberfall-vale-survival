// Emberfall Vale — synthesized sound: fire crackle, axe chops, wolf
// howls, crafting knocks and eating. WebAudio only, no audio files,
// created on the first user gesture so browsers allow it.

export function makeAudio() {
  let ctx = null;
  let muted = false;
  let crackleTimer = 0;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  }

  function noise(dur, gain, lowpass) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lowpass || 1200;
    const g = ac.createGain();
    g.gain.value = gain || 0.1;
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
  }

  return {
    ensure,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    chop() { noise(0.09, 0.16, 900); tone(140, 0.08, 'triangle', 0.1, 70); },
    gather() { tone(520, 0.12, 'sine', 0.07, 780); },
    howl() { tone(420, 1.1, 'sawtooth', 0.045, 640); tone(630, 0.9, 'sine', 0.04, 840); },
    craft() { noise(0.06, 0.12, 2000); tone(880, 0.1, 'square', 0.04); },
    eat() { tone(300, 0.1, 'sine', 0.09, 420); tone(360, 0.12, 'sine', 0.07, 520); },
    hurt() { tone(180, 0.25, 'sawtooth', 0.1, 90); },
    dawn() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.07), i * 140)); },
    // A soft looping crackle while the fire burns, called each frame.
    crackle(dt) {
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.12 + Math.random() * 0.25;
        if (Math.random() < 0.5) noise(0.03, 0.02 + Math.random() * 0.02, 3000);
      }
    },
  };
}
