// Emberfall Vale — all drawing: world, beasts, Arka, lighting, HUD, screens.
// render(ctx, state, timeSec) paints one frame. Canvas art only, no network.

import {
  VIEW_W, VIEW_H, DAY_LENGTH_S, TOTAL_NIGHTS,
  GAME_TITLE, GAME_SUBTITLE, GATHERABLES, RECIPES, UPGRADES,
  EVENTS, OBJECTIVES, CONTROLS_TEXT,
} from './config.js';
import { clockPhase } from './world.js';

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;
const lightCtx = lightCanvas.getContext('2d');

// ---------- small helpers ----------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align, bold) {
  ctx.font = (bold === false ? '' : 'bold ') + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function otext(ctx, s, x, y, size, color, align) {
  ctx.font = 'bold ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function vis(cam, x, y, m) {
  return x > cam.x - m && x < cam.x + VIEW_W + m && y > cam.y - m && y < cam.y + VIEW_H + m;
}

// ---------- world labels ----------
// Labels are queued while the world is painted and flushed once, after
// every world graphic, so nothing can paint over an earlier label.

let labelQueue = [];
let placedRects = [];

const HUD_ZONES = [
  { x: 12, y: 12, w: 300, h: 128 },
  { x: VIEW_W - 312, y: 12, w: 300, h: 220 },
  { x: (VIEW_W - 520) / 2, y: 12, w: 520, h: 40 },
  { x: (VIEW_W - 520) / 2, y: 56, w: 520, h: 28 },
  { x: (VIEW_W - 420) / 2, y: VIEW_H - 250, w: 420, h: 90 },
  { x: (VIEW_W - 620) / 2, y: VIEW_H - 130, w: 620, h: 100 },
  { x: 0, y: VIEW_H - 22, w: VIEW_W, h: 22 },
];

function hits(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function addLabel(ctx, str, wx, wy, size, color, cam) {
  const sx = wx - cam.x;
  const sy = wy - cam.y;
  if (sx < -80 || sx > VIEW_W + 80 || sy < -40 || sy > VIEW_H + 40) return;
  ctx.font = 'bold ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  const w = ctx.measureText(str).width + 10;
  const h = size + 8;
  labelQueue.push({ str, sx, sy, w, h, size, color });
}

function flushLabels(ctx) {
  for (const l of labelQueue) {
    let rect = {
      x: clampNum(l.sx - l.w / 2, 8, VIEW_W - l.w - 8),
      y: clampNum(l.sy - l.h, 8, VIEW_H - l.h - 8),
      w: l.w,
      h: l.h,
    };
    let ok = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      let blocker = null;
      for (const z of HUD_ZONES) {
        if (hits(rect, z)) { blocker = z; break; }
      }
      if (!blocker) {
        for (const p of placedRects) {
          if (hits(rect, p)) { blocker = p; break; }
        }
      }
      if (!blocker) { ok = true; break; }
      const down = blocker.y + blocker.h + 4;
      if (down + rect.h <= VIEW_H - 8) {
        rect.y = down;
        continue;
      }
      const up = blocker.y - rect.h - 4;
      if (up >= 8) {
        rect.y = up;
        continue;
      }
      break;
    }
    if (!ok) continue;
    placedRects.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    otext(ctx, l.str, rect.x + rect.w / 2, rect.y + rect.h / 2, l.size, l.color, 'center');
  }
  labelQueue = [];
}

// ---------- palettes ----------

function palette(phase) {
  if (phase === 'night') {
    return {
      groundTop: '#26314e', groundBot: '#131a2c',
      pine: ['#1d3a2a', '#24452f', '#2b5240'], trunk: '#3a2a1c',
      grass: '#2c3a2c', river: '#22395c', birch: '#c8c8c8',
    };
  }
  if (phase === 'dusk') {
    return {
      groundTop: '#8a5f36', groundBot: '#6b4426',
      pine: ['#4a6a2f', '#557733', '#61863d'], trunk: '#5a3d26',
      grass: '#7a6a35', river: '#4a5f7a', birch: '#e0d8c8',
    };
  }
  if (phase === 'dawn') {
    return {
      groundTop: '#b89a4e', groundBot: '#8a7a38',
      pine: ['#5a7a35', '#678a3e', '#749a48'], trunk: '#6b4a2f',
      grass: '#8a8a3a', river: '#5a7a9a', birch: '#e8e0cc',
    };
  }
  return {
    groundTop: '#86b364', groundBot: '#5f9150',
    pine: ['#2f7a3a', '#3a9448', '#4aab58'], trunk: '#6b4a2f',
    grass: '#4e8f3a', river: '#3f7fc9', birch: '#f0ead8',
  };
}

// ---------- ground ----------

