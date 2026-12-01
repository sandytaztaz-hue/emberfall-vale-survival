// Emberfall Vale — rendering.
// Everything is drawn on canvas: the pine valley, the camp, Arka the
// armored barbarian, the wolves, Bruna, Old Fen and Pip, the firelight,
// the HUD and every screen. World labels are collected while the world
// is painted and flushed once, so no tree or character can paint over
// an earlier label. Pines are the tallest things in the frame — hero
// and beasts stay clearly smaller than the trees.

import * as cfg from './config.js';
import * as wmod from './world.js';

// ---- config resolution (tolerant of the export names used) ----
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

const VIEW_W = C(['VIEW_W', 'VIEW_WIDTH', 'viewW'], 1280);
const VIEW_H = C(['VIEW_H', 'VIEW_HEIGHT', 'viewH'], 720);
const WORLD_W = C(['WORLD_W', 'WORLD_WIDTH', 'worldW'], 2400);
const WORLD_H = C(['WORLD_H', 'WORLD_HEIGHT', 'worldH'], 1600);
const DAY_LENGTH = C(['DAY_LENGTH', 'DAY_LEN', 'dayLength'], 150);
const TITLE = C(['TITLE', 'GAME_TITLE'], 'EMBERFALL VALE');
const SUBTITLE = C(['SUBTITLE', 'GAME_SUBTITLE'], '5 nights, 3 wolves, 12 craftables, 6 upgrades, 4 events');
const CONTROLS_TEXT = C(['CONTROLS_TEXT', 'CONTROLS'], 'WASD move · Click chop/fight · E gather · Q eat · F campfire · B build · 1-8 select · P pause · M mute');

const GATHER_IDS = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs', 'resin', 'bone'];
const SLOT_IDS = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs'];

const FALLBACK_GATHERABLES = {
  wood: { name: 'Wood', icon: 'W', color: '#8a5a2b' },
  stone: { name: 'Stone', icon: 'S', color: '#9aa0a6' },
  berries: { name: 'Berries', icon: 'B', color: '#e33b3b' },
  mushroom: { name: 'Mushroom', icon: 'M', color: '#f08030' },
  fiber: { name: 'Fiber', icon: 'F', color: '#7da05c' },
  flint: { name: 'Flint', icon: 'X', color: '#5a5f6b' },
  fish: { name: 'Fish', icon: '~', color: '#4aa3df' },
  herbs: { name: 'Herbs', icon: 'H', color: '#58b368' },
  resin: { name: 'Resin', icon: 'R', color: '#d8a83c' },
  bone: { name: 'Bone', icon: 'B', color: '#e8e4d8' },
};

function normalizeGatherables(raw) {
  const out = {};
  if (Array.isArray(raw)) {
    for (const g of raw) {
      if (g && (g.id || g.key)) {
        const id = g.id ?? g.key;
        out[id] = { name: g.name ?? g.label ?? id, icon: g.icon ?? g.glyph ?? id[0].toUpperCase(), color: g.color ?? g.colour ?? '#ffffff' };
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const id of GATHER_IDS) {
      const g = raw[id];
      if (g) out[id] = { name: g.name ?? g.label ?? id, icon: g.icon ?? g.glyph ?? id[0].toUpperCase(), color: g.color ?? g.colour ?? '#ffffff' };
    }
  }
  for (const id of GATHER_IDS) if (!out[id]) out[id] = FALLBACK_GATHERABLES[id];
  return out;
}

const GATHERABLES = normalizeGatherables(C(['GATHERABLES', 'GATHERABLE', 'ITEMS'], null));

const FALLBACK_RECIPES = [
  { id: 'torch', name: 'Torch', desc: 'Light for the long night.', icon: 'T', cost: { wood: 2, resin: 1 } },
  { id: 'campfire', name: 'Campfire', desc: 'Warmth and light. The heart of camp.', icon: 'F', cost: { wood: 5, stone: 3 } },
  { id: 'leanto', name: 'Lean-to', desc: 'Shelter keeps you warm.', icon: 'L', cost: { wood: 6, fiber: 4 } },
  { id: 'spikewall', name: 'Spike Wall', desc: 'Sharp stakes slow the wolves.', icon: 'S', cost: { wood: 8, flint: 1 } },
  { id: 'palisade', name: 'Palisade', desc: 'A ring of pointed logs.', icon: 'P', cost: { wood: 12, stone: 2 } },
  { id: 'stoneaxe', name: 'Stone Axe', desc: 'Chops faster, hits harder.', icon: 'A', cost: { wood: 2, stone: 3, flint: 1 } },
  { id: 'cookedmeal', name: 'Cooked Meal', desc: 'Restores health and hunger.', icon: 'C', cost: { fish: 1, berries: 2 } },
  { id: 'bandage', name: 'Bandage', desc: 'Stops the bleeding.', icon: 'B', cost: { fiber: 3, herbs: 1 } },
  { id: 'fishtrap', name: 'Fish Trap', desc: 'Catches fish while you sleep.', icon: 'T', cost: { wood: 4, fiber: 2 } },
  { id: 'snare', name: 'Snare', desc: 'Snares rabbits for pelts.', icon: 'N', cost: { fiber: 3, wood: 1 } },
  { id: 'watchtower', name: 'Watchtower', desc: 'See the wolves coming.', icon: 'W', cost: { wood: 10, stone: 4 } },
  { id: 'embercharm', name: 'Ember Charm', desc: 'The fire burns longer.', icon: 'E', cost: { resin: 2, bone: 1 } },
];

function normalizeRecipes(raw) {
  if (Array.isArray(raw) && raw.length) {
    return raw.map((r, i) => ({
      id: r.id ?? r.key ?? ('recipe' + i),
      name: r.name ?? r.title ?? r.id ?? ('Recipe ' + (i + 1)),
      desc: r.description ?? r.desc ?? r.text ?? '',
      icon: r.icon ?? r.glyph ?? '?',
      cost: r.cost ?? r.ingredients ?? {},
    }));
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, r]) => ({
      id,
      name: r.name ?? r.title ?? id,
      desc: r.description ?? r.desc ?? r.text ?? '',
      icon: r.icon ?? r.glyph ?? '?',
      cost: r.cost ?? r.ingredients ?? {},
    }));
  }
  return FALLBACK_RECIPES;
}

const RECIPES = normalizeRecipes(C(['RECIPES', 'RECIPE_LIST', 'CRAFTABLES'], null));

const FALLBACK_UPGRADES = [
  { id: 'sharpenedaxe', name: 'Sharpened Axe', cost: 120, description: 'Axe damage +50%.' },
  { id: 'longtorch', name: 'Long Torch', cost: 90, description: 'Torch light reaches further.' },
  { id: 'warmcloak', name: 'Warm Cloak', cost: 150, description: 'Warmth drains slower at night.' },
  { id: 'sturdypalisade', name: 'Sturdy Palisade', cost: 180, description: 'Palisade holds twice as long.' },
  { id: 'swiftboots', name: 'Swift Boots', cost: 110, description: 'Move 15% faster.' },
  { id: 'keeneyes', name: 'Keen Eyes', cost: 140, description: 'See wolves from further away.' },
];

function normalizeUpgrades(raw) {
  if (Array.isArray(raw) && raw.length) {
    return raw.map((u, i) => ({
      id: u.id ?? u.key ?? ('upgrade' + i),
      name: u.name ?? u.title ?? u.id ?? ('Upgrade ' + (i + 1)),
      desc: u.description ?? u.desc ?? u.text ?? '',
      cost: u.cost ?? u.price ?? 0,
    }));
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, u]) => ({
      id,
      name: u.name ?? u.title ?? id,
      desc: u.description ?? u.desc ?? u.text ?? '',
      cost: u.cost ?? u.price ?? 0,
    }));
  }
  return FALLBACK_UPGRADES.map((u) => ({ ...u, desc: u.description }));
}

const UPGRADES = normalizeUpgrades(C(['UPGRADES', 'SHOP_ITEMS', 'UPGRADE_LIST'], null));

const FALLBACK_EVENTS = {
  storm: { name: 'STORM FRONT', desc: 'Cold rain. Warmth drains fast.', color: '#6fb7ff' },
  bloodmoon: { name: 'BLOOD MOON', desc: 'The wolves hunt without fear.', color: '#ff5566' },
  trader: { name: 'OLD FEN ARRIVES', desc: 'The wandering trader has rare goods.', color: '#c58cff' },
  aurora: { name: 'AURORA NIGHT', desc: 'Lights dance. The vale is calm — almost.', color: '#7dffc8' },
};

