// Emberfall Vale — deterministic ?shot= staging for screenshots.
// Each shot value fixes the seed, clock, inventory, structures, wolves and event
// so a screenshot is a stable render of the game's own code, every time.

import { UPGRADES } from './config.js';
import { spawnWolves } from './entities.js';
import { placeStructure } from './crafting.js';

// Shot names the capture script uses: night (cover), day, dusk, dawn.
export const SHOT_NAMES = ['night', 'day', 'dusk', 'dawn'];

export function applyShot(state, shot) {
  const name = (shot || 'night').toLowerCase();
  const p = state.player;
  state.mode = 'play';
  state.shopItems = [...UPGRADES];
  state.toasts = [];
  state.particles = [];

  if (name === 'night') {
    // COVER: live night combat at the campfire. Arka mid-swing at Greymaw lunging,
    // Ash and Bramble circling with red eyes, fire bright against the dark.
    state.night = 2;
    state.dayTime = 0.82 * 150; // deep night
    state.event = 'bloodmoon';
    p.health = 82; p.hunger = 64; p.warmth = 71;
    p.inv = { wood: 14, stone: 9, berries: 6, mushroom: 3, fiber: 5, flint: 2, fish: 2, herbs: 3, resin: 2, bone: 4 };
    p.hasTorch = true; p.hasAxe = true; p.axeLevel = 1;
    p.points = 640; p.pelts = 1;
    p.x = state.world.camp.x + 40; p.y = state.world.camp.y + 30;
    state.aimAngle = Math.PI * 1.15;
    p.swing = 0.2;
    placeStructure(state, 'campfire');
    state.fire.fuel = 78;
    placeStructure(state, 'leanto');
    placeStructure(state, 'spikewall');
    placeStructure(state, 'palisade');
    state.wolves = spawnWolves(2, state.world, true);
    const [g, a, b] = state.wolves;
    g.x = p.x + 95; g.y = p.y - 30; g.mood = 'LUNGING'; g.moodTime = 0.2;
    g.lungeVx = -180; g.lungeVy = 60;
    a.x = p.x - 190; a.y = p.y - 120; a.mood = 'CIRCLING'; a.angle = 2.4;
    b.x = p.x + 210; b.y = p.y + 130; b.mood = 'CIRCLING'; b.angle = -0.7;
    state.trader.arrived = false;
    state.rabbit.x = state.world.camp.x - 220; state.rabbit.y = state.world.camp.y - 180;
    state.objectives.forEach((o) => { o.progress = o.id === 'survive' ? 0 : o.target; });
    state.toasts.push({ msg: 'GREYMAW IS LUNGING — dodge now!', life: 99, color: '#ff5a4a' });
    state.toasts.push({ msg: 'Wolf driven off! +120 pts', life: 99, color: '#58d68d' });
    seedParticles(state, 'firefly');
    return 'night';
  }

  if (name === 'day') {
    // Day gather: Arka chopping a pine, berries and stone nearby, Pip the rabbit.
    state.night = 1;
    state.dayTime = 0.28 * 150; // bright morning
    state.event = null;
    p.health = 96; p.hunger = 88; p.warmth = 100;
    p.inv = { wood: 5, stone: 2, berries: 3, mushroom: 1, fiber: 2, flint: 1, fish: 0, herbs: 1, resin: 0, bone: 0 };
    p.hasAxe = true; p.axeLevel = 1; p.hasTorch = false;
    p.points = 120; p.pelts = 0;
    const pine = state.world.pines[2] || state.world.pines[0];
    p.x = pine.x - 60; p.y = pine.y + 10;
    state.aimAngle = 0;
    p.swing = 0.18;
    pine.hits = 2;
    state.fire.lit = false;
    state.wolves = [];
    state.trader.arrived = false;
    state.rabbit.x = p.x + 150; state.rabbit.y = p.y - 90;
    state.objectives.forEach((o) => { o.progress = o.id === 'wood' ? 5 : 0; });
    state.toasts.push({ msg: 'Chopped pine: +3 wood', life: 99, color: '#ffe08a' });
    state.toasts.push({ msg: 'Picked berries: +2 berries', life: 99, color: '#58d68d' });
    seedParticles(state, 'leaf');
    return 'day';
  }

  if (name === 'dusk') {
    // Dusk build: campfire lit, lean-to and spike wall up, Old Fen arriving, amber light.
    state.night = 1;
    state.dayTime = 0.62 * 150; // amber dusk
    state.event = 'trader';
    p.health = 90; p.hunger = 72; p.warmth = 84;
    p.inv = { wood: 6, stone: 4, berries: 5, mushroom: 2, fiber: 6, flint: 2, fish: 1, herbs: 2, resin: 1, bone: 1 };
    p.hasTorch = true; p.hasAxe = true; p.axeLevel = 1;
    p.points = 310; p.pelts = 0;
    p.x = state.world.camp.x + 130; p.y = state.world.camp.y + 80;
    state.aimAngle = Math.PI * 0.75;
    placeStructure(state, 'campfire');
    state.fire.fuel = 92;
    placeStructure(state, 'leanto');
    placeStructure(state, 'spikewall');
    state.wolves = [];
    state.trader.arrived = true;
    state.trader.bark = 'Fine pelts, friend. The night comes fast.';
    state.trader.barkTime = 99;
    state.rabbit.x = state.world.camp.x - 180; state.rabbit.y = state.world.camp.y + 150;
    state.objectives.forEach((o) => { o.progress = o.id === 'survive' ? 0 : o.target; });
    state.toasts.push({ msg: 'Built Lean-to! Shelter keeps you warm', life: 99, color: '#58d68d' });
    state.toasts.push({ msg: 'Old Fen arrived with rare goods', life: 99, color: '#f39c12' });
    seedParticles(state, 'ember');
    return 'dusk';
  }

  // dawn: results screen after surviving night 1 — camp complete, score graph, gold light.
  // The results panel is drawn over the dawn world, so the camp shows behind it.
  state.night = 2;
  state.dayTime = 0.02 * 150; // gold dawn
  state.event = null;
  p.health = 74; p.hunger = 58; p.warmth = 66;
  p.inv = { wood: 11, stone: 7, berries: 4, mushroom: 2, fiber: 4, flint: 2, fish: 3, herbs: 2, resin: 2, bone: 3 };
  p.hasTorch = true; p.hasAxe = true; p.axeLevel = 1;
  p.points = 780; p.pelts = 2;
  p.x = state.world.camp.x + 40; p.y = state.world.camp.y + 30;
  state.aimAngle = -Math.PI / 2;
  placeStructure(state, 'campfire');
  state.fire.fuel = 34;
  placeStructure(state, 'leanto');
  placeStructure(state, 'spikewall');
  placeStructure(state, 'palisade');
  placeStructure(state, 'fishtrap');
  state.wolves = [];
  state.wolvesDriven = 2;
  state.wolvesSlain = 1;
  state.nightsSurvived = 1;
  state.lastNightPoints = 780;
  state.scoreHistory = [{ night: 1, points: 780 }];
  state.gatheredTotal = { wood: 24, stone: 11, berries: 9 };
  state.crafted = { campfire: 1, leanto: 1, spikewall: 1, palisade: 1, torch: 1, stoneaxe: 1 };
  state.mode = 'results';
  state.trader.arrived = false;
  state.rabbit.x = state.world.camp.x - 160; state.rabbit.y = state.world.camp.y - 120;
  seedParticles(state, 'firefly');
  return 'dawn';
}

// A few ambient particles so the staged frame is alive, not frozen.
function seedParticles(state, kind) {
  const camp = state.world.camp;
  for (let i = 0; i < 24; i++) {
    state.particles.push({
      kind,
      x: camp.x - 300 + Math.random() * 600,
      y: camp.y - 200 + Math.random() * 400,
      seed: Math.random() * 6,
      life: 0.6 + Math.random() * 0.4,
    });
  }
}
