// Emberfall Vale — deterministic staged screenshots.
//
// applyShot(state, shot) stages one of the four capture shots
// (night, day, dusk, dawn) on a fresh game state. Everything is fixed:
// positions, stats, toasts and particles are the same on every run, so a
// screenshot taken right after staging always shows the same scene.
//
// Points rule: the staged base points are set on the player FIRST, then
// structures are placed — each built structure adds its 60 points (the
// campfire adds none) — and the points are never reset afterwards, so the
// HUD shows base + built points. The fire fuel is set AFTER the structures
// are placed, because placing the campfire tops the fuel up to full.
// Placing the campfire lights the fire but records no structure, so the
// dawn shot counts the campfire as a standing structure by hand.

import { createPlayer, createWolf, createTrader, createRabbit, createBear, spawnWolves } from './entities.js';
import { placeStructure } from './crafting.js';
import { UPGRADES } from './config.js';

export const SHOTS = ['night', 'day', 'dusk', 'dawn'];

const DAY_LENGTH = 150;

// --- small deterministic helper -------------------------------------------

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- shared staging pieces -------------------------------------------------

function campOf(state) {
  if (state.fire) return { x: state.fire.x, y: state.fire.y };
  if (state.world && state.world.camp) return { x: state.world.camp.x, y: state.world.camp.y };
  return { x: 0, y: 0 };
}

function resetCommon(state, shot) {
  state.mode = shot === 'dawn' ? 'results' : 'play';
  state.shopItems = [...UPGRADES];
  state.shop = state.shopItems;
  state.toasts = [];
  state.particles = [];
  state.structures = [];
  state.wolves = [];
  state.bears = [];
  state.trader = null;
  state.rabbit = null;
  state.nightsSurvived = 0;
  state.wolvesDriven = 0;
  state.wolvesSlain = 0;
  state.lastNightPoints = 0;
  state.scoreHistory = [];
  state.gatheredTotal = { wood: 0, stone: 0, berries: 0 };
  state.crafted = {};
  state.meals = 0;
  state.stats = {
    wolvesDrivenOff: 0,
    wolvesSlain: 0,
    nightsSurvived: 0,
    lastNightScore: 0,
    scoreHistory: [],
    gathered: { wood: 0, stone: 0, berries: 0 },
    crafted: {},
  };
  state.results = state.stats;
}

function stagePlayer(state, opts) {
  const p = createPlayer(state.world);
  state.player = p;
  p.health = opts.health;
  p.hunger = opts.hunger;
  p.warmth = opts.warmth;
  p.inventory = {
    wood: opts.inv.wood,
    stone: opts.inv.stone,
    berries: opts.inv.berries,
    mushroom: opts.inv.mushroom,
    fiber: opts.inv.fiber,
    flint: opts.inv.flint,
    fish: opts.inv.fish,
    herbs: opts.inv.herbs,
    resin: opts.inv.resin,
    bone: opts.inv.bone,
  };
  p.hasTorch = !!opts.torch;
  p.hasAxe = true;
  p.axeLevel = 1;
  if (opts.swing !== undefined) p.swing = opts.swing;
  p.points = opts.points; // base points FIRST — structures add on top
  p.pelts = opts.pelts;
  p.meals = 0;
  p.x = opts.x;
  p.y = opts.y;
  return p;
}

// Make sure the fire record exists and is unlit before structures are
// placed, so the campfire placement starts from a clean fire.
function stageFireUnlit(state) {
  if (!state.fire) {
    const camp = campOf(state);
    state.fire = { x: camp.x, y: camp.y, radius: 220, lit: false, fuel: 0 };
  }
  state.fire.lit = false;
  state.fire.radius = 220;
}

function buildStructures(state, ids) {
  for (const id of ids) placeStructure(state, id);
}

function setObjectives(state, wood, campfire, shelter, survive) {
  state.objectives = [
    { id: 'wood', label: 'Gather wood', target: 8, progress: wood },
    { id: 'campfire', label: 'Build campfire', target: 1, progress: campfire },
    { id: 'shelter', label: 'Build shelter', target: 1, progress: shelter },
    { id: 'survive', label: 'Survive the night', target: 1, progress: survive },
  ];
}

function makeToast(text, color, kind) {
  return { text, color, kind };
}

function makeParticles(cx, cy, type, count, seed) {
  const rand = mulberry32(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 60 + rand() * 320;
    out.push({ type, kind: type, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: 0, vy: 0, life: 1, size: 2 });
  }
  return out;
}

function stageRabbit(state, x, y) {
  const r = createRabbit(state.world);
  state.rabbit = r;
  r.x = x;
  r.y = y;
  return r;
}

