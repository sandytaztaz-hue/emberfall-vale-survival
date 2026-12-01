// Emberfall Vale — Arka's Dusk Siege: game loop, rules and screens.
// Day: gather. Dusk: build. Night: defend. Dawn: score, trade, go again.
// Staged shots (?shot=siege|gather|night|dawn&seed=N) freeze the rules
// and pose the valley so screenshots are deterministic renders.

import { VIEW_W, VIEW_H, SEED_DEFAULT, NIGHTS_TOTAL, CRAFTABLES } from './config.js';
import { makeWorld, phaseFor } from './world.js';
import { makeHero, makeScout, makePup, makeWolfPack, makeDeer, makeFire, makeStructures, updateWolf, updateFire } from './entities.js';
import { craft, nightScore } from './crafting.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { saveGame } from './save.js';
import { drawScene } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || SEED_DEFAULT);
const shot = params.get('shot');

function newState() {
  return {
    world: makeWorld(seed),
    hero: makeHero(),
    scout: makeScout(),
    pup: makePup(),
    wolves: makeWolfPack(),
    deer: makeDeer(),
    fire: makeFire(),
    structures: makeStructures(),
    inv: { timber: 2, stone: 1, berries: 2, meat: 0, torch: 1, axe: 1, rope: 1, herbs: 1, pelt: 0 },
    night: 1,
    hour: 10.5,
    points: 0,
    scores: [],
    upgrades: [],
    event: null,
    screen: 'title',
    paused: false,
    craftOpen: false,
    selectedSlot: 0,
    toasts: [],
    CRAFTABLES,
  };
}

const state = newState();
const audio = makeAudio();
const input = makeInput(canvas);

let shotMode = false;
if (shot) {
  shotMode = true;
  stageShot(state, shot);
  state.shot = shot;
}

function toast(msg) {
  state.toasts.push({ msg, life: 1 });
  if (state.toasts.length > 3) state.toasts.shift();
  if (statusEl) statusEl.textContent = msg;
}

function nearestInteractable() {
  const h = state.hero;
  const cands = [];
  for (const p of state.world.pines.filter((p) => p.layer === 1)) cands.push({ kind: 'pine', x: p.x, y: p.y, d: Math.hypot(p.x - h.x, p.y - h.y), ref: p });
  for (const r of state.world.rocks) cands.push({ kind: 'rock', x: r.x, y: r.y, d: Math.hypot(r.x - h.x, r.y - h.y), ref: r });
  for (const b of state.world.bushes) cands.push({ kind: 'bush', x: b.x, y: b.y, d: Math.hypot(b.x - h.x, b.y - h.y), ref: b });
  for (const w of state.wolves) cands.push({ kind: 'wolf', x: w.x, y: w.y, d: Math.hypot(w.x - h.x, w.y - h.y), ref: w });
  cands.sort((a, b) => a.d - b.d);
  return cands[0] && cands[0].d < 110 ? cands[0] : null;
}

function doAction() {
  const target = nearestInteractable();
  const h = state.hero;
  h.swing = 1;
  if (!target) return;
  if (target.kind === 'pine') {
    state.inv.timber += 2;
    state.points += 6;
    audio.chop();
    toast('Chopped pine — +2 timber');
    state.nightGathered = (state.nightGathered || 0) + 1;
  } else if (target.kind === 'rock') {
    state.inv.stone += 2;
    state.points += 6;
    audio.chop();
    toast('Mined stone — +2 stone');
  } else if (target.kind === 'bush') {
    state.inv.berries += 3;
    state.points += 6;
    audio.gather();
    toast('Picked berries — +3 berries');
  } else if (target.kind === 'wolf') {
    target.ref.hp -= 1;
    target.ref.mood = 'RETREATING';
    audio.hurt();
    if (target.ref.hp <= 0) {
      state.inv.pelt += 1;
      state.points += 40;
      state.nightDriven = (state.nightDriven || 0) + 1;
      toast(`${target.ref.name} driven off — +1 pelt`);
      target.ref.hp = 3;
      target.ref.x = 1150; target.ref.y = 300;
    } else {
      toast(`${target.ref.name} recoils from the torch!`);
    }
  }
}

