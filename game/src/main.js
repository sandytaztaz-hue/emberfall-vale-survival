// Emberfall Vale — game loop and states: title / play / pause / build / shop / results / gameover.
// Wires input, entities, crafting, audio, save slots and the ?shot= staging together.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LENGTH_S, TOTAL_NIGHTS, PLAYER, SCORE, RECIPES, UPGRADES, NIGHT_EVENTS, OBJECTIVES } from './config.js';
import { createWorld, clockPhase, isNight, clamp, dist, nearestNode } from './world.js';
import { createPlayer, spawnWolves, createTrader, createRabbit, updateWolf, updateRabbit } from './entities.js';
import { craft, eatFood, feedFire, buyUpgrade, checkObjectives, objectivesDone } from './crafting.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { loadSaves, saveSlot, snapshotState, restoreSnapshot, recordNightScore } from './save.js';
import { applyShot } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
}
resize();

const input = createInput(canvas);

function freshState(seed) {
  const world = createWorld(seed);
  const state = {
    seed,
    world,
    player: createPlayer(world),
    wolves: [],
    trader: createTrader(world),
    rabbit: createRabbit(world),
    fire: { lit: false, fuel: 0, x: world.camp.x, y: world.camp.y, radius: 220, burnRate: 1 },
    structures: [],
    mode: 'title',
    prevMode: 'play',
    night: 1,
    dayTime: 0.08 * DAY_LENGTH_S,
    event: null,
    eventApplied: false,
    toasts: [],
    particles: [],
    camera: { x: 0, y: 0 },
    aimAngle: 0,
    saves: loadSaves(),
    shopItems: [...UPGRADES],
    upgradesOwned: new Set(),
    objectives: OBJECTIVES.map((o) => ({ ...o, progress: 0 })),
    meals: 0,
    crafted: {},
    gatheredTotal: {},
    scoreHistory: [],
    nightsSurvived: 0,
    wolvesDriven: 0,
    wolvesSlain: 0,
    lastNightPoints: 0,
    nightPointsStart: 0,
    wolvesSpawned: false,
    gameOverReason: '',
    time: 0,
    chopCooldown: 0,
    gatherCooldown: 0,
    selectedSlot: 0,
  };
  return state;
}

let state = freshState(20261130);
let shotApplied = null;

function toast(state, msg, color) {
  state.toasts.push({ msg, life: 3.2, color: color || '#ffe08a' });
  if (state.toasts.length > 3) state.toasts.shift();
  if (statusEl) statusEl.textContent = msg;
}

function setMode(state, mode) {
  if (mode === 'pause' || mode === 'build') state.prevMode = state.mode === 'pause' || state.mode === 'build' ? state.prevMode : state.mode;
  state.mode = mode;
}

// ---- night lifecycle ----

function startNight(state) {
  const evId = NIGHT_EVENTS[state.night] || null;
  state.event = evId;
  state.eventApplied = false;
  state.wolves = spawnWolves(state.night, state.world, evId === 'bloodmoon');
  state.wolvesSpawned = true;
  state.nightPointsStart = state.player.points;
  audio.setMusicMode('night');
  audio.playHowl();
  if (evId === 'storm') {
    toast(state, 'STORM FRONT — rain douses the fire, warmth drains fast', '#5dade2');
  } else if (evId === 'bloodmoon') {
    toast(state, 'BLOOD MOON — the wolves are bolder tonight', '#c0392b');
  } else if (evId === 'trader') {
    state.trader.arrived = true;
    state.trader.bark = 'Fine pelts, friend. The night comes fast.';
    state.trader.barkTime = 6;
    toast(state, 'Old Fen the trader has arrived at camp', '#f39c12');
  } else if (evId === 'aurora') {
    toast(state, 'AURORA NIGHT — calm sky, double score tonight', '#58d68d');
  } else {
    toast(state, `Night ${state.night} falls — keep the fire fed`, '#ff9a8a');
  }
}