function spawnStagedWolves(state, night, extra) {
  const spawned = spawnWolves(state, night, extra);
  if (Array.isArray(spawned) && spawned.length) state.wolves = spawned;
  if (!Array.isArray(state.wolves)) state.wolves = [];
  return state.wolves;
}

function wolfByName(state, name, index) {
  return state.wolves.find((w) => w && w.name === name) || state.wolves[index];
}

function placeWolf(w, x, y, mood, scale, moodTime) {
  if (!w) return;
  w.x = x;
  w.y = y;
  w.mood = mood;
  w.state = mood;
  if (moodTime !== undefined) {
    w.moodTime = moodTime;
    w.moodT = moodTime;
  }
  w.scale = scale;
  w.drawScale = scale;
}

// The spawner only ever returns the first two wolves (Greymaw and Ash);
// the third wolf, Bramble the brute, is staged explicitly with the wolf
// factory and given his brown coat.
function stageBramble(state, x, y, mood, scale, moodTime) {
  const b = createWolf(state.world, 'bramble');
  b.id = 'bramble';
  b.name = 'Bramble';
  b.role = 'brute';
  b.coat = '#8a6b45';
  b.belly = '#b99b72';
  placeWolf(b, x, y, mood, scale, moodTime);
  state.wolves.push(b);
  return b;
}

function stageCamera(state) {
  if (!state.camera) state.camera = {};
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
}

// --- the four shots ---------------------------------------------------------

function stageNight(state) {
  const camp = campOf(state);
  state.night = 2;
  state.dayTime = 0.82 * DAY_LENGTH;
  state.event = 'bloodmoon';
  const p = stagePlayer(state, {
    health: 82, hunger: 64, warmth: 71,
    inv: { wood: 14, stone: 9, berries: 6, mushroom: 3, fiber: 5, flint: 2, fish: 2, herbs: 3, resin: 2, bone: 4 },
    torch: true, swing: 0.2, points: 640, pelts: 1,
    x: camp.x + 40, y: camp.y + 30,
  });
  state.aimAngle = Math.PI * 1.15;
  stageFireUnlit(state);
  buildStructures(state, ['campfire', 'leanto', 'spikewall', 'palisade']);
  state.fire.lit = true;
  state.fire.fuel = 78; // after the campfire topped it up
  spawnStagedWolves(state, 2, true);
  const grey = wolfByName(state, 'Greymaw', 0);
  placeWolf(grey, p.x + 100, p.y - 90, 'LUNGING', 1.4, 0.2);
  grey.targetX = p.x;
  grey.targetY = p.y;
  placeWolf(wolfByName(state, 'Ash', 1), p.x + 110, p.y + 130, 'CIRCLING', 1.3);
  stageBramble(state, p.x - 150, p.y - 130, 'CIRCLING', 1.4);
  state.trader = null;
  stageRabbit(state, camp.x - 220, camp.y - 180);
  setObjectives(state, 8, 1, 1, 0);
  state.toasts = [
    makeToast('GREYMAW IS LUNGING — dodge now!', '#ff5b5b', 'danger'),
    makeToast('Wolf driven off! +120 pts', '#7be495', 'good'),
  ];
  state.particles = makeParticles(p.x, p.y, 'firefly', 28, 7);
  stageCamera(state);
}

function stageDay(state) {
  state.night = 1;
  state.dayTime = 0.28 * DAY_LENGTH;
  state.event = null;
  const pine = state.world.pines[2];
  const p = stagePlayer(state, {
    health: 96, hunger: 88, warmth: 100,
    inv: { wood: 5, stone: 2, berries: 3, mushroom: 1, fiber: 2, flint: 1, fish: 0, herbs: 1, resin: 0, bone: 0 },
    torch: false, swing: 0.18, points: 120, pelts: 0,
    x: pine.x - 60, y: pine.y + 10,
  });
  pine.hits = 2;
  state.aimAngle = 0;
  stageFireUnlit(state);
  state.fire.fuel = 0;
  state.wolves = [];
  state.trader = null;
  const bear = createBear(state.world, { x: p.x - 360, y: p.y + 190 });
  bear.mood = 'WATCHING';
  bear.state = 'WATCHING';
  bear.scale = 2.1;
  bear.drawScale = 2.1;
  state.bears = [bear];
  stageRabbit(state, p.x + 150, p.y - 90);
  setObjectives(state, 5, 0, 0, 0);
  state.toasts = [
    makeToast('Chopped pine: +3 wood', '#ffe08a', 'info'),
    makeToast('Picked berries: +2 berries', '#7be495', 'good'),
  ];
  state.particles = makeParticles(p.x, p.y, 'leaf', 24, 11);
  stageCamera(state);
}