function normalizeEvents(raw) {
  const out = {};
  if (Array.isArray(raw)) {
    for (const e of raw) {
      if (e && (e.id || e.key)) {
        const id = e.id ?? e.key;
        out[id] = { name: e.name ?? e.title ?? id, desc: e.description ?? e.desc ?? e.text ?? '', color: e.color ?? e.colour ?? '#ffffff' };
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [id, e] of Object.entries(raw)) {
      out[id] = { name: e.name ?? e.title ?? id, desc: e.description ?? e.desc ?? e.text ?? '', color: e.color ?? e.colour ?? '#ffffff' };
    }
  }
  for (const id of Object.keys(FALLBACK_EVENTS)) if (!out[id]) out[id] = FALLBACK_EVENTS[id];
  return out;
}

const EVENTS = normalizeEvents(C(['EVENTS', 'EVENT_DEFS'], null));

// ---- clock (use the world helper when present, else the design rules) ----
const worldGetClock = wmod.getClock ?? wmod.clock ?? wmod.getClockFor ?? wmod.dayPhase ?? null;

function getClock(dayTime, dayLength) {
  const dl = dayLength || DAY_LENGTH;
  if (worldGetClock) {
    try {
      const r = worldGetClock(dayTime, dl);
      if (r) {
        return {
          phase: r.phase ?? r.name ?? 'day',
          daylight: r.daylight ?? r.light ?? r.brightness ?? 0.5,
          angle: r.angle ?? r.dialAngle ?? ((dayTime / dl) * Math.PI * 2),
        };
      }
    } catch (e) { /* fall through to the local clock */ }
  }
  const t = (((dayTime / dl) % 1) + 1) % 1;
  let phase = 'day';
  let daylight = 1;
  if (t < 0.05) { phase = 'dawn'; daylight = 0.4; }
  else if (t < 0.55) { phase = 'day'; daylight = 1; }
  else if (t < 0.70) { phase = 'dusk'; daylight = 0.45; }
  else if (t < 0.95) { phase = 'night'; daylight = 0.05; }
  else { phase = 'dawn'; daylight = 0.4; }
  return { phase, daylight, angle: t * Math.PI * 2 };
}

// ---- small helpers ----
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function font(size, bold) {
  return (bold === false ? '' : 'bold ') + size + 'px "Trebuchet MS", Verdana, sans-serif';
}

function txt(ctx, str, x, y, size, color, align, bold) {
  ctx.font = font(size, bold);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(String(str), x, y);
}

function otext(ctx, str, x, y, size, color, align) {
  ctx.font = font(size, true);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#111111';
  ctx.strokeText(String(str), x, y);
  ctx.fillStyle = color;
  ctx.fillText(String(str), x, y);
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function circle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width || 2;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function wrapText(ctx, str, maxW) {
  const words = String(str || '').split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

// ---- world labels: collected during world drawing, flushed once ----
let LBL = null;

function hudZones() {
  return [
    { x: 12, y: 12, w: 300, h: 128 },
    { x: VIEW_W - 312, y: 12, w: 300, h: 220 },
    { x: (VIEW_W - 520) / 2, y: 12, w: 520, h: 40 },
    { x: (VIEW_W - 520) / 2, y: 56, w: 520, h: 28 },
    { x: (VIEW_W - 420) / 2, y: VIEW_H - 190, w: 420, h: 120 },
    { x: (VIEW_W - 620) / 2, y: VIEW_H - 118, w: 620, h: 96 },
    { x: 0, y: VIEW_H - 22, w: VIEW_W, h: 22 },
  ];
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function addLabel(text, wx, wy, size, color) {
  if (!LBL || !text) return;
  const ctx = LBL.ctx;
  ctx.font = font(size, true);
  const w = ctx.measureText(String(text)).width + 10;
  const h = size + 8;
  let sx = wx - LBL.camX;
  let sy = wy - LBL.camY;
  let rect = { x: sx - w / 2, y: sy, w, h };
  const zones = hudZones();
  for (let tries = 0; tries < 14; tries++) {
    rect.x = clamp(rect.x, 8, VIEW_W - rect.w - 8);
    rect.y = clamp(rect.y, 8, VIEW_H - rect.h - 8);
    let blocker = null;
    for (const z of zones) {
      if (overlaps(rect, z)) { blocker = z; break; }
    }
    if (!blocker) {
      for (const p of LBL.list) {
        if (overlaps(rect, p)) { blocker = p; break; }
      }
    }
    if (!blocker) {
      LBL.list.push({ text: String(text), x: rect.x, y: rect.y, w: rect.w, h: rect.h, size, color: color || '#ffffff' });
      return;
    }
    // Labels sit above what they name, so nudge up past a blocker first
    // and only drop below it when there is no room above.
    const above = blocker.y - rect.h - 4;
    if (above >= 8) {
      rect.y = above;
    } else {
      const below = blocker.y + blocker.h + 4;
      if (below + rect.h <= VIEW_H - 8) rect.y = below;
      else return; // no clear spot: skip the label rather than half-draw it
    }
  }
}

function flushLabels() {
  if (!LBL) return;
  const ctx = LBL.ctx;
  for (const l of LBL.list) {
    otext(ctx, l.text, l.x + l.w / 2, l.y + l.h / 2, l.size, l.color, 'center');
  }
}

function inView(sx, sy, m) {
  const mg = m === undefined ? 120 : m;
  return sx > -mg && sx < VIEW_W + mg && sy > -mg && sy < VIEW_H + mg;
}

// ---- phase palettes ----
const PHASE_COLORS = {
  night: { ground: ['#232f45', '#121a28'], grass: '#3f6b4a', pine: ['#1e4d2a', '#276138', '#2f7a44'], river: '#1e3a5c' },
  dusk: { ground: ['#7a5a38', '#4a3220'], grass: '#6b7a3d', pine: ['#2a5c33', '#357a40', '#3f9150'], river: '#2e5a86' },
  dawn: { ground: ['#9a8a4a', '#6b5c2e'], grass: '#7a8a45', pine: ['#2f6b3a', '#3a8547', '#46a354'], river: '#3a6ea5' },
  day: { ground: ['#8fbf6a', '#6da34c'], grass: '#5d8a3e', pine: ['#2f7a3d', '#3a8f47', '#46a354'], river: '#3a6ea5' },
};

// ---- ground ----
function drawGround(ctx, state, camX, camY, clock, time) {
  const pal = PHASE_COLORS[clock.phase] || PHASE_COLORS.day;
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, pal.ground[0]);
  g.addColorStop(1, pal.ground[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const world = state.world || {};

  const tufts = world.grassTufts || [];
  ctx.lineWidth = 2;
  for (const t of tufts) {
    const sx = t.x - camX;
    const sy = t.y - camY;
    if (!inView(sx, sy, 40)) continue;
    const s = t.size || 6;
    ctx.strokeStyle = pal.grass;
    ctx.beginPath();
    ctx.moveTo(sx - s, sy);
    ctx.lineTo(sx - s * 0.6, sy - s * 1.6);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - s * 2);
    ctx.moveTo(sx + s, sy);
    ctx.lineTo(sx + s * 0.6, sy - s * 1.6);
    ctx.stroke();
  }

  const flowers = world.flowers || [];
  for (const f of flowers) {
    const sx = f.x - camX;
    const sy = f.y - camY;
    if (!inView(sx, sy, 20)) continue;
    circle(ctx, sx, sy, 2.5, f.color || '#ff8ab0');
  }

  // The river along the west edge.
  const river = world.river || [];
  if (river.length) {
    ctx.beginPath();
    ctx.moveTo(river[0].x - camX, river[0].y - camY);
    for (const seg of river) ctx.lineTo(seg.x - camX, seg.y - camY);
    ctx.strokeStyle = pal.river;
    ctx.lineWidth = 46;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Six moving shimmer curves.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const seg = river[(i * 3) % river.length];
      const sx = seg.x - camX + Math.sin(time * 1.5 + i * 1.7) * 8;
      const sy = seg.y - camY + (i % 3) * 14 - 14;
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    // Fourteen bank stones down the east bank.
    for (let i = 0; i < 14; i++) {
      const seg = river[i % river.length];
      const sx = seg.x - camX + (seg.width || 46) / 2 + 10;
      const sy = seg.y - camY + ((i * 53) % 90) - 45;
      if (!inView(sx, sy, 20)) continue;
      ellipse(ctx, sx, sy, 6, 4, '#8a8f96');
    }
  }
}

// ---- pines: the tallest things in the frame ----
function drawPine(ctx, pine, camX, camY, clock, time) {
  const sx = pine.x - camX;
  const sy = pine.y - camY;
  if (!inView(sx, sy, 140)) return;
  const h = pine.height || 110;
  const pal = PHASE_COLORS[clock.phase] || PHASE_COLORS.day;
  const hits = pine.hits || 0;
  const lean = hits * 0.12 + Math.sin(time * 0.7 + (pine.sway || 0)) * 0.02;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(lean);
  // Trunk (birch kind: white with dark bands).
  if (pine.kind === 'birch') {
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(-4, -16, 8, 16);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(-4, -12, 8, 2);
    ctx.fillRect(-4, -6, 8, 2);
  } else {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-4, -16, 8, 16);
  }
  if (hits > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-7, -12, 14, 4);
  }
  // Three stacked triangles.
  const tiers = [
    { w: 66, hgt: h * 0.42, base: -16, color: pal.pine[0] },
    { w: 50, hgt: h * 0.36, base: -16 - h * 0.30, color: pal.pine[1] },
    { w: 34, hgt: h * 0.34, base: -16 - h * 0.58, color: pal.pine[2] },
  ];
  for (const t of tiers) {
    ctx.beginPath();
    ctx.moveTo(-t.w / 2, t.base);
    ctx.lineTo(0, t.base - t.hgt);
    ctx.lineTo(t.w / 2, t.base);
    ctx.closePath();
    ctx.fillStyle = t.color;
    ctx.fill();
  }
  ctx.restore();
  if (hits > 0) addLabel((3 - hits) + ' hits left', pine.x, pine.y - h - 26, 12, '#ffffff');
}

function drawCabin(ctx, state, camX, camY) {
  const world = state.world || {};
  const cabin = world.cabin;
  if (!cabin) return;
  const sx = cabin.x - camX;
  const sy = cabin.y - camY;
  if (!inView(sx, sy, 160)) return;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(sx - 75, sy - 80, 150, 80);
  ctx.beginPath();
  ctx.moveTo(sx - 85, sy - 80);
  ctx.lineTo(sx + 85, sy - 80);
  ctx.lineTo(sx, sy - 125);
  ctx.closePath();
  ctx.fillStyle = '#4a3220';
  ctx.fill();
  ctx.fillStyle = '#2e2018';
  ctx.fillRect(sx - 12, sy - 40, 24, 40);
  ctx.fillStyle = '#ffb84d';
  ctx.fillRect(sx - 55, sy - 65, 24, 18);
  ctx.fillRect(sx + 31, sy - 65, 24, 18);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(sx - 75, sy - 80 + i * 20);
    ctx.lineTo(sx + 75, sy - 80 + i * 20);
    ctx.stroke();
  }
  addLabel('RUINED CABIN', cabin.x, cabin.y - 135, 13, '#ffffff');
}

function drawWorldObjects(ctx, state, camX, camY, clock, time) {
  const world = state.world || {};
  const pines = world.pines || [];
  for (const pine of pines) drawPine(ctx, pine, camX, camY, clock, time);
  drawCabin(ctx, state, camX, camY);

  for (const rock of world.rocks || []) {
    const sx = rock.x - camX;
    const sy = rock.y - camY;
    if (!inView(sx, sy, 60)) continue;
    const r = rock.radius || 14;
    ellipse(ctx, sx, sy, r, r * 0.55, '#8a8f96');
    ellipse(ctx, sx - r * 0.2, sy - r * 0.2, r * 0.5, r * 0.25, '#aab0b8');
    if (rock.hits > 0) addLabel((3 - rock.hits) + ' hits left', rock.x, rock.y - r - 16, 12, '#ffffff');
  }

  for (const bush of world.bushes || []) {
    const sx = bush.x - camX;
    const sy = bush.y - camY;
    if (!inView(sx, sy, 60)) continue;
    const r = bush.radius || 16;
    circle(ctx, sx, sy, r, '#2f5c33');
    circle(ctx, sx - r * 0.3, sy - r * 0.3, r * 0.6, '#3a7a40');
    if (bush.berries > 0) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.256;
        circle(ctx, sx + Math.cos(a) * r * 0.5, sy + Math.sin(a) * r * 0.5, 2.5, '#e33b3b');
      }
      addLabel('berries x' + bush.berries, bush.x, bush.y - r - 16, 12, '#ffffff');
    }
  }

  for (const m of world.mushrooms || []) {
    const sx = m.x - camX;
    const sy = m.y - camY;
    if (!inView(sx, sy, 30)) continue;
    ctx.fillStyle = '#f5f0e0';
    ctx.fillRect(sx - 2, sy - 6, 4, 6);
    ctx.beginPath();
    ctx.arc(sx, sy - 6, 6, Math.PI, 0);
    ctx.fillStyle = '#f08030';
    ctx.fill();
    circle(ctx, sx - 2, sy - 9, 1.2, '#ffffff');
    circle(ctx, sx + 2, sy - 8, 1.2, '#ffffff');
  }

  for (const hb of world.herbs || []) {
    const sx = hb.x - camX;
    const sy = hb.y - camY;
    if (!inView(sx, sy, 30)) continue;
    ctx.strokeStyle = '#58b368';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy);
    ctx.lineTo(sx - 3, sy - 9);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - 11);
    ctx.moveTo(sx + 5, sy);
    ctx.lineTo(sx + 3, sy - 9);
    ctx.stroke();
  }

  for (const f of world.flint || []) {
    const sx = f.x - camX;
    const sy = f.y - camY;
    if (!inView(sx, sy, 30)) continue;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy);
    ctx.lineTo(sx, sy - 9);
    ctx.lineTo(sx + 6, sy);
    ctx.closePath();
    ctx.fillStyle = '#5a5f6b';
    ctx.fill();
    line(ctx, sx - 3, sy - 3, sx + 1, sy - 7, '#c8ccd2', 1.5);
  }

  // Structures, then the camp marker, then the fire.
  for (const s of state.structures || []) drawStructure(ctx, s, camX, camY);
  const camp = world.camp;
  if (camp) {
    const sx = camp.x - camX;
    const sy = camp.y - camY;
    if (inView(sx, sy, 60)) {
      line(ctx, sx, sy, sx, sy - 26, '#3a2a18', 3);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 26);
      ctx.lineTo(sx + 18, sy - 21);
      ctx.lineTo(sx, sy - 16);
      ctx.closePath();
      ctx.fillStyle = '#e23b2e';
      ctx.fill();
      addLabel('CAMP', camp.x - 70, camp.y - 10, 12, '#ffffff');
    }
  }
  drawFire(ctx, state, camX, camY, time);
}

