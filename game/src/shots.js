// Emberfall Vale — staged screenshot shots.
// applyShot(state, name) stages one of the four deterministic shots:
// night (the cover), day, dusk and dawn. Every number here is the shot
// design: the night shot stages Greymaw lunging in from the side at a
// natural size, the day shot stages Bruna watching from the treeline,
// dusk stages the trader's arrival with three wolves circling the camp,
// and dawn stages the results panel over the morning camp.

import * as cfg from './config.js';
import * as ent from './entities.js';
import * as crafting from './crafting.js';

export const SHOTS = ['night', 'day', 'dusk', 'dawn'];
export const SHOT_NAMES = SHOTS;

const CFGOBJ = cfg.CONFIG ?? cfg.default ?? null;

function pickFrom(obj, names) {
  if (!obj) return undefined;
  for (const n of names) {
    if (obj[n] !== undefined) return obj[n];
  }
  return undefined;
}

function C(names, fallback) {
  const v = pickFrom(cfg, names);
  if (v !== undefined) return v;
  const v2 = pickFrom(CFGOBJ, names);
  if (v2 !== undefined) return v2;
  return fallback;
}

const DAY_LENGTH = C(['DAY_LENGTH', 'DAY_LEN', 'dayLength'], 150);

const FALLBACK_UPGRADES = [
  { id: 'sharpenedaxe', name: 'Sharpened Axe', cost: 120, description: 'Axe damage +50%.' },
  { id: 'longtorch', name: 'Long Torch', cost: 90, description: 'Torch light reaches further.' },
  { id: 'warmcloak', name: 'Warm Cloak', cost: 150, description: 'Warmth drains slower at night.' },
  { id: 'sturdypalisade', name: 'Sturdy Palisade', cost: 180, description: 'Palisade holds twice as long.' },
  { id: 'swiftboots', name: 'Swift Boots', cost: 110, description: 'Move 15% faster.' },
  { id: 'keeneyes', name: 'Keen Eyes', cost: 140, description: 'See wolves from further away.' },
];

function upgrades() {
  const raw = C(['UPGRADES', 'SHOP_ITEMS', 'UPGRADE_LIST'], null);
  const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : null);
  if (!list || list.length < 6) return FALLBACK_UPGRADES;
  return list;
}

// The crafting module places a structure; resolve its function without
// assuming a single export name. If it cannot be resolved (or refuses),
// fall back to placing the structure record directly by the camp.
const placeFn =
  crafting.placeStructure ??
  crafting.place ??
  crafting.buildStructure ??
  crafting.build ??
  crafting.createStructure ??
  (typeof crafting.default === 'function' ? crafting.default : null);

const MANUAL_OFFSETS = {
  campfire: [0, 0],
  leanto: [-110, 70],
  spikewall: [120, -50],
  palisade: [160, 90],
  fishtrap: [-170, 140],
  snare: [190, -120],
  watchtower: [-60, -160],
};

function placeStructure(state, id) {
  const camp = campOf(state);
  let placed = false;
  if (placeFn) {
    try {
      placeFn(state, id);
      placed = (state.structures || []).some((s) => (s.id ?? s.type) === id);
    } catch (e) {
      placed = false;
    }
  }
  if (!placed) {
    if (!state.structures) state.structures = [];
    if (!state.structures.some((s) => (s.id ?? s.type) === id)) {
      const off = MANUAL_OFFSETS[id] || [0, 0];
      state.structures.push({ id, x: camp.x + off[0], y: camp.y + off[1] });
    }
  }
}

