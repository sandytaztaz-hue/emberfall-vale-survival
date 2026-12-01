// Emberfall Vale — entities: Arka, the three wolves, Old Fen, Pip, and Bruna.
// Pure factories and per-frame updates. No drawing lives here.

import { PLAYER, WOLVES, WORLD_W, WORLD_H } from './config.js';
import { clamp } from './world.js';

const TWO_PI = Math.PI * 2;

function randCircleTime() {
  return 2.5 + Math.random() * 2;
}

export function createPlayer(world) {
  const camp = world.camp;
  return {
    name: 'Arka',
    x: camp.x + 60,
    y: camp.y + 90,
    vx: 0,
    vy: 0,
    facing: 1,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inventory: {
      wood: 0,
      stone: 0,
      berries: 0,
      mushroom: 0,
      fiber: 0,
      flint: 0,
      fish: 0,
      herbs: 0,
      resin: 0,
      bone: 0,
    },
    selected: 'wood',
    selectedItem: 'wood',
    torch: false,
    axe: false,
    axeLevel: 0,
    swing: 0,
    swingTarget: null,
    hurtFlash: 0,
    pelts: 0,
    points: 0,
    alive: true,
  };
}

export function createWolf(def, pos) {
  return {
    id: def.id,
    name: def.name,
    role: def.role,
    coat: def.color,
    color: def.color,
    belly: def.belly,
    speed: def.speed,
    health: def.hp,
    maxHealth: def.hp,
    hp: def.hp,
    damage: def.damage,
    behavior: def.behavior,
    x: pos.x,
    y: pos.y,
    mood: 'PROWLING',
    moodTime: 0,
    circleAngle: Math.random() * TWO_PI,
    circleDir: Math.random() < 0.5 ? -1 : 1,
    lungeVx: 0,
    lungeVy: 0,
    flash: 0,
    howlCd: 4 + Math.random() * 4,
    dead: false,
    drivenOff: false,
    drawScale: 1,
  };
}

export function spawnWolves(night, world, extra) {
  let count = night >= 4 ? 3 : night >= 2 ? 2 : 1;
  if (extra) count += 1;
  const wolves = [];
  for (let i = 0; i < count; i++) {
    const def = WOLVES[i % WOLVES.length];
    const a = 0.6 + (i * TWO_PI) / count;
    wolves.push(createWolf(def, {
      x: world.camp.x + Math.cos(a) * 520,
      y: world.camp.y + Math.sin(a) * 380,
    }));
  }
  return wolves;
}

export function createTrader(world) {
  const camp = world.camp;
  return {
    name: 'Old Fen',
    x: camp.x - 260,
    y: camp.y + 180,
    arrived: false,
    bark: 'Fine pelts, friend. Fine pelts.',
    barkTime: 0,
  };
}

export function createRabbit(world) {
  const camp = world.camp;
  const x = camp.x + 200;
  const y = camp.y - 140;
  return {
    name: 'Pip',
    x,
    y,
    hopTimer: 0,
    dir: 1,
    targetX: x,
    targetY: y,
    tx: x,
    ty: y,
  };
}

// Bruna the grizzly — the largest beast in the vale. She only ever appears
// in the staged day shot, standing at the treeline, watching. She never
// moves in live play, so she needs no update function.
export function createBear(world, pos) {
  return {
    name: 'Bruna',
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    coat: '#4a2f1d',
    color: '#4a2f1d',
    belly: '#8a6a48',
    speed: 60,
    health: 300,
    maxHealth: 300,
    hp: 300,
    damage: 26,
    behavior: 'apex',
    mood: 'WATCHING',
    moodTime: 0,
    flash: 0,
    dead: false,
    drivenOff: false,
    drawScale: 3.75,
  };
}