function endNight(state) {
  // Dawn: score the night, record the graph, open results, then the shop.
  const gained = state.player.points - state.nightPointsStart;
  const bonus = state.event === 'aurora' ? gained : 0;
  state.player.points += bonus + SCORE.dawnBonus;
  state.lastNightPoints = gained + bonus + SCORE.dawnBonus;
  state.player.points += SCORE.perNightSurvived;
  state.lastNightPoints += SCORE.perNightSurvived;
  state.nightsSurvived++;
  recordNightScore(state, state.lastNightPoints);
  state.wolves = [];
  state.event = null;
  state.fire.fuel = Math.max(state.fire.fuel, 20);
  state.dayTime = 0.01 * DAY_LENGTH_S;
  audio.setMusicMode('day');
  audio.playDawn();
  // Fish traps pay out at dawn.
  const traps = state.structures.filter((s) => s.id === 'fishtrap').length;
  if (traps > 0) {
    state.player.inv.fish += traps;
    toast(state, `Fish trap caught ${traps} fish`, '#5dade2');
  }
  checkObjectives(state, 'survive', null);
  state.mode = 'results';
  if (state.night >= TOTAL_NIGHTS) {
    // Survived all 5 nights: the results screen says so.
    state.mode = 'results';
  }
}

function gameOver(state, reason) {
  state.mode = 'gameover';
  state.gameOverReason = reason;
  audio.playHurt();
}

// ---- actions ----

function doChop(state) {
  const p = state.player;
  if (state.chopCooldown > 0) return;
  state.chopCooldown = 0.35;
  p.swing = 0.35;
  audio.playChop();
  // Wolves first: a swing at a wolf in range hurts it.
  let hitWolf = null;
  let bestD = 70;
  for (const w of state.wolves) {
    if (w.dead || w.drivenOff) continue;
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < bestD) { bestD = d; hitWolf = w; }
  }
  if (hitWolf) {
    const dmg = p.hasAxe ? PLAYER.axeDamage + (p.axeLevel >= 2 ? 18 : 0) : 12;
    hitWolf.hp -= dmg;
    hitWolf.flash = 0.3;
    audio.playWolfBite();
    spawnParticles(state, hitWolf.x, hitWolf.y, 'chop', 6);
    if (hitWolf.hp <= 0) {
      hitWolf.dead = true;
      p.pelts++;
      p.points += SCORE.perWolfSlain;
      state.wolvesSlain++;
      toast(state, `${hitWolf.name} slain! +1 pelt, +${SCORE.perWolfSlain} pts`, '#58d68d');
    } else if (hitWolf.hp < hitWolf.maxHp * 0.4) {
      hitWolf.mood = 'FLEEING';
      hitWolf.moodTime = 0;
      toast(state, `${hitWolf.name} is fleeing!`, '#58d68d');
    }
    return;
  }
  // Then nodes: pines take 3 hits (2 with stone axe, 1 with sharpened axe).
  const node = nearestNode(state.world, p.x + Math.cos(state.aimAngle) * 40, p.y + Math.sin(state.aimAngle) * 40, 80);
  if (!node) return;
  if (node.kind === 'pine') {
    node.node.hits++;
    const need = p.axeLevel >= 2 ? 1 : p.hasAxe ? 2 : 3;
    spawnParticles(state, node.node.x, node.node.y, 'chop', 6);
    if (node.node.hits >= need) {
      node.node.hits = 99;
      p.inv.wood += 3;
      p.points += SCORE.perGather * 3;
      state.gatheredTotal.wood = (state.gatheredTotal.wood || 0) + 3;
      checkObjectives(state, 'gather', 'wood');
      toast(state, 'Chopped pine: +3 wood', '#ffe08a');
      audio.playPickup();
    }
  } else if (node.kind === 'rock') {
    node.node.hits++;
    if (node.node.hits >= 3) {
      node.node.hits = 99;
      p.inv.stone += 3;
      p.points += SCORE.perGather * 3;
      state.gatheredTotal.stone = (state.gatheredTotal.stone || 0) + 3;
      toast(state, 'Mined stone: +3 stone', '#ffe08a');
      audio.playPickup();
    }
  }
}