function campOf(state) {
  if (state.world && state.world.camp) return state.world.camp;
  if (state.camp) return state.camp;
  return { x: 1200, y: 800 };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function setInventory(player, values) {
  const ids = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs', 'resin', 'bone'];
  if (!player.inventory) player.inventory = {};
  for (const id of ids) player.inventory[id] = values[id] ?? 0;
}

function setObjectives(state, progresses) {
  if (!Array.isArray(state.objectives)) return;
  state.objectives.forEach((o, i) => {
    if (progresses[i] !== undefined) o.progress = progresses[i];
  });
}

function setFire(state, lit, fuel) {
  const camp = campOf(state);
  if (!state.fire) state.fire = {};
  state.fire.lit = lit;
  state.fire.fuel = fuel;
  state.fire.x = camp.x;
  state.fire.y = camp.y;
  state.fire.radius = 220;
  state.fire.burnRate = 1;
}

function setPlayer(state, opts) {
  const p = state.player;
  p.x = opts.x;
  p.y = opts.y;
  if (opts.health !== undefined) p.health = opts.health;
  if (opts.hunger !== undefined) p.hunger = opts.hunger;
  if (opts.warmth !== undefined) p.warmth = opts.warmth;
  if (opts.inv) setInventory(p, opts.inv);
  if (opts.torch !== undefined) {
    p.torch = opts.torch;
    p.hasTorch = opts.torch;
  }
  if (opts.axeLevel !== undefined) {
    p.axeLevel = opts.axeLevel;
    p.axe = opts.axeLevel;
  }
  if (opts.points !== undefined) p.points = opts.points;
  if (opts.pelts !== undefined) p.pelts = opts.pelts;
  if (opts.aim !== undefined) {
    state.aimAngle = opts.aim;
    p.aimAngle = opts.aim;
    p.facing = Math.cos(opts.aim) >= 0 ? 1 : -1;
  }
  if (opts.swing !== undefined) p.swing = opts.swing;
  p.hurtFlash = 0;
  p.alive = true;
}

function setRabbit(state, x, y) {
  if (!state.rabbit) return;
  state.rabbit.x = x;
  state.rabbit.y = y;
  state.rabbit.targetX = x;
  state.rabbit.targetY = y;
  state.rabbit.target = { x, y };
  state.rabbit.hopTimer = 0;
}

function makeParticles(kind, cx, cy, count, spread) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      kind,
      x: cx + (Math.random() * 2 - 1) * spread,
      y: cy + (Math.random() * 2 - 1) * spread,
      life: 2 + Math.random() * 3,
      maxLife: 5,
      size: 2 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return out;
}

function toast(text, color) {
  return { text, color, life: 6, maxLife: 6 };
}

// Stage one wolf of a spawned pack at an offset from the player.
function stageWolf(wolf, player, dx, dy, mood, scale, moodTime) {
  wolf.x = player.x + dx;
  wolf.y = player.y + dy;
  wolf.mood = mood;
  wolf.moodTime = moodTime;
  wolf.drawScale = scale;
  wolf.scale = scale;
  wolf.circleAngle = Math.atan2(dy, dx);
  wolf.circleDir = 1;
  wolf.flash = 0;
  wolf.dead = false;
  wolf.drivenOff = false;
  if (mood === 'LUNGING') {
    const d = Math.hypot(dx, dy) || 0.001;
    wolf.lungeTime = 0;
    wolf.lungeVx = (-dx / d) * wolf.speed * 2.4;
    wolf.lungeVy = (-dy / d) * wolf.speed * 2.4;
  }
  return wolf;
}

