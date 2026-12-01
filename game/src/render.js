// Emberfall Vale — canvas renderer.
// Re-authored from the design brief: every scene is drawn on one canvas,
// all art is procedural, all labels are collected and flushed once so no
// later tree or beast can paint over an earlier label.
import {
  VIEW_W,
  VIEW_H,
  WORLD_W,
  WORLD_H,
  DAY_LENGTH_S,
  TOTAL_NIGHTS,
  GATHERABLES,
  RECIPES,
  UPGRADES,
  OBJECTIVES,
  EVENTS,
  CONTROLS_TEXT,
  GAME_TITLE,
  GAME_SUBTITLE,
} from './config.js';
import { clockPhase, clamp, dist, lightLevel } from './world.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function fontFor(size, bold) {
  return (bold ? 'bold ' : '') + size + 'px "Trebuchet MS", Verdana, sans-serif';
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, bold) {
  ctx.font = fontFor(size, bold !== false);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(String(str), x, y);
}

function outlineText(ctx, str, x, y, size, color, align, bold) {
  ctx.font = fontFor(size, bold !== false);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,8,10,0.92)';
  ctx.lineWidth = 4;
  ctx.strokeText(String(str), x, y);
  ctx.fillStyle = color;
  ctx.fillText(String(str), x, y);
}

function panel(ctx, x, y, w, h, border, fill) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || 'rgba(10,14,22,0.88)';
  ctx.fill();
  ctx.strokeStyle = border || '#3a4152';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function dim(ctx, color) {
  ctx.fillStyle = color || 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Defensive lookups — the config shapes are a fixed contract, but lookups
// tolerate either an object keyed by id or an array of records.
// ---------------------------------------------------------------------------

function asList(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return Object.values(v);
  return [];
}

function gatherDef(id) {
  if (!GATHERABLES) return null;
  if (Array.isArray(GATHERABLES)) return GATHERABLES.find(function (g) { return g.id === id; }) || null;
  return GATHERABLES[id] || null;
}

function gatherName(id) {
  const d = gatherDef(id);
  return d ? (d.name || d.label || id) : id;
}

function gatherIcon(id) {
  const d = gatherDef(id);
  if (d) return d.icon || d.symbol || String(id).charAt(0).toUpperCase();
  return String(id).charAt(0).toUpperCase();
}

function gatherColor(id) {
  const d = gatherDef(id);
  return d ? (d.color || d.colour || '#cccccc') : '#cccccc';
}

function eventDef(id) {
  if (!EVENTS) return null;
  if (Array.isArray(EVENTS)) return EVENTS.find(function (e) { return e.id === id; }) || null;
  return EVENTS[id] || null;
}

function eventName(def, fallback) {
  if (!def) return fallback;
  return def.displayName || def.name || def.title || fallback;
}

function eventDesc(def) {
  if (!def) return '';
  return def.desc || def.description || '';
}

function eventColor(def) {
  if (!def) return '#e8a33d';
  return def.color || def.colour || '#e8a33d';
}

function mapVal(m, k) {
  if (!m) return 0;
  if (m instanceof Map) return m.get(k) || 0;
  const v = m[k];
  return typeof v === 'number' ? v : (v ? 1 : 0);
}

function mapSum(m) {
  if (!m) return 0;
  if (m instanceof Map) {
    let s = 0;
    m.forEach(function (v) { s += typeof v === 'number' ? v : 1; });
    return s;
  }
  if (m instanceof Set) return m.size;
  let s = 0;
  for (const k of Object.keys(m)) {
    const v = m[k];
    s += typeof v === 'number' ? v : 1;
  }
  return s;
}

function hasIn(m, k) {
  if (!m) return false;
  if (m instanceof Set) return m.has(k);
  if (m instanceof Map) return m.has(k);
  if (Array.isArray(m)) return m.indexOf(k) >= 0;
  return !!m[k];
}

function phaseInfo(dayTime) {
  let c = null;
  try { c = clockPhase(dayTime, DAY_LENGTH_S) || {}; } catch (e) { c = {}; }
  const phase = c.phase || c.name || 'day';
  let daylight = c.daylight;
  if (daylight == null) daylight = c.light;
  if (daylight == null) daylight = c.fraction;
  if (daylight == null) daylight = phase === 'day' ? 1 : phase === 'night' ? 0.05 : phase === 'dusk' ? 0.45 : 0.35;
  let angle = c.angle;
  if (angle == null) angle = c.dialAngle;
  if (angle == null) angle = c.dial;
  if (angle == null) angle = 0;
  return { phase: phase, daylight: daylight, angle: angle };
}

function darknessFor(dayTime, phase) {
  try {
    const l = lightLevel(dayTime, DAY_LENGTH_S);
    if (typeof l === 'number' && isFinite(l)) return clamp(1 - l, 0, 1);
  } catch (e) { /* fall through to phase estimate */ }
  return phase === 'night' ? 0.85 : phase === 'dusk' ? 0.45 : phase === 'dawn' ? 0.25 : 0;
}

function fuel01(fire) {
  // Fire fuel is stored 0-100 in the game state; normalize to 0-1.
  if (!fire || fire.fuel == null) return 1;
  const f = fire.fuel;
  return clamp(f > 1 ? f / 100 : f, 0, 1);
}

function phaseGreens(phase) {
  if (phase === 'night') return ['#16281c', '#1b3320', '#1f3d24'];
  if (phase === 'dusk') return ['#4a3d22', '#54452a', '#5e4f30'];
  if (phase === 'dawn') return ['#5a6b2a', '#66782f', '#728634'];
  return ['#2a6b2e', '#2f7d33', '#35913a'];
}

// ---------------------------------------------------------------------------
// World labels: collected while the world is painted, flushed once after.
// ---------------------------------------------------------------------------

const labelQueue = [];
// Rects of directly drawn elements that labels must also avoid (e.g. the
// trader's speech bubble, which is painted, not queued as a label).
const reservedRects = [];

const HUD_ZONES = [
  { x: 12, y: 12, w: 300, h: 128 },
  { x: VIEW_W - 312, y: 12, w: 300, h: 220 },
  { x: (VIEW_W - 520) / 2, y: 12, w: 520, h: 40 },
  { x: (VIEW_W - 520) / 2, y: 56, w: 520, h: 28 },
  { x: (VIEW_W - 420) / 2, y: VIEW_H - 190 - 6, w: 420, h: 90 },
  { x: (VIEW_W - 620) / 2, y: VIEW_H - 22 - 96, w: 620, h: 96 },
  { x: 0, y: VIEW_H - 22, w: VIEW_W, h: 22 },
];

function rectsOverlap(a, b) {
  return a.x < b.x + b.w + 2 && a.x + a.w + 2 > b.x && a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;
}

function findBlocker(r, placed) {
  for (const z of HUD_ZONES) {
    if (rectsOverlap(r, z)) return z;
  }
  for (const z of reservedRects) {
    if (rectsOverlap(r, z)) return z;
  }
  for (const p of placed) {
    if (rectsOverlap(r, p)) return p;
  }
  return null;
}

function queueLabel(txt, cx, top, size, color) {
  if (txt == null || txt === '') return;
  labelQueue.push({ text: String(txt), cx: cx, top: top, size: size || 13, color: color || '#ffffff' });
}

function flushLabels(ctx) {
  const placed = [];
  for (const lb of labelQueue) {
    ctx.font = fontFor(lb.size, true);
    const w = ctx.measureText(lb.text).width + 10;
    const h = lb.size + 8;
    let x = clamp(lb.cx - w / 2, 8, VIEW_W - 8 - w);
    let y = clamp(lb.top, 8, VIEW_H - 8 - h);
    let ok = false;
    for (let tries = 0; tries < 14; tries++) {
      const blocker = findBlocker({ x: x, y: y, w: w, h: h }, placed);
      if (!blocker) { ok = true; break; }
      y = blocker.y + blocker.h + 3;
      if (y + h > VIEW_H - 8) break;
    }
    if (!ok) {
      y = clamp(lb.top, 8, VIEW_H - 8 - h);
      for (let tries = 0; tries < 14; tries++) {
        const blocker = findBlocker({ x: x, y: y, w: w, h: h }, placed);
        if (!blocker) { ok = true; break; }
        y = blocker.y - h - 3;
        if (y < 8) break;
      }
    }
    if (!ok) continue;
    placed.push({ x: x, y: y, w: w, h: h });
    outlineText(ctx, lb.text, x + w / 2, y + h / 2, lb.size, lb.color, 'center', true);
  }
  labelQueue.length = 0;
}

// ---------------------------------------------------------------------------
// Lighting offscreen canvas (one, at view size)
// ---------------------------------------------------------------------------

let lightCanvas = null;

function getLightCanvas() {
  if (lightCanvas) return lightCanvas;
  try {
    if (typeof document === 'undefined') return null;
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
  } catch (e) {
    return null;
  }
  return lightCanvas;
}

// ---------------------------------------------------------------------------
// Ground, river, plants
// ---------------------------------------------------------------------------

function onScreen(x, y, margin) {
  const m = margin || 0;
  return x > -m && x < VIEW_W + m && y > -m && y < VIEW_H + m;
}

function drawRiver(ctx, river, phase, time, cam) {
  if (!river || river.length === 0) return;
  const pts = river.map(function (s) { return { x: s.x - cam.x, y: s.y - cam.y, w: s.w || s.width || 46 }; });
  const water = phase === 'night' ? '#2a4a6e' : phase === 'dusk' ? '#5a6a8a' : phase === 'dawn' ? '#6a8ab5' : '#4a90d9';
  ctx.strokeStyle = water;
  ctx.lineWidth = pts[0].w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const s = pts[Math.floor((i / 6) * pts.length)] || pts[0];
    const sy = s.y + (((time * 14 + i * 53) % 90) - 45);
    ctx.beginPath();
    ctx.arc(s.x + Math.sin(time * 1.5 + i) * 3, sy, 9, 0.3, 2.4);
    ctx.stroke();
  }
  ctx.fillStyle = '#9aa0a8';
  for (let i = 0; i < 14; i++) {
    const s = pts[Math.floor((i / 14) * pts.length)] || pts[0];
    const sx = s.x + s.w / 2 + 10 + (i % 2) * 6;
    const sy = s.y + (i % 3) * 5 - 8;
    if (!onScreen(sx, sy, 12)) continue;
    ellipse(ctx, sx, sy, 6, 4);
  }
}