function gatherNear() {
  const h = state.hero;
  const bush = state.world.bushes.find((b) => Math.hypot(b.x - h.x, b.y - h.y) < 90);
  if (bush) { state.inv.berries += 2; audio.gather(); toast('Gathered berries — +2'); return; }
  const mush = state.world.mushrooms.find((m) => Math.hypot(m.x - h.x, m.y - h.y) < 90);
  if (mush) { state.inv.herbs += 2; audio.gather(); toast('Gathered herbs — +2'); return; }
  const flint = state.world.flints.find((f) => Math.hypot(f.x - h.x, f.y - h.y) < 90);
  if (flint) { state.inv.stone += 1; audio.gather(); toast('Gathered flint — +1 stone'); return; }
  toast('Nothing to gather here — move to a bush');
}

function feedFire() {
  if (state.inv.timber >= 1) {
    state.inv.timber -= 1;
    state.fire.fuel = Math.min(100, state.fire.fuel + 22);
    state.fire.strength = Math.min(1.2, state.fire.strength + 0.1);
    state.hero.warmth = Math.min(100, state.hero.warmth + 6);
    audio.craft();
    toast('Fed the campfire — warmth rises');
  } else {
    toast('No timber! Chop a pine first');
  }
}

function eatFood() {
  if (state.inv.meat > 0) {
    state.inv.meat -= 1;
    state.hero.hunger = Math.min(100, state.hero.hunger + 30);
    audio.eat();
    toast('Ate cooked meat — +30 hunger');
  } else if (state.inv.berries > 0) {
    state.inv.berries -= 1;
    state.hero.hunger = Math.min(100, state.hero.hunger + 12);
    audio.eat();
    toast('Ate berries — +12 hunger');
  } else {
    toast('Nothing to eat — gather berries or cook meat');
  }
}

function endNight() {
  const rec = nightScore({ night: state.night, gathered: state.nightGathered || 0, built: state.nightBuilt || 0, drivenOff: state.nightDriven || 0 });
  state.scores.push(rec);
  state.points += rec.total;
  state.nightGathered = 0; state.nightBuilt = 0; state.nightDriven = 0;
  if (state.night >= NIGHTS_TOTAL) {
    state.screen = 'dawn';
    state.toasts = [];
    audio.dawn();
    toast(`The vale is yours — ${NIGHTS_TOTAL} nights survived!`);
    return;
  }
  state.night += 1;
  state.hour = 6.2;
  state.screen = 'dawn';
  state.hero.health = Math.min(100, state.hero.health + 15);
  audio.dawn();
}

function nextNight() {
  state.screen = 'play';
  state.hour = 10.5;
  state.event = null;
  state.fire.fuel = 70;
  state.fire.strength = 1;
  state.wolves = makeWolfPack();
  // One of the five events rolls for the new night.
  const events = [
    { id: 'storm', name: 'Storm Front', blurb: 'Rain drowns the fire — feed it twice as fast' },
    { id: 'bloodmoon', name: 'Blood Moon', blurb: 'Wolves bolder tonight, pelts worth double' },
    { id: 'aurora', name: 'Aurora Night', blurb: 'Green sky, calm pack, gather in the light' },
    { id: 'howl', name: 'Wolf Howl', blurb: 'The pack calls — one more wolf joins the siege' },
    { id: 'emberrain', name: 'Ember Rain', blurb: 'Sparks drift from the ridge; the fire burns hotter' },
  ];
  state.event = events[Math.floor(Math.random() * events.length)];
  toast(`${state.event.name} — ${state.event.blurb}`);
}

