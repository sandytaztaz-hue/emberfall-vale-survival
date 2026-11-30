// Emberfall Vale — world generation: pines, stones, bushes, river, camp; day/night clock.
// Seeded so a screenshot seed always grows the same valley.

import { DAY_LENGTH_S, WORLD_W, WORLD_H } from './config.js';

// Deterministic RNG (mulberry32) so ?shot= scenes and replays are stable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    camp: { x: WORLD_W / 2, y: WORLD_H / 2 },
    pines: [],
    rocks: [],
    bushes: [],
    mushrooms: [],
    herbs: [],
    flint: [],
    river: [],
    cabin: { x: WORLD_W / 2 + 420, y: WORLD_H / 2 - 260, w: 150, h: 110 },
    grassTufts: [],
    flowers: [],
  };
  // River: a winding band along the west edge, x from ~60 to ~260.
  for (let y = -40; y <= WORLD_H + 40; y += 40) {
    const x = 150 + Math.sin(y * 0.004) * 70 + (rng() - 0.5) * 30;
    world.river.push({ x, y, w: 130 });
  }
  const farFromCamp = (x, y, r) => dist(x, y, world.camp.x, world.camp.y) > r;
  // Nodes stay east of the river band so the player crosses open ground to gather.
  const farFromRiver = (x) => x > 340;
  for (let i = 0; i < 90; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 190)) continue;
    if (dist(x, y, world.cabin.x, world.cabin.y) < 170) continue;
    world.pines.push({ x, y, h: 46 + rng() * 42, hits: 0, kind: rng() < 0.25 ? 'birch' : 'pine', sway: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 42; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 150)) continue;
    world.rocks.push({ x, y, r: 12 + rng() * 16, hits: 0 });
  }
  for (let i = 0; i < 26; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 130)) continue;
    world.bushes.push({ x, y, berries: 3 + Math.floor(rng() * 3), r: 20 });
  }
  for (let i = 0; i < 22; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 120)) continue;
    world.mushrooms.push({ x, y, count: 2 + Math.floor(rng() * 2) });
  }
  for (let i = 0; i < 20; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 120)) continue;
    world.herbs.push({ x, y, count: 2 });
  }
  for (let i = 0; i < 14; i++) {
    const x = 360 + rng() * (WORLD_W - 420);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!farFromCamp(x, y, 140)) continue;
    world.flint.push({ x, y, count: 1 });
  }
  for (let i = 0; i < 320; i++) {
    world.grassTufts.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, s: 0.6 + rng() * 0.9 });
  }
  for (let i = 0; i < 60; i++) {
    world.flowers.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, c: ['#e74c3c', '#f1c40f', '#ecf0f1', '#af7ac5'][i % 4] });
  }
  return world;
}

// The day/night clock: t is seconds into the current day (0..DAY_LENGTH_S).
// Returns phase name, a 0..1 daylight factor, and a sun/moon angle for the dial.
export function clockPhase(dayTime, dayLength = DAY_LENGTH_S) {
  const f = ((dayTime % dayLength) + dayLength) % dayLength / dayLength;
  let phase;
  if (f < 0.05) phase = 'dawn';
  else if (f < 0.55) phase = 'day';
  else if (f < 0.70) phase = 'dusk';
  else if (f < 0.95) phase = 'night';
  else phase = 'dawn';
  let daylight;
  if (phase === 'day') daylight = 1;
  else if (phase === 'dawn') daylight = 0.45 + 0.55 * (f / 0.05);
  else if (phase === 'dusk') daylight = 1 - ((f - 0.55) / 0.15) * 0.75;
  else daylight = 0.12;
  return { f, phase, daylight, angle: f * Math.PI * 2 };
}

export function isNight(phase) { return phase === 'night'; }
export function isDay(phase) { return phase === 'day' || phase === 'dawn'; }

// Light level the renderer uses: 1 = full day, 0.12 = deep night.
export function lightLevel(dayTime) { return clockPhase(dayTime).daylight; }

// Find the nearest gatherable node of any kind within range of a point.
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range;
  const consider = (list, kind) => {
    for (const n of list) {
      if (n.hits !== undefined && n.hits >= 3 && kind === 'pine') continue;
      if (n.berries !== undefined && n.berries <= 0) continue;
      if (n.count !== undefined && n.count <= 0) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) { bestD = d; best = { node: n, kind, d }; }
    }
  };
  consider(world.pines, 'pine');
  consider(world.rocks, 'rock');
  consider(world.bushes, 'bush');
  consider(world.mushrooms, 'mushroom');
  consider(world.herbs, 'herb');
  consider(world.flint, 'flint');
  return best;
}
