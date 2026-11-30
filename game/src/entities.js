// Emberfall Vale — entities: Arka the forager, the 3 named wolves, Old Fen the trader, Pip the rabbit.
// Wolf mood AI: PROWLING -> CIRCLING -> LUNGING, FLEEING when hurt, HOWLING to call the pack.

import { PLAYER, WOLVES, WORLD_W, WORLD_H } from './config.js';
import { clamp, dist } from './world.js';

export function createPlayer(world) {
  return {
    name: 'Arka',
    x: world.camp.x + 60,
    y: world.camp.y + 90,
    vx: 0, vy: 0,
    facing: 1,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inv: { wood: 0, stone: 0, berries: 0, mushroom: 0, fiber: 0, flint: 0, fish: 0, herbs: 0, resin: 0, bone: 0 },
    selected: 'wood',
    hasTorch: false,
    hasAxe: false,
    axeLevel: 0,
    swing: 0,
    swingTarget: null,
    hurtFlash: 0,
    pelts: 0,
    points: 0,
    alive: true,
  };
}

// One wolf: named, with a mood, a circling anchor and a lunge timer.
export function createWolf(def, x, y) {
  return {
    id: def.id,
    name: def.name,
    role: def.role,
    color: def.color,
    belly: def.belly,
    speed: def.speed,
    hp: def.hp,
    maxHp: def.hp,
    damage: def.damage,
    behavior: def.behavior,
    x, y,
    mood: 'PROWLING',
    moodTime: 0,
    angle: Math.random() * Math.PI * 2,
    circleDir: Math.random() < 0.5 ? 1 : -1,
    lungeVx: 0, lungeVy: 0,
    flash: 0,
    howlCooldown: 4 + Math.random() * 4,
    dead: false,
    drivenOff: false,
  };
}

export function spawnWolves(night, world, extra = false) {
  const wolves = [];
  const count = night >= 4 ? 3 : night >= 2 ? 2 : 1;
  const total = extra ? count + 1 : count;
  for (let i = 0; i < total; i++) {
    const def = WOLVES[i % WOLVES.length];
    const a = (i / Math.max(1, total)) * Math.PI * 2 + 0.6;
    wolves.push(createWolf(def, world.camp.x + Math.cos(a) * 520, world.camp.y + Math.sin(a) * 380));
  }
  return wolves;
}

export function createTrader(world) {
  return {
    name: 'Old Fen',
    x: world.camp.x - 260,
    y: world.camp.y + 180,
    arrived: false,
    bark: 'Fine pelts, friend. Fine pelts.',
    barkTime: 0,
  };
}

export function createRabbit(world) {
  return {
    name: 'Pip',
    x: world.camp.x + 200,
    y: world.camp.y - 140,
    hop: 0,
    dir: 1,
    tx: world.camp.x + 200,
    ty: world.camp.y - 140,
  };
}