export function applyShot(state, name) {
  const shot = SHOTS.includes(name) ? name : 'night';
  const world = state.world || {};
  const camp = campOf(state);

  // Make sure the pieces the shots touch exist.
  if (!state.player) state.player = ent.createPlayer(world);
  if (!state.trader) state.trader = ent.createTrader(world);
  if (!state.rabbit) state.rabbit = ent.createRabbit(world);
  if (!state.fire) state.fire = { lit: false, fuel: 0, x: camp.x, y: camp.y, radius: 220, burnRate: 1 };

  // Common setup for every shot.
  state.shopItems = upgrades().map((u) => ({ ...u }));
  state.toasts = [];
  state.particles = [];
  state.bears = [];
  state.chopCooldown = 0;
  state.gatherCooldown = 0;
  state.selectedSlot = 0;
  state.eventApplied = false;
  state.gameOverReason = null;

  if (shot === 'night') {
    // The cover: night 2, deep night, Blood Moon. Greymaw lunges in
    // from the side — up and to the right of Arka, never over him —
    // while Ash and Bramble circle further out. All three wolves are
    // clearly bigger than a normal wolf, but natural: none of them
    // covers a pine tree, and Arka and the campfire stay fully visible.
    state.mode = 'play';
    state.night = 2;
    state.dayTime = 0.82 * DAY_LENGTH;
    state.event = 'bloodmoon';
    setPlayer(state, {
      x: camp.x + 40, y: camp.y + 30,
      health: 82, hunger: 64, warmth: 71,
      inv: { wood: 14, stone: 9, berries: 6, mushroom: 3, fiber: 5, flint: 2, fish: 2, herbs: 3, resin: 2, bone: 4 },
      torch: true, axeLevel: 1, points: 640, pelts: 1,
      aim: Math.PI * 1.15, swing: 0.2,
    });
    setFire(state, true, 78);
    state.structures = [];
    placeStructure(state, 'campfire');
    placeStructure(state, 'leanto');
    placeStructure(state, 'spikewall');
    placeStructure(state, 'palisade');
    const wolves = ent.spawnWolves(2, world, true);
    const grey = wolves[0];
    const ash = wolves[1];
    const bram = wolves[2];
    if (grey) stageWolf(grey, state.player, 95, -95, 'LUNGING', 1.4, 0.2);
    if (ash) stageWolf(ash, state.player, 120, 120, 'CIRCLING', 1.3, 3);
    if (bram) stageWolf(bram, state.player, -145, -140, 'CIRCLING', 1.4, 3);
    state.wolves = wolves;
    state.wolvesSpawned = true;
    state.trader.arrived = false;
    state.trader.barkTime = 0;
    setRabbit(state, camp.x - 220, camp.y - 180);
    setObjectives(state, [8, 1, 1, 0]);
    state.toasts = [
      toast('GREYMAW IS LUNGING — dodge now!', '#ff5555'),
      toast('Wolf driven off! +120 pts', '#7dff8a'),
    ];
    state.particles = makeParticles('firefly', camp.x, camp.y, 24, 420);
    // The structure placer tops the fire up and awards build points;
    // re-assert the staged values.
    state.player.points = 640;
    setFire(state, true, 78);
  } else if (shot === 'day') {
    // Bright morning, night 1. Arka chops the third pine while Bruna
    // the grizzly watches from the treeline to the lower-left — the
    // biggest beast in the vale, still smaller than the pines.
    state.mode = 'play';
    state.night = 1;
    state.dayTime = 0.28 * DAY_LENGTH;
    state.event = null;
    const pine = (world.pines && world.pines[2]) || { x: camp.x + 200, y: camp.y - 200, hits: 0 };
    setPlayer(state, {
      x: pine.x - 60, y: pine.y + 10,
      health: 96, hunger: 88, warmth: 100,
      inv: { wood: 5, stone: 2, berries: 3, mushroom: 1, fiber: 2, flint: 1, fish: 0, herbs: 1, resin: 0, bone: 0 },
      torch: false, axeLevel: 1, points: 120, pelts: 0,
      aim: 0, swing: 0.18,
    });
    pine.hits = 2;
    setFire(state, false, 0);
    state.structures = [];
    state.wolves = [];
    state.wolvesSpawned = false;
    state.trader.arrived = false;
    state.trader.barkTime = 0;
    setRabbit(state, state.player.x + 150, state.player.y - 90);
    setObjectives(state, [5, 0, 0, 0]);
    state.toasts = [
      toast('Chopped pine: +3 wood', '#ffe9a8'),
      toast('Picked berries: +2 berries', '#7dff8a'),
    ];
    state.particles = makeParticles('leaf', state.player.x, state.player.y, 18, 300);
    const bear = ent.createBear(world, { x: state.player.x - 360, y: state.player.y + 190 });
    bear.mood = 'WATCHING';
    bear.drawScale = 2.1;
    bear.scale = 2.1;
    state.bears = [bear];
  } else if (shot === 'dusk') {
    // Amber dusk, night 1, the trader has arrived. Three wolves circle
    // close around the camp at clearly different angles while the
    // campfire burns.
    state.mode = 'play';
    state.night = 1;
    state.dayTime = 0.62 * DAY_LENGTH;
    state.event = 'trader';
    setPlayer(state, {
      x: camp.x + 130, y: camp.y + 80,
      health: 90, hunger: 72, warmth: 84,
      inv: { wood: 6, stone: 4, berries: 5, mushroom: 2, fiber: 6, flint: 2, fish: 1, herbs: 2, resin: 1, bone: 1 },
      torch: true, axeLevel: 1, points: 310, pelts: 0,
      aim: Math.PI * 0.75, swing: 0.15,
    });
    setFire(state, true, 92);
    state.structures = [];
    placeStructure(state, 'campfire');
    placeStructure(state, 'leanto');
    placeStructure(state, 'spikewall');
    const wolves = ent.spawnWolves(2, world, true);
    const angles = [[-0.6, 210, 1.4], [1.8, 240, 1.3], [3.8, 190, 1.4]];
    wolves.forEach((w, i) => {
      const a = angles[i % angles.length];
      stageWolf(w, state.player, Math.cos(a[0]) * a[1], Math.sin(a[0]) * a[1], 'CIRCLING', a[2], 3);
    });
    state.wolves = wolves;
    state.wolvesSpawned = true;
    state.trader.arrived = true;
    state.trader.bark = 'Fine pelts, friend. The night comes fast.';
    state.trader.barkTime = 99;
    setRabbit(state, camp.x - 180, camp.y + 150);
    setObjectives(state, [8, 1, 1, 0]);
    state.toasts = [
      toast('Built Lean-to! Shelter keeps you warm', '#7dff8a'),
      toast('Old Fen arrived with rare goods', '#ffa94d'),
    ];
    state.particles = makeParticles('ember', camp.x, camp.y, 20, 260);
    state.player.points = 310;
    setFire(state, true, 92);
  } else {
    // Dawn, unchanged: the results panel draws over the morning camp
    // after surviving night 1.
    state.mode = 'results';
    state.night = 2;
    state.dayTime = 0.02 * DAY_LENGTH;
    state.event = null;
    setPlayer(state, {
      x: camp.x + 40, y: camp.y + 30,
      health: 74, hunger: 58, warmth: 66,
      inv: { wood: 11, stone: 7, berries: 4, mushroom: 2, fiber: 4, flint: 2, fish: 3, herbs: 2, resin: 2, bone: 3 },
      torch: true, axeLevel: 1, points: 780, pelts: 2,
      aim: -Math.PI / 2, swing: 0,
    });
    setFire(state, true, 34);
    state.structures = [];
    placeStructure(state, 'campfire');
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
    state.gatheredTotal = { wood: 24, stone: 11, berries: 9 };
    state.crafted = { campfire: 1, leanto: 1, spikewall: 1, palisade: 1, torch: 1, stoneaxe: 1 };
    state.trader.arrived = false;
    state.trader.barkTime = 0;
    setRabbit(state, camp.x - 160, camp.y - 120);
    setObjectives(state, [8, 1, 1, 1]);
    state.particles = makeParticles('firefly', camp.x, camp.y, 24, 420);
    state.player.points = 780;
    setFire(state, true, 34);
  }

  // Centre the camera on Arka, clamped inside the valley.
  if (!state.camera) state.camera = { x: 0, y: 0 };
  state.camera.x = clamp(state.player.x - 640, 0, 2400 - 1280);
  state.camera.y = clamp(state.player.y - 360, 0, 1600 - 720);
  return shot;
}

export default applyShot;
