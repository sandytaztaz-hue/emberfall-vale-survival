// Emberfall Vale — entities.
// Player, wolves, trader, rabbit and bear factories plus the per-frame
// wolf and rabbit updates. All numbers come from the game design:
// the valley is 2400 x 1600, the player is Arka, the wolves are
// Greymaw, Ash and Bramble, the trader is Old Fen, the rabbit is Pip
// and the grizzly is Bruna.

import * as cfg from './config.js';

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

const WORLD_W = C(['WORLD_W', 'WORLD_WIDTH', 'worldW'], 2400);
const WORLD_H = C(['WORLD_H', 'WORLD_HEIGHT', 'worldH'], 1600);

const GATHER_IDS = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs', 'resin', 'bone'];

const FALLBACK_WOLF_DEFS = [
  { id: 'greymaw', name: 'Greymaw', role: 'Alpha', coat: '#8b9097', belly: '#e8e4d8', speed: 132, health: 90, damage: 14, behavior: 'circle' },
  { id: 'ash', name: 'Ash', role: 'Swift', coat: '#403d47', belly: '#8b9097', speed: 185, health: 55, damage: 10, behavior: 'dart' },
  { id: 'bramble', name: 'Bramble', role: 'Brute', coat: '#6e4a2f', belly: '#c9a06a', speed: 104, health: 150, damage: 20, behavior: 'tank' },
];

function wolfDefs() {
  const raw = C(['WOLF_DEFS', 'WOLVES', 'WOLF_DEFINITIONS'], null);
  const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : null);
  if (!list || list.length < 3) return FALLBACK_WOLF_DEFS;
  return list.slice(0, 3).map((d, i) => {
    const fb = FALLBACK_WOLF_DEFS[i];
    return {
      id: d.id ?? d.key ?? fb.id,
      name: d.name ?? fb.name,
      role: d.role ?? d.title ?? fb.role,
      coat: d.coat ?? d.color ?? d.fur ?? fb.coat,
      belly: d.belly ?? d.bellyColor ?? fb.belly,
      speed: d.speed ?? fb.speed,
      health: d.health ?? d.hp ?? fb.health,
      damage: d.damage ?? fb.damage,
      behavior: d.behavior ?? d.ai ?? d.style ?? fb.behavior,
    };
  });
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function posOf(pos, fallback) {
  if (!pos) return { x: fallback.x, y: fallback.y };
  if (Array.isArray(pos)) return { x: pos[0], y: pos[1] };
  return { x: pos.x ?? fallback.x, y: pos.y ?? fallback.y };
}

// Arka, the young forager. Starts at the camp, unarmed and empty-handed.
export function createPlayer(world) {
  const camp = (world && world.camp) || { x: 1200, y: 800 };
  const inventory = {};
  for (const id of GATHER_IDS) inventory[id] = 0;
  return {
    name: 'Arka',
    x: camp.x + 60,
    y: camp.y + 90,
    vx: 0,
    vy: 0,
    facing: 1,
    health: 100,
    hunger: 100,
    warmth: 100,
    maxHealth: 100,
    maxHunger: 100,
    maxWarmth: 100,
    inventory,
    selected: 'wood',
    selectedItem: 'wood',
    torch: false,
    hasTorch: false,
    axe: 0,
    axeLevel: 0,
    swing: 0,
    swingTarget: null,
    hurtFlash: 0,
    pelts: 0,
    points: 0,
    alive: true,
  };
}

// One wolf, copied from its definition record.
export function createWolf(def, pos) {
  const p = posOf(pos, { x: 1200, y: 800 });
  const maxHealth = def.health ?? def.hp ?? 80;
  return {
    id: def.id ?? def.key ?? 'wolf',
    name: def.name ?? 'Wolf',
    role: def.role ?? def.title ?? '',
    coat: def.coat ?? def.color ?? def.fur ?? '#8b9097',
    belly: def.belly ?? def.bellyColor ?? '#e8e4d8',
    speed: def.speed ?? 120,
    health: maxHealth,
    maxHealth,
    damage: def.damage ?? 12,
    behavior: def.behavior ?? def.ai ?? def.style ?? 'circle',
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    mood: 'PROWLING',
    moodTime: 0,
    circleAngle: Math.random() * Math.PI * 2,
    circleDir: Math.random() < 0.5 ? -1 : 1,
    lungeVx: 0,
    lungeVy: 0,
    lungeTime: 0,
    flash: 0,
    howlCooldown: 4 + Math.random() * 4,
    dead: false,
    drivenOff: false,
    drawScale: 1,
    scale: 1,
  };
}