export function updateWolf(wolf, dt, player, fire) {
  if (!wolf || wolf.dead || wolf.drivenOff) return null;
  if (dt <= 0) return null;

  wolf.moodTime -= dt;
  if (wolf.flash > 0) wolf.flash = Math.max(0, wolf.flash - dt);
  if (wolf.howlCd > 0) wolf.howlCd -= dt;

  const dxP = player.x - wolf.x;
  const dyP = player.y - wolf.y;
  const dP = Math.hypot(dxP, dyP);

  const lit = fire && fire.lit;
  const keepOut = lit ? (fire.radius || 0) : 0;
  const dF = lit ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;

  if (wolf.health <= 0) {
    wolf.dead = true;
    return null;
  }

  if (wolf.mood === 'FLEEING') {
    const d = dP || 1;
    const sp = wolf.speed * 1.15;
    wolf.x += (-dxP / d) * sp * dt;
    wolf.y += (-dyP / d) * sp * dt;
    if (Math.hypot(player.x - wolf.x, player.y - wolf.y) > 700) {
      wolf.drivenOff = true;
    }
  } else if (wolf.mood === 'HOWLING') {
    if (wolf.moodTime <= 0) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = randCircleTime();
    }
  } else if (wolf.mood === 'PROWLING') {
    if (wolf.howlCd <= 0) {
      wolf.mood = 'HOWLING';
      wolf.moodTime = 1.4;
      wolf.howlCd = 14 + Math.random() * 8;
      return 'howl';
    }
    const d = dP || 1;
    const sp = wolf.speed * 0.55;
    const step = Math.min(sp * dt, d);
    wolf.x += (dxP / d) * step;
    wolf.y += (dyP / d) * step;
    if (Math.hypot(player.x - wolf.x, player.y - wolf.y) < 300) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = randCircleTime();
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    }
  } else if (wolf.mood === 'CIRCLING') {
    wolf.circleAngle += wolf.circleDir * dt * (wolf.behavior === 'dart' ? 1.5 : 0.9);
    const radius = wolf.behavior === 'dart'
      ? 120 + Math.sin(wolf.circleAngle * 2) * 55
      : 165;
    const ox = player.x + Math.cos(wolf.circleAngle) * radius;
    const oy = player.y + Math.sin(wolf.circleAngle) * radius;
    const dxO = ox - wolf.x;
    const dyO = oy - wolf.y;
    const dO = Math.hypot(dxO, dyO);
    if (dO > 1) {
      const step = Math.min(wolf.speed * dt, dO);
      wolf.x += (dxO / dO) * step;
      wolf.y += (dyO / dO) * step;
    }
    // The fire keeps wolves out; the brute tolerates more of its heat.
    const tol = keepOut * (wolf.behavior === 'tank' ? 0.55 : 0.95);
    const dFAfter = lit ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;
    if (lit && dFAfter < tol && dFAfter > 0.01) {
      const push = tol - dFAfter;
      wolf.x += ((wolf.x - fire.x) / dFAfter) * push;
      wolf.y += ((wolf.y - fire.y) / dFAfter) * push;
    }
    const dPAfter = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const dFNow = lit ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;
    if (wolf.moodTime <= 0) {
      if (dPAfter <= 240 && dFNow >= keepOut) {
        wolf.mood = 'LUNGING';
        wolf.moodTime = 0.7;
        const d = dPAfter || 1;
        const lv = wolf.speed * 2.4;
        wolf.lungeVx = ((player.x - wolf.x) / d) * lv;
        wolf.lungeVy = ((player.y - wolf.y) / d) * lv;
      } else {
        wolf.moodTime = 0.5;
      }
    }
  } else if (wolf.mood === 'LUNGING') {
    wolf.x += wolf.lungeVx * dt;
    wolf.y += wolf.lungeVy * dt;
    const dAfter = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    if (dAfter <= 30) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = randCircleTime();
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      wolf.lungeVx = 0;
      wolf.lungeVy = 0;
      wolf.x = clamp(wolf.x, 30, WORLD_W - 30);
      wolf.y = clamp(wolf.y, 30, WORLD_H - 30);
      return 'bite';
    }
    if (wolf.moodTime <= 0) {
      wolf.mood = 'CIRCLING';
      wolf.moodTime = randCircleTime();
      wolf.circleAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      wolf.lungeVx = 0;
      wolf.lungeVy = 0;
    }
  }

  wolf.x = clamp(wolf.x, 30, WORLD_W - 30);
  wolf.y = clamp(wolf.y, 30, WORLD_H - 30);
  return null;
}

export function updateRabbit(rabbit, dt, world) {
  if (!rabbit || dt <= 0) return;
  rabbit.hopTimer -= dt;
  const dx = rabbit.targetX - rabbit.x;
  const dy = rabbit.targetY - rabbit.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const step = Math.min(70 * dt, d);
    rabbit.x += (dx / d) * step;
    rabbit.y += (dy / d) * step;
    rabbit.dir = dx >= 0 ? 1 : -1;
  } else if (rabbit.hopTimer <= 0) {
    rabbit.targetX = clamp(rabbit.x + (Math.random() * 600 - 300), 200, WORLD_W - 100);
    rabbit.targetY = clamp(rabbit.y + (Math.random() * 600 - 300), 100, WORLD_H - 100);
    rabbit.tx = rabbit.targetX;
    rabbit.ty = rabbit.targetY;
    rabbit.hopTimer = 2 + Math.random() * 3;
  }
}