function drawGround(ctx, state, phase, time, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (phase === 'night') { g.addColorStop(0, '#26314e'); g.addColorStop(1, '#141a2c'); }
  else if (phase === 'dusk') { g.addColorStop(0, '#9a6a44'); g.addColorStop(1, '#5f3d2a'); }
  else if (phase === 'dawn') { g.addColorStop(0, '#d9b96f'); g.addColorStop(1, '#97854c'); }
  else { g.addColorStop(0, '#93d26e'); g.addColorStop(1, '#63ac4c'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const w = state.world || {};
  const tuft = phase === 'night' ? '#2a3a2f' : phase === 'dusk' ? '#6b4a2f' : phase === 'dawn' ? '#7a7a3f' : '#4c8a3a';
  ctx.strokeStyle = tuft;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const t of (w.grassTufts || [])) {
    const x = t.x - cam.x, y = t.y - cam.y;
    if (!onScreen(x, y, 20)) continue;
    const s = t.size || 6;
    ctx.beginPath();
    ctx.moveTo(x - 4, y); ctx.lineTo(x - 5, y - s);
    ctx.moveTo(x, y); ctx.lineTo(x, y - s - 2);
    ctx.moveTo(x + 4, y); ctx.lineTo(x + 5, y - s);
    ctx.stroke();
  }
  for (const f of (w.flowers || [])) {
    const x = f.x - cam.x, y = f.y - cam.y;
    if (!onScreen(x, y, 8)) continue;
    ctx.fillStyle = f.color || '#ff8fb0';
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  drawRiver(ctx, w.river || [], phase, time, cam);
}

// ---------------------------------------------------------------------------
// World objects
// ---------------------------------------------------------------------------

function drawPine(ctx, p, phase, time, cam) {
  const x = p.x - cam.x, y = p.y - cam.y;
  const h = p.height || 130;
  if (!onScreen(x, y, h + 40)) return;
  const hits = p.hits || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(hits * 0.12 + Math.sin(time * 0.6 + (p.sway || 0)) * 0.03);
  const birch = p.kind === 'birch';
  ctx.fillStyle = birch ? '#e8e4d8' : '#6d4a2f';
  ctx.fillRect(-4, -h * 0.24, 8, h * 0.24);
  if (birch) {
    ctx.fillStyle = '#3a3a3a';
    for (let i = 0; i < 3; i++) ctx.fillRect(-4, -h * 0.24 + 6 + i * 7, 8, 2);
  }
  const greens = phaseGreens(phase);
  const tri = function (apexY, baseY, halfW, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, apexY);
    ctx.lineTo(-halfW, baseY);
    ctx.lineTo(halfW, baseY);
    ctx.closePath();
    ctx.fill();
  };
  tri(-h * 0.62, -h * 0.16, h * 0.31, greens[0]);
  tri(-h * 0.82, -h * 0.42, h * 0.24, greens[1]);
  tri(-h, -h * 0.62, h * 0.17, greens[2]);
  if (hits > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-3, -h * 0.20, 6, 3);
  }
  ctx.restore();
  if (hits > 0) queueLabel((3 - hits) + ' hits left', x, y - h - 16, 13, '#ffffff');
}

function drawCabin(ctx, state, cam) {
  const w = state.world || {};
  const c = w.cabin;
  if (!c) return;
  const x = c.x - cam.x, y = c.y - cam.y;
  if (!onScreen(x, y, 160)) return;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(x - 75, y - 40, 150, 80);
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(x - 86, y - 40);
  ctx.lineTo(x + 12, y - 96);
  ctx.lineTo(x + 86, y - 40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2e1f14';
  ctx.fillRect(x - 12, y + 5, 24, 35);
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(x - 56, y - 26, 22, 18);
  ctx.fillRect(x + 34, y - 26, 22, 18);
  ctx.strokeStyle = 'rgba(40,24,12,0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x - 75, y - 40 + i * 20);
    ctx.lineTo(x + 75, y - 40 + i * 20);
    ctx.stroke();
  }
  queueLabel('RUINED CABIN', x, y - 140, 13, '#ffffff');
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x, y = r.y - cam.y;
  const rad = r.radius || r.r || 14;
  if (!onScreen(x, y, rad + 24)) return;
  ctx.fillStyle = '#8a8f96';
  ellipse(ctx, x, y, rad, rad * 0.6);
  ctx.fillStyle = '#b9bec6';
  ellipse(ctx, x - rad * 0.15, y - rad * 0.2, rad * 0.55, rad * 0.28);
  const hits = r.hits || 0;
  if (hits > 0) queueLabel((3 - hits) + ' hits left', x, y - rad - 18, 13, '#ffffff');
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x, y = b.y - cam.y;
  const rad = b.radius || b.r || 16;
  if (!onScreen(x, y, rad + 30)) return;
  ctx.fillStyle = '#2c5a24';
  ellipse(ctx, x, y, rad, rad * 0.8);
  ctx.fillStyle = '#3f7d33';
  ellipse(ctx, x - rad * 0.25, y - rad * 0.25, rad * 0.65, rad * 0.5);
  const berries = b.berries || 0;
  if (berries > 0) {
    ctx.fillStyle = '#e83a3a';
    const n = Math.min(berries, 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * rad * 0.55, y + Math.sin(a) * rad * 0.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    queueLabel('berries x' + berries, x, y - rad - 20, 13, '#ffffff');
  }
}

function drawMushroom(ctx, m, cam) {
  const x = m.x - cam.x, y = m.y - cam.y;
  if (!onScreen(x, y, 20)) return;
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(x - 2, y - 8, 4, 8);
  ctx.fillStyle = '#e8722a';
  ctx.beginPath();
  ctx.arc(x, y - 8, 7, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - 3, y - 11, 1.4, 0, Math.PI * 2);
  ctx.arc(x + 3, y - 12, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawHerb(ctx, hb, cam) {
  const x = hb.x - cam.x, y = hb.y - cam.y;
  if (!onScreen(x, y, 16)) return;
  ctx.strokeStyle = '#3f8f3a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x - 4, y - 9);
  ctx.moveTo(x, y); ctx.lineTo(x, y - 11);
  ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 9);
  ctx.stroke();
}

function drawFlint(ctx, f, cam) {
  const x = f.x - cam.x, y = f.y - cam.y;
  if (!onScreen(x, y, 16)) return;
  ctx.fillStyle = '#4a4d55';
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x, y - 9);
  ctx.lineTo(x + 6, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - 9);
  ctx.lineTo(x + 2, y - 2);
  ctx.stroke();
}

function structureKey(s) {
  return String(s.id || s.type || s.kind || '').toLowerCase().replace(/[-_\s]/g, '');
}

function drawStructure(ctx, s, cam) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (!onScreen(x, y, 130)) return;
  const key = structureKey(s);
  if (key === 'leanto' || key === 'shelter') {
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.moveTo(x, y - 54);
    ctx.lineTo(x - 38, y);
    ctx.lineTo(x + 38, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c49a68';
    ctx.beginPath();
    ctx.moveTo(x, y - 54);
    ctx.lineTo(x - 20, y);
    ctx.lineTo(x + 20, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4c7a35';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 26 + i * 14, y - 14 - i * 8);
      ctx.lineTo(x - 14 + i * 14, y - 6 - i * 8);
      ctx.stroke();
    }
    queueLabel('LEAN-TO', x, y - 66, 13, '#ffffff');
  } else if (key === 'spikewall') {
    for (let i = 0; i < 5; i++) {
      const px = x - 36 + i * 18;
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(px - 4, y - 40, 8, 40);
      ctx.fillStyle = '#5a3d22';
      ctx.beginPath();
      ctx.moveTo(px - 4, y - 40);
      ctx.lineTo(px, y - 50);
      ctx.lineTo(px + 4, y - 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath();
      ctx.moveTo(px - 2, y - 44);
      ctx.lineTo(px, y - 50);
      ctx.lineTo(px + 2, y - 44);
      ctx.closePath();
      ctx.fill();
    }
    queueLabel('SPIKE WALL', x, y - 62, 13, '#ffffff');
  } else if (key === 'palisade') {
    for (let i = 0; i < 7; i++) {
      const px = x - 48 + i * 16;
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(px - 6, y - 52, 12, 52);
      ctx.fillStyle = '#6b4e2c';
      ctx.beginPath();
      ctx.moveTo(px - 6, y - 52);
      ctx.lineTo(px, y - 64);
      ctx.lineTo(px + 6, y - 52);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(x - 54, y - 30, 108, 6);
    queueLabel('PALISADE', x, y - 76, 13, '#ffffff');
  } else if (key === 'fishtrap') {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 26, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 26, y - 6);
    ctx.lineTo(x + 26, y - 6);
    ctx.stroke();
    queueLabel('FISH TRAP', x, y - 30, 13, '#ffffff');
  } else if (key === 'snare') {
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 14, 14, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 2, y - 14, 4, 14);
    queueLabel('SNARE', x, y - 36, 13, '#ffffff');
  } else if (key === 'watchtower') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 22, y); ctx.lineTo(x - 12, y - 66);
    ctx.moveTo(x + 22, y); ctx.lineTo(x + 12, y - 66);
    ctx.stroke();
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(x - 32, y - 74, 64, 8);
    ctx.fillStyle = '#4a3220';
    ctx.beginPath();
    ctx.moveTo(x - 36, y - 74);
    ctx.lineTo(x, y - 104);
    ctx.lineTo(x + 36, y - 74);
    ctx.closePath();
    ctx.fill();
    queueLabel('WATCHTOWER', x, y - 116, 13, '#ffffff');
  }
}