function drawStructure(ctx, s, camX, camY) {
  const id = s.id ?? s.type;
  if (!id || id === 'campfire') return; // the fire draws the campfire
  const sx = s.x - camX;
  const sy = s.y - camY;
  if (!inView(sx, sy, 90)) return;
  if (id === 'leanto') {
    ctx.beginPath();
    ctx.moveTo(sx - 40, sy);
    ctx.lineTo(sx + 40, sy);
    ctx.lineTo(sx, sy - 46);
    ctx.closePath();
    ctx.fillStyle = '#8a6a42';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - 28, sy);
    ctx.lineTo(sx + 28, sy);
    ctx.lineTo(sx, sy - 34);
    ctx.closePath();
    ctx.fillStyle = '#a8845a';
    ctx.fill();
    ctx.strokeStyle = '#3a7a40';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(sx - 24 + i * 6, sy - 8 - i * 10);
      ctx.lineTo(sx + 6 - i * 4, sy - 8 - i * 10);
      ctx.stroke();
    }
    addLabel('LEAN-TO', s.x, s.y - 56, 12, '#ffffff');
  } else if (id === 'spikewall') {
    for (let i = 0; i < 5; i++) {
      const px = sx - 40 + i * 20;
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(px - 3, sy - 30, 6, 30);
      ctx.beginPath();
      ctx.moveTo(px - 4, sy - 30);
      ctx.lineTo(px, sy - 40);
      ctx.lineTo(px + 4, sy - 30);
      ctx.closePath();
      ctx.fillStyle = '#c8ccd2';
      ctx.fill();
    }
    addLabel('SPIKE WALL', s.x, s.y - 50, 12, '#ffffff');
  } else if (id === 'palisade') {
    for (let i = 0; i < 7; i++) {
      const px = sx - 42 + i * 14;
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(px - 5, sy - 40, 10, 40);
      ctx.beginPath();
      ctx.moveTo(px - 5, sy - 40);
      ctx.lineTo(px, sy - 50);
      ctx.lineTo(px + 5, sy - 40);
      ctx.closePath();
      ctx.fillStyle = '#8a6a42';
      ctx.fill();
    }
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(sx - 46, sy - 24, 92, 5);
    addLabel('PALISADE', s.x, s.y - 60, 12, '#ffffff');
  } else if (id === 'fishtrap') {
    ctx.beginPath();
    ctx.ellipse(sx, sy - 4, 26, 12, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.stroke();
    line(ctx, sx - 26, sy - 4, sx + 26, sy - 4, '#8a6a42', 2);
    addLabel('FISH TRAP', s.x, s.y - 28, 12, '#ffffff');
  } else if (id === 'snare') {
    ctx.beginPath();
    ctx.arc(sx, sy - 6, 14, 0, Math.PI * 2);
    ctx.strokeStyle = '#c8ccd2';
    ctx.lineWidth = 2;
    ctx.stroke();
    line(ctx, sx, sy - 6, sx, sy - 26, '#6b4a2f', 3);
    addLabel('SNARE', s.x, s.y - 34, 12, '#ffffff');
  } else if (id === 'watchtower') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    line(ctx, sx - 20, sy, sx - 12, sy - 44, '#6b4a2f', 4);
    line(ctx, sx + 20, sy, sx + 12, sy - 44, '#6b4a2f', 4);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(sx - 28, sy - 52, 56, 8);
    ctx.beginPath();
    ctx.moveTo(sx - 32, sy - 52);
    ctx.lineTo(sx + 32, sy - 52);
    ctx.lineTo(sx, sy - 72);
    ctx.closePath();
    ctx.fillStyle = '#4a3220';
    ctx.fill();
    addLabel('WATCHTOWER', s.x, s.y - 82, 12, '#ffffff');
  }
}

