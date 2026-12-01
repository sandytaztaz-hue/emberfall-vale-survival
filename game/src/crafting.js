// Emberfall Vale — crafting, the trader's upgrades and the score tally.
// Recipes are data; canCraft / craft are the only rules. The dawn score
// is points per night plus bonuses, shown as a per-night graph.

import { CRAFTABLES, UPGRADES } from './config.js';

export function canCraft(inv, id) {
  const def = CRAFTABLES.find((c) => c.id === id);
  if (!def) return false;
  return Object.entries(def.cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

export function craft(inv, id) {
  const def = CRAFTABLES.find((c) => c.id === id);
  if (!def || !canCraft(inv, id)) return null;
  for (const [k, v] of Object.entries(def.cost)) inv[k] -= v;
  if (id === 'palisade') inv.palisade = (inv.palisade ?? 0) + 1;
  else if (id === 'bandage') inv.healthKit = (inv.healthKit ?? 0) + 1;
  else if (id === 'stew') inv.stew = (inv.stew ?? 0) + 1;
  else if (id === 'torch') inv.torch = (inv.torch ?? 0) + 1;
  else if (id === 'arrow') inv.arrows = (inv.arrows ?? 0) + 5;
  else inv[id] = (inv[id] ?? 0) + 1;
  return def;
}

export function canBuy(inv, points, id) {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  return Object.entries(def.cost).every(([k, v]) => (k === 'points' ? points : (inv[k] ?? 0)) >= v);
}

export function buyUpgrade(inv, state, id) {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def || !canBuy(inv, state.points, id)) return null;
  for (const [k, v] of Object.entries(def.cost)) {
    if (k === 'points') state.points -= v; else inv[k] -= v;
  }
  state.upgrades.push(id);
  return def;
}

// Night score: survival base + gathered + built + wolves driven off.
export function nightScore(night) {
  return {
    night,
    survived: 100,
    gathered: night.gathered * 6,
    built: night.built * 25,
    wolves: night.drivenOff * 20,
    total: 100 + night.gathered * 6 + night.built * 25 + night.drivenOff * 20,
  };
}

export { CRAFTABLES, UPGRADES };