function update(dt, t) {
  const h = state.hero;
  // Toasts fade.
  for (const toastItem of state.toasts) toastItem.life -= dt * 0.25;
  state.toasts = state.toasts.filter((x) => x.life > 0);
  if (h.swing > 0) h.swing = Math.max(0, h.swing - dt * 2.2);
  updateFire(state.fire, dt, t);
  audio.crackle(dt);

  if (state.screen === 'title') {
    if (input.wasPressed('Enter') || input.mouse.clicked) {
      audio.ensure();
      state.screen = 'play';
      toast('Night 1 — gather before dusk!');
    }
    return;
  }
  if (state.screen === 'dawn') {
    if (input.wasPressed('Enter')) nextNight();
    if (input.wasPressed('s')) { saveGame(1, state); toast('Saved to slot 1'); }
    return;
  }
  if (input.wasPressed('p')) { state.paused = !state.paused; return; }
  if (state.paused) return;
  if (input.wasPressed('m')) { toast(audio.toggleMute() ? 'Muted' : 'Sound on'); }
  if (input.wasPressed('b')) { state.craftOpen = !state.craftOpen; return; }
  if (state.craftOpen) {
    if (input.mouse.clicked) {
      const mx = input.mouse.clickX, my = input.mouse.clickY;
      CRAFTABLES.forEach((c, i) => {
        const x = 260 + (i % 2) * 390, y = 116 + Math.floor(i / 2) * 66;
        if (mx >= x && mx <= x + 370 && my >= y && my <= y + 56) {
          const made = craft(state.inv, c.id);
          if (made) {
            audio.craft();
            if (c.id === 'palisade') { state.structures.palisade.built = Math.min(5, state.structures.palisade.built + 1); state.nightBuilt = (state.nightBuilt || 0) + 1; }
            toast(`Crafted ${made.name}`);
          } else toast(`Need more for ${c.name}`);
        }
      });
    }
    return;
  }
  if (input.wasPressed('q')) eatFood();
  if (input.wasPressed('f')) feedFire();
  if (input.wasPressed('e')) gatherNear();
  if (input.wasPressed('s')) { saveGame(1, state); toast('Saved to slot 1'); }
  for (let n = 1; n <= 8; n++) if (input.wasPressed(String(n))) state.selectedSlot = n - 1;

  // Movement, clamped to the playable valley.
  const ax = input.axis();
  const len = Math.hypot(ax.x, ax.y) || 1;
  h.x = Math.max(40, Math.min(VIEW_W - 40, h.x + (ax.x / len) * h.speed * dt * (ax.x || ax.y ? 1 : 0)));
  h.y = Math.max(310, Math.min(VIEW_H - 30, h.y + (ax.y / len) * h.speed * dt * (ax.x || ax.y ? 1 : 0)));
  if (ax.x) h.dir = ax.x > 0 ? 1 : -1;
  if (input.mouse.clicked) { audio.ensure(); doAction(); }

  // The scout gathers on her own beat.
  state.scout.bowDrawn = 0.5 + Math.sin(t * 1.4) * 0.2;
  if (Math.random() < dt * 0.08) {
    state.inv.timber += 1;
    toast('Kestrel brought timber — +1');
  }

  // Wolves pace the fire; hunger and warmth drain; the clock turns.
  for (const w of state.wolves) updateWolf(w, state.fire, dt, t);
  const ph = phaseFor(state.hour);
  state.hour += dt * 0.12;
  if (ph.sky === 'night') {
    h.hunger = Math.max(0, h.hunger - dt * 0.9);
    h.warmth = Math.max(0, h.warmth - dt * (state.fire.fuel > 20 ? 0.4 : 1.4));
    state.fire.fuel = Math.max(0, state.fire.fuel - dt * 1.1);
    if (state.fire.fuel <= 0) state.fire.strength = Math.max(0.3, state.fire.strength - dt * 0.2);
    // A wolf that reaches the fire bites.
    for (const w of state.wolves) {
      if (w.dist < 90 && w.mood === 'LUNGING') {
        h.health = Math.max(0, h.health - 8);
        h.hurt = 1;
        w.mood = 'RETREATING';
        audio.hurt();
        toast(`${w.name} bit Arka! — drive the pack back`);
      }
    }
    if (h.health <= 0) {
      state.screen = 'title';
      toast('Arka fell — the vale keeps its wolves. Press Enter to try again.');
      Object.assign(state, newState());
      state.screen = 'title';
    }
  } else {
    h.hunger = Math.max(0, h.hunger - dt * 0.35);
  }
  if (h.hurt > 0) h.hurt = Math.max(0, h.hurt - dt);
  // Dawn breaks: the night ends (hour runs past midnight to 29 = 05:00).
  if (state.hour >= 29) { state.hour = 6.2; endNight(); }
  // The pup stays at Arka's heel.
  state.pup.x += ((h.x + 40 * h.dir) - state.pup.x) * dt * 2;
  state.pup.y += ((h.y + 34) - state.pup.y) * dt * 2;
  state.pup.wag = t;
}

let last = performance.now();
let elapsed = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  if (!shotMode) update(dt, elapsed);
  else {
    // Shot mode: the scene lives (fire, wolves, smoke) but no rules run.
    // Wolves only pace in the siege/night shots; in gather/dawn they hold
    // their staged treeline positions so their labels stay readable.
    updateFire(state.fire, dt, elapsed);
    if (state.shot === 'siege' || state.shot === 'night') {
      for (const w of state.wolves) updateWolf(w, state.fire, dt, elapsed);
    }
    state.hero.swing = Math.max(0, state.hero.swing - dt * 0.2);
  }
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawScene(ctx, state, elapsed);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