// Wolf brain, called every frame at night. Fire light pushes them back;
// a fed campfire is the only safe ground, so the player must keep it fed.
export function updateWolf(wolf, dt, player, fire) {
  if (wolf.dead || wolf.drivenOff) return;
  wolf.moodTime += dt;
  wolf.flash = Math.max(0, wolf.flash - dt * 4);
  wolf.howlCooldown -= dt;
  const d = dist(wolf.x, wolf.y, player.x, player.y);
  const fireD = fire.lit ? dist(wolf.x, wolf.y, fire.x, fire.y) : 9999;
  const fireRadius = fire.lit ? fire.radius : 0;

  if (wolf.hp <= 0) { wolf.dead = true; return; }

  // Hurt wolves flee; a wolf that reaches the dark edge of the map is driven off
  // (counts as a win: +points, no pelt) while a slain wolf drops a pelt.
  if (wolf.mood === 'FLEEING') {
    const a = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    wolf.x += Math.cos(a) * wolf.speed * 1.15 * dt;
    wolf.y += Math.sin(a) * wolf.speed * 1.15 * dt;
    if (d > 700) wolf.drivenOff = true;
    return;
  }

  // Howling calls the pack: nearby wolves switch to CIRCLING.
  if (wolf.howlCooldown <= 0 && wolf.mood === 'PROWLING') {
    wolf.mood = 'HOWLING';
    wolf.moodTime = 0;
    wolf.howlCooldown = 14 + Math.random() * 8;
    return 'howl';
  }
  if (wolf.mood === 'HOWLING' && wolf.moodTime > 1.4) {
    wolf.mood = 'CIRCLING';
    wolf.moodTime = 0;
  }

  // Fire edge: brutes tank it, others keep their distance.
  const keepOut = wolf.behavior === 'tank' ? fireRadius * 0.55 : fireRadius * 0.95;

  if (wolf.mood === 'PROWLING') {
    const a = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    wolf.x += Math.cos(a) * wolf.speed * 0.55 * dt;
    wolf.y += Math.sin(a) * wolf.speed * 0.55 * dt;
    if (d < 300) { wolf.mood = 'CIRCLING'; wolf.moodTime = 0; }
  } else if (wolf.mood === 'CIRCLING') {
    // Orbit the player, closing slowly; darters weave in and out.
    wolf.angle += wolf.circleDir * dt * (wolf.behavior === 'dart' ? 1.5 : 0.9);
    const targetR = wolf.behavior === 'dart' ? 120 + Math.sin(wolf.moodTime * 2.2) * 55 : 165;
    const tx = player.x + Math.cos(wolf.angle) * targetR;
    const ty = player.y + Math.sin(wolf.angle) * targetR;
    const a = Math.atan2(ty - wolf.y, tx - wolf.x);
    wolf.x += Math.cos(a) * wolf.speed * dt;
    wolf.y += Math.sin(a) * wolf.speed * dt;
    if (fireD < keepOut) {
      const fa = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
      wolf.x += Math.cos(fa) * wolf.speed * dt;
      wolf.y += Math.sin(fa) * wolf.speed * dt;
    }
    if (wolf.moodTime > 2.5 + Math.random() * 2 && d < 240 && fireD > keepOut) {
      wolf.mood = 'LUNGING';
      wolf.moodTime = 0;
      const la = Math.atan2(player.y - wolf.y, player.x - wolf.x);
      wolf.lungeVx = Math.cos(la) * wolf.speed * 2.4;
      wolf.lungeVy = Math.sin(la) * wolf.speed * 2.4;
    }
  } else if (wolf.mood === 'LUNGING') {
    wolf.x += wolf.lungeVx * dt;
    wolf.y += wolf.lungeVy * dt;
    if (d < 30) {
      // Bite lands: the player is hurt, the wolf backs off to circle again.
      wolf.mood = 'CIRCLING';
      wolf.moodTime = 0;
      wolf.angle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      return 'bite';
    }
    if (wolf.moodTime > 0.7) { wolf.mood = 'CIRCLING'; wolf.moodTime = 0; }
  }
  wolf.x = clamp(wolf.x, 30, WORLD_W - 30);
  wolf.y = clamp(wolf.y, 30, WORLD_H - 30);
  return null;
}

// The rabbit hops to a new nearby spot every few seconds, never far from camp.
export function updateRabbit(rabbit, dt, world) {
  rabbit.hop -= dt;
  const d = dist(rabbit.x, rabbit.y, rabbit.tx, rabbit.ty);
  if (d > 8) {
    const a = Math.atan2(rabbit.ty - rabbit.y, rabbit.tx - rabbit.x);
    rabbit.x += Math.cos(a) * 70 * dt;
    rabbit.y += Math.sin(a) * 70 * dt;
    rabbit.dir = Math.cos(a) >= 0 ? 1 : -1;
  } else if (rabbit.hop <= 0) {
    rabbit.hop = 2 + Math.random() * 3;
    rabbit.tx = clamp(rabbit.x + (Math.random() - 0.5) * 300, 200, WORLD_W - 100);
    rabbit.ty = clamp(rabbit.y + (Math.random() - 0.5) * 300, 100, WORLD_H - 100);
  }
}
