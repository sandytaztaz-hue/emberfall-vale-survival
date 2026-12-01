// Emberfall Vale — Arka's Dusk Siege: shared constants, names and counts.
// Every named thing in the game is listed here so the brief's inventory
// (6 nights, 4 wolves, 14 craftables, 7 upgrades, 5 events) is one source.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const NIGHTS_TOTAL = 6;
export const SEED_DEFAULT = 7;

export const WOLVES = [
  { id: 'greymaw', name: 'Greymaw', title: 'the alpha', coat: '#6b6f78', belly: '#9aa0ab', size: 1.18, mood: 'CIRCLING' },
  { id: 'ash', name: 'Ash', title: 'the swift', coat: '#8a7f74', belly: '#c2b6a8', size: 0.95, mood: 'STALKING' },
  { id: 'bramble', name: 'Bramble', title: 'the brute', coat: '#4c4438', belly: '#7d7263', size: 1.28, mood: 'LUNGING' },
  { id: 'slate', name: 'Slate', title: 'the silent', coat: '#3d4552', belly: '#6e7a8c', size: 1.0, mood: 'CIRCLING' },
];

// 14 craftables. Cost is paid from the inventory (timber / stone / rope / herbs / pelt).
export const CRAFTABLES = [
  { id: 'torch', name: 'Pine Torch', cost: { timber: 1, rope: 1 }, blurb: 'Light that holds wolves back' },
  { id: 'spikes', name: 'Spike Trap', cost: { timber: 2, stone: 1 }, blurb: 'Hidden stakes by the fire' },
  { id: 'palisade', name: 'Palisade Segment', cost: { timber: 4, rope: 1 }, blurb: 'One wall of the night ring' },
  { id: 'lean-to', name: 'Lean-To Roof', cost: { timber: 3, rope: 2 }, blurb: 'Sleep dry, wake strong' },
  { id: 'rack', name: 'Drying Rack', cost: { timber: 2, rope: 1 }, blurb: 'Meat keeps for the cold nights' },
  { id: 'smokehouse', name: 'Smokehouse', cost: { timber: 4, stone: 2 }, blurb: 'Slow-smoked venison, twice the food' },
  { id: 'snare', name: 'Rabbit Snare', cost: { rope: 2, timber: 1 }, blurb: 'Breakfast catches itself' },
  { id: 'bandage', name: 'Herb Bandage', cost: { herbs: 2, rope: 1 }, blurb: 'Binds a wolf bite, +25 health' },
  { id: 'stew', name: 'Berry Stew', cost: { berries: 3, herbs: 1 }, blurb: 'Warm food, +30 hunger' },
  { id: 'arrow', name: 'Fire Arrow x5', cost: { timber: 1, rope: 1 }, blurb: 'Kestrel shoots farther, harder' },
  { id: 'shield', name: 'Iron-Bound Shield', cost: { timber: 2, stone: 2 }, blurb: 'Blocks a lunge outright' },
  { id: 'horn', name: 'War Horn', cost: { timber: 1, herbs: 1 }, blurb: 'One blast scatters the pack' },
  { id: 'lantern', name: 'Ember Lantern', cost: { stone: 2, timber: 1 }, blurb: 'A second pool of safe light' },
  { id: 'totem', name: 'Wolf Totem', cost: { timber: 3, stone: 1 }, blurb: 'The pack keeps its distance' },
];

// 7 upgrades sold by the trader Gorm between nights, priced in pelts + points.
export const UPGRADES = [
  { id: 'axe2', name: 'Gorm\'s Steel Axe', cost: { pelt: 1, points: 120 }, blurb: 'Chop twice as fast' },
  { id: 'bow2', name: 'Longbow of Kestrel', cost: { pelt: 1, points: 150 }, blurb: 'Kestrel drops wolves at range' },
  { id: 'armor2', name: 'Plate Pauldrons', cost: { pelt: 2, points: 200 }, blurb: 'Wolf bites hurt half as much' },
  { id: 'boots', name: 'Wolfskin Boots', cost: { pelt: 1, points: 90 }, blurb: 'Arka runs 25% faster' },
  { id: 'fire2', name: 'Banked Fire Pit', cost: { stone: 4, points: 140 }, blurb: 'The fire burns all night, unfed' },
  { id: 'larder', name: 'Root Larder', cost: { timber: 6, points: 110 }, blurb: 'Food never spoils between nights' },
  { id: 'bell', name: 'Alarm Bell', cost: { stone: 2, points: 80 }, blurb: 'Warns the moment a wolf crosses' },
];

// 5 named night events.
export const EVENTS = [
  { id: 'storm', name: 'Storm Front', blurb: 'Rain drowns the fire — feed it twice as fast' },
  { id: 'bloodmoon', name: 'Blood Moon', blurb: 'Wolves bolder tonight, pelts worth double' },
  { id: 'aurora', name: 'Aurora Night', blurb: 'Green sky, calm pack, gather in the light' },
  { id: 'howl', name: 'Wolf Howl', blurb: 'The pack calls — one more wolf joins the siege' },
  { id: 'emberrain', name: 'Ember Rain', blurb: 'Sparks drift from the ridge; the fire burns hotter' },
];

export const INVENTORY_SLOTS = [
  { id: 'timber', name: 'Timber' },
  { id: 'stone', name: 'Stone' },
  { id: 'berries', name: 'Berries' },
  { id: 'meat', name: 'Cooked Meat' },
  { id: 'torch', name: 'Torch' },
  { id: 'axe', name: 'Axe' },
  { id: 'rope', name: 'Rope' },
  { id: 'herbs', name: 'Herbs' },
];

export const CONTROLS = [
  ['WASD', 'move Arka'],
  ['Click', 'chop / mine / fight'],
  ['E', 'gather'],
  ['F', 'campfire'],
  ['B', 'craft 14'],
  ['Q', 'eat'],
  ['P', 'pause'],
  ['M', 'mute'],
];

export const PALETTE = {
  duskTop: '#2b2350', duskMid: '#7a4a63', duskLow: '#e08a4e',
  nightTop: '#0b0e24', nightMid: '#1c2340', nightLow: '#3a2f52',
  dayTop: '#7fb2d9', dayMid: '#bcd9e8', dayLow: '#f2d8a0',
  dawnTop: '#4a3a6e', dawnMid: '#c97a5a', dawnLow: '#f6c98a',
  grass: '#3f6b34', grassDark: '#2c4f26', grassLight: '#5a8a44',
  pine: '#1e4d2a', pineDark: '#14361d', pineLight: '#2f6b3a',
  trunk: '#5a3d24', rock: '#7d7a72', fireCore: '#ffd76a', fireMid: '#ff8c2e',
  hud: 'rgba(12, 10, 22, 0.78)', hudEdge: '#c9a86a', ink: '#f4ead2', dim: '#cbbd9a',
};
