// Emberfall Vale — deterministic staged shots for screenshots.
// applyShot(state, shot) sets the whole scene from prose facts only:
// night (cover), day, dusk, dawn. Returns the shot name.

import { UPGRADES, DAY_LENGTH_S, WORLD_W, WORLD_H } from './config.js';
import { createBear, spawnWolves } from './entities.js';
import { placeStructure } from './crafting.js';
import { clamp } from './world.js';

export const SHOTS = ['night', 'day', 'dusk', 'dawn'];

const VIEW_W = 1280;
const VIEW_H = 720;

function setInventory(state, items) {
  const ids = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs', 'resin', 'bone'];
  for (const id of ids) state.player.inventory[id] = items[id] || 0;
}

function setVitals(state, health, hunger, warmth) {
  state.player.health = health;
  state.player.hunger = hunger;
  state.player.warmth = warmth;
}

function setGear(state, points, pelts, torch, axeLevel) {
  state.player.points = points;
  state.player.pelts = pelts;
  state.player.torch = !!torch;
  state.player.axe = axeLevel > 0;
  state.player.axeLevel = axeLevel;
}

function setObjectives(state, prog) {
  if (Array.isArray(state.objectives)) {
    for (const o of state.objectives) {
      if (prog[o.id] != null) o.progress = prog[o.id];
    }
  } else if (state.objectives) {
    for (const id of Object.keys(prog)) {
      if (state.objectives[id]) state.objectives[id].progress = prog[id];
    }
  }
}

function setRabbit(state, x, y) {
  const r = state.rabbit;
  r.x = x;
  r.y = y;
  r.targetX = x;
  r.targetY = y;
  r.tx = x;
  r.ty = y;
  r.hopTimer = 0;
  r.dir = 1;
}

function setTrader(state, arrived, bark, barkTime) {
  const t = state.trader;
  t.arrived = !!arrived;
  if (bark != null) t.bark = bark;
  t.barkTime = barkTime || 0;
}

function followCamera(state) {
  state.camera.x = clamp(state.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(state.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
}

// Deterministic particles: a golden-angle spiral around (cx, cy).
function makeParticles(kind, cx, cy, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const r = 40 + (i % 7) * 55;
    out.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r * 0.7,
      kind,
      type: kind,
      life: 5,
      maxLife: 5,
      vx: 0,
      vy: 0,
      size: 2 + (i % 3),
    });
  }
  return out;
}

function toast(text, color) {
  return { text, color, life: 5, maxLife: 5 };
}

function common(state) {
  state.mode = 'play';
  state.previousMode = 'title';
  state.shopItems = UPGRADES.map((u) => ({ ...u }));
  state.upgradesOwned = new Set();
  state.toasts = [];
  state.particles = [];
  state.bears = [];
  state.wolves = [];
  state.structures = [];
  state.crafted = {};
  state.gatheredTotal = {};
  state.scoreHistory = [];
  state.wolvesDriven = 0;
  state.wolvesSlain = 0;
  state.nightsSurvived = 0;
  state.lastNightPoints = 0;
  state.nightPointsStart = 0;
  state.meals = 0;
  state.gameOverReason = null;
  state.event = null;
  state.eventApplied = false;
  state.wolvesSpawned = false;
  state.chopCooldown = 0;
  state.gatherCooldown = 0;
  state.selectedSlot = 0;
  state.player.swing = 0;
  state.player.swingTarget = null;
  state.player.hurtFlash = 0;
  state.player.vx = 0;
  state.player.vy = 0;
}