function drawCampFlag(ctx, state, cam) {
  const w = state.world || {};
  const c = w.camp;
  if (!c) return;
  const x = c.x - 48 - cam.x, y = c.y - cam.y;
  if (!onScreen(x, y, 60)) return;
  ctx.strokeStyle = '#5a3d22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 36);
  ctx.stroke();
  ctx.fillStyle = '#d43d3d';
  ctx.beginPath();
  ctx.moveTo(x, y - 36);
  ctx.lineTo(x + 18, y - 30);
  ctx.lineTo(x, y - 24);
  ctx.closePath();
  ctx.fill();
  queueLabel('CAMP', x, y - 50, 13, '#ffffff');
}

function drawFire(ctx, state, time, cam) {
  const fire = state.fire;
  if (!fire) return;
  const x = fire.x - cam.x, y = fire.y - cam.y;
  if (!onScreen(x, y, 120)) return;
  if (!fire.lit) {
    ctx.fillStyle = '#8a8f96';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 7, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1a1a1a';
    ellipse(ctx, x, y, 13, 6);
    queueLabel('FIRE PIT — press F (5 wood, 3 stone)', x, y - 34, 13, '#ffffff');
    return;
  }
  const fuel = fuel01(fire);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 4); ctx.lineTo(x + 12, y + 4);
  ctx.moveTo(x + 12, y - 4); ctx.lineTo(x - 12, y + 4);
  ctx.stroke();
  const baseH = 26 + fuel * 26;
  const flame = function (r, h, color, wob) {
    const fl = 1 + Math.sin(time * 9 + wob) * 0.09;
    const hh = h * fl;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - 6 - hh);
    ctx.bezierCurveTo(x + r, y - 6 - hh * 0.55, x + r * 0.7, y - 2, x, y - 2);
    ctx.bezierCurveTo(x - r * 0.7, y - 2, x - r, y - 6 - hh * 0.55, x, y - 6 - hh);
    ctx.fill();
  };
  flame(15, baseH, '#d43d2a', 0);
  flame(10, baseH * 0.78, '#f08c1e', 2.1);
  flame(6, baseH * 0.55, '#ffd76a', 4.2);
  ctx.fillStyle = 'rgba(255,150,50,0.9)';
  for (let i = 0; i < 10; i++) {
    const rise = (time * 26 + i * 13) % 42;
    const ex = x + Math.sin(i * 2.7) * 10;
    const ey = y - 8 - rise;
    ctx.globalAlpha = clamp(1 - rise / 42, 0, 1);
    ctx.beginPath();
    ctx.arc(ex, ey, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1c222e';
  ctx.fillRect(x - 34, y + 12, 68, 9);
  ctx.fillStyle = fuel > 0.35 ? '#f08c1e' : '#e5484d';
  ctx.fillRect(x - 34, y + 12, 68 * fuel, 9);
  queueLabel('FIRE ' + Math.round(fuel * 100) + '%', x, y - 14 - baseH - 18, 13, '#ffcf5e');
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

function moodColor(mood) {
  if (mood === 'LUNGING') return '#ff6b6b';
  if (mood === 'HOWLING') return '#ffa94d';
  return '#ffd6d6';
}

function drawWolf(ctx, w, time, cam) {
  if (!w || w.dead || w.driven) return;
  const s = w.scale || w.drawScale || w.size || 1;
  const x = (w.x != null ? w.x : (w.pos ? w.pos.x : 0)) - cam.x;
  const y = (w.y != null ? w.y : (w.pos ? w.pos.y : 0)) - cam.y;
  if (!onScreen(x, y, 90 * s)) return;
  const coat = w.coat || w.coatColor || '#8a8f96';
  const belly = w.belly || w.bellyColor || '#c8ccd4';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, x, y + 2, 26 * s, 6 * s);
  ctx.strokeStyle = coat;
  ctx.lineWidth = 5 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 20 * s, y - 12 * s);
  ctx.quadraticCurveTo(x - 32 * s, y - 14 * s, x - 30 * s, y - 24 * s);
  ctx.stroke();
  ctx.strokeStyle = coat;
  ctx.lineWidth = 3.5 * s;
  for (let i = 0; i < 4; i++) {
    const lx = x + (i < 2 ? 12 : -12) * s + (i % 2 ? 4 : -4) * s;
    const swing = Math.sin(time * 11 + i * 1.7) * 4 * s;
    ctx.beginPath();
    ctx.moveTo(lx, y - 8 * s);
    ctx.lineTo(lx + swing, y);
    ctx.stroke();
  }
  ctx.fillStyle = coat;
  ellipse(ctx, x, y - 11 * s, 22 * s, 11 * s);
  ctx.fillStyle = belly;
  ellipse(ctx, x + 2 * s, y - 6 * s, 15 * s, 6 * s);
  const hx = x + 20 * s, hy = y - 16 * s;
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.arc(hx, hy, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 5 * s, hy - 6 * s);
  ctx.lineTo(hx - 7 * s, hy - 14 * s);
  ctx.lineTo(hx - 1 * s, hy - 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx + 2 * s, hy - 7 * s);
  ctx.lineTo(hx + 4 * s, hy - 15 * s);
  ctx.lineTo(hx + 7 * s, hy - 7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = belly;
  ellipse(ctx, hx + 7 * s, hy + 2 * s, 5 * s, 3.5 * s);
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(hx + 11 * s, hy + 1 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,42,42,0.35)';
  ctx.beginPath();
  ctx.arc(hx + 3 * s, hy - 2 * s, 4.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff2a2a';
  ctx.beginPath();
  ctx.arc(hx + 3 * s, hy - 2 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();
  const flash = w.flash || 0;
  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,40,40,' + clamp(flash, 0, 0.6) + ')';
    ellipse(ctx, x, y - 11 * s, 22 * s, 11 * s);
  }
  const maxH = w.maxHealth || w.maxHp || 100;
  const hp = w.health == null ? maxH : w.health;
  if (hp < maxH) {
    const bw = 34 * s;
    ctx.fillStyle = '#1c222e';
    ctx.fillRect(x - bw / 2, y - 36 * s, bw, 5);
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(x - bw / 2, y - 36 * s, bw * clamp(hp / maxH, 0, 1), 5);
  }
  const mood = w.mood || 'PROWLING';
  if (mood === 'LUNGING') queueLabel('LUNGE! dodge now', x, y - 58 * s, 13, '#ff6b6b');
  queueLabel((w.name || 'Wolf') + ' — ' + mood, x, y - 42 * s, 13, moodColor(mood));
}

function drawBear(ctx, b, time, cam) {
  if (!b || b.dead || b.driven) return;
  const s = b.scale || b.drawScale || b.size || 2.1;
  const x = (b.x != null ? b.x : (b.pos ? b.pos.x : 0)) - cam.x;
  const y = (b.y != null ? b.y : (b.pos ? b.pos.y : 0)) - cam.y;
  if (!onScreen(x, y, 130)) return;
  const coat = b.coat || b.coatColor || '#5a3d28';
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ellipse(ctx, x, y + 2, 50, 8);
  ctx.strokeStyle = coat;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const legXs = [-30, -12, 12, 30];
  for (let i = 0; i < 4; i++) {
    const lx = x + legXs[i];
    ctx.beginPath();
    ctx.moveTo(lx, y - 20);
    ctx.lineTo(lx, y);
    ctx.stroke();
    ctx.strokeStyle = '#e8e0d0';
    ctx.lineWidth = 1.5;
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath();
      ctx.moveTo(lx + c * 3, y);
      ctx.lineTo(lx + c * 3, y + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = coat;
    ctx.lineWidth = 8;
  }
  ctx.fillStyle = coat;
  ellipse(ctx, x, y - 24, 46, 23);
  ctx.fillStyle = '#6b4e33';
  ctx.beginPath();
  ctx.arc(x - 18, y - 38, 16, 0, Math.PI * 2);
  ctx.fill();
  const hx = x - 48, hy = y - 34;
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.arc(hx, hy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx - 6, hy - 12, 4, 0, Math.PI * 2);
  ctx.arc(hx + 6, hy - 12, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6a4a';
  ellipse(ctx, hx - 10, hy + 4, 8, 6);
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(hx - 16, hy + 3, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx - 4, hy - 2, 2, 0, Math.PI * 2);
  ctx.fill();
  const mood = b.mood || 'WATCHING';
  queueLabel('BRUNA — ' + mood, x, y - 64, 13, '#ffb347');
}

function drawTrader(ctx, tr, time, cam) {
  if (!tr || tr.x == null) return;
  const x = tr.x - cam.x, y = tr.y - cam.y;
  if (!onScreen(x, y, 90)) return;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, x, y + 2, 16, 5);
  ctx.fillStyle = '#6a4a9a';
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 44);
  ctx.lineTo(x + 11, y - 44);
  ctx.lineTo(x + 15, y);
  ctx.lineTo(x - 15, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath();
  ctx.arc(x, y - 52, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8d8d8';
  ctx.beginPath();
  ctx.arc(x, y - 46, 6, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#5a3d8a';
  ctx.beginPath();
  ctx.ellipse(x, y - 58, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 59, 8, Math.PI, 0);
  ctx.fill();
  queueLabel('OLD FEN — TRADER', x, y - 78, 13, '#e8d8ff');
  const barkTime = tr.barkTime != null ? tr.barkTime : (tr.barkT || 0);
  const bark = tr.bark || tr.text || '';
  if (barkTime > 0 && bark) {
    const bw = 250, bh = 34;
    const bx = clamp(x - bw / 2, 8, VIEW_W - 8 - bw);
    let by = y - 78 - 8 - bh;
    if (by < 60) by = 60;
    ctx.fillStyle = '#fdf3d8';
    rr(ctx, bx, by, bw, bh, 8);
    ctx.fill();
    reservedRects.push({ x: bx, y: by, w: bw, h: bh + 12 });
    const tipX = clamp(x, bx + 14, bx + bw - 14);
    ctx.beginPath();
    ctx.moveTo(tipX - 7, by + bh);
    ctx.lineTo(tipX + 7, by + bh);
    ctx.lineTo(tipX, by + bh + 10);
    ctx.closePath();
    ctx.fill();
    let fs = 12;
    ctx.font = fontFor(fs, true);
    while (fs > 9 && ctx.measureText(bark).width > bw - 16) {
      fs -= 1;
      ctx.font = fontFor(fs, true);
    }
    text(ctx, bark, bx + bw / 2, by + bh / 2, fs, '#2a2018', 'center', true);
  }
}

function drawRabbit(ctx, r, time, cam) {
  if (!r || r.x == null) return;
  const hop = Math.abs(Math.sin(time * 5 + (r.phase || 0))) * 4;
  const x = r.x - cam.x, gy = r.y - cam.y, y = gy - hop;
  if (!onScreen(x, y, 40)) return;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, x, gy + 2, 10, 3);
  ctx.fillStyle = '#c9a06a';
  ellipse(ctx, x, y - 7, 10, 7);
  ctx.beginPath();
  ctx.arc(x + 8, y - 14, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a06a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 5, y - 18); ctx.lineTo(x + 3, y - 30);
  ctx.moveTo(x + 10, y - 18); ctx.lineTo(x + 10, y - 30);
  ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(x + 10, y - 15, 1.5, 0, Math.PI * 2);
  ctx.fill();
  queueLabel('PIP', x, y - 80, 13, '#ffffff');
}

function drawPlayer(ctx, state, time, cam) {
  const p = state.player;
  if (!p) return;
  const x = p.x - cam.x, y = p.y - cam.y;
  if (!onScreen(x, y, 110)) return;
  const aim = state.aimAngle || 0;
  const skin = '#e0aa7a';
  const skinShade = '#c98f5f';
  const steel = '#9aa4ad';
  const steelEdge = '#d7dee5';
  ctx.save();
  ctx.translate(x, y);
  if (Math.cos(aim) < 0) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, 0, 2, 22, 6);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -28); ctx.lineTo(-13, -2);
  ctx.moveTo(4, -28); ctx.lineTo(13, -2);
  ctx.stroke();
  ctx.fillStyle = '#3a2a1a';
  ellipse(ctx, -13, -2, 7, 3.5);
  ellipse(ctx, 13, -2, 7, 3.5);
  ctx.fillStyle = '#b09a7a';
  ctx.beginPath();
  ctx.moveTo(-6, -52);
  ctx.quadraticCurveTo(-20, -44, -16, -18);
  ctx.quadraticCurveTo(-10, -24, -8, -30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a7355';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-10 - i * 2, -48 + i * 7);
    ctx.lineTo(-15 - i, -44 + i * 7);
    ctx.stroke();
  }
  ctx.fillStyle = skin;
  rr(ctx, -9, -52, 18, 24, 6);
  ctx.fill();
  ctx.strokeStyle = skinShade;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -40, 6, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = steel;
  rr(ctx, -9, -52, 18, 16, 4);
  ctx.fill();
  ctx.strokeStyle = steelEdge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-9, -52, 18, 16);
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.arc(-10, -48, 6, 0, Math.PI * 2);
  ctx.arc(10, -48, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = steelEdge;
  ctx.beginPath();
  ctx.arc(-10, -48, 6, 0, Math.PI * 2);
  ctx.arc(10, -48, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(-9, -30, 18, 5);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-2, -30, 5, 5);
  ctx.fillStyle = '#8a6238';
  ctx.beginPath();
  ctx.arc(-16, -36, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5e4020';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-16, -36, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-16, -49); ctx.lineTo(-16, -23);
  ctx.stroke();
  ctx.fillStyle = '#c8c8c8';
  ctx.beginPath();
  ctx.arc(-16, -36, 4, 0, Math.PI * 2);
  ctx.fill();
  if (p.hasTorch) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -28);
    ctx.lineTo(-14, -18);
    ctx.stroke();
    const fl = 1 + Math.sin(time * 10) * 0.12;
    ctx.fillStyle = '#f08c1e';
    ctx.beginPath();
    ctx.moveTo(-14, -18 - 9 * fl);
    ctx.quadraticCurveTo(-9, -20, -14, -16);
    ctx.quadraticCurveTo(-19, -20, -14, -18 - 9 * fl);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(-14, -19, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(2, -60, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.arc(2, -62, 8.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-7, -63, 18, 3);
  ctx.strokeStyle = '#e8dcc0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-5, -66);
  ctx.quadraticCurveTo(-12, -76, -8, -80);
  ctx.moveTo(9, -66);
  ctx.quadraticCurveTo(16, -76, 12, -80);
  ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(4, -59, 1.4, 0, Math.PI * 2);
  ctx.arc(8, -59, 1.4, 0, Math.PI * 2);
  ctx.fill();
  const swing = p.swing || 0;
  const axeAngle = -0.9 - clamp(swing, 0, 1) * 1.1;
  ctx.save();
  ctx.translate(8, -42);
  ctx.rotate(axeAngle);
  if (swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 44, -1.9, -0.4);
    ctx.stroke();
  }
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -40);
  ctx.stroke();
  ctx.fillStyle = '#c8d2da';
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.quadraticCurveTo(-16, -46, -13, -30);
  ctx.quadraticCurveTo(-6, -34, 0, -32);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.quadraticCurveTo(16, -46, 13, -30);
  ctx.quadraticCurveTo(6, -34, 0, -32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = steelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.quadraticCurveTo(-16, -46, -13, -30);
  ctx.moveTo(0, -40);
  ctx.quadraticCurveTo(16, -46, 13, -30);
  ctx.stroke();
  ctx.restore();
  const flash = p.flash || p.hurtFlash || 0;
  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,40,40,' + clamp(flash, 0, 0.5) + ')';
    ellipse(ctx, 0, -34, 20, 32);
  }
  ctx.restore();
  let shelterClose = false;
  for (const st of (state.structures || [])) {
    const kind = String(st.id || st.type || st.kind || '').toLowerCase().replace(/[-_\s]/g, '');
    if (kind !== 'leanto' && kind !== 'shelter') continue;
    const sx = (st.x - cam.x) - x;
    const sy = (st.y - cam.y) - y;
    // Fire only when the two requested name boxes would actually overlap:
    // the shelter tag sits 66 above its base, the hero tag 92 above his feet.
    if (Math.abs(sx) < 60 && Math.abs(sy + 26) < 21) { shelterClose = true; break; }
  }
  queueLabel('ARKA', x, y - 92, 13, '#ffffff');
  if (shelterClose) reservedRects.push({ x: x - 22, y: y - 78, w: 60, h: 82 });
}