function doGather(state) {
  const p = state.player;
  if (state.gatherCooldown > 0) return;
  const node = nearestNode(state.world, p.x, p.y, 70);
  if (!node) {
    // Near the river: fish with bare hands, slowly.
    if (p.x < 320) {
      state.gatherCooldown = 1.2;
      p.inv.fish++;
      p.points += SCORE.perGather;
      toast(state, 'Caught a fish by hand: +1 fish', '#5dade2');
      audio.playPickup();
      return;
    }
    // Near the fire: feed it instead.
    if (state.fire.lit && dist(p.x, p.y, state.fire.x, state.fire.y) < 80) {
      toast(state, feedFire(state), '#f39c12');
      return;
    }
    toast(state, 'Nothing to gather here — find a bush, pine or stone', '#cfe8cf');
    return;
  }
  state.gatherCooldown = 0.5;
  if (node.kind === 'bush' && node.node.berries > 0) {
    const take = Math.min(2, node.node.berries);
    node.node.berries -= take;
    p.inv.berries += take;
    p.inv.fiber += 1;
    state.gatheredTotal.berries = (state.gatheredTotal.berries || 0) + take;
    p.points += SCORE.perGather * take;
    toast(state, `Picked berries: +${take} berries, +1 fiber`, '#58d68d');
    audio.playPickup();
  } else if (node.kind === 'mushroom' && node.node.count > 0) {
    node.node.count--;
    p.inv.mushroom++;
    p.points += SCORE.perGather;
    toast(state, 'Picked a mushroom: +1 mushroom', '#e67e22');
    audio.playPickup();
  } else if (node.kind === 'herb' && node.node.count > 0) {
    node.node.count--;
    p.inv.herbs++;
    p.points += SCORE.perGather;
    toast(state, 'Gathered herbs: +1 herbs', '#58d68d');
    audio.playPickup();
  } else if (node.kind === 'flint' && node.node.count > 0) {
    node.node.count--;
    p.inv.flint++;
    p.inv.resin += 1;
    p.points += SCORE.perGather;
    toast(state, 'Found flint: +1 flint, +1 resin', '#aeb6bf');
    audio.playPickup();
  } else {
    toast(state, 'That one is spent — chop it or find another', '#cfe8cf');
  }
}

function spawnParticles(state, x, y, kind, n) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      kind,
      x: x + (Math.random() - 0.5) * 30,
      y: y + (Math.random() - 0.5) * 20,
      seed: Math.random() * 6,
      life: 0.8,
    });
  }
  if (state.particles.length > 200) state.particles.splice(0, state.particles.length - 200);
}

// ---- per-frame update ----