function stageDusk(state) {
  const camp = campOf(state);
  state.night = 1;
  state.dayTime = 0.62 * DAY_LENGTH;
  state.event = 'trader';
  const p = stagePlayer(state, {
    health: 90, hunger: 72, warmth: 84,
    inv: { wood: 6, stone: 4, berries: 5, mushroom: 2, fiber: 6, flint: 2, fish: 1, herbs: 2, resin: 1, bone: 1 },
    torch: true, points: 310, pelts: 0,
    x: camp.x + 130, y: camp.y + 80,
  });
  state.aimAngle = Math.PI * 0.75;
  stageFireUnlit(state);
  buildStructures(state, ['campfire', 'leanto', 'spikewall']);
  state.fire.lit = true;
  state.fire.fuel = 92; // after the campfire topped it up
  spawnStagedWolves(state, 2, true);
  placeWolf(wolfByName(state, 'Greymaw', 0), p.x + 180, p.y - 110, 'CIRCLING', 1.4);
  placeWolf(wolfByName(state, 'Ash', 1), p.x - 60, p.y + 230, 'CIRCLING', 1.3);
  stageBramble(state, p.x - 140, p.y - 130, 'CIRCLING', 1.4);
  const trader = createTrader(state.world);
  state.trader = trader;
  trader.arrived = true;
  trader.present = true;
  trader.bark = 'Fine pelts, friend. The night comes fast.';
  trader.text = trader.bark;
  trader.say = trader.bark;
  trader.line = trader.bark;
  trader.barkTime = 99;
  trader.textTime = 99;
  trader.sayTime = 99;
  trader.lineTime = 99;
  stageRabbit(state, camp.x - 180, camp.y + 150);
  setObjectives(state, 8, 1, 1, 0);
  state.toasts = [
    makeToast('Built Lean-to! Shelter keeps you warm', '#7be495', 'good'),
    makeToast('Old Fen arrived with rare goods', '#ffa94d', 'warn'),
  ];
  state.particles = makeParticles(p.x, p.y, 'ember', 24, 13);
  stageCamera(state);
}

function stageDawn(state) {
  const camp = campOf(state);
  state.night = 2;
  state.dayTime = 0.02 * DAY_LENGTH;
  state.event = null;
  const p = stagePlayer(state, {
    health: 74, hunger: 58, warmth: 66,
    inv: { wood: 11, stone: 7, berries: 4, mushroom: 2, fiber: 4, flint: 2, fish: 3, herbs: 2, resin: 2, bone: 3 },
    torch: true, points: 780, pelts: 2,
    x: camp.x + 40, y: camp.y + 30,
  });
  state.aimAngle = -Math.PI / 2;
  stageFireUnlit(state);
  buildStructures(state, ['campfire', 'leanto', 'spikewall', 'palisade', 'fishtrap']);
  // The campfire placement lights the fire but records no structure, so
  // count it as a standing structure by hand (it awards no points).
  state.structures.push({ id: 'campfire', x: camp.x, y: camp.y });
  state.fire.lit = true;
  state.fire.fuel = 34; // after the campfire topped it up
  state.wolves = [];
  state.trader = null;
  state.bears = [];
  stageRabbit(state, camp.x - 160, camp.y - 120);
  setObjectives(state, 8, 1, 1, 1);
  state.toasts = [];
  state.particles = makeParticles(p.x, p.y, 'firefly', 28, 17);
  state.nightsSurvived = 1;
  state.wolvesDriven = 2;
  state.wolvesSlain = 1;
  state.lastNightPoints = 780;
  state.scoreHistory = [{ night: 1, score: 780 }];
  state.gatheredTotal = { wood: 24, stone: 11, berries: 9 };
  state.crafted = { campfire: 1, leanto: 1, spikewall: 1, palisade: 1, torch: 1, stoneaxe: 1 };
  state.meals = 0;
  state.stats = {
    wolvesDrivenOff: 2,
    wolvesSlain: 1,
    nightsSurvived: 1,
    lastNightScore: 780,
    scoreHistory: [{ night: 1, score: 780 }],
    gathered: { wood: 24, stone: 11, berries: 9 },
    crafted: { campfire: 1, leanto: 1, spikewall: 1, palisade: 1, torch: 1, stoneaxe: 1 },
  };
  state.results = state.stats;
  stageCamera(state);
}

// --- entry point ------------------------------------------------------------

export function applyShot(state, shot) {
  resetCommon(state, shot);
  if (shot === 'night') stageNight(state);
  else if (shot === 'day') stageDay(state);
  else if (shot === 'dusk') stageDusk(state);
  else if (shot === 'dawn') stageDawn(state);
  return shot;
}