// ---------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------

function drawParticles(ctx, state, time, cam) {
  for (const pt of (state.particles || [])) {
    const x = (pt.x || 0) - cam.x, y = (pt.y || 0) - cam.y;
    if (!onScreen(x, y, 30)) continue;
    const kind = pt.kind || pt.type || 'ember';
    const max = pt.maxLife || pt.max || 1;
    const a = clamp((pt.life == null ? 1 : pt.life) / max, 0, 1);
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(140,180,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 10);
      ctx.stroke();
    } else if (kind === 'firefly') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + (pt.seed || 0));
      ctx.fillStyle = 'rgba(190,255,120,' + (0.35 + 0.5 * pulse).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'leaf') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((pt.rot || 0) + time * 1.5);
      ctx.fillStyle = 'rgba(90,160,70,0.9)';
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    } else if (kind === 'chop') {
      ctx.fillStyle = 'rgba(150,100,50,0.9)';
      ctx.fillRect(x - 2, y - 2, 4, 4);
    } else {
      ctx.fillStyle = 'rgba(255,150,50,' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x, y, pt.size || 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// Lighting
// ---------------------------------------------------------------------------

function drawLighting(ctx, state, cam, darkness, time) {
  const fire = state.fire || {};
  const p = state.player || {};
  if (darkness >= 0.05) {
    const lc = getLightCanvas();
    if (lc) {
      const lctx = lc.getContext('2d');
      lctx.clearRect(0, 0, VIEW_W, VIEW_H);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = 'rgba(8,12,30,' + (0.82 * darkness).toFixed(3) + ')';
      lctx.fillRect(0, 0, VIEW_W, VIEW_H);
      lctx.globalCompositeOperation = 'destination-out';
      const hole = function (x, y, r, a) {
        const g = lctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(x, y, r, 0, Math.PI * 2);
        lctx.fill();
      };
      if (fire.lit) hole(fire.x - cam.x, fire.y - cam.y, 150 + fuel01(fire) * 130, 0.98);
      const pr = p.hasTorch ? 190 : (p.hasAxe ? 120 : 55);
      hole((p.x || 0) - cam.x, (p.y || 0) - cam.y, pr, 0.75);
      hole(VIEW_W - 100, 80, 90, 0.5);
      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(lc, 0, 0);
    }
  }
  if (fire.lit) {
    const fx = fire.x - cam.x, fy = fire.y - cam.y;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 220);
    g.addColorStop(0, 'rgba(255,140,40,0.20)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 220, fy - 220, 440, 440);
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function toastColor(t) {
  if (t.color || t.colour) return t.color || t.colour;
  const kind = t.kind || t.type || '';
  if (kind === 'danger' || kind === 'warn' || kind === 'warning') return '#ff6b6b';
  if (kind === 'good' || kind === 'success') return '#7ee787';
  if (kind === 'gold' || kind === 'info') return '#ffcf5e';
  const s = String(t.text || t.msg || t.message || '');
  if (/LUNGING|LOW HEALTH|dodge now/i.test(s)) return '#ff6b6b';
  if (/driven off|Picked|Built|slain/i.test(s)) return '#7ee787';
  if (/Chopped|arrived|Fine pelts/i.test(s)) return '#ffcf5e';
  return '#ffffff';
}

function drawHUD(ctx, state, info, time) {
  const p = state.player || {};
  const dayNum = state.day != null ? state.day : (state.night || 1);
  const nights = state.nightsSurvived || 0;
  const points = p.points != null ? p.points : (state.score || 0);
  panel(ctx, 12, 12, 300, 128, '#8a94a8');
  text(ctx, 'DAY ' + dayNum + ' — ' + info.phase.toUpperCase(), 24, 32, 15, '#ffb347', 'left', true);
  text(ctx, 'SCORE ' + points + ' · NIGHTS ' + nights + '/' + TOTAL_NIGHTS, 24, 54, 12, '#ffffff', 'left', true);
  const bars = [
    { label: 'HEALTH', value: p.health == null ? 100 : p.health, color: (p.health != null && p.health < 30) ? '#ff2d2d' : '#e5484d' },
    { label: 'HUNGER', value: p.hunger == null ? 100 : p.hunger, color: '#f08c1e' },
    { label: 'WARMTH', value: p.warmth == null ? 100 : p.warmth, color: '#3d9bff' },
  ];
  bars.forEach(function (b, i) {
    const by = 64 + i * 24;
    ctx.fillStyle = '#1c222e';
    ctx.fillRect(24, by, 276, 18);
    ctx.fillStyle = b.color;
    ctx.fillRect(24, by, 276 * clamp(b.value / 100, 0, 1), 18);
    text(ctx, b.label, 32, by + 9, 11, '#ffffff', 'left', true);
    text(ctx, String(Math.round(b.value)), 292, by + 9, 12, '#ffffff', 'right', true);
  });
  ctx.fillStyle = '#10131c';
  ctx.beginPath();
  ctx.arc(288, 40, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(288, 40, 15, 0, Math.PI * 2);
  ctx.stroke();
  const a = info.angle || 0;
  const dx = 288 + Math.cos(a) * 9, dy = 40 + Math.sin(a) * 9;
  ctx.fillStyle = info.phase === 'night' ? '#e8ecf5' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const objectives = asList(OBJECTIVES);
  const stateObj = state.objectives;
  const progressOf = function (obj, idx) {
    if (!stateObj) return 0;
    const id = obj.id || obj.key;
    if (Array.isArray(stateObj)) {
      // Config ids and staged ids can differ (config "fire" vs staged
      // "campfire"), so match on id, key, or the identical label.
      const found = id ? stateObj.find(function (o) { return o.id === id || o.key === id || (o.label && obj.label && o.label === obj.label); }) : stateObj[idx];
      if (found) return found.progress != null ? found.progress : (found.value || 0);
      return 0;
    }
    if (id && stateObj[id] != null) {
      const v = stateObj[id];
      return typeof v === 'number' ? v : (v.progress || 0);
    }
    return 0;
  };
  const objLines = objectives.map(function (obj, idx) {
    const target = obj.target || obj.need || 1;
    const prog = progressOf(obj, idx);
    return { label: obj.label || obj.name || obj.id || 'Objective', progress: prog, target: target, done: prog >= target };
  });
  const liveWolves = (state.wolves || []).filter(function (w) { return !w.dead && !w.driven; });
  const liveBears = (state.bears || []).filter(function (b) { return !b.dead && !b.driven; });
  const wolfLines = [];
  const sortedWolves = liveWolves.slice();
  for (const w of sortedWolves) {
    const d = Math.round(dist(p.x || 0, p.y || 0, w.x || 0, w.y || 0) / 10);
    wolfLines.push({ text: (w.name || 'Wolf') + ' — ' + (w.mood || 'PROWLING') + ' · ' + d + ' m', hot: w.mood === 'LUNGING' });
  }
  for (const b of liveBears) {
    const d = Math.round(dist(p.x || 0, p.y || 0, b.x || 0, b.y || 0) / 10);
    wolfLines.push({ text: (b.name || 'Bruna') + ' — ' + (b.mood || 'WATCHING') + ' · ' + d + ' m', hot: false });
  }
  const panelH = 12 + 20 + objLines.length * 18 + 8 + 20 + Math.max(wolfLines.length, 1) * 17 + 14;
  panel(ctx, VIEW_W - 312, 12, 300, panelH, '#8a94a8');
  text(ctx, 'OBJECTIVES', VIEW_W - 300, 12 + 20, 13, '#ffb347', 'left', true);
  let ly = 12 + 20 + 18;
  for (const o of objLines) {
    text(ctx, (o.done ? '✓ ' : '○ ') + o.label + ' ' + o.progress + '/' + o.target, VIEW_W - 300, ly, 12, o.done ? '#7ee787' : '#ffffff', 'left', true);
    ly += 18;
  }
  ly += 8;
  text(ctx, 'WOLVES NEAR', VIEW_W - 300, ly, 13, '#ff9a8a', 'left', true);
  ly += 20;
  if (wolfLines.length === 0) {
    text(ctx, 'No wolves near — yet', VIEW_W - 300, ly, 12, '#ffffff', 'left', true);
  } else {
    for (const wl of wolfLines) {
      text(ctx, wl.text, VIEW_W - 300, ly, 12, wl.hot ? '#ff6b6b' : '#ffffff', 'left', true);
      ly += 17;
    }
  }

  if (state.event) {
    const evId = typeof state.event === 'string' ? state.event : (state.event.id || state.event.type || state.event.name);
    const def = eventDef(evId);
    const col = eventColor(def);
    panel(ctx, (VIEW_W - 520) / 2, 12, 520, 40, col);
    let fs = 14;
    const bannerText = eventName(def, evId) + ' — ' + eventDesc(def);
    ctx.font = fontFor(fs, true);
    while (fs > 11 && ctx.measureText(bannerText).width > 500) {
      fs -= 1;
      ctx.font = fontFor(fs, true);
    }
    text(ctx, bannerText, VIEW_W / 2, 32, fs, col, 'center', true);
  }

  const fire = state.fire || {};
  let warn = null;
  if (p.health != null && p.health < 30) warn = { text: 'LOW HEALTH — eat or bandage!', color: '#ff5b5b' };
  else if (p.hunger != null && p.hunger < 25) warn = { text: 'HUNGRY — press Q to eat berries', color: '#ffb347' };
  else if (fire.lit && fire.fuel != null && fuel01(fire) < 0.25) warn = { text: 'FIRE DYING — feed it with wood!', color: '#ff9a3d' };
  if (warn) outlineText(ctx, warn.text, VIEW_W / 2, 70, 16, warn.color, 'center', true);

  const toasts = state.toasts || [];
  toasts.forEach(function (t, i) {
    const ty = VIEW_H - 190 + i * 30;
    let alpha = 1;
    if (t.life != null && t.maxLife) alpha = clamp(t.life / t.maxLife, 0, 1);
    else if (t.age != null && t.ttl) alpha = clamp(1 - t.age / t.ttl, 0, 1);
    const msg = t.text || t.msg || t.message || '';
    if (!msg) return;
    rr(ctx, (VIEW_W - 420) / 2, ty, 420, 24, 12);
    ctx.fillStyle = 'rgba(8,10,16,' + (0.85 * alpha).toFixed(2) + ')';
    ctx.fill();
    ctx.globalAlpha = alpha;
    text(ctx, msg, VIEW_W / 2, ty + 12, 13, toastColor(t), 'center', true);
    ctx.globalAlpha = 1;
  });

  const inv = p.inventory || {};
  const slots = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs'];
  const sel = state.selectedSlot != null ? state.selectedSlot : (p.selectedSlot != null ? p.selectedSlot : (p.selected != null ? p.selected : 0));
  panel(ctx, (VIEW_W - 620) / 2, VIEW_H - 22 - 96, 620, 96, '#3a4152');
  const slotX0 = (VIEW_W - (8 * 64 + 7 * 8)) / 2;
  const slotY = VIEW_H - 22 - 96 + 8;
  slots.forEach(function (id, i) {
    const sx = slotX0 + i * 72;
    rr(ctx, sx, slotY, 64, 64, 6);
    ctx.fillStyle = i === sel ? 'rgba(255,179,71,0.15)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = i === sel ? '#ffb347' : '#2c3340';
    ctx.lineWidth = i === sel ? 2 : 1.5;
    ctx.stroke();
    text(ctx, String(i + 1), sx + 5, slotY + 10, 9, '#9aa3b2', 'left', true);
    ctx.fillStyle = gatherColor(id);
    ctx.beginPath();
    ctx.arc(sx + 32, slotY + 22, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, gatherIcon(id), sx + 32, slotY + 22, 11, '#ffffff', 'center', true);
    text(ctx, gatherName(id), sx + 32, slotY + 42, 10, '#ffffff', 'center', true);
    text(ctx, String(mapVal(inv, id)), sx + 32, slotY + 56, 13, '#ffb347', 'center', true);
  });
  const resin = mapVal(inv, 'resin'), bone = mapVal(inv, 'bone');
  const pelts = p.pelts || 0;
  const meals = state.meals != null ? state.meals : (p.meals || 0);
  text(ctx, 'Resin ' + resin + ' · Bone ' + bone + ' · Pelts ' + pelts + ' · Meals ' + meals, VIEW_W / 2, VIEW_H - 22 - 96 + 82, 12, '#ffb347', 'center', true);

  ctx.fillStyle = '#0a0d14';
  ctx.fillRect(0, VIEW_H - 22, VIEW_W, 22);
  text(ctx, CONTROLS_TEXT, VIEW_W / 2, VIEW_H - 11, 12, '#c8cdd8', 'center', false);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function wrapLines(ctx, str, maxW, size) {
  ctx.font = fontFor(size, false);
  const words = String(str).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (ctx.measureText(trial).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = trial;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawTitle(ctx, state) {
  dim(ctx);
  panel(ctx, 240, 70, 800, 580, '#e8a33d', 'rgba(10,14,22,0.92)');
  outlineText(ctx, GAME_TITLE, 640, 138, 52, '#ffb347', 'center', true);
  text(ctx, GAME_SUBTITLE, 640, 178, 18, '#dfe6ee', 'center', false);
  text(ctx, 'Five nights stand between Arka and home.', 640, 212, 14, '#b9c2cf', 'center', false);
  text(ctx, 'Chop by day, build at dusk, hold the firelight at night.', 640, 236, 14, '#b9c2cf', 'center', false);
  text(ctx, 'HOW TO PLAY', 640, 272, 15, '#ffb347', 'center', true);
  const lines = [
    'WASD / arrows — move Arka',
    'Click — chop pines, mine stone, fight wolves',
    'E — gather · F — campfire (5 wood, 3 stone)',
    'Q — eat · B — crafting · 1-8 — pick a slot',
    'P — pause · M — mute · S — save your game',
  ];
  lines.forEach(function (l, i) {
    text(ctx, l, 640, 296 + i * 22, 13, '#ffffff', 'center', false);
  });
  text(ctx, 'SAVE SLOTS', 640, 420, 14, '#ffb347', 'center', true);
  const saves = state.saves || [];
  for (let i = 0; i < 3; i++) {
    const cx = 310 + i * 225;
    rr(ctx, cx, 436, 210, 64, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = '#2c3340';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, 'SLOT ' + (i + 1), cx + 10, 452, 12, '#ffb347', 'left', true);
    const sv = saves[i];
    if (sv) {
      const n = sv.night != null ? sv.night : (sv.day || '?');
      const pts = sv.points != null ? sv.points : (sv.score || 0);
      text(ctx, 'Night ' + n + ' · ' + pts + ' pts', cx + 10, 472, 12, '#ffffff', 'left', true);
      const d = sv.date || sv.savedAt || sv.when || '';
      if (d) text(ctx, String(d), cx + 10, 490, 11, '#9aa3b2', 'left', false);
    } else {
      text(ctx, 'Empty — new game', cx + 10, 472, 12, '#9aa3b2', 'left', false);
    }
  }
  text(ctx, 'Press ENTER to start a new game', 640, 540, 15, '#ffffff', 'center', true);
  text(ctx, 'All art is drawn in canvas · All sound is synthesized · No network', 640, 578, 12, '#9aa3b2', 'center', false);
  text(ctx, 'A make.fun survival bounty entry', 640, 600, 12, '#9aa3b2', 'center', false);
}

function drawPause(ctx, state) {
  dim(ctx);
  panel(ctx, 440, 220, 400, 280, '#e8a33d', 'rgba(10,14,22,0.92)');
  outlineText(ctx, 'PAUSED', 640, 280, 34, '#ffb347', 'center', true);
  const p = state.player || {};
  const night = state.night || 1;
  text(ctx, 'Night ' + night + ' · Score ' + (p.points || 0), 640, 322, 14, '#ffffff', 'center', true);
  text(ctx, 'P — resume · S — save · M — mute', 640, 356, 13, '#c8cdd8', 'center', false);
  text(ctx, 'The wolves wait. The fire burns low.', 640, 388, 13, '#b9c2cf', 'center', false);
  text(ctx, 'Press P to resume', 640, 428, 14, '#ffb347', 'center', true);
}

function drawBuild(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600, '#e8a33d', 'rgba(10,14,22,0.92)');
  text(ctx, 'CRAFTING — 12 CRAFTABLES', 640, 102, 26, '#ffb347', 'center', true);
  text(ctx, 'Press a number to craft — costs come from your pack', 640, 130, 13, '#b9c2cf', 'center', false);
  const p = state.player || {};
  const inv = p.inventory || {};
  const recipes = asList(RECIPES);
  recipes.forEach(function (r, i) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 204 + col * 296, y = 150 + row * 104;
    const cost = r.cost || {};
    const entries = Object.keys(cost).map(function (k) { return cost[k] + ' ' + gatherName(k); });
    const affordable = Object.keys(cost).every(function (k) { return mapVal(inv, k) >= cost[k]; });
    const id = r.id || r.key || '';
    const built = mapVal(state.crafted, id) > 0 || hasIn(state.built, id);
    rr(ctx, x, y, 280, 92, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = affordable ? '#3fae5a' : '#2c3340';
    ctx.lineWidth = affordable ? 2 : 1.5;
    ctx.stroke();
    text(ctx, (i + 1) + '. ' + (r.name || r.id || 'Craftable'), x + 12, y + 18, 14, '#ffffff', 'left', true);
    if (built) text(ctx, 'BUILT', x + 268, y + 18, 11, '#7ee787', 'right', true);
    const desc = r.desc || r.description || '';
    const dlines = wrapLines(ctx, desc, 256, 12);
    dlines.slice(0, 2).forEach(function (dl, di) {
      text(ctx, dl, x + 12, y + 42 + di * 16, 12, '#c8cdd8', 'left', false);
    });
    text(ctx, entries.join(' · ') || 'Free', x + 12, y + 80, 12, affordable ? '#7ee787' : '#ff7b7b', 'left', true);
  });
  text(ctx, 'B — close · Green borders can be crafted now', 640, 596, 13, '#b9c2cf', 'center', false);
}

function costText(u) {
  if (!u) return 'Free';
  if (u.costText) return u.costText;
  const parts = [];
  if (u.pelts != null) parts.push(u.pelts + ' pelts');
  if (u.points != null) parts.push(u.points + ' pts');
  if (u.cost && typeof u.cost === 'object') {
    for (const k of Object.keys(u.cost)) parts.push(u.cost[k] + ' ' + k);
  } else if (typeof u.cost === 'number') {
    parts.push(u.cost + ' pts');
  }
  return parts.join(' · ') || 'Free';
}

function drawShop(ctx, state) {
  dim(ctx);
  panel(ctx, 190, 60, 900, 600, '#e8a33d', 'rgba(10,14,22,0.92)');
  text(ctx, "DAWN SHOP — OLD FEN'S WARES", 640, 102, 26, '#ffb347', 'center', true);
  const p = state.player || {};
  const nightNum = state.nightsSurvived ? state.nightsSurvived : (state.night || 1);
  text(ctx, 'Night ' + nightNum + ' survived · Pelts ' + (p.pelts || 0) + ' · Points ' + (p.points || 0), 640, 132, 14, '#ffffff', 'center', true);
  text(ctx, 'Press a number to buy — Old Fen takes pelts and points', 640, 158, 13, '#b9c2cf', 'center', false);
  const upgrades = asList(UPGRADES);
  upgrades.forEach(function (u, i) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 204 + col * 296, y = 190 + row * 160;
    const id = u.id || u.key || '';
    const owned = hasIn(state.upgradesOwned, id);
    rr(ctx, x, y, 280, 130, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = owned ? '#3fae5a' : '#2c3340';
    ctx.lineWidth = owned ? 2 : 1.5;
    ctx.stroke();
    text(ctx, (i + 1) + '. ' + (u.name || u.id || 'Upgrade'), x + 12, y + 20, 15, '#ffffff', 'left', true);
    const desc = u.desc || u.description || '';
    const dlines = wrapLines(ctx, desc, 256, 12);
    dlines.slice(0, 2).forEach(function (dl, di) {
      text(ctx, dl, x + 12, y + 46 + di * 16, 12, '#c8cdd8', 'left', false);
    });
    if (owned) text(ctx, 'OWNED', x + 12, y + 98, 13, '#7ee787', 'left', true);
    else text(ctx, costText(u), x + 12, y + 98, 13, '#ffb347', 'left', true);
    if (!owned) text(ctx, 'Press ' + (i + 1) + ' to buy', x + 12, y + 118, 11, '#9aa3b2', 'left', false);
  });
  text(ctx, 'Enter — continue to the next night · Esc — title', 640, 580, 13, '#b9c2cf', 'center', false);
}

function drawGameOver(ctx, state) {
  dim(ctx, 'rgba(40,0,0,0.6)');
  panel(ctx, 290, 180, 700, 360, '#c0392b', 'rgba(16,8,10,0.92)');
  const reason = String(state.gameOverReason || '');
  const title = /cold|freez|hunger|starv/i.test(reason) ? 'THE COLD TOOK ARKA' : 'ARKA FELL';
  outlineText(ctx, title, 640, 250, 36, '#ff5b4d', 'center', true);
  const p = state.player || {};
  const nights = state.nightsSurvived || 0;
  text(ctx, 'Survived ' + nights + (nights === 1 ? ' night' : ' nights') + ' · Score ' + (p.points || 0), 640, 300, 15, '#ffffff', 'center', true);
  text(ctx, 'The valley keeps its silence. The fire burns low.', 640, 336, 14, '#b9c2cf', 'center', false);
  text(ctx, 'Press Enter to try again', 640, 380, 15, '#ffb347', 'center', true);
  text(ctx, 'Tip: keep the fire fed, the wall spiked, and the torch lit.', 640, 414, 13, '#9aa3b2', 'center', false);
}

// ---------------------------------------------------------------------------
// Results screen — redesigned: narrow panel, two-column stats, compact
// horizontal score bars on full tracks, dawn scene visible around it.
// ---------------------------------------------------------------------------

function drawResults(ctx, state) {
  dim(ctx, 'rgba(0,0,0,0.5)');
  const p = state.player || {};
  const history = state.scoreHistory || [];
  const nightNum = state.nightsSurvived ? state.nightsSurvived : (state.night || 1);
  const nightPoints = state.lastNightPoints != null ? state.lastNightPoints
    : (history.length ? (history[history.length - 1].points != null ? history[history.length - 1].points : (history[history.length - 1].pts || 0)) : 0);
  const total = p.points != null ? p.points : (state.score || 0);
  const driven = state.wolvesDriven || 0;
  const slain = state.wolvesSlain || 0;
  const wood = mapVal(state.gatheredTotal, 'wood');
  const craftedCount = mapSum(state.crafted);
  // The campfire itself is listed among the structures, so it is not
  // counted twice: built structures (excluding the campfire entry) plus
  // one when the fire is lit.
  const builtStructures = (state.structures || []).filter(function (s) { return structureKey(s) !== 'campfire'; }).length;
  const structures = builtStructures + ((state.fire && state.fire.lit) ? 1 : 0);
  const victory = nightNum >= TOTAL_NIGHTS || (state.night || 0) > TOTAL_NIGHTS;

  const panelX = 330, panelW = 620, panelTop = 100;
  const cx = panelX + panelW / 2;
  const labelX = panelX + 42;
  const valueX = panelX + panelW - 42;
  const trackX = panelX + 42;
  const trackW = panelW - 84;

  let y = panelTop + 54;
  const titleY = y;
  const subY = y + 34;
  const rowY = subY + 42;
  const rows = [
    ['Score this night', nightPoints + ' pts'],
    ['Total score', total + ' pts'],
    ['Wolves driven off', driven + ' · slain ' + slain],
    ['Wood gathered', wood + ' · Crafted ' + craftedCount],
    ['Structures standing', String(structures)],
  ];
  const rowYs = rows.map(function (_, i) { return rowY + i * 32; });
  const headerY = rowYs[rowYs.length - 1] + 44;
  const barTop = headerY + 16;
  const barH = 30, barPitch = 38;
  const barCount = Math.max(history.length, 1);
  const barsBottom = barTop + (barCount - 1) * barPitch + barH;
  const foot1Y = barsBottom + 48;
  const foot2Y = foot1Y + 30;
  const panelBottom = foot2Y + 40;
  const panelH = panelBottom - panelTop;

  rr(ctx, panelX, panelTop, panelW, panelH, 14);
  ctx.fillStyle = 'rgba(13,16,26,0.94)';
  ctx.fill();
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 2;
  ctx.stroke();

  outlineText(ctx, 'SURVIVED NIGHT ' + nightNum, cx, titleY, 34, '#ffb347', 'center', true);
  text(ctx, 'Dawn breaks over Emberfall Vale. The camp still stands.', cx, subY, 15, '#d8e8d0', 'center', false);
  rows.forEach(function (r, i) {
    text(ctx, r[0], labelX, rowYs[i], 16, '#ffffff', 'left', true);
    text(ctx, r[1], valueX, rowYs[i], 16, '#ffffff', 'right', true);
  });
  text(ctx, 'SCORE PER NIGHT', cx, headerY, 15, '#ffb347', 'center', true);

  let maxPts = 100;
  for (const h of history) {
    const pts = h.points != null ? h.points : (h.pts != null ? h.pts : (h.score || 0));
    if (pts > maxPts) maxPts = pts;
  }
  history.forEach(function (h, i) {
    const n = h.night != null ? h.night : (h.n != null ? h.n : (i + 1));
    const pts = h.points != null ? h.points : (h.pts != null ? h.pts : (h.score || 0));
    const by = barTop + i * barPitch;
    rr(ctx, trackX, by, trackW, barH, 8);
    ctx.fillStyle = '#1c2333';
    ctx.fill();
    ctx.strokeStyle = '#333d52';
    ctx.lineWidth = 1;
    ctx.stroke();
    const fillW = Math.max(0, Math.min(trackW, (pts / maxPts) * trackW));
    if (fillW > 0) {
      rr(ctx, trackX, by, fillW, barH, 8);
      ctx.fillStyle = '#f08c1e';
      ctx.fill();
    }
    const label = 'Night ' + n + ' — ' + pts;
    ctx.font = fontFor(15, true);
    const tw = ctx.measureText(label).width;
    if (fillW >= tw + 18) {
      text(ctx, label, trackX + fillW / 2, by + barH / 2, 15, '#ffffff', 'center', true);
    } else {
      text(ctx, label, trackX + 10, by + barH / 2, 15, '#ffffff', 'left', true);
    }
  });

  if (victory) {
    outlineText(ctx, 'YOU SURVIVED ALL ' + TOTAL_NIGHTS + ' NIGHTS — EMBERFALL VALE IS HOME', cx, foot1Y, 16, '#7ee787', 'center', true);
    text(ctx, 'Press Enter to play again, or S to save your victory', cx, foot2Y, 14, '#ffffff', 'center', false);
  } else {
    text(ctx, 'Night ' + (nightNum + 1) + ' comes at dusk — visit the shop first', cx, foot1Y, 16, '#ffb347', 'center', true);
    text(ctx, 'Press Enter for the shop · S to save · Esc for title', cx, foot2Y, 14, '#ffffff', 'center', false);
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function isCtx(v) {
  return v && typeof v.fillRect === 'function' && v.canvas;
}

function resolveArgs(a, b, c) {
  let ctx = null, state = null;
  for (const v of [a, b]) {
    if (!v) continue;
    if (isCtx(v)) ctx = v;
    else if (typeof v.getContext === 'function') {
      try { ctx = v.getContext('2d'); } catch (e) { /* keep looking */ }
    } else if (v.player || v.world || v.mode || v.wolves) state = v;
  }
  if (!state) state = (a && typeof a === 'object') ? a : b;
  let time = (typeof c === 'number') ? c : 0;
  if (typeof c !== 'number' && state && typeof state.time === 'number') time = state.time;
  return { ctx: ctx, state: state, time: time };
}

function cameraFor(state) {
  const p = state.player || { x: WORLD_W / 2, y: WORLD_H / 2 };
  const cam = state.camera || null;
  let cx = cam ? (cam.x || 0) : p.x - VIEW_W / 2;
  let cy = cam ? (cam.y || 0) : p.y - VIEW_H / 2;
  cx = clamp(cx, 0, Math.max(0, WORLD_W - VIEW_W));
  cy = clamp(cy, 0, Math.max(0, WORLD_H - VIEW_H));
  return { x: cx, y: cy };
}

export function render(a, b, t) {
  const resolved = resolveArgs(a, b, t);
  const ctx = resolved.ctx;
  const state = resolved.state;
  const time = resolved.time;
  if (!ctx || !state) return;
  labelQueue.length = 0;
  reservedRects.length = 0;

  const info = phaseInfo(state.dayTime != null ? state.dayTime : 0);
  const darkness = darknessFor(state.dayTime != null ? state.dayTime : 0, info.phase);
  const cam = cameraFor(state);
  const mode = state.mode || 'play';
  const w = state.world || {};

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();

  drawGround(ctx, state, info.phase, time, cam);
  drawCabin(ctx, state, cam);
  for (const pine of (w.pines || [])) drawPine(ctx, pine, info.phase, time, cam);
  for (const rock of (w.rocks || [])) drawRock(ctx, rock, cam);
  for (const bush of (w.bushes || [])) drawBush(ctx, bush, cam);
  for (const mush of (w.mushrooms || [])) drawMushroom(ctx, mush, cam);
  for (const herb of (w.herbs || [])) drawHerb(ctx, herb, cam);
  for (const fl of (w.flint || [])) drawFlint(ctx, fl, cam);
  for (const s of (state.structures || [])) drawStructure(ctx, s, cam);
  drawCampFlag(ctx, state, cam);
  drawFire(ctx, state, time, cam);
  drawRabbit(ctx, state.rabbit, time, cam);
  drawTrader(ctx, state.trader, time, cam);
  for (const wolf of (state.wolves || [])) drawWolf(ctx, wolf, time, cam);
  for (const bear of (state.bears || [])) drawBear(ctx, bear, time, cam);
  drawPlayer(ctx, state, time, cam);
  drawParticles(ctx, state, time, cam);
  flushLabels(ctx);

  drawLighting(ctx, state, cam, darkness, time);

  if (mode === 'play') {
    const p = state.player;
    if (p) {
      const px = p.x - cam.x, py = p.y - cam.y;
      const ax = px + Math.cos(state.aimAngle || 0) * 44;
      const ay = py + Math.sin(state.aimAngle || 0) * 44;
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(ax, ay, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (mode === 'play' || mode === 'build') drawHUD(ctx, state, info, time);

  if (mode === 'title') drawTitle(ctx, state);
  else if (mode === 'pause') drawPause(ctx, state);
  else if (mode === 'build') drawBuild(ctx, state);
  else if (mode === 'shop') drawShop(ctx, state);
  else if (mode === 'results') drawResults(ctx, state);
  else if (mode === 'gameover') drawGameOver(ctx, state);

  ctx.restore();
}