function fuelNorm(fuel) {
  const f = fuel ?? 0;
  return f > 1 ? f / 100 : f;
}

function drawFire(ctx, state, camX, camY, time) {
  const fire = state.fire;
  if (!fire) return;
  const sx = fire.x - camX;
  const sy = fire.y - camY;
  if (!inView(sx, sy, 120)) return;
  if (!fire.lit) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      circle(ctx, sx + Math.cos(a) * 16, sy + Math.sin(a) * 8, 4, '#8a8f96');
    }
    ellipse(ctx, sx, sy, 14, 6, '#1a1210');
    addLabel('FIRE PIT — press F (5 wood, 3 stone)', fire.x, fire.y - 30, 11, '#ffffff');
    return;
  }
  const fn = fuelNorm(fire.fuel);
  // Crossed logs.
  ctx.save();
  ctx.translate(sx, sy - 2);
  ctx.rotate(0.45);
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(-14, -3, 28, 6);
  ctx.rotate(-0.9);
  ctx.fillRect(-14, -3, 28, 6);
  ctx.restore();
  // Three layered flame teardrops with flicker.
  const flick = 1 + Math.sin(time * 9) * 0.08 + Math.sin(time * 13 + 1) * 0.05;
  const fh = (26 + fn * 26) * flick;
  const flame = (w, hgt, color) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6 - hgt);
    ctx.quadraticCurveTo(sx + w / 2, sy - 6 - hgt * 0.35, sx, sy - 6);
    ctx.quadraticCurveTo(sx - w / 2, sy - 6 - hgt * 0.35, sx, sy - 6 - hgt);
    ctx.fillStyle = color;
    ctx.fill();
  };
  flame(26, fh, '#e23b2e');
  flame(18, fh * 0.72, '#f08030');
  flame(10, fh * 0.45, '#ffd94d');
  // Ten rising embers.
  for (let i = 0; i < 10; i++) {
    const rise = (time * 30 + i * 13) % 50;
    const px = sx + Math.sin(i * 2.7 + time * 2) * 10;
    const py = sy - 10 - rise;
    ctx.globalAlpha = Math.max(0, 1 - rise / 50);
    circle(ctx, px, py, 2, '#ff9a3c');
    ctx.globalAlpha = 1;
  }
  // Fuel gauge under the fire.
  const frac = clamp(fn, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(sx - 34, sy + 14, 68, 9);
  ctx.fillStyle = fire.fuel > 35 ? '#f08030' : '#e23b2e';
  ctx.fillRect(sx - 34, sy + 14, 68 * frac, 9);
  addLabel('FIRE ' + Math.round(fire.fuel || 0) + '%', fire.x, fire.y - 64, 12, '#ffb84d');
}

// ---- Arka, rebuilt as an armored barbarian ----
// About 70 px tall on screen: big muscular hero, steel breastplate and
// pauldrons, fur cloak, horned viking helmet, round shield on one arm
// and a big double-headed axe raised in the other — clearly the hero,
// clearly bigger than the old figure, but natural next to the pines
// and the wolves, never covering a tree.
function drawPlayer(ctx, state, camX, camY, time) {
  const p = state.player;
  if (!p || p.alive === false) return;
  const sx = p.x - camX;
  const sy = p.y - camY;
  if (!inView(sx, sy, 100)) return;
  const aim = state.aimAngle ?? p.aimAngle ?? 0;
  const dir = Math.cos(aim) >= 0 ? 1 : -1;
  const skin = '#d9a066';
  const skinDark = '#b57e46';
  const steel = '#9aa4ad';
  const steelLight = '#dfe6ec';
  const fur = '#9a8a72';
  const furDark = '#7a6a55';
  const leather = '#6b4423';
  const wood = '#7a5230';

  ellipse(ctx, sx, sy + 3, 17, 5, 'rgba(0,0,0,0.35)');

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(dir, 1);

  // Fur cloak draped over the back shoulder.
  ctx.beginPath();
  ctx.moveTo(-6, -48);
  ctx.quadraticCurveTo(-20, -42, -16, -14);
  ctx.quadraticCurveTo(-9, -20, -4, -30);
  ctx.closePath();
  ctx.fillStyle = fur;
  ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath();
  ctx.moveTo(-16, -14);
  ctx.lineTo(-12, -22);
  ctx.lineTo(-9, -15);
  ctx.lineTo(-6, -22);
  ctx.lineTo(-3, -15);
  ctx.closePath();
  ctx.fill();

  // Legs in a fighting stance: one foot forward, one back.
  line(ctx, -3, -24, -11, -2, '#4a3220', 7);
  ellipse(ctx, -12, 0, 6, 3.5, '#2e2018');
  line(ctx, 4, -24, 11, -2, '#4a3220', 7);
  ellipse(ctx, 12, 0, 6, 3.5, '#2e2018');

  // Bare muscled torso.
  ctx.fillStyle = skin;
  rr(ctx, -9, -46, 18, 23, 5);
  ctx.fill();
  ctx.strokeStyle = skinDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-3, -38, 4, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5, -38, 4, 0.2, Math.PI - 0.2);
  ctx.stroke();

  // Steel breastplate and shoulder pauldrons.
  ctx.fillStyle = steel;
  rr(ctx, -10, -48, 20, 15, 4);
  ctx.fill();
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-10, -48);
  ctx.lineTo(10, -48);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(0, -33);
  ctx.stroke();
  circle(ctx, -10, -45, 6, steel);
  ctx.strokeStyle = steelLight;
  ctx.beginPath();
  ctx.arc(-10, -45, 6, Math.PI, Math.PI * 1.7);
  ctx.stroke();
  circle(ctx, 10, -45, 6, steel);
  ctx.beginPath();
  ctx.arc(10, -45, 6, Math.PI * 1.3, Math.PI * 2);
  ctx.stroke();

  // Leather belt with a brass buckle.
  ctx.fillStyle = leather;
  ctx.fillRect(-10, -25, 20, 5);
  ctx.fillStyle = '#d8a83c';
  ctx.fillRect(-3, -25, 6, 5);

  // Shield arm: round wooden shield at his side.
  line(ctx, -8, -42, -15, -26, skin, 6);
  circle(ctx, -21, -20, 13, wood);
  ctx.strokeStyle = '#6b6f75';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-21, -20, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-21, -33);
  ctx.lineTo(-21, -7);
  ctx.moveTo(-30, -20);
  ctx.lineTo(-12, -20);
  ctx.stroke();
  circle(ctx, -21, -20, 4, '#c8ccd2');

  // Axe arm raised, holding the big double-headed axe.
  line(ctx, 9, -43, 19, -54, skin, 7);
  circle(ctx, 19, -54, 3.5, skin);
  line(ctx, 12, -48, 30, -66, wood, 4);
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(30, -66);
  ctx.lineTo(20, -80);
  ctx.lineTo(22, -60);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, -66);
  ctx.lineTo(40, -80);
  ctx.lineTo(38, -60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, -80);
  ctx.lineTo(22, -60);
  ctx.moveTo(40, -80);
  ctx.lineTo(38, -60);
  ctx.stroke();

  // Torch tucked at his belt when he carries one.
  if (p.torch || p.hasTorch) {
    line(ctx, -13, -24, -13, -30, wood, 3);
    const fl = 1 + Math.sin(time * 11) * 0.15;
    circle(ctx, -13, -33 * fl, 3.5, '#f08030');
    circle(ctx, -13, -33 * fl, 2, '#ffd94d');
  }

  // Head with a short beard.
  circle(ctx, 1, -54, 8, skin);
  ctx.beginPath();
  ctx.moveTo(-5, -50);
  ctx.quadraticCurveTo(1, -42, 7, -50);
  ctx.quadraticCurveTo(1, -46, -5, -50);
  ctx.fillStyle = '#6b4423';
  ctx.fill();

  // Steel viking helmet with two horns curving upward.
  ctx.beginPath();
  ctx.arc(1, -54, 9, Math.PI, 0);
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.fillStyle = steel;
  ctx.fillRect(-8, -57, 19, 3.5);
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-6, -60);
  ctx.quadraticCurveTo(-14, -66, -13, -72);
  ctx.quadraticCurveTo(-8, -67, -4, -60);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -60);
  ctx.quadraticCurveTo(16, -66, 15, -72);
  ctx.quadraticCurveTo(10, -67, 6, -60);
  ctx.closePath();
  ctx.fill();
  // Eyes visible under the brim, looking toward the aim.
  circle(ctx, 3, -53, 1.4, '#1a1210');
  circle(ctx, 8, -53, 1.4, '#1a1210');

  // Red flash when hurt.
  if (p.hurtFlash > 0) {
    ctx.globalAlpha = Math.min(0.6, p.hurtFlash);
    circle(ctx, 0, -36, 26, '#e23b2e');
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Swing arc while attacking.
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,' + Math.min(0.7, p.swing * 2.5) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy - 30, 34, aim - 0.7, aim + 0.7);
    ctx.stroke();
  }
  addLabel('ARKA', p.x, p.y - 82, 13, '#ffffff');
}