function stageNight(state) {
  const camp = state.world.camp;
  state.night = 2;
  state.dayTime = 0.82 * DAY_LENGTH_S;
  state.event = 'bloodmoon';
  state.eventApplied = true;
  state.time = state.dayTime;

  setVitals(state, 82, 64, 71);
  setInventory(state, { wood: 14, stone: 9, berries: 6, mushroom: 3, fiber: 5, flint: 2, fish: 2, herbs: 3, resin: 2, bone: 4 });
  setGear(state, 640, 1, true, 1);
  state.player.x = camp.x + 40;
  state.player.y = camp.y + 30;
  state.aimAngle = Math.PI * 1.15;
  state.player.swing = 0.2;
  state.player.facing = 1;

  // Points are set before placing: each structure adds its 60-pt bonus.
  placeStructure(state, 'campfire');
  state.fire.fuel = 78;
  state.fire.lit = true;
  placeStructure(state, 'leanto');
  placeStructure(state, 'spikewall');
  placeStructure(state, 'palisade');

  // The pack, three strong, all on screen around the player.
  const wolves = spawnWolves(2, state.world, true);
  state.wolves = wolves;
  state.wolvesSpawned = true;
  const px = state.player.x;
  const py = state.player.y;
  const aimX = Math.cos(state.aimAngle);
  const aimY = Math.sin(state.aimAngle);

  // Greymaw, the hero beast: LUNGING at the player down the aim line,
  // huge, mid-lunge, teeth first.
  const grey = wolves[0];
  const gd = 85;
  grey.x = px + aimX * gd;
  grey.y = py + aimY * gd;
  grey.mood = 'LUNGING';
  grey.moodTime = 0.2;
  grey.drawScale = 2.8;
  const lv = grey.speed * 2.4;
  grey.lungeVx = -aimX * lv;
  grey.lungeVy = -aimY * lv;
  grey.circleAngle = Math.atan2(grey.y - py, grey.x - px);
  grey.circleDir = 1;

  // Ash circling up-right of the player.
  const ash = wolves[1];
  const aa = -0.5;
  const ad = 170;
  ash.x = px + Math.cos(aa) * ad;
  ash.y = py + Math.sin(aa) * ad;
  ash.mood = 'CIRCLING';
  ash.moodTime = 3;
  ash.circleAngle = aa;
  ash.circleDir = 1;
  ash.drawScale = 1.8;

  // Bramble circling up-left of the player.
  const bram = wolves[2];
  const ba = 3.5;
  const bd = 200;
  bram.x = px + Math.cos(ba) * bd;
  bram.y = py + Math.sin(ba) * bd;
  bram.mood = 'CIRCLING';
  bram.moodTime = 3.5;
  bram.circleAngle = ba;
  bram.circleDir = -1;
  bram.drawScale = 2.0;

  setTrader(state, false, null, 0);
  setRabbit(state, camp.x - 220, camp.y - 180);
  setObjectives(state, { wood: 8, fire: 1, shelter: 1, survive: 0 });
  state.toasts = [
    toast('GREYMAW IS LUNGING — dodge now!', '#ff5a4a'),
    toast('Wolf driven off! +120 pts', '#7ddb7d'),
  ];
  state.particles = makeParticles('firefly', camp.x, camp.y, 26);
  followCamera(state);
}

function stageDay(state) {
  const camp = state.world.camp;
  state.night = 1;
  state.dayTime = 0.28 * DAY_LENGTH_S;
  state.event = null;
  state.eventApplied = false;
  state.time = state.dayTime;

  setVitals(state, 96, 88, 100);
  setInventory(state, { wood: 5, stone: 2, berries: 3, mushroom: 1, fiber: 2, flint: 1, fish: 0, herbs: 1, resin: 0, bone: 0 });
  setGear(state, 120, 0, false, 1);
  const pine = state.world.pines[2];
  state.player.x = pine.x - 60;
  state.player.y = pine.y + 10;
  state.aimAngle = 0;
  state.player.swing = 0.18;
  state.player.facing = 1;
  pine.hits = 2;

  state.fire.lit = false;
  state.fire.fuel = 0;
  state.fire.x = camp.x;
  state.fire.y = camp.y;

  state.wolves = [];
  state.wolvesSpawned = false;

  // Bruna, alone at the treeline down-left of Arka, watching. One bear,
  // no wolves: the day belongs to her.
  const bear = createBear(state.world, {
    x: state.player.x - 395,
    y: state.player.y + 30,
  });
  state.bears = [bear];

  setTrader(state, false, null, 0);
  setRabbit(state, state.player.x + 150, state.player.y - 90);
  setObjectives(state, { wood: 5, fire: 0, shelter: 0, survive: 0 });
  state.toasts = [
    toast('Chopped pine: +3 wood', '#ffe9a8'),
    toast('Picked berries: +2 berries', '#7ddb7d'),
  ];
  state.particles = makeParticles('leaf', state.player.x, state.player.y, 18);
  followCamera(state);
}

