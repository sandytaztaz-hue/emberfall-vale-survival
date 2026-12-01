// Emberfall Vale — entities: Arka, Kestrel, the pup Ember, four named
// wolves, deer, the campfire and the structures Arka builds. Plain data
// plus the small rules that move them; all drawing lives in render.js.

import { WOLVES } from './config.js';

export function makeHero() {
  return {
    kind: 'hero', name: 'Arka', x: 560, y: 470, vx: 0, vy: 0, dir: 1,
    speed: 165, health: 82, hunger: 74, warmth: 68, swing: 0, hurt: 0,
    torchLit: true, shieldUp: false,
  };
}

export function makeScout() {
  return {
    kind: 'scout', name: 'Kestrel', x: 950, y: 420, dir: -1,
    task: 'GATHERING TIMBER', arrows: 5, bowDrawn: 0.6,
  };
}

export function makePup() {
  return { kind: 'pup', name: 'Ember', x: 600, y: 505, dir: 1, growl: 1, wag: 0 };
}

export function makeWolfPack() {
  const spots = [
    { x: 880, y: 560, a: -2.4 }, { x: 420, y: 590, a: 2.6 },
    { x: 1010, y: 480, a: -2.9 }, { x: 330, y: 470, a: 2.2 },
  ];
  return WOLVES.map((w, i) => ({
    kind: 'wolf', id: w.id, name: w.name, title: w.title,
    coat: w.coat, belly: w.belly, size: w.size, mood: w.mood,
    x: spots[i].x, y: spots[i].y, angle: spots[i].a,
    pace: 0, lunge: 0, hp: 3, state: 'circling', dist: 0,
  }));
}

export function makeDeer() {
  return [
    { kind: 'deer', name: 'Doe', x: 1120, y: 330, dir: -1, fleeing: true, down: false },
    { kind: 'deer', name: 'Stag', x: 180, y: 330, dir: 1, fleeing: false, down: false },
  ];
}

export function makeFire() {
  return { x: 640, y: 470, fuel: 78, strength: 1, crackle: 0, embers: [], smoke: [] };
}

export function makeStructures() {
  return {
    leanTo: { done: true, x: 700, y: 400 },
    palisade: { built: 2, total: 5, queue: ['PALISADE 3/5', 'SPIKE WALL'] },
    spikes: { count: 3, x: 560, y: 540 },
    rack: { done: true, meat: 4, x: 760, y: 500 },
    smokehouse: { done: false, progress: 0.55, x: 820, y: 430 },
    timberPile: { count: 14, x: 520, y: 430 },
    stonePile: { count: 9, x: 880, y: 520 },
  };
}

// Wolves pace around the fire: their angle drifts, distance breathes,
// and a lunging wolf closes in then is driven back by torchlight.
export function updateWolf(wolf, fire, dt, t) {
  wolf.pace += dt;
  const orbit = 185 + Math.sin(t * 0.4 + wolf.x) * 45;
  const targetA = wolf.angle + dt * 0.22 * (wolf.id === 'ash' ? 1.6 : 1);
  wolf.angle = targetA;
  const cx = fire.x + Math.cos(wolf.angle) * orbit;
  const cy = fire.y + Math.sin(wolf.angle) * orbit * 0.55 + 40;
  if (wolf.mood === 'LUNGING') {
    wolf.lunge = Math.min(1, wolf.lunge + dt * 0.9);
    wolf.x += (fire.x - wolf.x) * dt * 0.9;
    wolf.y += (fire.y - wolf.y) * dt * 0.9;
    if (wolf.lunge >= 1) { wolf.mood = 'RETREATING'; wolf.lunge = 0; }
  } else if (wolf.mood === 'RETREATING') {
    wolf.x += (cx - wolf.x) * dt * 1.4;
    wolf.y += (cy - wolf.y) * dt * 1.4;
    if (Math.hypot(cx - wolf.x, cy - wolf.y) < 24) wolf.mood = 'CIRCLING';
  } else {
    wolf.x += (cx - wolf.x) * dt * 1.2;
    wolf.y += (cy - wolf.y) * dt * 1.2;
  }
  wolf.dist = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
}

// Fire particles: embers rise and fade, smoke drifts with the wind.
export function updateFire(fire, dt, t) {
  fire.crackle = 0.7 + Math.sin(t * 9) * 0.15 + Math.sin(t * 23) * 0.1;
  if (fire.embers.length < 26 && Math.random() < 0.6) {
    fire.embers.push({ x: fire.x + (Math.random() - 0.5) * 26, y: fire.y - 8, vy: -(18 + Math.random() * 30), life: 1 });
  }
  fire.embers = fire.embers.filter((e) => (e.life -= dt * 0.55) > 0);
  for (const e of fire.embers) { e.y += e.vy * dt; e.x += Math.sin(t * 3 + e.y * 0.05) * 12 * dt; }
  if (fire.smoke.length < 14 && Math.random() < 0.35) {
    fire.smoke.push({ x: fire.x + (Math.random() - 0.5) * 14, y: fire.y - 26, vy: -(12 + Math.random() * 10), vx: 14, life: 1, r: 5 });
  }
  fire.smoke = fire.smoke.filter((s) => (s.life -= dt * 0.22) > 0);
  for (const s of fire.smoke) { s.y += s.vy * dt; s.x += s.vx * dt; s.r += dt * 6; }
}