// ---- wolves at natural scale ----
function drawWolf(ctx, w, camX, camY, time) {
  if (!w || w.dead || w.drivenOff) return;
  const s = w.drawScale ?? w.scale ?? 1;
  const sx = w.x - camX;
  const sy = w.y - camY;
  if (!inView(sx, sy, 100)) return;
  const coat = w.coat ?? w.color ?? w.fur ?? '#8b9097';
  const belly = w.belly ?? w.bellyColor ?? '#e8e4d8';
  const run = Math.sin(time * 10 + (w.circleAngle || 0)) * 4 * s;

  ellipse(ctx, sx, sy + 2, 24 * s, 6 * s, 'rgba(0,0,0,0.35)');
  // Tail.
  line(ctx, sx - 20 * s, sy - 16 * s, sx - 30 * s, sy - 22 * s + run * 0.5, coat, 4 * s);
  // Four legs with a run animation.
  const legs = [[-14, 0], [-5, 1.5], [6, 3], [15, 4.5]];
  for (const [lx, ph] of legs) {
    const sw = Math.sin(time * 10 + ph) * 3.5 * s;
    line(ctx, sx + lx * s, sy - 8 * s, sx + lx * s + sw, sy, coat, 3 * s);
  }
  // Long low body.
  ellipse(ctx, sx, sy - 14 * s, 22 * s, 11 * s, coat);
  ellipse(ctx, sx - 2 * s, sy - 10 * s, 14 * s, 6 * s, belly);
  // Head with ears and snout, facing right.
  circle(ctx, sx + 20 * s, sy - 22 * s, 9 * s, coat);
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(sx + 14 * s, sy - 28 * s);
  ctx.lineTo(sx + 16 * s, sy - 34 * s);
  ctx.lineTo(sx + 19 * s, sy - 28 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx + 21 * s, sy - 29 * s);
  ctx.lineTo(sx + 24 * s, sy - 35 * s);
  ctx.lineTo(sx + 26 * s, sy - 28 * s);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, sx + 27 * s, sy - 19 * s, 6 * s, 4 * s, belly);
  circle(ctx, sx + 32 * s, sy - 20 * s, 1.8 * s, '#1a1210');
  // Glowing red eyes.
  circle(ctx, sx + 21 * s, sy - 24 * s, 4 * s, 'rgba(255,60,60,0.35)');
  circle(ctx, sx + 21 * s, sy - 24 * s, 2.4 * s, '#ff2e2e');
  if (w.flash > 0) {
    ctx.globalAlpha = Math.min(0.6, w.flash);
    ellipse(ctx, sx, sy - 14 * s, 22 * s, 11 * s, '#e23b2e');
    ctx.globalAlpha = 1;
  }
  // Health bar when hurt.
  if (w.health !== undefined && w.maxHealth && w.health < w.maxHealth) {
    const bw = 40 * s;
    ctx.fillStyle = '#111111';
    ctx.fillRect(sx - bw / 2, sy - 42 * s, bw, 5);
    ctx.fillStyle = '#e23b2e';
    ctx.fillRect(sx - bw / 2, sy - 42 * s, bw * clamp(w.health / w.maxHealth, 0, 1), 5);
  }
  const moodColor = w.mood === 'LUNGING' ? '#ff6b6b' : (w.mood === 'HOWLING' ? '#ffa94d' : '#f8bbd0');
  addLabel((w.name || 'Wolf') + ' — ' + (w.mood || ''), w.x, w.y - 46 * s, 12, moodColor);
  if (w.mood === 'LUNGING') addLabel('LUNGE! dodge now', w.x, w.y - 60 * s, 12, '#ff6b6b');
}

// ---- Bruna, the grizzly ----
function drawBear(ctx, b, camX, camY, time) {
  if (!b || b.dead || b.drivenOff) return;
  const s = b.drawScale ?? b.scale ?? 2.1;
  const sx = b.x - camX;
  const sy = b.y - camY;
  if (!inView(sx, sy, 120)) return;
  const coat = b.coat ?? '#4a3220';
  const belly = b.belly ?? '#7a5a38';

  ellipse(ctx, sx, sy + 2, 40, 8, 'rgba(0,0,0,0.4)');
  // Heavy legs with visible claws.
  const legs = [-11, -3.5, 3.5, 11];
  for (const lx of legs) {
    line(ctx, sx + lx * s, sy - 10 * s, sx + lx * s, sy, coat, 7);
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.moveTo(sx + lx * s - 3, sy);
    ctx.lineTo(sx + lx * s, sy + 4);
    ctx.lineTo(sx + lx * s + 3, sy);
    ctx.closePath();
    ctx.fill();
  }
  // Big body with a shoulder hump.
  ellipse(ctx, sx, sy - 14 * s, 22 * s, 11 * s, coat);
  circle(ctx, sx - 8 * s, sy - 24 * s, 10 * s, '#5a3d26');
  ellipse(ctx, sx, sy - 10 * s, 14 * s, 6 * s, belly);
  // Large head with snout and small ears.
  circle(ctx, sx + 20 * s, sy - 22 * s, 9 * s, coat);
  circle(ctx, sx + 14 * s, sy - 30 * s, 3 * s, coat);
  circle(ctx, sx + 24 * s, sy - 31 * s, 3 * s, coat);
  ellipse(ctx, sx + 27 * s, sy - 19 * s, 6 * s, 4 * s, belly);
  circle(ctx, sx + 32 * s, sy - 20 * s, 2 * s, '#1a1210');
  circle(ctx, sx + 21 * s, sy - 24 * s, 2 * s, '#1a1210');
  if (b.flash > 0) {
    ctx.globalAlpha = Math.min(0.6, b.flash);
    ellipse(ctx, sx, sy - 14 * s, 22 * s, 11 * s, '#e23b2e');
    ctx.globalAlpha = 1;
  }
  addLabel((b.name || 'BRUNA') + ' — ' + (b.mood || 'WATCHING'), b.x, b.y - 72, 13, '#ffb84d');
}

