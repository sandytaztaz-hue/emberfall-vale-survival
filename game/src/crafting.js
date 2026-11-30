// Emberfall Vale — crafting, inventory, build placement, upgrades and the shop.
// Gathering leads to crafting that answers a danger: wood -> fire -> warmth,
// stone -> axe -> faster wood, pelts -> upgrades -> the next night.

import { RECIPES, UPGRADES, SCORE } from './config.js';

export function createInventory() {
  return { wood: 0, stone: 0, berries: 0, mushroom: 0, fiber: 0, flint: 0, fish: 0, herbs: 0, resin: 0, bone: 0 };
}

export function addItem(inv, id, n) {
  inv[id] = (inv[id] || 0) + n;
  return inv[id];
}

export function canAfford(inv, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if ((inv[k] || 0) < v) return false;
  }
  return true;
}

export function payCost(inv, cost) {
  if (!canAfford(inv, cost)) return false;
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
  return true;
}

export function recipeById(id) { return RECIPES.find((r) => r.id === id); }
export function upgradeById(id) { return UPGRADES.find((u) => u.id === id); }

// Craft one item. Returns a message for the toast line, or null when unaffordable.
export function craft(state, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return null;
  if (!payCost(state.player.inv, recipe.cost)) return null;
  const p = state.player;
  switch (recipeId) {
    case 'torch':
      p.hasTorch = true;
      break;
    case 'stoneaxe':
      p.hasAxe = true;
      p.axeLevel = Math.max(p.axeLevel, 1);
      break;
    case 'cookedmeal':
      // A cooked meal is food, not a structure: it waits in the meal slot.
      state.meals = (state.meals || 0) + 1;
      break;
    case 'bandage':
      p.health = Math.min(100, p.health + 30);
      break;
    default:
      placeStructure(state, recipeId);
      break;
  }
  p.points += SCORE.perCraft;
  state.crafted = state.crafted || {};
  state.crafted[recipeId] = (state.crafted[recipeId] || 0) + 1;
  checkObjectives(state, 'build', recipeId);
  return `Crafted ${recipe.name}!`;
}

// Structures live at the camp and are drawn by the renderer; walls slow wolves.
export function placeStructure(state, id) {
  const camp = state.world.camp;
  const spots = {
    campfire: { x: camp.x, y: camp.y, r: 26 },
    leanto: { x: camp.x + 110, y: camp.y + 60, r: 40 },
    spikewall: { x: camp.x - 90, y: camp.y - 70, r: 46 },
    palisade: { x: camp.x - 140, y: camp.y + 40, r: 60 },
    fishtrap: { x: 210, y: camp.y + 240, r: 22 },
    snare: { x: camp.x + 190, y: camp.y - 120, r: 18 },
    watchtower: { x: camp.x + 160, y: camp.y - 90, r: 30 },
    embercharm: { x: camp.x, y: camp.y, r: 0 },
  };
  const spot = spots[id];
  if (!spot) return;
  if (id === 'campfire') {
    state.fire.lit = true;
    state.fire.fuel = 100;
    state.fire.x = spot.x;
    state.fire.y = spot.y;
  } else if (id === 'embercharm') {
    state.fire.burnRate = 0.5;
  } else {
    state.structures.push({ id, ...spot, hp: id === 'palisade' ? 120 : 60 });
    state.player.points += SCORE.perStructure;
  }
}

export function hasStructure(state, id) {
  if (id === 'campfire') return state.fire.lit;
  return state.structures.some((s) => s.id === id);
}

// Eat: berries first, then a cooked meal if one was crafted. Hunger is survival.
export function eatFood(state) {
  const p = state.player;
  if (p.inv.berries > 0) {
    p.inv.berries--;
    p.hunger = Math.min(100, p.hunger + 18);
    p.health = Math.min(100, p.health + 2);
    return 'Ate berries (+18 hunger)';
  }
  if ((state.meals || 0) > 0) {
    state.meals--;
    p.hunger = Math.min(100, p.hunger + 35);
    p.health = Math.min(100, p.health + 10);
    return 'Ate a cooked meal (+35 hunger, +10 HP)';
  }
  if (p.inv.mushroom > 0) {
    p.inv.mushroom--;
    p.hunger = Math.min(100, p.hunger + 10);
    return 'Ate a mushroom (+10 hunger)';
  }
  if (p.inv.fish > 0) {
    p.inv.fish--;
    p.hunger = Math.min(100, p.hunger + 22);
    return 'Ate raw fish (+22 hunger)';
  }
  return 'Nothing to eat — gather berries first';
}

// Feed the campfire with wood. A fed fire is the only safe ground at night.
export function feedFire(state) {
  const p = state.player;
  if (!state.fire.lit) return 'No campfire yet — press F to build one (5 wood, 3 stone)';
  if (p.inv.wood <= 0) return 'No wood — chop a pine first';
  p.inv.wood--;
  state.fire.fuel = Math.min(100, state.fire.fuel + 25);
  return 'Fed the fire (+25 fuel)';
}

// Buy an upgrade in the between-night shop. Pelts come from slain wolves,
// points from surviving and crafting. One resource spent to save another.
export function buyUpgrade(state, id) {
  const up = upgradeById(id);
  if (!up) return null;
  if (state.upgradesOwned.has(id)) return null;
  if (state.player.points < up.cost && state.player.pelts * 60 < up.cost) return null;
  // Pay with pelts first (60 points a pelt), then points.
  let remaining = up.cost;
  const peltPay = Math.min(state.player.pelts, Math.floor(remaining / 60));
  state.player.pelts -= peltPay;
  remaining -= peltPay * 60;
  state.player.points -= remaining;
  state.upgradesOwned.add(id);
  applyUpgrade(state, id);
  return `Bought ${up.name}!`;
}

export function applyUpgrade(state, id) {
  const p = state.player;
  if (id === 'sharpenedaxe') { p.hasAxe = true; p.axeLevel = 2; }
  if (id === 'longtorch') { p.torchLong = true; }
  if (id === 'warmcloak') { p.warmCloak = true; }
  if (id === 'sturdypalisade') { state.structures.forEach((s) => { s.hp *= 2; }); }
  if (id === 'swiftboots') { p.swiftBoots = true; }
  if (id === 'keeneyes') { p.keenEyes = true; }
}

// Objective checklist progress: gather counts, builds, survival.
export function checkObjectives(state, kind, item) {
  for (const o of state.objectives) {
    if (o.kind !== kind) continue;
    if (kind === 'gather' && o.item === item) o.progress = Math.min(o.target, (state.player.inv[item] || 0) + (state.gatheredTotal[item] || 0));
    if (kind === 'build' && o.item === item) o.progress = o.target;
    if (kind === 'survive') o.progress = state.night - 1 >= 1 ? 1 : 0;
  }
}

export function objectivesDone(state) {
  return state.objectives.filter((o) => o.progress >= o.target).length;
}