function stageDusk(state) {
  const camp = state.world.camp;
  state.night = 1;
  state.dayTime = 0.62 * DAY_LENGTH_S;
  state.event = 'trader';
  state.eventApplied = true;
  state.time = state.dayTime;

  setVitals(state, 90, 72, 84);
  setInventory(state, { wood: 6, stone: 4, berries: 5, mushroom: 2, fiber: 6, flint: 2, fish: 1, herbs: 2, resin: 1, bone: 1 });
  setGear(state, 310, 0, true, 1);
  state.player.x = camp.x + 130;
  state.player.y = camp.y + 80;
  state.aimAngle = Math.PI * 0.75;
  state.player.swing = 0;
  state.player.facing = 1;

  placeStructure(state, 'campfire');
  state.fire.fuel = 92;
  state.fire.lit = true;
  placeStructure(state, 'leanto');
  placeStructure(state, 'spikewall');

  // The whole pack circling the camp close, each at its own angle.
  const wolves = spawnWolves(2, state.world, true);
  state.wolves = wolves;
  state.wolvesSpawned = true;
  const px = state.player.x;
  const py = state.player.y;
  const spots = [
    { angle: -0.6, dist: 210, scale: 2.4, dir: 1, time: 3 },
    { angle: 2.9, dist: 240, scale: 2.2, dir: -1, time: 3.5 },
    { angle: -2.2, dist: 220, scale: 2.3, dir: 1, time: 4 },
  ];
  for (let i = 0; i < wolves.length; i++) {
    const w = wolves[i];
    const s = spots[i];
    w.x = px + Math.cos(s.angle) * s.dist;
    w.y = py + Math.sin(s.angle) * s.dist;
    w.mood = 'CIRCLING';
    w.moodTime = s.time;
    w.circleAngle = s.angle;
    w.circleDir = s.dir;
    w.drawScale = s.scale;
  }

  setTrader(state, true, 'Fine pelts, friend. The night comes fast.', 99);
  setRabbit(state, camp.x - 180, camp.y + 150);
  setObjectives(state, { wood: 8, fire: 1, shelter: 1, survive: 0 });
  state.toasts = [
    toast('Built Lean-to! Shelter keeps you warm', '#7ddb7d'),
    toast('Old Fen arrived with rare goods', '#ff9a3c'),
  ];
  state.particles = makeParticles('ember', camp.x, camp.y, 20);
  followCamera(state);
}

function stageDawn(state) {
  const camp = state.world.camp;
  state.night = 2;
  state.dayTime = 0.02 * DAY_LENGTH_S;
  state.event = null;
  state.eventApplied = false;
  state.mode = 'results';
  state.previousMode = 'play';
  state.time = state.dayTime;

  setVitals(state, 74, 58, 66);
  setInventory(state, { wood: 11, stone: 7, berries: 4, mushroom: 2, fiber: 4, flint: 2, fish: 3, herbs: 2, resin: 2, bone: 3 });
  setGear(state, 780, 2, true, 1);
  state.player.x = camp.x + 40;
  state.player.y = camp.y + 30;
  state.aimAngle = -Math.PI / 2;
  state.player.swing = 0;
  state.player.facing = 1;

  placeStructure(state, 'campfire');
  state.fire.fuel = 34;
  state.fire.lit = true;
  placeStructure(state, 'leanto');
  placeStructure(state, 'spikewall');
  placeStructure(state, 'palisade');
  placeStructure(state, 'fishtrap');

  state.wolves = [];
  state.wolvesSpawned = false;
  state.wolvesDriven = 2;
  state.wolvesSlain = 1;
  state.nightsSurvived = 1;
  state.lastNightPoints = 780;
  state.scoreHistory = [{ night: 1, points: 780 }];
  state.gatheredTotal = { wood: 24, stone: 11, berries: 9, mushroom: 0, fiber: 0, flint: 0, fish: 0, herbs: 0, resin: 0, bone: 0 };
  state.crafted = { campfire: 1, leanto: 1, spikewall: 1, palisade: 1, torch: 1, stoneaxe: 1 };

  setTrader(state, false, null, 0);
  setRabbit(state, camp.x - 160, camp.y - 120);
  setObjectives(state, { wood: 8, fire: 1, shelter: 1, survive: 1 });
  state.toasts = [];
  state.particles = makeParticles('firefly', camp.x, camp.y, 22);
  followCamera(state);
}

export function applyShot(state, shot) {
  common(state);
  if (shot === 'night') stageNight(state);
  else if (shot === 'day') stageDay(state);
  else if (shot === 'dusk') stageDusk(state);
  else if (shot === 'dawn') stageDawn(state);
  else stageNight(state);
  state.time = state.dayTime;
  return shot;
}