// ---- Old Fen, the trader ----
function drawTrader(ctx, state, camX, camY) {
  const t = state.trader;
  if (!t || !t.arrived) return;
  const sx = t.x - camX;
  const sy = t.y - camY;
  if (!inView(sx, sy, 120)) return;
  ellipse(ctx, sx, sy + 2, 14, 4, 'rgba(0,0,0,0.35)');
  // Purple robe.
  ctx.beginPath();
  ctx.moveTo(sx - 14, sy);
  ctx.lineTo(sx + 14, sy);
  ctx.lineTo(sx + 9, sy - 38);
  ctx.lineTo(sx - 9, sy - 38);
  ctx.closePath();
  ctx.fillStyle = '#7a4a9a';
  ctx.fill();
  // Head, grey beard, wide purple hat.
  circle(ctx, sx, sy - 44, 8, '#d9a066');
  ctx.beginPath();
  ctx.moveTo(sx - 5, sy - 40);
  ctx.lineTo(sx + 5, sy - 40);
  ctx.lineTo(sx, sy - 28);
  ctx.closePath();
  ctx.fillStyle = '#c8c8c8';
  ctx.fill();
  ellipse(ctx, sx, sy - 50, 14, 3.5, '#5a2a7a');
  ctx.beginPath();
  ctx.arc(sx, sy - 50, 8, Math.PI, 0);
  ctx.fillStyle = '#7a4a9a';
  ctx.fill();
  addLabel('OLD FEN — TRADER', t.x, t.y - 64, 12, '#ffffff');
  // Speech bubble while the bark is up, clamped inside the canvas
  // below the top HUD.
  if (t.barkTime > 0 && t.bark) {
    const bw = 250;
    const bh = 34;
    const bx = clamp(sx - bw / 2, 8, VIEW_W - bw - 8);
    const by = clamp(sy - 96, 60, VIEW_H - bh - 8);
    ctx.fillStyle = '#f5eeda';
    rr(ctx, bx, by, bw, bh, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(clamp(sx, bx + 20, bx + bw - 20) - 8, by + bh);
    ctx.lineTo(clamp(sx, bx + 20, bx + bw - 20) + 8, by + bh);
    ctx.lineTo(clamp(sx, bx + 20, bx + bw - 20), by + bh + 10);
    ctx.closePath();
    ctx.fill();
    let size = 13;
    ctx.font = font(size, true);
    while (ctx.measureText(t.bark).width > bw - 12 && size > 10) {
      size -= 1;
      ctx.font = font(size, true);
    }
    txt(ctx, t.bark, bx + bw / 2, by + bh / 2, size, '#2a2018', 'center');
  }
}

// ---- Pip, the rabbit ----
function drawRabbit(ctx, state, camX, camY, time) {
  const r = state.rabbit;
  if (!r) return;
  const sx = r.x - camX;
  const sy = r.y - camY;
  if (!inView(sx, sy, 60)) return;
  const hop = -Math.abs(Math.sin(time * 6 + (r.hopTimer || 0) * 2)) * 6;
  ellipse(ctx, sx, sy + 2, 10, 3.5, 'rgba(0,0,0,0.3)');
  ellipse(ctx, sx, sy - 8 + hop, 10, 7, '#c9a06a');
  circle(ctx, sx + 8, sy - 14 + hop, 6, '#c9a06a');
  ctx.save();
  ctx.translate(sx + 5, sy - 22 + hop);
  ctx.rotate(-0.2);
  ellipse(ctx, 0, 0, 2, 7, '#c9a06a');
  ctx.restore();
  ctx.save();
  ctx.translate(sx + 10, sy - 22 + hop);
  ctx.rotate(0.2);
  ellipse(ctx, 0, 0, 2, 7, '#c9a06a');
  ctx.restore();
  circle(ctx, sx + 10, sy - 15 + hop, 1.3, '#1a1210');
  addLabel('PIP', r.x, r.y - 34 + hop, 11, '#ffffff');
}

// ---- particles ----
function drawParticles(ctx, state, camX, camY, time) {
  for (const p of state.particles || []) {
    const sx = (p.x ?? 0) - camX;
    const sy = (p.y ?? 0) - camY;
    if (!inView(sx, sy, 30)) continue;
    const kind = p.kind ?? p.type ?? '';
    const a = clamp((p.life ?? 1) / (p.maxLife ?? 3), 0, 1);
    if (kind === 'rain') {
      ctx.globalAlpha = 0.6;
      line(ctx, sx, sy, sx - 4, sy + 12, '#7fb7ff', 1.5);
      ctx.globalAlpha = 1;
    } else if (kind === 'firefly') {
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 3 + (p.phase || 0)));
      ctx.globalAlpha = pulse;
      circle(ctx, sx, sy, p.size || 2.5, '#b4ff78');
      ctx.globalAlpha = 1;
    } else if (kind === 'leaf') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((p.phase || 0) + time * 1.5);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#4a8a3d';
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (kind === 'ember') {
      ctx.globalAlpha = a;
      circle(ctx, sx, sy, 2, '#ff9a3c');
      ctx.globalAlpha = 1;
    } else if (kind === 'chop') {
      ctx.globalAlpha = a;
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
      ctx.globalAlpha = 1;
    } else {
      circle(ctx, sx, sy, 2, '#ffffff');
    }
  }
}

// ---- lighting ----
let lightCanvas = null;
let lightCtx = null;

function drawLighting(ctx, state, clock, camX, camY) {
  const daylight = clock.daylight ?? 0.5;
  const darkness = clamp(1 - daylight, 0, 1);
  if (darkness < 0.05) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
    lightCtx = lightCanvas.getContext('2d');
  }
  const lc = lightCtx;
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = 'rgba(8,12,30,' + (0.82 * darkness).toFixed(3) + ')';
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, radius, alpha) => {
    if (radius <= 0) return;
    const g = lc.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, 'rgba(0,0,0,' + alpha + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(x, y, radius, 0, Math.PI * 2);
    lc.fill();
  };
  const fire = state.fire;
  if (fire && fire.lit) {
    hole(fire.x - camX, fire.y - camY, 150 + fuelNorm(fire.fuel) * 130, 0.98);
  }
  const p = state.player;
  if (p) {
    const owned = state.upgradesOwned;
    const hasLong = owned && (typeof owned.has === 'function'
      ? (owned.has('longtorch') || owned.has('long-torch') || owned.has('longTorch'))
      : !!(owned.longtorch || owned['long-torch']));
    const radius = (p.torch || p.hasTorch) ? (hasLong ? 190 : 120) : 55;
    hole(p.x - camX, p.y - camY, radius, 0.75);
  }
  hole(VIEW_W - 110, 80, 90, 0.5);
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  if (fire && fire.lit) {
    const fx = fire.x - camX;
    const fy = fire.y - camY;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 220);
    g.addColorStop(0, 'rgba(255,140,40,0.20)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 220, fy - 220, 440, 440);
  }
}

// ---- HUD ----
function drawBar(ctx, x, y, w, h, label, value, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(value / 100, 0, 1), h);
  txt(ctx, label, x + 6, y + h / 2, 11, '#ffffff');
  txt(ctx, String(Math.round(value)), x + w - 6, y + h / 2, 11, '#ffffff', 'right');
}