function updatePlay(state, dt) {
  const p = state.player;
  const { phase } = clockPhase(state.dayTime);
  state.dayTime += dt;
  state.time += dt;

  // Day rolls over: the clock wraps and the phase watcher below ends the night at dawn.
  if (state.dayTime >= DAY_LENGTH_S) {
    state.dayTime -= DAY_LENGTH_S;
  }
  const newPhase = clockPhase(state.dayTime).phase;
  if (newPhase === 'night' && !state.wolvesSpawned) startNight(state);
  if (newPhase === 'dawn' && state.wolvesSpawned) {
    state.wolvesSpawned = false;
    endNight(state);
    return;
  }
  if (newPhase === 'day') audio.setMusicMode('day');
  if (newPhase === 'dusk') audio.setMusicMode('dusk');

  // Movement.
  const mv = input.moveVector();
  const speed = PLAYER.speed * (p.swiftBoots ? 1.25 : 1);
  p.x = clamp(p.x + mv.x * speed * dt, 30, WORLD_W - 30);
  p.y = clamp(p.y + mv.y * speed * dt, 30, WORLD_H - 30);
  if (mv.x !== 0 || mv.y !== 0) p.facing = mv.x < 0 ? -1 : 1;

  // Aim follows the mouse (world space).
  const wx = input.mouseX + state.camera.x;
  const wy = input.mouseY + state.camera.y;
  state.aimAngle = Math.atan2(wy - p.y, wx - p.x);

  // Camera follows Arka, clamped to the world.
  state.camera.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);

  // Survival drains: hunger always, warmth at night (faster in a storm, slower in a cloak).
  const night = isNight(newPhase);
  p.hunger -= (night ? PLAYER.hungerDrainNight : PLAYER.hungerDrainPerSec) * dt;
  if (night) {
    let drain = PLAYER.warmthDrainNight;
    if (state.event === 'storm') drain = PLAYER.warmthDrainStorm;
    if (p.warmCloak) drain *= 0.5;
    if (state.fire.lit && dist(p.x, p.y, state.fire.x, state.fire.y) < state.fire.radius * 0.8) {
      p.warmth = Math.min(100, p.warmth + 6 * dt);
    } else {
      p.warmth -= drain * dt;
    }
  } else {
    p.warmth = Math.min(100, p.warmth + 2 * dt);
  }
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= 2 * dt;
    if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) toast(state, 'Starving! Eat something (Q)', '#e74c3c');
  }
  if (p.warmth <= 0) {
    p.warmth = 0;
    p.health -= 3 * dt;
  }
  if (p.hunger > 40 && p.warmth > 40 && p.health < 100) p.health += PLAYER.healthRegenPerSec * dt;
  if (p.health <= 0) {
    p.health = 0;
    gameOver(state, p.hunger <= 0 ? 'hunger' : 'cold');
    return;
  }

  // Fire burns down; an unfed fire dies and the night gets darker.
  if (state.fire.lit) {
    state.fire.fuel -= (state.fire.burnRate || 1) * dt * 1.1;
    if (state.event === 'storm') state.fire.fuel -= dt * 2;
    if (state.fire.fuel <= 0) {
      state.fire.fuel = 0;
      state.fire.lit = false;
      toast(state, 'The fire went out! Build a new one (F)', '#e74c3c');
      audio.stopCrackle();
    } else {
      audio.startCrackle();
    }
  }

  // Wolves hunt at night; by day they are gone.
  if (night) {
    for (const w of state.wolves) {
      const ev = updateWolf(w, dt, p, state.fire);
      if (ev === 'bite') {
        p.health -= w.damage;
        p.hurtFlash = 0.4;
        audio.playWolfBite();
        toast(state, `${w.name} bit Arka! -${w.damage} HP`, '#ff5a4a');
      } else if (ev === 'howl') {
        audio.playHowl();
        toast(state, `${w.name} HOWLS — the pack circles closer`, '#f39c12');
        for (const other of state.wolves) {
          if (other !== w && other.mood === 'PROWLING') { other.mood = 'CIRCLING'; other.moodTime = 0; }
        }
      }
      // Spike walls hurt wolves that touch them.
      for (const s of state.structures) {
        if (s.id === 'spikewall' && dist(w.x, w.y, s.x, s.y) < 50) {
          w.hp -= 20 * dt;
          w.flash = 0.2;
          if (w.hp <= 0 && !w.dead) {
            w.dead = true;
            p.pelts++;
            p.points += SCORE.perWolfSlain;
            state.wolvesSlain++;
            toast(state, `${w.name} fell on the spikes! +1 pelt`, '#58d68d');
          }
        }
      }
      if (w.drivenOff && !w.counted) {
        w.counted = true;
        p.points += SCORE.perWolfDrivenOff;
        state.wolvesDriven++;
        toast(state, `${w.name} driven off! +${SCORE.perWolfDrivenOff} pts`, '#58d68d');
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead || w.hp > -999);
  }

  updateRabbit(state.rabbit, dt, state.world);
  if (state.trader.barkTime > 0) state.trader.barkTime -= dt;

  // Ambient particles by phase and event.
  if (state.event === 'storm' && Math.random() < 0.5) {
    state.particles.push({ kind: 'rain', x: state.camera.x + Math.random() * VIEW_W, y: state.camera.y - 10, seed: Math.random() * 6, life: 1 });
  }
  if (state.event === 'aurora' && Math.random() < 0.3) {
    state.particles.push({ kind: 'firefly', x: state.camera.x + Math.random() * VIEW_W, y: state.camera.y + Math.random() * VIEW_H, seed: Math.random() * 6, life: 1 });
  }
  if (phase === 'day' && Math.random() < 0.1) {
    state.particles.push({ kind: 'leaf', x: state.camera.x + Math.random() * VIEW_W, y: state.camera.y + Math.random() * VIEW_H, seed: Math.random() * 6, life: 1 });
  }
  for (const pt of state.particles) {
    if (pt.kind === 'rain') pt.y += 500 * dt;
    if (pt.kind === 'leaf') { pt.x += 20 * dt; pt.y += 30 * dt; }
    if (pt.kind === 'chop' || pt.kind === 'ember') pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0 && pt.y < state.camera.y + VIEW_H + 20);

  // Cooldowns and toasts.
  state.chopCooldown = Math.max(0, state.chopCooldown - dt);
  state.gatherCooldown = Math.max(0, state.gatherCooldown - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  for (const t of state.toasts) t.life -= dt;
  state.toasts = state.toasts.filter((t) => t.life > 0);

  // Input: click = chop/fight, E = gather, Q = eat, F = campfire, B = build.
  if (input.clicked || input.mouseDown) doChop(state);
  if (input.wasPressed('e')) doGather(state);
  if (input.wasPressed('q')) toast(state, eatFood(state), '#58d68d');
  if (input.wasPressed('f')) {
    if (!state.fire.lit) {
      const msg = craft(state, 'campfire');
      toast(state, msg || 'Need 5 wood + 3 stone for a campfire', msg ? '#58d68d' : '#e74c3c');
      if (msg) audio.playBuild();
    } else {
      toast(state, feedFire(state), '#f39c12');
    }
  }
  if (input.wasPressed('b')) setMode(state, 'build');
  if (input.wasPressed('p') || input.wasPressed('escape')) setMode(state, 'pause');
  if (input.wasPressed('m')) { audio.setMuted(!audio.isMuted()); toast(state, audio.isMuted() ? 'Muted' : 'Sound on', '#cfe8cf'); }
  for (let i = 1; i <= 8; i++) {
    if (input.wasPressed(String(i))) {
      const slots = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs'];
      p.selected = slots[i - 1];
      state.selectedSlot = i - 1;
    }
  }
}

// ---- mode key handling ----

function handleModeKeys() {
  const m = state.mode;
  if (m === 'title') {
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      audio.unlockAudio();
      audio.startMusic('day');
      state = freshState(20261130 + Math.floor(Math.random() * 1000));
      state.mode = 'play';
      toast(state, 'Day 1 — gather wood before dusk. Chop pines, pick berries.', '#ffe08a');
    }
    if (input.clicked) {
      // Save slots: click a slot box to continue, or an empty one to start.
      for (let i = 0; i < 3; i++) {
        const x = 300 + i * 230, y = 444;
        if (input.mouseX >= x && input.mouseX <= x + 210 && input.mouseY >= y && input.mouseY <= y + 64) {
          const snap = state.saves[i];
          audio.unlockAudio();
          audio.startMusic('day');
          state = freshState(20261130 + i);
          if (snap && restoreSnapshot(state, snap)) {
            state.mode = 'play';
            toast(state, `Loaded Slot ${i + 1} — Night ${state.night}`, '#58d68d');
          } else {
            state.mode = 'play';
            toast(state, 'Day 1 — gather wood before dusk.', '#ffe08a');
          }
        }
      }
    }
    return;
  }
  if (m === 'pause') {
    if (input.wasPressed('p') || input.wasPressed('escape')) setMode(state, 'play');
    if (input.wasPressed('s')) {
      saveSlot(0, snapshotState(state));
      state.saves = loadSaves();
      toast(state, 'Saved to Slot 1', '#58d68d');
    }
    if (input.wasPressed('m')) audio.setMuted(!audio.isMuted());
    return;
  }
  if (m === 'build') {
    if (input.wasPressed('b') || input.wasPressed('escape')) setMode(state, state.prevMode === 'build' ? 'play' : state.prevMode);
    for (let i = 1; i <= 12; i++) {
      if (input.wasPressed(String(i))) {
        const r = RECIPES[i - 1];
        if (r) {
          const msg = craft(state, r.id);
          toast(state, msg || `Need ${Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(', ')} for ${r.name}`, msg ? '#58d68d' : '#e74c3c');
          if (msg) audio.playBuild();
        }
      }
    }
    if (input.clicked) {
      RECIPES.forEach((r, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = 210 + col * 300, y = 150 + row * 108;
        if (input.mouseX >= x && input.mouseX <= x + 280 && input.mouseY >= y && input.mouseY <= y + 92) {
          const msg = craft(state, r.id);
          toast(state, msg || `Need ${Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(', ')} for ${r.name}`, msg ? '#58d68d' : '#e74c3c');
          if (msg) audio.playBuild();
        }
      });
    }
    return;
  }
  if (m === 'shop') {
    if (input.wasPressed('enter')) {
      state.night++;
      state.dayTime = 0.08 * DAY_LENGTH_S;
      state.wolvesSpawned = false;
      state.mode = 'play';
      toast(state, `Night ${state.night} approaches — gather before dusk`, '#ffe08a');
    }
    if (input.wasPressed('escape')) {
      state.night++;
      state.dayTime = 0.08 * DAY_LENGTH_S;
      state.wolvesSpawned = false;
      state.mode = 'play';
    }
    for (let i = 1; i <= 6; i++) {
      if (input.wasPressed(String(i))) {
        const up = state.shopItems[i - 1];
        if (up) {
          const msg = buyUpgrade(state, up.id);
          toast(state, msg || `Need ${up.cost} pts or pelts for ${up.name}`, msg ? '#58d68d' : '#e74c3c');
          if (msg) audio.playCoin();
        }
      }
    }
    if (input.clicked) {
      state.shopItems.forEach((up, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = 210 + col * 300, y = 176 + row * 150;
        if (input.mouseX >= x && input.mouseX <= x + 280 && input.mouseY >= y && input.mouseY <= y + 130) {
          const msg = buyUpgrade(state, up.id);
          toast(state, msg || `Need ${up.cost} pts or pelts for ${up.name}`, msg ? '#58d68d' : '#e74c3c');
          if (msg) audio.playCoin();
        }
      });
    }
    return;
  }
  if (m === 'results') {
    if (input.wasPressed('enter')) {
      if (state.night > TOTAL_NIGHTS) {
        state = freshState(20261130 + Math.floor(Math.random() * 1000));
        state.mode = 'title';
        state.saves = loadSaves();
      } else {
        state.mode = 'shop';
      }
    }
    if (input.wasPressed('s')) {
      saveSlot(0, snapshotState(state));
      state.saves = loadSaves();
      toast(state, 'Saved to Slot 1', '#58d68d');
    }
    if (input.wasPressed('escape')) {
      state.mode = 'title';
      state.saves = loadSaves();
    }
    return;
  }
  if (m === 'gameover') {
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      state = freshState(20261130 + Math.floor(Math.random() * 1000));
      state.mode = 'play';
      toast(state, 'Day 1 — gather wood before dusk.', '#ffe08a');
    }
    if (input.wasPressed('escape')) {
      state.mode = 'title';
      state.saves = loadSaves();
    }
  }
}

