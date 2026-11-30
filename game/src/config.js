// Emberfall Vale — tuning: day length, costs, recipes, wolf stats, upgrade defs.
// Every number in the title is real: 5 nights, 3 wolves, 12 craftables, 6 upgrades, 4 events.

export const GAME_TITLE = 'EMBERFALL VALE';
export const GAME_SUBTITLE = '5 nights, 3 wolves, 12 craftables, 6 upgrades, 4 events';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2400;
export const WORLD_H = 1600;

// One full day lasts 150 seconds of play: dawn 0.00, day 0.05-0.55, dusk 0.55-0.70,
// night 0.70-0.95, dawn again. Night is when the wolves hunt.
export const DAY_LENGTH_S = 150;
export const TOTAL_NIGHTS = 5;

// Player tuning.
export const PLAYER = {
  speed: 205,
  radius: 16,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrainPerSec: 0.55,
  hungerDrainNight: 0.85,
  warmthDrainNight: 1.6,
  warmthDrainStorm: 3.2,
  healthRegenPerSec: 1.2,
  chopRange: 74,
  axeDamage: 34,
  torchDamage: 26,
};

// Gathering: 10 gatherables, each with a yield and a tool.
export const GATHERABLES = [
  { id: 'wood', name: 'Wood', icon: '#', color: '#8a5a2b' },
  { id: 'stone', name: 'Stone', icon: 'o', color: '#9aa0a8' },
  { id: 'berries', name: 'Berries', icon: '*', color: '#c0392b' },
  { id: 'mushroom', name: 'Mushroom', icon: 'm', color: '#e67e22' },
  { id: 'fiber', name: 'Fiber', icon: '~', color: '#a8c686' },
  { id: 'flint', name: 'Flint', icon: 'x', color: '#5d6d7e' },
  { id: 'fish', name: 'Fish', icon: 'f', color: '#5dade2' },
  { id: 'herbs', name: 'Herbs', icon: 'h', color: '#58d68d' },
  { id: 'resin', name: 'Resin', icon: 'r', color: '#f39c12' },
  { id: 'bone', name: 'Bone', icon: 'b', color: '#f5f5dc' },
];