function drawHUD(ctx, state, clock) {
  const p = state.player || {};
  const inv = p.inventory || {};
  const phase = (clock.phase || 'day').toUpperCase();
  const points = p.points ?? state.score ?? 0;
  const nights = state.nightsSurvived ?? 0;

  // Top-left stats panel.
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  rr(ctx, 12, 12, 300, 128, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  txt(ctx, 'DAY ' + (state.night || 1) + ' — ' + phase, 24, 30, 15, '#ffb84d');
  txt(ctx, 'SCORE ' + points + ' · NIGHTS ' + nights + '/5', 24, 52, 12, '#ffffff');
  const healthColor = (p.health ?? 100) < 30 ? '#ff2222' : '#d33a2e';
  drawBar(ctx, 24, 62, 220, 18, 'HEALTH', p.health ?? 100, healthColor);
  drawBar(ctx, 24, 84, 220, 18, 'HUNGER', p.hunger ?? 100, '#e8821e');
  drawBar(ctx, 24, 106, 220, 18, 'WARMTH', p.warmth ?? 100, '#3a8dde');
  // Sun/moon dial.
  const dx = 12 + 300 - 28;
  const dy = 12 + 28;
  circle(ctx, dx, dy, 15, '#0c1220');
  ctx.strokeStyle = '#ffb84d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dx, dy, 15, 0, Math.PI * 2);
  ctx.stroke();
  const ang = clock.angle ?? 0;
  const dotX = dx + Math.cos(ang - Math.PI / 2) * 10;
  const dotY = dy + Math.sin(ang - Math.PI / 2) * 10;
  circle(ctx, dotX, dotY, 4, clock.phase === 'night' ? '#e8e4d8' : '#ffb84d');

  // Top-right objectives + wolves panel.
  const objLines = [];
  for (const o of state.objectives || []) {
    const label = o.label ?? o.text ?? o.name ?? o.id ?? 'Objective';
    const done = (o.progress ?? 0) >= (o.target ?? 1);
    objLines.push({ text: (done ? '✓ ' : '○ ') + label + ' ' + (o.progress ?? 0) + '/' + (o.target ?? 1), done });
  }
  const wolfLines = [];
  for (const w of state.wolves || []) {
    if (w.dead || w.drivenOff) continue;
    const d = Math.round(Math.hypot((w.x ?? 0) - (p.x ?? 0), (w.y ?? 0) - (p.y ?? 0)) / 10);
    wolfLines.push({ text: (w.name || 'Wolf') + ' — ' + (w.mood || '') + ' · ' + d + ' m', hot: w.mood === 'LUNGING' });
  }
  for (const b of state.bears || []) {
    if (b.dead || b.drivenOff) continue;
    const d = Math.round(Math.hypot((b.x ?? 0) - (p.x ?? 0), (b.y ?? 0) - (p.y ?? 0)) / 10);
    wolfLines.push({ text: (b.name || 'Bruna') + ' — ' + (b.mood || '') + ' · ' + d + ' m', hot: false });
  }
  const panelH = 12 + 20 + objLines.length * 18 + 8 + 20 + Math.max(1, wolfLines.length) * 18 + 12;
  const px = VIEW_W - 312;
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  rr(ctx, px, 12, 300, panelH, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  let ly = 12 + 16;
  txt(ctx, 'OBJECTIVES', px + 12, ly, 13, '#ffb84d');
  ly += 20;
  for (const l of objLines) {
    txt(ctx, l.text, px + 12, ly, 12, l.done ? '#7dff8a' : '#ffffff');
    ly += 18;
  }
  ly += 8;
  txt(ctx, 'WOLVES NEAR', px + 12, ly, 13, '#ff9a8a');
  ly += 20;
  if (!wolfLines.length) {
    txt(ctx, 'No wolves near — yet', px + 12, ly, 12, '#ffffff');
  } else {
    for (const l of wolfLines) {
      txt(ctx, l.text, px + 12, ly, 12, l.hot ? '#ff5555' : '#ffffff');
      ly += 18;
    }
  }

  // Event banner.
  if (state.event) {
    const ev = (typeof state.event === 'object') ? state.event : (EVENTS[state.event] || null);
    if (ev) {
      const name = ev.name ?? ev.title ?? String(state.event);
      const desc = ev.desc ?? ev.description ?? '';
      const color = ev.color ?? ev.colour ?? '#ffffff';
      const bx = (VIEW_W - 520) / 2;
      ctx.fillStyle = 'rgba(10,14,20,0.85)';
      rr(ctx, bx, 12, 520, 40, 8);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      txt(ctx, name + ' — ' + desc, bx + 260, 32, 14, color, 'center');
    }
  }

  // Low-stat warnings, in priority order.
  let warning = null;
  if ((p.health ?? 100) < 30) warning = 'LOW HEALTH — eat or bandage!';
  else if ((p.hunger ?? 100) < 25) warning = 'HUNGRY — press Q to eat berries';
  else if (state.fire && state.fire.lit && (state.fire.fuel ?? 100) < 25) warning = 'FIRE DYING — feed it with wood!';
  if (warning) otext(ctx, warning, VIEW_W / 2, 70, 15, '#ffb84d', 'center');

  // Toasts above the inventory.
  (state.toasts || []).forEach((t, i) => {
    const text = t.text ?? t.msg ?? t.message ?? '';
    if (!text) return;
    const life = t.life ?? 6;
    const maxLife = t.maxLife ?? 6;
    const alpha = clamp(life / maxLife, 0, 1);
    const ty = VIEW_H - 190 + i * 30;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    rr(ctx, (VIEW_W - 420) / 2, ty, 420, 24, 12);
    ctx.fill();
    txt(ctx, text, VIEW_W / 2, ty + 12, 13, t.color || '#ffffff', 'center');
    ctx.globalAlpha = 1;
  });

  // Bottom inventory: eight slots on a dark panel.
  const panelX = (VIEW_W - 620) / 2;
  const panelY = VIEW_H - 118;
  ctx.fillStyle = 'rgba(10,14,20,0.85)';
  rr(ctx, panelX, panelY, 620, 96, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const slotW = 64;
  const gap = 8;
  const totalW = SLOT_IDS.length * slotW + (SLOT_IDS.length - 1) * gap;
  const startX = panelX + (620 - totalW) / 2;
  SLOT_IDS.forEach((id, i) => {
    const sx = startX + i * (slotW + gap);
    const sy = panelY + 8;
    const g = GATHERABLES[id];
    const selected = (state.selectedSlot ?? 0) === i;
    ctx.fillStyle = selected ? 'rgba(255,184,77,0.25)' : 'rgba(255,255,255,0.06)';
    rr(ctx, sx, sy, slotW, 62, 6);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb84d' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    circle(ctx, sx + slotW / 2, sy + 16, 10, g.color);
    txt(ctx, g.icon, sx + slotW / 2, sy + 16, 11, '#111111', 'center');
    txt(ctx, String(i + 1), sx + 5, sy + 8, 9, '#c8c8c8');
    txt(ctx, g.name, sx + slotW / 2, sy + 36, 10, '#ffffff', 'center');
    txt(ctx, String(inv[id] ?? 0), sx + slotW / 2, sy + 52, 13, '#ffb84d', 'center');
  });
  txt(ctx, 'Resin ' + (inv.resin ?? 0) + ' · Bone ' + (inv.bone ?? 0) + ' · Pelts ' + (p.pelts ?? 0) + ' · Meals ' + (state.meals ?? 0),
    VIEW_W / 2, panelY + 84, 12, '#ffb84d', 'center');

  // Bottom controls bar.
  ctx.fillStyle = 'rgba(5,8,12,0.9)';
  ctx.fillRect(0, VIEW_H - 22, VIEW_W, 22);
  txt(ctx, CONTROLS_TEXT, VIEW_W / 2, VIEW_H - 11, 12, '#e8e8e8', 'center', false);
}

// ---- screens ----
function dim(ctx, color) {
  ctx.fillStyle = color || 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,22,0.92)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#c8a86a';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitle(ctx, state) {
  dim(ctx);
  panel(ctx, 240, 70, 800, 580);
  otext(ctx, TITLE, 640, 140, 52, '#ffb84d', 'center');
  txt(ctx, SUBTITLE, 640, 180, 18, '#ffffff', 'center');
  txt(ctx, 'Stranded in a pine valley. Five nights. Three wolves.', 640, 215, 14, '#c8c8c8', 'center');
  txt(ctx, 'Chop by day. Build at dusk. Hold the firelight at night.', 640, 240, 14, '#c8c8c8', 'center');
  txt(ctx, 'HOW TO PLAY', 640, 275, 15, '#ffb84d', 'center');
  const lines = [
    'WASD / Arrows — Move Arka',
    'Click — Chop trees, mine stone, fight wolves',
    'E — Gather · F — Campfire · B — Crafting menu',
    'Q — Eat · 1-8 — Select slot · S — Save',
    'P — Pause · M — Mute',
  ];
  lines.forEach((l, i) => txt(ctx, l, 640, 300 + i * 22, 13, '#ffffff', 'center'));
  txt(ctx, 'SAVE SLOTS', 640, 425, 15, '#ffb84d', 'center');
  const saves = state.saves || [];
  for (let i = 0; i < 3; i++) {
    const cx = 260 + i * 260;
    const cy = 445;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, cx, cy, 210, 64, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    txt(ctx, 'SLOT ' + (i + 1), cx + 105, cy + 16, 12, '#ffb84d', 'center');
    const s = saves[i];
    if (s) {
      txt(ctx, 'Night ' + (s.night ?? 1) + ' · ' + (s.points ?? s.score ?? 0) + ' pts', cx + 105, cy + 36, 12, '#ffffff', 'center');
      if (s.date) txt(ctx, String(s.date), cx + 105, cy + 52, 10, '#c8c8c8', 'center');
    } else {
      txt(ctx, 'Empty — new game', cx + 105, cy + 36, 12, '#c8c8c8', 'center');
    }
  }
  txt(ctx, 'Press ENTER to start a new game', 640, 560, 15, '#ffb84d', 'center');
  txt(ctx, 'A canvas survival game — art drawn in code, sound synthesized live.', 640, 600, 12, '#c8c8c8', 'center');
  txt(ctx, 'No network. No files. Just you, the pines, and the wolves.', 640, 622, 12, '#c8c8c8', 'center');
}

function drawPause(ctx, state) {
  dim(ctx);
  panel(ctx, 440, 220, 400, 280);
  otext(ctx, 'PAUSED', 640, 270, 34, '#ffb84d', 'center');
  txt(ctx, 'Night ' + (state.night || 1) + ' · Score ' + ((state.player && state.player.points) || 0), 640, 310, 14, '#ffffff', 'center');
  txt(ctx, 'P — resume · S — save · M — mute', 640, 345, 13, '#c8c8c8', 'center');
  txt(ctx, 'B — crafting · Q — eat · F — campfire', 640, 370, 13, '#c8c8c8', 'center');
  txt(ctx, 'The wolves wait for no one.', 640, 405, 13, '#c8c8c8', 'center');
  txt(ctx, 'Press P to resume', 640, 460, 14, '#ffb84d', 'center');
}

function recipeAffordable(recipe, inv) {
  for (const [id, qty] of Object.entries(recipe.cost || {})) {
    if ((inv[id] ?? 0) < qty) return false;
  }
  return true;
}

function costLine(recipe) {
  return Object.entries(recipe.cost || {})
    .map(([id, qty]) => {
      const g = GATHERABLES[id] || { icon: id[0].toUpperCase(), name: id };
      return g.icon + ' ' + qty;
    })
    .join('  ');
}

function drawBuild(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600);
  otext(ctx, 'CRAFTING — 12 CRAFTABLES', 640, 100, 26, '#ffb84d', 'center');
  txt(ctx, 'Click a card to craft what you can afford', 640, 130, 13, '#c8c8c8', 'center');
  const inv = (state.player && state.player.inventory) || {};
  const crafted = state.crafted || {};
  RECIPES.slice(0, 12).forEach((r, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 210 + col * 290;
    const y = 155 + row * 102;
    const affordable = recipeAffordable(r, inv);
    const built = !!crafted[r.id];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, x, y, 280, 92, 6);
    ctx.fill();
    ctx.strokeStyle = affordable ? '#58b368' : '#555555';
    ctx.lineWidth = affordable ? 2 : 1;
    ctx.stroke();
    txt(ctx, (i + 1) + '. ' + r.name, x + 10, y + 16, 14, '#ffffff');
    if (built) txt(ctx, 'BUILT', x + 270, y + 16, 11, '#7dff8a', 'right');
    ctx.font = font(11, false);
    const descLines = wrapText(ctx, r.desc, 260);
    descLines.forEach((dl, di) => txt(ctx, dl, x + 10, y + 38 + di * 14, 11, '#c8c8c8', 'left', false));
    txt(ctx, costLine(r), x + 10, y + 76, 12, affordable ? '#7dff8a' : '#ff8a8a');
  });
  txt(ctx, 'Click a card to craft · B / Esc to close', 640, 635, 13, '#c8c8c8', 'center');
}