// How many wolves hunt tonight. Night 4+ brings all three, nights 2-3
// bring two, night 1 brings one; the extra flag adds one more.
export function spawnWolves(night, world, extra) {
  const defs = wolfDefs();
  let count = night >= 4 ? 3 : (night >= 2 ? 2 : 1);
  if (extra) count += 1;
  const camp = (world && world.camp) || { x: 1200, y: 800 };
  const wolves = [];
  for (let i = 0; i < count; i++) {
    const angle = 0.6 + (i * Math.PI * 2) / count;
    const def = defs[i % defs.length];
    wolves.push(createWolf(def, {
      x: camp.x + Math.cos(angle) * 520,
      y: camp.y + Math.sin(angle) * 380,
    }));
  }
  return wolves;
}

// Old Fen, the wandering trader.
export function createTrader(world) {
  const camp = (world && world.camp) || { x: 1200, y: 800 };
  return {
    name: 'Old Fen',
    x: camp.x - 260,
    y: camp.y + 180,
    arrived: false,
    bark: 'Fine pelts, friend. Fine pelts.',
    barkTime: 0,
  };
}

// Pip, the rabbit.
export function createRabbit(world) {
  const camp = (world && world.camp) || { x: 1200, y: 800 };
  const x = camp.x + 200;
  const y = camp.y - 140;
  return {
    name: 'Pip',
    x,
    y,
    hopTimer: 0,
    direction: 1,
    targetX: x,
    targetY: y,
    target: { x, y },
  };
}

// Bruna, the grizzly. She only appears in the staged day shot and never
// moves in live play, so she needs no update function. She is the biggest
// beast in the vale — draw-scale about 2.1 of the wolf base — but still
// smaller than the pine trees around her.
export function createBear(world, pos) {
  const p = posOf(pos, { x: 1200, y: 800 });
  return {
    id: 'bruna',
    name: 'Bruna',
    role: 'Grizzly',
    coat: '#4a3220',
    belly: '#7a5a38',
    speed: 60,
    health: 300,
    maxHealth: 300,
    damage: 26,
    behavior: 'apex',
    mood: 'WATCHING',
    moodTime: 0,
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    flash: 0,
    dead: false,
    drivenOff: false,
    drawScale: 2.1,
    scale: 2.1,
  };
}

export const createGrizzly = createBear;