// ---- main loop ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const modeBefore = state.mode;
  handleModeKeys();
  // A key that changes mode must not be read again by the new mode in the
  // same frame (B closing the build menu would otherwise reopen it at once).
  if (state.mode !== modeBefore) {
    input.endFrame();
    render(ctx, state, state.time);
    requestAnimationFrame(frame);
    return;
  }
  if (state.mode === 'play') updatePlay(state, dt);
  // In build/pause/shop/results the world holds still behind the panel.
  render(ctx, state, state.time);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ?shot= staging: fixed seed + fixed scene, rendered once and held still.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  state = freshState(20261130);
  shotApplied = applyShot(state, shot);
  state.camera.x = clamp(state.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(state.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  // Render a few frames so particles and the fire settle, then freeze the clock.
  let frames = 0;
  const shotLoop = () => {
    state.time += 0.05;
    render(ctx, state, state.time);
    frames++;
    if (frames < 12) requestAnimationFrame(shotLoop);
  };
  requestAnimationFrame(shotLoop);
  window.__emberfallShot = shotApplied;
} else {
  requestAnimationFrame(frame);
}

// Expose a tiny debug handle for the playtest harness (read-only state summary).
window.__emberfall = {
  getState: () => ({
    mode: state.mode,
    night: state.night,
    health: Math.round(state.player.health),
    hunger: Math.round(state.player.hunger),
    warmth: Math.round(state.player.warmth),
    points: state.player.points,
    wolves: state.wolves.length,
    inv: { ...state.player.inv },
    fireLit: state.fire.lit,
    structures: state.structures.map((s) => s.id),
    px: Math.round(state.player.x),
    py: Math.round(state.player.y),
    camX: Math.round(state.camera.x),
    camY: Math.round(state.camera.y),
    nearestPine: (() => {
      const p = state.player;
      let best = null, bestD = 1e9;
      for (const pine of state.world.pines) {
        if (pine.hits >= 3) continue;
        const d = Math.hypot(pine.x - p.x, pine.y - p.y);
        if (d < bestD) { bestD = d; best = pine; }
      }
      return best ? { x: Math.round(best.x), y: Math.round(best.y), hits: best.hits, d: Math.round(bestD) } : null;
    })(),
  }),
  startGame: () => {
    state = freshState(20261130);
    state.mode = 'play';
  },
  // Test hook: jump the clock to a phase (0..1 of the day) so the night loop
  // can be exercised without waiting out a whole day.
  skipTo: (frac) => {
    state.dayTime = frac * DAY_LENGTH_S;
    if (frac < 0.7) state.wolvesSpawned = false;
    return { phase: clockPhase(state.dayTime).phase, dayTime: state.dayTime };
  },
};