function drawShop(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600);
  otext(ctx, "DAWN SHOP — OLD FEN'S WARES", 640, 100, 26, '#ffb84d', 'center');
  const p = state.player || {};
  txt(ctx, 'Night ' + (state.nightsSurvived ?? 0) + ' survived · Pelts ' + (p.pelts ?? 0) + ' · Points ' + (p.points ?? 0),
    640, 132, 14, '#ffffff', 'center');
  txt(ctx, 'Old Fen sells six upgrades for pelts and points', 640, 158, 13, '#c8c8c8', 'center');
  const items = (state.shopItems && state.shopItems.length ? state.shopItems : UPGRADES).slice(0, 6);
  const owned = state.upgradesOwned;
  const isOwned = (id) => {
    if (!owned) return false;
    if (typeof owned.has === 'function') return owned.has(id);
    return !!owned[id];
  };
  items.forEach((u, i) => {
    const id = u.id ?? u.key ?? '';
    const name = u.name ?? u.title ?? id;
    const desc = u.description ?? u.desc ?? '';
    const cost = u.cost ?? u.price ?? 0;
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 210 + col * 290;
    const y = 185 + row * 150;
    const ownedIt = isOwned(id);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, x, y, 280, 130, 6);
    ctx.fill();
    ctx.strokeStyle = ownedIt ? '#58b368' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    txt(ctx, (i + 1) + '. ' + name, x + 10, y + 18, 15, '#ffffff');
    ctx.font = font(12, false);
    const descLines = wrapText(ctx, desc, 260);
    descLines.forEach((dl, di) => txt(ctx, dl, x + 10, y + 44 + di * 15, 12, '#c8c8c8', 'left', false));
    if (ownedIt) txt(ctx, 'OWNED', x + 10, y + 96, 13, '#7dff8a');
    else txt(ctx, 'COST ' + cost + ' pts', x + 10, y + 96, 13, '#ffb84d');
    txt(ctx, 'Press ' + (i + 1) + ' to buy', x + 10, y + 116, 11, '#c8c8c8', 'left', false);
  });
  txt(ctx, 'Enter — continue to next night · S — save · Esc — title', 640, 635, 13, '#c8c8c8', 'center');
}

function drawResults(ctx, state) {
  dim(ctx);
  panel(ctx, 240, 50, 800, 620);
  const survived = state.nightsSurvived ?? ((state.night || 2) - 1);
  otext(ctx, 'SURVIVED NIGHT ' + survived, 640, 110, 34, '#ffb84d', 'center');
  txt(ctx, 'Dawn breaks over Emberfall Vale. The camp still stands.', 640, 145, 14, '#c8c8c8', 'center');
  const p = state.player || {};
  const craftedCount = Object.values(state.crafted || {}).reduce((a, b) => a + (b || 0), 0);
  const gt = state.gatheredTotal || {};
  const statLines = [
    'Score this night: ' + (state.lastNightPoints ?? 0) + ' pts',
    'Total score: ' + (p.points ?? 0) + ' pts',
    'Wolves driven off: ' + (state.wolvesDriven ?? 0) + ' · slain: ' + (state.wolvesSlain ?? 0),
    'Wood gathered: ' + (gt.wood ?? 0) + ' · Crafted: ' + craftedCount,
    'Structures standing: ' + ((state.structures || []).length),
  ];
  statLines.forEach((l, i) => txt(ctx, l, 640, 185 + i * 26, 15, '#ffffff', 'center'));
  txt(ctx, 'SCORE PER NIGHT', 640, 340, 14, '#ffb84d', 'center');
  const history = state.scoreHistory || [];
  const maxPts = Math.max(1, ...history.map((h) => h.points ?? h.score ?? 0));
  const totalW = Math.max(70, history.length * 90);
  const startX = 640 - totalW / 2;
  const baseline = 530;
  history.forEach((h, i) => {
    const pts = h.points ?? h.score ?? 0;
    const bh = (pts / maxPts) * 150;
    const bx = startX + i * 90 + 10;
    ctx.fillStyle = '#f59e1b';
    ctx.fillRect(bx, baseline - bh, 70, bh);
    txt(ctx, String(pts), bx + 35, baseline - bh - 12, 13, '#ffffff', 'center');
    txt(ctx, 'Night ' + (h.night ?? i + 1), bx + 35, baseline + 14, 12, '#ffffff', 'center');
  });
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(startX - 10, baseline);
  ctx.lineTo(startX + totalW + 10, baseline);
  ctx.stroke();
  if ((state.night || 0) > 5) {
    txt(ctx, 'EMBERFALL VALE IS YOURS — you survived all five nights!', 640, 575, 15, '#ffb84d', 'center');
  } else {
    txt(ctx, 'Night ' + (state.night || 2) + ' comes at dusk — visit the shop first', 640, 575, 15, '#ffb84d', 'center');
  }
  txt(ctx, 'Press Enter for the shop · S to save · Esc for title', 640, 605, 13, '#ffffff', 'center');
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(40,0,0,0.65)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 180, 700, 360);
  const cold = state.gameOverReason === 'cold' || state.gameOverReason === 'freeze' || state.gameOverReason === 'warmth';
  otext(ctx, cold ? 'THE COLD TOOK ARKA' : 'ARKA FELL', 640, 250, 36, '#ff5555', 'center');
  const p = state.player || {};
  txt(ctx, 'Survived ' + (state.nightsSurvived ?? 0) + ' night(s) · Score ' + (p.points ?? 0), 640, 300, 15, '#ffffff', 'center');
  txt(ctx, 'The vale keeps its silence. The pines do not mourn.', 640, 340, 14, '#c8c8c8', 'center');
  txt(ctx, 'Press Enter to try again', 640, 390, 15, '#ffb84d', 'center');
  txt(ctx, 'Tip: keep the fire fed and the wall between you and the wolves.', 640, 425, 13, '#c8c8c8', 'center');
}

// ---- the render function ----
export function render(a, b) {
  // Accept the canvas context and the state in either order, and a
  // canvas element in place of its context.
  let state = null;
  let ctx = null;
  for (const arg of [a, b]) {
    if (!arg) continue;
    if (typeof arg.clearRect === 'function') ctx = arg;
    else if (typeof arg.getContext === 'function') ctx = arg.getContext('2d');
    else if (arg.player || arg.world) state = arg;
  }
  if (!state) state = (a && (a.player || a.world)) ? a : b;
  if (!state || !ctx) return;
  const time = state.time || 0;
  const clock = getClock(state.dayTime || 0, DAY_LENGTH);
  const world = state.world || {};
  const p = state.player || { x: 1200, y: 800 };
  const cam = state.camera || {};
  const camX = clamp(cam.x ?? (p.x - VIEW_W / 2), 0, Math.max(0, WORLD_W - VIEW_W));
  const camY = clamp(cam.y ?? (p.y - VIEW_H / 2), 0, Math.max(0, WORLD_H - VIEW_H));

  LBL = { ctx, camX, camY, list: [] };

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGround(ctx, state, camX, camY, clock, time);
  drawWorldObjects(ctx, state, camX, camY, clock, time);
  drawRabbit(ctx, state, camX, camY, time);
  drawTrader(ctx, state, camX, camY);
  for (const w of state.wolves || []) drawWolf(ctx, w, camX, camY, time);
  for (const b of state.bears || []) drawBear(ctx, b, camX, camY, time);
  drawPlayer(ctx, state, camX, camY, time);
  drawParticles(ctx, state, camX, camY, time);
  flushLabels();

  drawLighting(ctx, state, clock, camX, camY);

  if (state.mode === 'play') {
    const aim = state.aimAngle ?? p.aimAngle ?? 0;
    const ax = p.x - camX + Math.cos(aim) * 44;
    const ay = (p.y - 30) - camY + Math.sin(aim) * 44;
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (state.mode === 'play' || state.mode === 'build') drawHUD(ctx, state, clock);

  if (state.mode === 'title') drawTitle(ctx, state);
  else if (state.mode === 'pause') drawPause(ctx, state);
  else if (state.mode === 'build') drawBuild(ctx, state);
  else if (state.mode === 'shop') drawShop(ctx, state);
  else if (state.mode === 'results') drawResults(ctx, state);
  else if (state.mode === 'gameover') drawGameOver(ctx, state);

  LBL = null;
}

export const renderGame = render;
export const drawGame = render;
export const draw = render;
export default render;
