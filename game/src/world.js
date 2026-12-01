// Emberfall Vale — world generation: a seeded pine valley with a river,
// a footbridge, a stone outcrop, berry bushes, mushrooms, flint and logs.
// Deterministic per seed so every staged screenshot renders the same valley.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeWorld(seed) {
  const rnd = mulberry32(seed);
  const pines = [];
  // Back ridge pines (far, small), mid pines (playable), front pines (framing).
  for (let i = 0; i < 46; i++) {
    pines.push({ x: 20 + rnd() * 1240, y: 218 + rnd() * 60, s: 0.55 + rnd() * 0.5, layer: 0 });
  }
  for (let i = 0; i < 26; i++) {
    const x = 30 + rnd() * 1220;
    const y = 300 + rnd() * 210;
    // Keep the camp clearing around (640, 470) open.
    if (Math.hypot(x - 640, y - 470) < 190) continue;
    pines.push({ x, y, s: 0.9 + rnd() * 0.7, layer: 1 });
  }
  for (let i = 0; i < 10; i++) {
    pines.push({ x: rnd() < 0.5 ? 8 + rnd() * 70 : 1200 + rnd() * 70, y: 330 + rnd() * 330, s: 1.25 + rnd() * 0.5, layer: 2 });
  }
  const rocks = [];
  for (let i = 0; i < 12; i++) rocks.push({ x: 60 + rnd() * 1160, y: 330 + rnd() * 300, r: 8 + rnd() * 16 });
  const bushes = [];
  for (let i = 0; i < 9; i++) bushes.push({ x: 80 + rnd() * 1120, y: 340 + rnd() * 280, berries: 3 + Math.floor(rnd() * 4) });
  const mushrooms = [];
  for (let i = 0; i < 7; i++) mushrooms.push({ x: 90 + rnd() * 1100, y: 360 + rnd() * 260 });
  const flints = [];
  for (let i = 0; i < 6; i++) flints.push({ x: 90 + rnd() * 1100, y: 360 + rnd() * 260 });
  const logs = [];
  for (let i = 0; i < 5; i++) logs.push({ x: 120 + rnd() * 1040, y: 380 + rnd() * 240, a: rnd() * Math.PI });
  const stumps = [];
  for (let i = 0; i < 4; i++) stumps.push({ x: 200 + rnd() * 880, y: 400 + rnd() * 200 });
  return {
    seed, pines, rocks, bushes, mushrooms, flints, logs, stumps,
    river: { x0: 0, x1: 150, bend: 40 },
    bridge: { x: 96, y: 430, w: 110, h: 34 },
    outcrop: { x: 1130, y: 400, w: 130, h: 90 },
    camp: { x: 640, y: 470 },
  };
}

// Hour 0-24 -> phase name and a 0..1 dusk/night blend used by the renderer.
export function phaseFor(hour) {
  if (hour >= 5 && hour < 10) return { name: 'DAWN', sky: 'dawn', light: 0.55 };
  if (hour >= 10 && hour < 16) return { name: 'DAY', sky: 'day', light: 1.0 };
  if (hour >= 16 && hour < 19) return { name: 'DUSK', sky: 'dusk', light: 0.62 };
  if (hour >= 19 && hour < 22) return { name: 'NIGHTFALL', sky: 'night', light: 0.3 };
  return { name: 'NIGHT', sky: 'night', light: 0.16 };
}

export function clockLabel(hour) {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