function drawGroundDetails(ctx, state, pal, time, cam) {
  const world = state.world;
  // River along the west edge.
  const river = world.river || [];
  if (river.length > 1) {
    ctx.strokeStyle = pal.river;
    ctx.lineWidth = river[0].w || 130;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(river[0].x, river[0].y);
    for (let i = 1; i < river.length; i++) ctx.lineTo(river[i].x, river[i].y);
    ctx.stroke();
    // Six moving shimmer curves on the water.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const yy = ((i * 280 + time * 24) % 1700) - 50;
      if (!vis(cam, 130, yy, 60)) continue;
      ctx.beginPath();
      ctx.arc(130, yy, 18, 0.3, 2.2);
      ctx.stroke();
    }
    // Fourteen bank stones down the bank.
    ctx.fillStyle = '#8a8f96';
    for (let i = 0; i < 14; i++) {
      const yy = 40 + i * 115;
      const xx = 215 + (i % 3) * 12;
      if (!vis(cam, xx, yy, 40)) continue;
      ctx.beginPath();
      ctx.ellipse(xx, yy, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Grass tufts: three strokes each.
  ctx.strokeStyle = pal.grass;
  ctx.lineWidth = 1.5;
  for (const t of world.grassTufts || []) {
    if (!vis(cam, t.x, t.y, 20)) continue;
    const s = t.s || 1;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x - 3 * s, t.y - 6 * s);
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x, t.y - 8 * s);
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + 3 * s, t.y - 6 * s);
    ctx.stroke();
  }
  // Flower dots.
  for (const f of world.flowers || []) {
    if (!vis(cam, f.x, f.y, 10)) continue;
    ctx.fillStyle = f.c || '#e74c3c';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- trees and pickups ----------

function drawPines(ctx, state, pal, time, cam) {
  for (const p of state.world.pines || []) {
    if (!vis(cam, p.x, p.y, 120)) continue;
    const h = p.h || 60;
    const lean = Math.sin(time * 0.6 + (p.sway || 0)) * 0.03 + (p.hits > 0 ? p.hits * 0.12 : 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(lean);
    if (p.kind === 'birch') {
      ctx.fillStyle = pal.birch;
      ctx.fillRect(-4, -h * 0.3, 8, h * 0.3);
      ctx.fillStyle = '#3a3a3a';
      ctx.fillRect(-4, -h * 0.22, 8, 2);
      ctx.fillRect(-4, -h * 0.12, 8, 2);
    } else {
      ctx.fillStyle = pal.trunk;
      ctx.fillRect(-4, -h * 0.3, 8, h * 0.3);
    }
    const tiers = [
      { base: -h * 0.25, apex: -h * 0.62, half: h * 0.42, c: pal.pine[0] },
      { base: -h * 0.5, apex: -h * 0.82, half: h * 0.33, c: pal.pine[1] },
      { base: -h * 0.72, apex: -h * 1.0, half: h * 0.24, c: pal.pine[2] },
    ];
    for (const t of tiers) {
      ctx.fillStyle = t.c;
      ctx.beginPath();
      ctx.moveTo(-t.half, t.base);
      ctx.lineTo(t.half, t.base);
      ctx.lineTo(0, t.apex);
      ctx.closePath();
      ctx.fill();
    }
    if (p.hits > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -h * 0.45, 16, 4);
    }
    ctx.restore();
    if (p.hits > 0 && p.hits < 3) {
      addLabel(ctx, (3 - p.hits) + ' hits left', p.x, p.y - h - 10, 11, '#ffe9a8', cam);
    }
  }
}

function drawRocks(ctx, state, cam) {
  for (const r of state.world.rocks || []) {
    if (!vis(cam, r.x, r.y, 60)) continue;
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8bcc2';
    ctx.beginPath();
    ctx.ellipse(r.x - r.r * 0.2, r.y - r.r * 0.25, r.r * 0.55, r.r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    if (r.hits > 0 && r.hits < 3) {
      addLabel(ctx, (3 - r.hits) + ' hits left', r.x, r.y - r.r - 10, 11, '#ffe9a8', cam);
    }
  }
}

function drawBushes(ctx, state, cam) {
  for (const b of state.world.bushes || []) {
    if (!vis(cam, b.x, b.y, 60)) continue;
    ctx.fillStyle = '#2c5a2e';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a7a3a';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.25, b.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = '#e0402e';
      const n = Math.min(5, b.berries);
      for (let i = 0; i < n; i++) {
        const a = i * 1.256;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * b.r * 0.45, b.y + Math.sin(a) * b.r * 0.45, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      addLabel(ctx, 'berries x' + b.berries, b.x, b.y - b.r - 10, 11, '#ffffff', cam);
    }
  }
}

function drawMushrooms(ctx, state, cam) {
  for (const m of state.world.mushrooms || []) {
    if (!vis(cam, m.x, m.y, 30)) continue;
    ctx.fillStyle = '#f0ead8';
    ctx.fillRect(m.x - 2, m.y - 8, 4, 8);
    ctx.fillStyle = '#e07830';
    ctx.beginPath();
    ctx.arc(m.x, m.y - 8, 7, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(m.x - 3, m.y - 11, 1.2, 0, Math.PI * 2);
    ctx.arc(m.x + 2, m.y - 13, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHerbs(ctx, state, cam) {
  ctx.strokeStyle = '#4e8f3a';
  ctx.lineWidth = 2;
  for (const hb of state.world.herbs || []) {
    if (!vis(cam, hb.x, hb.y, 30)) continue;
    ctx.beginPath();
    ctx.moveTo(hb.x, hb.y);
    ctx.lineTo(hb.x - 4, hb.y - 9);
    ctx.moveTo(hb.x, hb.y);
    ctx.lineTo(hb.x, hb.y - 11);
    ctx.moveTo(hb.x, hb.y);
    ctx.lineTo(hb.x + 4, hb.y - 9);
    ctx.stroke();
  }
}

function drawFlint(ctx, state, cam) {
  for (const f of state.world.flint || []) {
    if (!vis(cam, f.x, f.y, 30)) continue;
    ctx.fillStyle = '#4a4f55';
    ctx.beginPath();
    ctx.moveTo(f.x - 7, f.y + 4);
    ctx.lineTo(f.x, f.y - 7);
    ctx.lineTo(f.x + 7, f.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b8bcc2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 7);
    ctx.lineTo(f.x - 2, f.y + 2);
    ctx.stroke();
  }
}

function drawCabin(ctx, state, cam) {
  const c = state.world.cabin;
  if (!c || !vis(cam, c.x + c.w / 2, c.y + c.h / 2, 200)) return;
  const w = c.w || 150;
  const h = c.h || 110;
  const wallH = h * 0.72;
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(c.x, c.y, w, wallH);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + (wallH * i) / 4);
    ctx.lineTo(c.x + w, c.y + (wallH * i) / 4);
    ctx.stroke();
  }
  // Broken roof: dark triangle with a bite taken out of the right slope.
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath();
  ctx.moveTo(c.x - 10, c.y);
  ctx.lineTo(c.x + w + 10, c.y);
  ctx.lineTo(c.x + w / 2, c.y - 45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#26314e';
  ctx.beginPath();
  ctx.moveTo(c.x + w * 0.62, c.y - 18);
  ctx.lineTo(c.x + w * 0.85, c.y - 2);
  ctx.lineTo(c.x + w * 0.62, c.y);
  ctx.closePath();
  ctx.fill();
  // Door and two amber windows.
  ctx.fillStyle = '#241a12';
  ctx.fillRect(c.x + w / 2 - 13, c.y + wallH - 34, 26, 34);
  ctx.fillStyle = '#ffb84d';
  ctx.fillRect(c.x + 18, c.y + 16, 22, 16);
  ctx.fillRect(c.x + w - 40, c.y + 16, 22, 16);
  addLabel(ctx, 'RUINED CABIN', c.x + w / 2, c.y - 52, 12, '#ffffff', cam);
}

// ---------- structures and fire ----------

function drawStructures(ctx, state, cam) {
  const camp = state.world.camp;
  for (const s of state.structures || []) {
    if (!vis(cam, s.x, s.y, 90)) continue;
    const x = s.x;
    const y = s.y;
    if (s.id === 'leanto') {
      ctx.fillStyle = '#7a5230';
      ctx.beginPath();
      ctx.moveTo(x - 26, y);
      ctx.lineTo(x + 26, y);
      ctx.lineTo(x, y - 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8763e';
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x, y - 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4e8f3a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 20, y - 10);
      ctx.lineTo(x + 20, y - 10);
      ctx.moveTo(x - 13, y - 19);
      ctx.lineTo(x + 13, y - 19);
      ctx.stroke();
      addLabel(ctx, 'LEAN-TO', x, y - 40, 12, '#ffffff', cam);
    } else if (s.id === 'spikewall') {
      for (let i = 0; i < 5; i++) {
        const px = x - 24 + i * 12;
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(px - 3, y - 26, 6, 26);
        ctx.fillStyle = '#b8bcc2';
        ctx.beginPath();
        ctx.moveTo(px - 4, y - 26);
        ctx.lineTo(px + 4, y - 26);
        ctx.lineTo(px, y - 34);
        ctx.closePath();
        ctx.fill();
      }
      addLabel(ctx, 'SPIKE WALL', x, y - 44, 12, '#ffffff', cam);
    } else if (s.id === 'palisade') {
      for (let i = 0; i < 7; i++) {
        const px = x - 30 + i * 10;
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(px - 4, y - 30, 8, 30);
        ctx.beginPath();
        ctx.moveTo(px - 4, y - 30);
        ctx.lineTo(px + 4, y - 30);
        ctx.lineTo(px, y - 38);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#54371f';
      ctx.fillRect(x - 34, y - 18, 68, 5);
      addLabel(ctx, 'PALISADE', x, y - 48, 12, '#ffffff', cam);
    } else if (s.id === 'fishtrap') {
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 18, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 18, y);
      ctx.lineTo(x + 18, y);
      ctx.stroke();
      addLabel(ctx, 'FISH TRAP', x, y - 20, 12, '#ffffff', cam);
    } else if (s.id === 'snare') {
      ctx.strokeStyle = '#c8c8c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 6, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(x - 2, y - 6, 4, 12);
      addLabel(ctx, 'SNARE', x, y - 26, 12, '#ffffff', cam);
    } else if (s.id === 'watchtower') {
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x - 8, y - 40);
      ctx.moveTo(x + 14, y);
      ctx.lineTo(x + 8, y - 40);
      ctx.stroke();
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(x - 18, y - 46, 36, 6);
      ctx.fillStyle = '#3a2a1c';
      ctx.beginPath();
      ctx.moveTo(x - 22, y - 46);
      ctx.lineTo(x + 22, y - 46);
      ctx.lineTo(x, y - 62);
      ctx.closePath();
      ctx.fill();
      addLabel(ctx, 'WATCHTOWER', x, y - 72, 12, '#ffffff', cam);
    }
  }
  // Camp marker: red flag on a pole.
  if (camp && vis(cam, camp.x, camp.y, 90)) {
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(camp.x, camp.y);
    ctx.lineTo(camp.x, camp.y - 34);
    ctx.stroke();
    ctx.fillStyle = '#e0402e';
    ctx.beginPath();
    ctx.moveTo(camp.x, camp.y - 34);
    ctx.lineTo(camp.x + 20, camp.y - 28);
    ctx.lineTo(camp.x, camp.y - 22);
    ctx.closePath();
    ctx.fill();
    addLabel(ctx, 'CAMP', camp.x, camp.y - 44, 12, '#ffffff', cam);
  }
}

function drawFire(ctx, state, time, cam) {
  const fire = state.fire;
  if (!fire || !vis(cam, fire.x, fire.y, 120)) return;
  const x = fire.x;
  const y = fire.y;
  if (!fire.lit) {
    ctx.fillStyle = '#8a8f96';
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 16, y + Math.sin(a) * 10, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.ellipse(x, y, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    addLabel(ctx, 'FIRE PIT — press F (5 wood, 3 stone)', x, y - 30, 11, '#ffe9a8', cam);
    return;
  }
  const fuel = fire.fuel || 0;
  const frac = clampNum(fuel / 100, 0, 1);
  // Crossed logs.
  ctx.strokeStyle = '#5a3d26';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 2);
  ctx.lineTo(x + 16, y - 4);
  ctx.moveTo(x + 16, y + 2);
  ctx.lineTo(x - 16, y - 4);
  ctx.stroke();
  // Three layered flame teardrops, flickering.
  const flameH = 26 + frac * 26;
  const cols = ['#e0402e', '#f08c1e', '#ffe9a8'];
  for (let i = 0; i < 3; i++) {
    const flick = 1 + Math.sin(time * 7 + i * 2.1) * 0.1;
    const hh = flameH * flick * (1 - i * 0.22);
    const ww = (14 - i * 3.5) * (0.75 + frac * 0.5);
    ctx.fillStyle = cols[i];
    ctx.beginPath();
    ctx.moveTo(x, y - 6 - hh);
    ctx.bezierCurveTo(x + ww, y - 6 - hh * 0.55, x + ww * 0.7, y - 4, x, y - 4);
    ctx.bezierCurveTo(x - ww * 0.7, y - 4, x - ww, y - 6 - hh * 0.55, x, y - 6 - hh);
    ctx.fill();
  }
  // Ten rising embers.
  for (let i = 0; i < 10; i++) {
    const t = (time * 0.5 + i * 0.13) % 1;
    const ex = x + Math.sin(i * 7.3) * 14 * (1 - t);
    const ey = y - 10 - t * 46;
    ctx.fillStyle = 'rgba(255,154,60,' + (0.9 * (1 - t)).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(ex, ey, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fuel gauge under the fire.
  ctx.fillStyle = '#222222';
  ctx.fillRect(x - 34, y + 16, 68, 9);
  ctx.fillStyle = fuel > 35 ? '#f08c1e' : '#e0402e';
  ctx.fillRect(x - 34, y + 16, 68 * frac, 9);
  addLabel(ctx, 'FIRE ' + Math.round(fuel) + '%', x, y + 38, 11, '#ffe9a8', cam);
}

// ---------- characters ----------

function drawPlayer(ctx, state, time, cam) {
  // ARKA THE BARBARIAN: big muscled hero, fur cloak, a great double-headed
  // axe, mid-swing and leaning into it. About 78 pixels tall on screen.
  const p = state.player;
  if (!p || !p.alive) return;
  const x = p.x;
  const y = p.y;
  if (!vis(cam, x, y, 120)) return;
  const aim = state.aimAngle || 0;
  const ax = Math.cos(aim);
  const ay = Math.sin(aim);
  const moving = Math.abs(p.vx || 0) + Math.abs(p.vy || 0) > 1;
  const step = moving ? Math.sin(time * 8) * 3 : 0;
  const skin = '#d8a878';
  const skinDark = '#b88a5e';
  const fur = '#b8a888';
  const furDark = '#8a7a68';
  const leanX = ax * 6;
  const leanY = ay * 3;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Sturdy boots and thick legs: one foot forward into the swing.
  const hipY = y - 22;
  const frontFootX = x + ax * (12 + step);
  const backFootX = x - ax * (10 - step);
  ctx.strokeStyle = '#4a3524';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + ax * 4, hipY);
  ctx.lineTo(frontFootX, y - 4);
  ctx.moveTo(x - ax * 4, hipY);
  ctx.lineTo(backFootX, y - 4);
  ctx.stroke();
  ctx.fillStyle = '#3a2a1c';
  ctx.fillRect(frontFootX - 5, y - 8, 13, 8);
  ctx.fillRect(backFootX - 8, y - 8, 13, 8);
  // Bare muscled torso, broad shoulders, leaning and twisted with the swing.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 24);
  ctx.lineTo(x + 11, y - 24);
  ctx.lineTo(x + 15 + leanX, y - 50 + leanY);
  ctx.lineTo(x - 15 + leanX, y - 50 + leanY);
  ctx.closePath();
  ctx.fill();
  // Muscle shading: pecs and abs.
  ctx.strokeStyle = skinDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x - 5 + leanX, y - 42 + leanY, 5, 0.2, Math.PI - 0.2);
  ctx.arc(x + 6 + leanX, y - 42 + leanY, 5, 0.2, Math.PI - 0.2);
  ctx.moveTo(x - 7 + leanX, y - 33);
  ctx.lineTo(x + 7 + leanX, y - 33);
  ctx.moveTo(x - 6 + leanX, y - 28);
  ctx.lineTo(x + 6 + leanX, y - 28);
  ctx.stroke();
  // Leather belt with a brass buckle.
  ctx.fillStyle = '#5a3d26';
  ctx.fillRect(x - 12, y - 26, 24, 5);
  ctx.fillStyle = '#d8a838';
  ctx.fillRect(x - 3, y - 26, 6, 5);
  // Shaggy fur cloak draped over the back shoulder, clearly furry.
  const furX = x - ax * 9;
  const furY = y - 46;
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.moveTo(furX - 10, furY - 6);
  ctx.lineTo(furX + 8, furY - 8);
  ctx.lineTo(furX + 11, furY - 2);
  ctx.lineTo(furX + 7, furY + 4);
  ctx.lineTo(furX + 10, furY + 10);
  ctx.lineTo(furX + 4, furY + 14);
  ctx.lineTo(furX + 6, furY + 22);
  ctx.lineTo(furX, furY + 16);
  ctx.lineTo(furX - 5, furY + 22);
  ctx.lineTo(furX - 8, furY + 14);
  ctx.lineTo(furX - 12, furY + 16);
  ctx.lineTo(furX - 11, furY + 6);
  ctx.lineTo(furX - 13, furY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath();
  ctx.arc(furX - 2, furY - 2, 3, 0, Math.PI * 2);
  ctx.arc(furX + 4, furY + 6, 2.5, 0, Math.PI * 2);
  ctx.arc(furX - 4, furY + 12, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Head: wild dark mane, face, red headband with tails flying back.
  const hx = x + ax * 8;
  const hy = y - 60;
  ctx.fillStyle = '#2a2018';
  ctx.beginPath();
  ctx.moveTo(hx - 9, hy + 2);
  ctx.lineTo(hx - 12, hy - 8);
  ctx.lineTo(hx - 6, hy - 6);
  ctx.lineTo(hx - 8, hy - 14);
  ctx.lineTo(hx - 1, hy - 10);
  ctx.lineTo(hx + 2, hy - 16);
  ctx.lineTo(hx + 7, hy - 10);
  ctx.lineTo(hx + 11, hy - 12);
  ctx.lineTo(hx + 9, hy - 4);
  ctx.lineTo(hx + 10, hy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(hx, hy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(hx - 9, hy - 4, 18, 3);
  ctx.beginPath();
  ctx.moveTo(hx - 9, hy - 3);
  ctx.lineTo(hx - 9 - ax * 10 - 4, hy - 1);
  ctx.lineTo(hx - 9, hy + 1);
  ctx.closePath();
  ctx.fill();
  // Eyes looking toward the aim.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(hx - 3 + ax * 2, hy - 1 + ay * 1.5, 1.4, 0, Math.PI * 2);
  ctx.arc(hx + 3 + ax * 2, hy - 1 + ay * 1.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Thick front arm to the axe haft.
  const grip1X = x + ax * 26;
  const grip1Y = y - 44 + ay * 10;
  ctx.strokeStyle = skin;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 13 + leanX, y - 46 + leanY);
  ctx.lineTo(grip1X, grip1Y);
  ctx.stroke();
  if (p.torch) {
    // Off hand holds the torch out to the back side.
    const ox = x - ax * 18;
    const oy = y - 38 + ay * 4;
    ctx.strokeStyle = skin;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 11 + leanX, y - 44 + leanY);
    ctx.lineTo(ox, oy);
    ctx.stroke();
    const tx2 = ox - ax * 12;
    const ty2 = oy - 16;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(tx2, ty2);
    ctx.stroke();
    const fl = 1 + Math.sin(time * 9) * 0.15;
    ctx.fillStyle = '#f08c1e';
    ctx.beginPath();
    ctx.arc(tx2, ty2, 6 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(tx2, ty2, 3.5 * fl, 0, Math.PI * 2);
    ctx.fill();
  } else if ((p.axeLevel || 0) > 0) {
    // Two-handed grip on the haft.
    const grip2X = x + ax * 18;
    const grip2Y = y - 36 + ay * 8;
    ctx.strokeStyle = skin;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 11 + leanX, y - 44 + leanY);
    ctx.lineTo(grip2X, grip2Y);
    ctx.stroke();
  }
  // The great double-headed axe: long haft, two great crescent blades.
  if ((p.axeLevel || 0) > 0) {
    const ha = aim - 0.5;
    const bx = x + ax * 6;
    const by = y - 34;
    const tx = bx + Math.cos(ha) * 56;
    const ty = by + Math.sin(ha) * 56;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(ha) * 8, by - Math.sin(ha) * 8);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    for (const side of [1, -1]) {
      const ba = ha + side * Math.PI / 2;
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.arc(tx, ty, 17, ba - 1.0, ba + 1.0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8a8f96';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(ha) * 4, ty + Math.sin(ha) * 4);
    ctx.lineTo(tx + Math.cos(ha) * 12, ty + Math.sin(ha) * 12);
    ctx.lineTo(tx + Math.cos(ha - 0.4) * 4, ty + Math.sin(ha - 0.4) * 4);
    ctx.closePath();
    ctx.fill();
  }
  // Swing arc while attacking.
  if ((p.swing || 0) > 0.05) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 30, 40, aim - 0.9, aim + 0.9);
    ctx.stroke();
  }
  // Red flash when hurt.
  if ((p.hurtFlash || 0) > 0) {
    ctx.fillStyle = 'rgba(224,64,46,' + Math.min(0.6, p.hurtFlash).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y - 34, 28, 0, Math.PI * 2);
    ctx.fill();
  }
  addLabel(ctx, 'ARKA', x, y - 84, 12, '#ffffff', cam);
}

function moodColor(mood) {
  if (mood === 'LUNGING') return '#ff5a4a';
  if (mood === 'HOWLING') return '#ff9a3c';
  return '#f0b8c8';
}

function drawWolf(ctx, w, time, cam) {
  const s = w.drawScale || 1;
  const x = w.x;
  const y = w.y;
  if (!vis(cam, x, y, 120 * s)) return;
  const coat = w.coat || w.color || '#777777';
  const belly = w.belly || '#cccccc';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8 * s, 26 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Four legs with a run animation.
  ctx.strokeStyle = coat;
  ctx.lineWidth = 3 * s;
  for (let i = 0; i < 4; i++) {
    const lx = x + (-16 + i * 10.5) * s;
    const sw = Math.sin(time * 10 + i * 1.7) * 4 * s;
    ctx.beginPath();
    ctx.moveTo(lx, y + 4 * s);
    ctx.lineTo(lx + sw, y + 12 * s);
    ctx.stroke();
  }
  // Tail.
  ctx.strokeStyle = coat;
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 20 * s, y - 2 * s);
  ctx.lineTo(x - 34 * s, y - 10 * s);
  ctx.stroke();
  // Long low body and belly patch. The wolf faces right.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(x, y, 22 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x + 2 * s, y + 5 * s, 14 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head, ears, snout.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.arc(x + 24 * s, y - 8 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 18 * s, y - 14 * s);
  ctx.lineTo(x + 20 * s, y - 21 * s);
  ctx.lineTo(x + 24 * s, y - 15 * s);
  ctx.closePath();
  ctx.moveTo(x + 26 * s, y - 15 * s);
  ctx.lineTo(x + 29 * s, y - 22 * s);
  ctx.lineTo(x + 31 * s, y - 14 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x + 32 * s, y - 5 * s, 6 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x + 37 * s, y - 6 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Glowing red eyes.
  ctx.fillStyle = 'rgba(255,40,20,0.35)';
  ctx.beginPath();
  ctx.arc(x + 27 * s, y - 10 * s, 4.5 * s, 0, Math.PI * 2);
  ctx.arc(x + 21 * s, y - 11 * s, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff2e1e';
  ctx.beginPath();
  ctx.arc(x + 27 * s, y - 10 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.arc(x + 21 * s, y - 11 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();
  if ((w.flash || 0) > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, w.flash * 0.5).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Health bar when hurt.
  if ((w.health || 0) < (w.maxHealth || 0)) {
    const bw = 40 * s;
    ctx.fillStyle = '#222222';
    ctx.fillRect(x - bw / 2, y - 26 * s, bw, 5);
    ctx.fillStyle = '#e0402e';
    ctx.fillRect(x - bw / 2, y - 26 * s, bw * clampNum(w.health / w.maxHealth, 0, 1), 5);
  }
  addLabel(ctx, (w.name || 'Wolf') + ' — ' + (w.mood || ''), x, y - 30 * s - 6, 13, moodColor(w.mood), cam);
  if (w.mood === 'LUNGING') {
    addLabel(ctx, 'LUNGE! dodge now', x, y - 30 * s + 12, 12, '#ff5a4a', cam);
  }
}

function drawBear(ctx, b, time, cam) {
  const s = b.drawScale || 3.75;
  const x = b.x;
  const y = b.y;
  if (!vis(cam, x, y, 140 * s)) return;
  const coat = b.coat || '#4a2f1d';
  const belly = b.belly || '#8a6a48';
  // Heavy ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 10 * s, 34 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Thick legs with claws.
  ctx.strokeStyle = coat;
  ctx.lineWidth = 6 * s;
  for (let i = 0; i < 4; i++) {
    const lx = x + (-20 + i * 13) * s;
    ctx.beginPath();
    ctx.moveTo(lx, y + 2 * s);
    ctx.lineTo(lx, y + 10 * s);
    ctx.stroke();
    ctx.fillStyle = '#e8e0cc';
    ctx.beginPath();
    ctx.moveTo(lx - 2 * s, y + 10 * s);
    ctx.lineTo(lx + 2 * s, y + 10 * s);
    ctx.lineTo(lx, y + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Big body with a shoulder hump.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(x, y, 22 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 12 * s, y - 9 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x + 2 * s, y + 5 * s, 15 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Large head with snout and small ears.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.arc(x + 27 * s, y - 12 * s, 12.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 20 * s, y - 22 * s, 3.5 * s, 0, Math.PI * 2);
  ctx.arc(x + 31 * s, y - 23 * s, 3.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x + 36 * s, y - 7 * s, 8 * s, 5.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x + 42 * s, y - 8 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.arc(x + 29 * s, y - 14 * s, 1.8 * s, 0, Math.PI * 2);
  ctx.fill();
  if ((b.flash || 0) > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, b.flash * 0.5).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  addLabel(ctx, 'BRUNA — ' + (b.mood || 'WATCHING'), x, y - 30 * s - 6, 13, '#ffb84d', cam);
}

function drawTrader(ctx, state, time, cam) {
  const t = state.trader;
  if (!t || !t.arrived) return;
  const x = t.x;
  const y = t.y;
  if (!vis(cam, x, y, 90)) return;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Purple robe.
  ctx.fillStyle = '#6a4a8a';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 30);
  ctx.lineTo(x + 8, y - 30);
  ctx.lineTo(x + 12, y);
  ctx.lineTo(x - 12, y);
  ctx.closePath();
  ctx.fill();
  // Head, grey beard, wide purple hat.
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath();
  ctx.arc(x, y - 36, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8c8c8';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 32);
  ctx.lineTo(x + 6, y - 32);
  ctx.lineTo(x, y - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#54386e';
  ctx.beginPath();
  ctx.ellipse(x, y - 42, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 44, 7, Math.PI, 0);
  ctx.fill();
  addLabel(ctx, 'OLD FEN — TRADER', x, y - 56, 12, '#d8b8ff', cam);
}

function drawTraderBubble(ctx, state, cam) {
  const t = state.trader;
  if (!t || !t.arrived || (t.barkTime || 0) <= 0 || !t.bark) return;
  const tx = t.x - cam.x;
  const ty = t.y - cam.y;
  ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
  const w = Math.max(250, ctx.measureText(t.bark).width + 24);
  const h = 34;
  const bx = clampNum(tx - w / 2, 8, VIEW_W - w - 8);
  const by = clampNum(ty - 90, 60, VIEW_H - h - 8);
  ctx.fillStyle = '#f5ead0';
  rr(ctx, bx, by, w, h, 8);
  ctx.fill();
  ctx.fillStyle = '#f5ead0';
  ctx.beginPath();
  ctx.moveTo(tx - 8, by + h - 2);
  ctx.lineTo(tx + 8, by + h - 2);
  ctx.lineTo(tx, Math.min(ty - 50, by + h + 14));
  ctx.closePath();
  ctx.fill();
  text(ctx, t.bark, bx + w / 2, by + h / 2, 12, '#222222', 'center', false);
}

function drawRabbit(ctx, state, time, cam) {
  const r = state.rabbit;
  if (!r) return;
  const x = r.x;
  const y = r.y;
  if (!vis(cam, x, y, 60)) return;
  const hop = -Math.abs(Math.sin(time * 5 + x)) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 9, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8a882';
  ctx.beginPath();
  ctx.ellipse(x, y + hop, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 8, y - 8 + hop, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8a882';
  ctx.beginPath();
  ctx.ellipse(x + 5, y - 18 + hop, 2.5, 6, -0.2, 0, Math.PI * 2);
  ctx.ellipse(x + 10, y - 18 + hop, 2.5, 6, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x + 10, y - 9 + hop, 1.2, 0, Math.PI * 2);
  ctx.fill();
  addLabel(ctx, 'PIP', x, y - 26 + hop, 11, '#ffffff', cam);
}

function drawParticles(ctx, state, time, cam) {
  for (const p of state.particles || []) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    const kind = p.kind || p.type || '';
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(122,168,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 4, sy + 10);
      ctx.stroke();
    } else if (kind === 'firefly') {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(time * 3 + p.x));
      ctx.fillStyle = 'rgba(200,255,90,' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size || 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'leaf') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(time + p.x);
      ctx.fillStyle = '#4e8f3a';
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    } else if (kind === 'ember') {
      const a = clampNum(p.life == null ? 1 : p.life, 0, 1);
      ctx.fillStyle = 'rgba(255,154,60,' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'chop') {
      ctx.fillStyle = '#8a6a3a';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }
}

// ---------- lighting ----------

function punch(c, x, y, r, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function drawLighting(ctx, state, clock, time, cam) {
  const darkness = 1 - clock.daylight;
  if (darkness < 0.05) return;
  lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.fillStyle = 'rgba(8,12,28,' + (0.82 * darkness).toFixed(3) + ')';
  lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
  lightCtx.globalCompositeOperation = 'destination-out';
  if (state.fire && state.fire.lit) {
    const fx = state.fire.x - cam.x;
    const fy = state.fire.y - cam.y;
    punch(lightCtx, fx, fy, 150 + ((state.fire.fuel || 0) / 100) * 130, 0.98);
  }
  const px = state.player.x - cam.x;
  const py = state.player.y - cam.y;
  const owned = state.upgradesOwned && state.upgradesOwned.has && state.upgradesOwned.has('longtorch');
  const pr = state.player.torch ? (owned ? 190 : 120) : 55;
  punch(lightCtx, px, py, pr, 0.75);
  punch(lightCtx, VIEW_W - 140, 80, 90, 0.5);
  ctx.drawImage(lightCanvas, 0, 0);
  if (state.fire && state.fire.lit) {
    const fx = state.fire.x - cam.x;
    const fy = state.fire.y - cam.y;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 220);
    g.addColorStop(0, 'rgba(255,140,40,0.20)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 220, fy - 220, 440, 440);
  }
}

function drawAim(ctx, state, cam) {
  const aim = state.aimAngle || 0;
  const ax = state.player.x - cam.x + Math.cos(aim) * 44;
  const ay = state.player.y - cam.y + Math.sin(aim) * 44;
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, 8, 0, Math.PI * 2);
  ctx.stroke();
}

// ---------- HUD ----------

function objectiveLines(state) {
  const out = [];
  const objs = state.objectives;
  if (Array.isArray(objs)) {
    for (const o of objs) {
      out.push({ label: o.label || o.id, target: o.target || 1, progress: o.progress || 0 });
    }
  } else if (objs) {
    for (const def of OBJECTIVES) {
      const o = objs[def.id] || {};
      out.push({ label: def.label, target: def.target, progress: o.progress || 0 });
    }
  } else {
    for (const def of OBJECTIVES) out.push({ label: def.label, target: def.target, progress: 0 });
  }
  return out;
}

function threatLines(state) {
  const lines = [];
  const p = state.player;
  for (const w of state.wolves || []) {
    if (w.dead || w.drivenOff) continue;
    const d = Math.round(Math.hypot(w.x - p.x, w.y - p.y) / 10);
    lines.push({ str: (w.name || 'Wolf') + ' — ' + (w.mood || '') + ' · ' + d + ' m', hot: w.mood === 'LUNGING' });
  }
  for (const b of state.bears || []) {
    if (b.dead || b.drivenOff) continue;
    const d = Math.round(Math.hypot(b.x - p.x, b.y - p.y) / 10);
    lines.push({ str: 'BRUNA — ' + (b.mood || 'WATCHING') + ' · ' + d + ' m', hot: false });
  }
  return lines;
}

function eventOf(state) {
  if (!state.event) return null;
  if (typeof state.event === 'string') {
    return EVENTS.find((e) => e.id === state.event) || null;
  }
  return state.event;
}

function drawHUD(ctx, state, clock, time, cam) {
  const p = state.player;
  // Top-left stats panel.
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  rr(ctx, 12, 12, 300, 128, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'DAY ' + state.night + ' — ' + String(clock.phase).toUpperCase(), 24, 32, 15, '#f5b942');
  text(ctx, 'SCORE ' + p.points + ' · NIGHTS ' + (state.nightsSurvived || 0) + '/' + TOTAL_NIGHTS, 24, 54, 12, '#ffffff');
  const bars = [
    { label: 'HEALTH', v: p.health, c: p.health < 30 ? '#ff2e1e' : '#e0402e' },
    { label: 'HUNGER', v: p.hunger, c: '#f08c1e' },
    { label: 'WARMTH', v: p.warmth, c: '#3f9be0' },
  ];
  for (let i = 0; i < 3; i++) {
    const b = bars[i];
    const by = 66 + i * 22;
    ctx.fillStyle = '#222222';
    ctx.fillRect(24, by, 276, 18);
    ctx.fillStyle = b.c;
    ctx.fillRect(24, by, 276 * clampNum(b.v / 100, 0, 1), 18);
    text(ctx, b.label, 30, by + 9, 10, '#ffffff');
    text(ctx, String(Math.round(b.v)), 292, by + 9, 11, '#ffffff', 'right');
  }
  // Sun/moon dial.
  ctx.fillStyle = '#10141c';
  ctx.beginPath();
  ctx.arc(288, 32, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 2;
  ctx.stroke();
  const night = clock.phase === 'night';
  ctx.fillStyle = night ? '#e8e8e8' : '#f5b942';
  ctx.beginPath();
  ctx.arc(288 + Math.cos(clock.angle) * 11, 32 + Math.sin(clock.angle) * 11, 4, 0, Math.PI * 2);
  ctx.fill();
  // Top-right objectives panel.
  const objs = objectiveLines(state);
  const threats = threatLines(state);
  const panelX = VIEW_W - 312;
  let py = 30;
  const objY = [];
  for (let i = 0; i < objs.length; i++) { objY.push(py + 22 + i * 20); }
  const wolvesHeaderY = py + 22 + objs.length * 20 + 14;
  const wolfY = [];
  for (let i = 0; i < Math.max(1, threats.length); i++) wolfY.push(wolvesHeaderY + 22 + i * 20);
  const panelH = (threats.length > 0 ? wolfY[wolfY.length - 1] : wolvesHeaderY + 22) + 16 - 12;
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  rr(ctx, panelX, 12, 300, panelH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'OBJECTIVES', panelX + 12, 30, 13, '#f5b942');
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    const done = o.progress >= o.target;
    text(ctx, done ? '✓' : '○', panelX + 12, objY[i], 12, done ? '#7ddb7d' : '#bbbbbb');
    text(ctx, o.label + ' ' + o.progress + '/' + o.target, panelX + 30, objY[i], 12, done ? '#7ddb7d' : '#ffffff', 'left', false);
  }
  text(ctx, 'WOLVES NEAR', panelX + 12, wolvesHeaderY, 13, '#f0a8a0');
  if (threats.length === 0) {
    text(ctx, 'No wolves near — yet', panelX + 12, wolvesHeaderY + 22, 12, '#bbbbbb', 'left', false);
  } else {
    for (let i = 0; i < threats.length; i++) {
      text(ctx, threats[i].str, panelX + 12, wolfY[i], 12, threats[i].hot ? '#ff5a4a' : '#ffffff', 'left', false);
    }
  }
  // Event banner.
  const ev = eventOf(state);
  if (ev) {
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    rr(ctx, (VIEW_W - 520) / 2, 12, 520, 40, 8);
    ctx.fill();
    ctx.strokeStyle = ev.color || '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, ev.name + ' — ' + ev.desc, VIEW_W / 2, 32, 14, ev.color || '#ffffff', 'center');
  }
  // Low-stat warnings, one at a time, highest priority first.
  let warn = null;
  let warnColor = '#ff5a4a';
  if (p.health < 30) {
    warn = 'LOW HEALTH — eat or bandage!';
    warnColor = '#ff5a4a';
  } else if (p.hunger < 30) {
    warn = 'HUNGRY — press Q to eat berries';
    warnColor = '#ff9a3c';
  } else if (state.fire && state.fire.lit && (state.fire.fuel || 0) < 25) {
    warn = 'FIRE DYING — feed it with wood!';
    warnColor = '#ff9a3c';
  }
  if (warn) otext(ctx, warn, VIEW_W / 2, 70, 14, warnColor, 'center');
  // Inventory bar.
  const invIds = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs'];
  ctx.fillStyle = 'rgba(10,14,20,0.82)';
  rr(ctx, 330, 600, 620, 80, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const id = invIds[i];
    const g = GATHERABLES.find((x) => x.id === id) || { name: id, icon: '?', color: '#888888' };
    const sx = 356 + i * 72;
    const sy = 608;
    ctx.fillStyle = '#1a2028';
    rr(ctx, sx, sy, 64, 64, 6);
    ctx.fill();
    ctx.strokeStyle = state.selectedSlot === i ? '#f5b942' : '#444444';
    ctx.lineWidth = state.selectedSlot === i ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(sx + 32, sy + 16, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, g.icon, sx + 32, sy + 16, 12, '#ffffff', 'center');
    text(ctx, g.name, sx + 32, sy + 36, 10, '#ffffff', 'center', false);
    text(ctx, String(p.inventory[id] || 0), sx + 32, sy + 52, 13, '#f5b942', 'center');
    text(ctx, String(i + 1), sx + 6, sy + 10, 9, '#bbbbbb', 'left', false);
  }
  text(ctx, 'Resin ' + (p.inventory.resin || 0) + ' · Bone ' + (p.inventory.bone || 0) + ' · Pelts ' + (p.pelts || 0) + ' · Meals ' + (state.meals || 0),
    VIEW_W / 2, 690, 12, '#f5b942', 'center', false);
  // Controls bar.
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, VIEW_H - 22, VIEW_W, 22);
  text(ctx, CONTROLS_TEXT, VIEW_W / 2, VIEW_H - 11, 12, '#cfd4dc', 'center', false);
  // Toasts.
  for (let i = 0; i < (state.toasts || []).length; i++) {
    const t = state.toasts[i];
    const ty = VIEW_H - 190 - i * 30;
    let a = 1;
    if (t.life != null && t.maxLife) a = clampNum(t.life / t.maxLife, 0, 1);
    else if (t.life != null) a = clampNum(t.life, 0, 1);
    else if (t.t != null) a = clampNum(t.t / (t.max || 5), 0, 1);
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    rr(ctx, (VIEW_W - 420) / 2, ty, 420, 24, 12);
    ctx.fill();
    text(ctx, t.text || t.msg || '', VIEW_W / 2, ty + 12, 13, t.color || '#ffffff', 'center');
    ctx.restore();
  }
}

// ---------- screens ----------

function dim(ctx, color) {
  ctx.fillStyle = color || 'rgba(6,8,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, x, y, w, h, border) {
  ctx.fillStyle = 'rgba(12,16,22,0.94)';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = border || '#c8a86a';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function wrapLines(s, maxChars) {
  const words = String(s || '').split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = (cur + ' ' + w).trim();
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function costText(cost) {
  const parts = [];
  for (const g of GATHERABLES) {
    if (cost && cost[g.id]) parts.push(cost[g.id] + ' ' + String(g.name).toLowerCase());
  }
  return parts.join(' · ') || 'Free';
}

function canAfford(state, cost) {
  for (const id of Object.keys(cost || {})) {
    if ((state.player.inventory[id] || 0) < cost[id]) return false;
  }
  return true;
}

function drawTitle(ctx, state) {
  dim(ctx);
  panel(ctx, 240, 70, 800, 580, '#c8a86a');
  otext(ctx, GAME_TITLE, VIEW_W / 2, 130, 52, '#f5b942', 'center');
  text(ctx, GAME_SUBTITLE, VIEW_W / 2, 175, 18, '#ffffff', 'center', false);
  text(ctx, 'Arka, a young forager, is stranded in Emberfall Vale.', VIEW_W / 2, 210, 14, '#dddddd', 'center', false);
  text(ctx, 'Chop by day. Build at dusk. Hold the firelight all night.', VIEW_W / 2, 232, 14, '#dddddd', 'center', false);
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, 268, 15, '#f5b942', 'center');
  const lines = [
    'WASD / arrows — move Arka',
    'Click — chop pines, mine stone, fight wolves',
    'E gather · Q eat · F campfire (5 wood, 3 stone)',
    'B crafting · 1–8 select a slot · S save',
    'P pause · M mute',
  ];
  for (let i = 0; i < lines.length; i++) {
    text(ctx, lines[i], VIEW_W / 2, 292 + i * 22, 13, '#ffffff', 'center', false);
  }
  text(ctx, 'SAVE SLOTS', VIEW_W / 2, 414, 15, '#f5b942', 'center');
  const saves = state.saves || [];
  for (let i = 0; i < 3; i++) {
    const cx = 275 + i * 250;
    ctx.fillStyle = '#1a2028';
    rr(ctx, cx, 430, 230, 64, 8);
    ctx.fill();
    ctx.strokeStyle = '#555555';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, 'SLOT ' + (i + 1), cx + 12, 448, 12, '#f5b942');
    const sv = saves[i];
    if (sv && sv.night != null) {
      text(ctx, 'Night ' + sv.night + ' · ' + (sv.points || 0) + ' pts', cx + 12, 468, 12, '#ffffff', 'left', false);
      if (sv.date) text(ctx, String(sv.date), cx + 12, 486, 11, '#bbbbbb', 'left', false);
    } else {
      text(ctx, 'Empty — new game', cx + 12, 468, 12, '#bbbbbb', 'left', false);
    }
  }
  text(ctx, 'Press ENTER to start a new game', VIEW_W / 2, 530, 15, '#f5b942', 'center');
  text(ctx, 'All art drawn on canvas · All sound synthesized with WebAudio · No network', VIEW_W / 2, 575, 12, '#bbbbbb', 'center', false);
  text(ctx, 'A make.fun entry — Emberfall Vale', VIEW_W / 2, 600, 12, '#bbbbbb', 'center', false);
}

function drawPause(ctx, state) {
  dim(ctx);
  panel(ctx, 440, 220, 400, 280, '#c8a86a');
  otext(ctx, 'PAUSED', VIEW_W / 2, 262, 34, '#f5b942', 'center');
  text(ctx, 'Night ' + state.night + ' · Score ' + state.player.points, VIEW_W / 2, 300, 14, '#ffffff', 'center', false);
  text(ctx, 'WASD move · Click chop/fight · E gather · Q eat', VIEW_W / 2, 330, 13, '#dddddd', 'center', false);
  text(ctx, 'The wolves wait. The fire does not.', VIEW_W / 2, 360, 13, '#dddddd', 'center', false);
  text(ctx, 'Press P to resume', VIEW_W / 2, 400, 14, '#f5b942', 'center');
}

function drawBuild(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600, '#c8a86a');
  text(ctx, 'CRAFTING — 12 CRAFTABLES', VIEW_W / 2, 100, 26, '#f5b942', 'center');
  text(ctx, 'Crafting keeps Arka alive — each craft is worth 40 points', VIEW_W / 2, 128, 13, '#bbbbbb', 'center', false);
  for (let i = 0; i < RECIPES.length; i++) {
    const r = RECIPES[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 210 + col * 290;
    const cy = 150 + row * 100;
    const afford = canAfford(state, r.cost);
    const built = state.crafted && state.crafted[r.id] > 0;
    ctx.fillStyle = '#141a20';
    rr(ctx, cx, cy, 280, 92, 8);
    ctx.fill();
    ctx.strokeStyle = afford ? '#4caf50' : '#555555';
    ctx.lineWidth = afford ? 2 : 1;
    ctx.stroke();
    text(ctx, (i + 1) + '. ' + r.name, cx + 12, cy + 18, 14, '#ffffff');
    if (built) text(ctx, 'BUILT', cx + 268, cy + 18, 11, '#7ddb7d', 'right');
    const descLines = wrapLines(r.desc, 34);
    for (let j = 0; j < descLines.length; j++) {
      text(ctx, descLines[j], cx + 12, cy + 40 + j * 15, 11, '#dddddd', 'left', false);
    }
    text(ctx, costText(r.cost), cx + 12, cy + 78, 12, afford ? '#7ddb7d' : '#ff7a6a', 'left', false);
  }
  text(ctx, 'Click a card or press its number to craft · B to close', VIEW_W / 2, 580, 13, '#bbbbbb', 'center', false);
}

function drawShop(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600, '#c8a86a');
  text(ctx, "DAWN SHOP — OLD FEN'S WARES", VIEW_W / 2, 100, 26, '#f5b942', 'center');
  text(ctx, 'Survived night ' + (state.nightsSurvived || 0) + ' · Pelts ' + (state.player.pelts || 0) + ' · Points ' + state.player.points,
    VIEW_W / 2, 128, 14, '#ffffff', 'center', false);
  text(ctx, 'Old Fen takes pelts and points — his wares keep you alive', VIEW_W / 2, 152, 13, '#bbbbbb', 'center', false);
  const items = state.shopItems && state.shopItems.length ? state.shopItems : UPGRADES;
  for (let i = 0; i < items.length; i++) {
    const u = items[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 210 + col * 290;
    const cy = 175 + row * 145;
    const owned = state.upgradesOwned && state.upgradesOwned.has && state.upgradesOwned.has(u.id);
    const afford = state.player.points >= (u.cost || 0);
    ctx.fillStyle = '#141a20';
    rr(ctx, cx, cy, 280, 130, 8);
    ctx.fill();
    ctx.strokeStyle = owned ? '#4caf50' : (afford ? '#4caf50' : '#555555');
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, (i + 1) + '. ' + u.name, cx + 12, cy + 22, 15, '#ffffff');
    const descLines = wrapLines(u.desc, 34);
    for (let j = 0; j < descLines.length; j++) {
      text(ctx, descLines[j], cx + 12, cy + 48 + j * 15, 12, '#dddddd', 'left', false);
    }
    if (owned) {
      text(ctx, 'OWNED', cx + 12, cy + 100, 14, '#7ddb7d');
    } else {
      text(ctx, (u.cost || 0) + ' pts', cx + 12, cy + 100, 14, afford ? '#f5b942' : '#ff7a6a');
      text(ctx, 'Press ' + (i + 1) + ' to buy', cx + 12, cy + 118, 11, '#bbbbbb', 'left', false);
    }
  }
  text(ctx, 'Press the card’s number to buy · Enter to start the next night', VIEW_W / 2, 500, 13, '#bbbbbb', 'center', false);
}

function drawResults(ctx, state) {
  dim(ctx);
  panel(ctx, 240, 50, 800, 620, '#c8a86a');
  const survived = state.nightsSurvived || 0;
  otext(ctx, 'SURVIVED NIGHT ' + survived, VIEW_W / 2, 110, 34, '#f5b942', 'center');
  text(ctx, 'Dawn breaks over Emberfall Vale. The camp still stands.', VIEW_W / 2, 150, 14, '#dddddd', 'center', false);
  let craftedCount = 0;
  for (const k of Object.keys(state.crafted || {})) craftedCount += state.crafted[k] || 0;
  const structures = (state.structures || []).length + (state.fire && state.fire.lit ? 1 : 0);
  const statLines = [
    'Score this night: ' + (state.lastNightPoints || 0) + ' pts',
    'Total score: ' + state.player.points + ' pts',
    'Wolves driven off: ' + (state.wolvesDriven || 0) + ' · slain: ' + (state.wolvesSlain || 0),
    'Wood gathered: ' + ((state.gatheredTotal || {}).wood || 0) + ' · Crafted: ' + craftedCount,
    'Structures standing: ' + structures,
  ];
  for (let i = 0; i < statLines.length; i++) {
    text(ctx, statLines[i], VIEW_W / 2, 190 + i * 26, 14, '#ffffff', 'center', false);
  }
  text(ctx, 'SCORE PER NIGHT', VIEW_W / 2, 340, 14, '#f5b942', 'center');
  const hist = state.scoreHistory || [];
  const maxPts = Math.max.apply(null, hist.map((h) => h.points || 0).concat([1]));
  const baseline = 540;
  const barW = 70;
  const gap = 20;
  const totalW = hist.length * barW + Math.max(0, hist.length - 1) * gap;
  let bx = VIEW_W / 2 - totalW / 2;
  for (const h of hist) {
    const bh = Math.max(8, ((h.points || 0) / maxPts) * 150);
    ctx.fillStyle = '#f5a623';
    ctx.fillRect(bx, baseline - bh, barW, bh);
    text(ctx, String(h.points || 0), bx + barW / 2, baseline - bh - 12, 12, '#ffffff', 'center');
    text(ctx, 'Night ' + h.night, bx + barW / 2, baseline + 16, 11, '#ffffff', 'center', false);
    bx += barW + gap;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(VIEW_W / 2 - totalW / 2 - 20, baseline, totalW + 40, 2);
  if (state.night > 5) {
    text(ctx, 'The vale is yours — five nights survived!', VIEW_W / 2, 600, 14, '#f5b942', 'center');
  } else {
    text(ctx, 'Night ' + state.night + ' comes at dusk — visit the shop first', VIEW_W / 2, 600, 14, '#f5b942', 'center');
  }
  text(ctx, 'Press Enter for the shop · S to save · Esc for title', VIEW_W / 2, 628, 13, '#ffffff', 'center', false);
}

function drawGameOver(ctx, state) {
  dim(ctx, 'rgba(40,0,0,0.72)');
  panel(ctx, 290, 180, 700, 360, '#e0402e');
  const cold = state.gameOverReason === 'cold' || state.gameOverReason === 'frozen' || state.gameOverReason === 'warmth';
  otext(ctx, cold ? 'THE COLD TOOK ARKA' : 'ARKA FELL', VIEW_W / 2, 240, 36, '#ff5a4a', 'center');
  text(ctx, 'Survived ' + (state.nightsSurvived || 0) + ' nights · Score ' + state.player.points + ' pts', VIEW_W / 2, 290, 14, '#ffffff', 'center', false);
  text(ctx, 'The vale keeps what it catches.', VIEW_W / 2, 320, 14, '#dddddd', 'center', false);
  text(ctx, 'Press Enter to try again', VIEW_W / 2, 380, 14, '#f5b942', 'center');
  text(ctx, 'Tip: keep the fire fed and a wall between you and the dark.', VIEW_W / 2, 430, 13, '#bbbbbb', 'center', false);
}

// ---------- entry ----------

export function render(ctx, state, time) {
  const cam = state.camera || { x: 0, y: 0 };
  const clock = clockPhase(state.dayTime, DAY_LENGTH_S);
  const pal = palette(clock.phase);
  labelQueue = [];
  placedRects = [];
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, pal.groundTop);
  g.addColorStop(1, pal.groundBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGroundDetails(ctx, state, pal, time, cam);
  drawPines(ctx, state, pal, time, cam);
  drawRocks(ctx, state, cam);
  drawBushes(ctx, state, cam);
  drawMushrooms(ctx, state, cam);
  drawHerbs(ctx, state, cam);
  drawFlint(ctx, state, cam);
  drawCabin(ctx, state, cam);
  drawStructures(ctx, state, cam);
  drawFire(ctx, state, time, cam);
  drawRabbit(ctx, state, time, cam);
  drawTrader(ctx, state, time, cam);
  for (const w of state.wolves || []) {
    if (!w.dead && !w.drivenOff) drawWolf(ctx, w, time, cam);
  }
  for (const b of state.bears || []) {
    if (!b.dead && !b.drivenOff) drawBear(ctx, b, time, cam);
  }
  drawPlayer(ctx, state, time, cam);
  drawParticles(ctx, state, time, cam);
  ctx.restore();
  flushLabels(ctx);
  drawLighting(ctx, state, clock, time, cam);
  drawTraderBubble(ctx, state, cam);
  if (state.mode === 'play') drawAim(ctx, state, cam);
  if (state.mode === 'play' || state.mode === 'build') drawHUD(ctx, state, clock, time, cam);
  if (state.mode === 'title') drawTitle(ctx, state);
  else if (state.mode === 'pause') drawPause(ctx, state);
  else if (state.mode === 'build') drawBuild(ctx, state);
  else if (state.mode === 'shop') drawShop(ctx, state);
  else if (state.mode === 'results') drawResults(ctx, state);
  else if (state.mode === 'gameover') drawGameOver(ctx, state);
}