// Crafting: 12 craftables. Cost is paid in gatherables; effect is what answers a danger.
export const RECIPES = [
  { id: 'torch', name: 'Torch', cost: { wood: 2, resin: 1 }, desc: 'Light + bite defence at night', icon: 'T' },
  { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Warmth, light, cooks food', icon: 'F' },
  { id: 'leanto', name: 'Lean-to', cost: { wood: 8, fiber: 4 }, desc: 'Shelter: slow hunger drain', icon: 'L' },
  { id: 'spikewall', name: 'Spike Wall', cost: { wood: 6, bone: 2 }, desc: 'Wolves hurt themselves on it', icon: 'S' },
  { id: 'palisade', name: 'Palisade', cost: { wood: 12, stone: 6 }, desc: 'Tall wall, blocks wolf lunges', icon: 'P' },
  { id: 'stoneaxe', name: 'Stone Axe', cost: { wood: 2, stone: 3, flint: 1 }, desc: 'Chop in 2 hits, +damage', icon: 'A' },
  { id: 'cookedmeal', name: 'Cooked Meal', cost: { berries: 2, fish: 1 }, desc: 'Eat at fire: +35 hunger, +10 HP', icon: 'M' },
  { id: 'bandage', name: 'Bandage', cost: { fiber: 3, herbs: 2 }, desc: 'Heal +30 HP instantly', icon: 'B' },
  { id: 'fishtrap', name: 'Fish Trap', cost: { wood: 4, fiber: 3 }, desc: 'Catches 1 fish every dawn', icon: 'R' },
  { id: 'snare', name: 'Snare', cost: { fiber: 4, bone: 1 }, desc: 'Catches a rabbit: +2 meat', icon: 'N' },
  { id: 'watchtower', name: 'Watchtower', cost: { wood: 15, stone: 8 }, desc: 'See wolves coming, +score', icon: 'W' },
  { id: 'embercharm', name: 'Ember Charm', cost: { resin: 3, flint: 2, bone: 2 }, desc: 'Fire burns twice as long', icon: 'E' },
];

// Upgrades: 6, bought between nights in the shop with pelts and points.
export const UPGRADES = [
  { id: 'sharpenedaxe', name: 'Sharpened Axe', cost: 120, desc: 'Chop in 1 hit, axe +18 damage' },
  { id: 'longtorch', name: 'Long Torch', cost: 90, desc: 'Torch light radius +60%, +10 damage' },
  { id: 'warmcloak', name: 'Warm Cloak', cost: 150, desc: 'Warmth drains half as fast at night' },
  { id: 'sturdypalisade', name: 'Sturdy Palisade', cost: 180, desc: 'Built walls take double the hits' },
  { id: 'swiftboots', name: 'Swift Boots', cost: 110, desc: 'Move +25% faster, outrun Ash' },
  { id: 'keeneyes', name: 'Keen Eyes', cost: 140, desc: 'Wolf moods show 40 m away, +score' },
];

// Wolves: 3, named, each with a distinct shape, colour and hunting style.
// Greymaw circles then lunges, Ash darts in and out, Bramble tanks the fire edge.
export const WOLVES = [
  { id: 'greymaw', name: 'Greymaw', role: 'Alpha', color: '#7a8288', belly: '#c8ccd0', speed: 132, hp: 90, damage: 14, behavior: 'circle' },
  { id: 'ash', name: 'Ash', role: 'Swift', color: '#3a3f4a', belly: '#6b7280', speed: 185, hp: 55, damage: 10, behavior: 'dart' },
  { id: 'bramble', name: 'Bramble', role: 'Brute', color: '#6b4a2f', belly: '#a67c52', speed: 104, hp: 150, damage: 20, behavior: 'tank' },
];

// Wolf mood states, shown in the HUD wolf list and as floating labels.
export const WOLF_MOODS = ['PROWLING', 'CIRCLING', 'LUNGING', 'FLEEING', 'HOWLING'];

// Events: 4 named nights / visits that change the rules.
export const EVENTS = [
  { id: 'storm', name: 'STORM FRONT', desc: 'Rain douses the fire — warmth drains fast', color: '#5dade2' },
  { id: 'bloodmoon', name: 'BLOOD MOON', desc: 'Wolves bolder — an extra wolf joins the hunt', color: '#c0392b' },
  { id: 'trader', name: 'WANDERING TRADER', desc: 'Old Fen has rare goods for pelts', color: '#f39c12' },
  { id: 'aurora', name: 'AURORA NIGHT', desc: 'Calm sky, fireflies — double score tonight', color: '#58d68d' },
];

// Which event visits on which night (night 1 is calm, so the player learns the loop).
export const NIGHT_EVENTS = { 1: null, 2: 'trader', 3: 'storm', 4: 'bloodmoon', 5: 'aurora' };

// Objectives shown top-right, checked off as the player completes them.
export const OBJECTIVES = [
  { id: 'wood', label: 'Gather wood', target: 8, kind: 'gather', item: 'wood' },
  { id: 'fire', label: 'Build campfire', target: 1, kind: 'build', item: 'campfire' },
  { id: 'shelter', label: 'Build shelter', target: 1, kind: 'build', item: 'leanto' },
  { id: 'survive', label: 'Survive the night', target: 1, kind: 'survive', item: null },
];

// Scoring: nights survived matter most, then crafting, gathering and wolf defence.
export const SCORE = {
  perNightSurvived: 500,
  perCraft: 40,
  perGather: 5,
  perWolfDrivenOff: 120,
  perWolfSlain: 200,
  perStructure: 60,
  dawnBonus: 100,
};

export const CONTROLS_TEXT = 'WASD move · Click chop/fight · E gather · Q eat · F campfire · B build · 1-8 select · P pause · M mute';