// One frame of wolf behaviour at night. Returns 'howl' when the wolf
// starts howling, 'bite' when it lands a bite, otherwise null.
export function updateWolf(wolf, dt, player, fire) {
  if (!wolf || wolf.dead || wolf.drivenOff) return null;
  if (!dt || dt <= 0) dt = 0.016;

  wolf.moodTime = Math.max(0, (wolf.moodTime || 0) - dt);
  wolf.flash = Math.max(0, (wolf.flash || 0) - dt);
  wolf.howlCooldown = (wolf.howlCooldown || 0) - dt;

  const worldW = WORLD_W;
  const worldH = WORLD_H;
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const distPlayer = Math.hypot(dx, dy) || 0.001;
  const lit = !!(fire && fire.lit);
  const fireRadius = (fire && fire.radius) || 0;
  const distFire = lit ? Math.hypot(wolf.x - fire.x, wolf.y - fire.y) : Infinity;
  const keepOut = lit ? fireRadius : 0;

  if (wolf.health <= 0) {
    wolf.dead = true;
    return null;
  }

  if (wolf.mood === 'FLEEING') {
    const awayX = (wolf.x - player.x) / distPlayer;
    const awayY = (wolf.y - player.y) / distPlayer;
    wolf.x += awayX * wolf.speed * 1.15 * dt;
    wolf.y += awayY * wolf.speed * 1.15 * dt;
    if (Math.hypot(player.x - wolf.x, player.y - wolf.y) > 700) {
      wolf.drivenOff = true;
    }
  } else if (wolf.mood === 'HOWLING') {
    if (wolf.moodTime <= 0) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = 2.5 + Math.random() * 2;
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    }
  } else if (wolf.mood === 'PROWLING') {
    if (wolf.howlCooldown <= 0) {
      wolf.mood = 'HOWLING';
      wolf.moodTime = 1.4;
      wolf.howlCooldown = 14 + Math.random() * 8;
      return 'howl';
    }
    wolf.x += (dx / distPlayer) * wolf.speed * 0.55 * dt;
    wolf.y += (dy / distPlayer) * wolf.speed * 0.55 * dt;
    if (distPlayer < 300) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = 2.5 + Math.random() * 2;
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    }
  } else if (wolf.mood === 'CIRCLING') {
    const rate = wolf.behavior === 'dart' ? 1.5 : 0.9;
    wolf.circleAngle += (wolf.circleDir || 1) * dt * rate;
    let radius = 165;
    if (wolf.behavior === 'dart') radius = 120 + 55 * Math.sin(wolf.circleAngle);
    const ox = player.x + Math.cos(wolf.circleAngle) * radius;
    const oy = player.y + Math.sin(wolf.circleAngle) * radius;
    const oxd = ox - wolf.x;
    const oyd = oy - wolf.y;
    const od = Math.hypot(oxd, oyd);
    if (od > 1) {
      wolf.x += (oxd / od) * wolf.speed * dt;
      wolf.y += (oyd / od) * wolf.speed * dt;
    }
    if (lit) {
      const tolerance = wolf.behavior === 'tank' ? 0.55 : 0.95;
      const limit = fireRadius * tolerance;
      const fd = Math.hypot(wolf.x - fire.x, wolf.y - fire.y) || 0.001;
      if (fd < limit) {
        wolf.x += ((wolf.x - fire.x) / fd) * wolf.speed * dt;
        wolf.y += ((wolf.y - fire.y) / fd) * wolf.speed * dt;
      }
    }
    const freshDistFire = lit ? Math.hypot(wolf.x - fire.x, wolf.y - fire.y) : Infinity;
    const freshDistPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    if (wolf.moodTime <= 0 && freshDistPlayer < 240 && freshDistFire > keepOut) {
      wolf.mood = 'LUNGING';
      wolf.lungeTime = 0;
      const lx = (player.x - wolf.x) / (freshDistPlayer || 0.001);
      const ly = (player.y - wolf.y) / (freshDistPlayer || 0.001);
      wolf.lungeVx = lx * wolf.speed * 2.4;
      wolf.lungeVy = ly * wolf.speed * 2.4;
    }
  } else if (wolf.mood === 'LUNGING') {
    wolf.x += (wolf.lungeVx || 0) * dt;
    wolf.y += (wolf.lungeVy || 0) * dt;
    wolf.lungeTime = (wolf.lungeTime || 0) + dt;
    const d = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    if (d < 30) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = 2.5 + Math.random() * 2;
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      return 'bite';
    }
    if (wolf.lungeTime > 0.7) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = 2.5 + Math.random() * 2;
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    }
  }

  wolf.x = clamp(wolf.x, 30, worldW - 30);
  wolf.y = clamp(wolf.y, 30, worldH - 30);
  return null;
}

// One frame of rabbit behaviour: hop toward a target, then pick a new
// one nearby and wait a couple of seconds before hopping again.
export function updateRabbit(rabbit, dt, world) {
  if (!rabbit) return;
  if (!dt || dt <= 0) dt = 0.016;
  const w = (world && (world.width ?? world.w)) || WORLD_W;
  const h = (world && (world.height ?? world.h)) || WORLD_H;
  rabbit.hopTimer = Math.max(0, (rabbit.hopTimer || 0) - dt);
  const tx = rabbit.targetX ?? (rabbit.target && rabbit.target.x) ?? rabbit.x;
  const ty = rabbit.targetY ?? (rabbit.target && rabbit.target.y) ?? rabbit.y;
  const dx = tx - rabbit.x;
  const dy = ty - rabbit.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.5) {
    const step = Math.min(d, 70 * dt);
    rabbit.x += (dx / d) * step;
    rabbit.y += (dy / d) * step;
    if (dx > 0) rabbit.direction = 1;
    else if (dx < 0) rabbit.direction = -1;
  } else if (rabbit.hopTimer <= 0) {
    const nx = clamp(rabbit.x + (Math.random() * 600 - 300), 200, w - 100);
    const ny = clamp(rabbit.y + (Math.random() * 600 - 300), 100, h - 100);
    rabbit.targetX = nx;
    rabbit.targetY = ny;
    rabbit.target = { x: nx, y: ny };
    rabbit.hopTimer = 2 + Math.random() * 3;
  }
}
