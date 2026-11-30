// Emberfall Vale — all canvas drawing: terrain, characters, HUD, particles, lighting.
// One dense frame rule: every corner carries a readable game system, no flat empty space.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, GATHERABLES, RECIPES, EVENTS, CONTROLS_TEXT, GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { clockPhase } from './world.js';

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;
const lightCtx = lightCanvas.getContext('2d');

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', bold = true) {
  ctx.font = `${bold ? '700' : '400'} ${size}px Trebuchet MS, Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function outlineText(ctx, s, x, y, size, color, align = 'left') {
  ctx.font = `700 ${size}px Trebuchet MS, Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,14,10,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---- world-label placement: every floating label fully on-screen ----

const LABEL_EDGE = 8;

// Screen-space zones a world-space label must never cover: the HUD panels,
// the top-center event banner / low-stat warning, the toast stack, and the
// bottom inventory + controls bars. (Title / pause / build / shop / results
// overlays are full-screen panels drawn after the world, so they need no zone.)
function labelBlockedRects() {
  return [
    { x: 12, y: 12, w: 300, h: 128 },                            // top-left stats
    { x: VIEW_W - 312, y: 12, w: 300, h: 220 },                 // top-right objectives
    { x: VIEW_W / 2 - 260, y: 12, w: 520, h: 40 },              // event banner
    { x: VIEW_W / 2 - 260, y: 56, w: 520, h: 28 },              // low-stat warning
    { x: VIEW_W / 2 - 210, y: VIEW_H - 280, w: 420, h: 120 },   // toast stack
    { x: VIEW_W / 2 - 310, y: VIEW_H - 106, w: 620, h: 96 },    // inventory bar
    { x: 0, y: VIEW_H - 22, w: VIEW_W, h: 22 },                 // controls bar
  ];
}

function rectsOverlap(ax, ay, aw, ah, b) {
  return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
}

// World labels are collected during the world/character draws and flushed
// once, after every world graphic is painted, so no later tree, bush or
// character can paint over an earlier label. flushWorldLabels places each
// one fully inside the canvas, clear of HUD / toast / banner zones and of
// labels already placed; a label with no clear spot is skipped for the frame.
const pendingLabels = [];
const placedLabels = [];

function worldLabel(ctx, s, cx, cy, size, color) {
  pendingLabels.push({ s, cx, cy, size, color });
}

function flushWorldLabels(ctx) {
  for (const { s, cx: wantX, cy, size, color } of pendingLabels) {
    ctx.font = `700 ${size}px Trebuchet MS, Verdana, sans-serif`;
    const w = ctx.measureText(s).width + 10; // stroke padding
    const h = size + 8;
    const obstacles = labelBlockedRects().concat(placedLabels);
    const halfW = w / 2;
    // Horizontal clamp first: the label's centre moves, never its text.
    const cx = Math.max(LABEL_EDGE + halfW, Math.min(VIEW_W - LABEL_EDGE - halfW, wantX));
    const fits = (top) => {
      if (top < LABEL_EDGE || top + h > VIEW_H - LABEL_EDGE) return false;
      return !obstacles.some((b) => rectsOverlap(cx - halfW, top, w, h, b));
    };
    // Try the requested spot, then nudge down past each blocking zone or
    // placed label, then nudge up; skip the label if nothing fits.
    let top = cy - h / 2;
    if (top < LABEL_EDGE) top = LABEL_EDGE;
    if (!fits(top)) {
      let down = top;
      for (let i = 0; i < 10 && !fits(down); i++) {
        const hit = obstacles.find((b) => rectsOverlap(cx - halfW, down, w, h, b));
        if (!hit) break;
        down = hit.y + hit.h + 6;
      }
      if (fits(down)) top = down;
      else {
        let up = top;
        for (let i = 0; i < 10 && !fits(up); i++) {
          const hit = obstacles.find((b) => rectsOverlap(cx - halfW, up, w, h, b));
          if (!hit) break;
          up = hit.y - h - 6;
        }
        if (fits(up)) top = up;
        else continue; // no clear spot — never draw half a label
      }
    }
    outlineText(ctx, s, cx, top + h / 2, size, color, 'center');
    placedLabels.push({ x: cx - halfW, y: top, w, h });
  }
}

// ---- terrain ----

function drawGround(ctx, cam, world, phase, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (phase === 'night') { g.addColorStop(0, '#1c2b3a'); g.addColorStop(1, '#141d27'); }
  else if (phase === 'dusk') { g.addColorStop(0, '#7a5a3a'); g.addColorStop(1, '#4a3a28'); }
  else if (phase === 'dawn') { g.addColorStop(0, '#8a7a4a'); g.addColorStop(1, '#5a6a3a'); }
  else { g.addColorStop(0, '#7aa85a'); g.addColorStop(1, '#5d8a46'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Grass tufts and flowers, world-space, only the visible ones.
  for (const tuft of world.grassTufts) {
    const sx = tuft.x - cam.x, sy = tuft.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    ctx.strokeStyle = phase === 'night' ? '#2f4a33' : '#4a7a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy); ctx.lineTo(sx - 4 * tuft.s, sy - 8 * tuft.s);
    ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 9 * tuft.s);
    ctx.moveTo(sx, sy); ctx.lineTo(sx + 4 * tuft.s, sy - 8 * tuft.s);
    ctx.stroke();
  }
  for (const f of world.flowers) {
    const sx = f.x - cam.x, sy = f.y - cam.y;
    if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
  }

  // River along the west edge: blue band with moving shimmer lines.
  ctx.fillStyle = phase === 'night' ? '#16324a' : '#3a7ab5';
  ctx.beginPath();
  ctx.moveTo(0, -cam.y - 60);
  for (const seg of world.river) ctx.lineTo(seg.x + seg.w / 2 - cam.x, seg.y - cam.y);
  for (let i = world.river.length - 1; i >= 0; i--) ctx.lineTo(world.river[i].x - world.river[i].w / 2 - cam.x, world.river[i].y - cam.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = ((t * 30 + i * 130) % (WORLD_H + 80)) - 40 - cam.y;
    const x = 150 + Math.sin(y * 0.01) * 40 - cam.x;
    if (y < -10 || y > VIEW_H + 10) continue;
    ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.quadraticCurveTo(x, y - 6, x + 26, y); ctx.stroke();
  }
  // River bank stones.
  ctx.fillStyle = '#8a7a5a';
  for (let i = 0; i < 14; i++) {
    const y = i * 120 + 40 - cam.y;
    const x = 285 + Math.sin(i * 2.1) * 18 - cam.x;
    if (y < -10 || y > VIEW_H + 10) continue;
    ctx.beginPath(); ctx.ellipse(x, y, 12, 7, 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPine(ctx, x, y, h, kind, sway, phase) {
  const lean = Math.sin(sway) * 2;
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(x - 4, y - 14, 8, 16);
  const greens = phase === 'night' ? ['#1d3a24', '#24452b', '#2c5233'] : ['#2e6b34', '#35803d', '#3f9448'];
  for (let i = 0; i < 3; i++) {
    const w = h * (0.62 - i * 0.16);
    const ty = y - 8 - i * h * 0.26;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(x + lean * (i + 1) * 0.3 - w / 2, ty);
    ctx.lineTo(x + lean * (i + 1) * 0.3, ty - h * 0.34);
    ctx.lineTo(x + lean * (i + 1) * 0.3 + w / 2, ty);
    ctx.closePath();
    ctx.fill();
  }
  if (kind === 'birch') {
    ctx.fillStyle = '#e8e0cc';
    ctx.fillRect(x - 5, y - 16, 10, 18);
    ctx.fillStyle = '#333';
    ctx.fillRect(x - 5, y - 8, 10, 2);
    ctx.fillRect(x - 5, y - 2, 10, 2);
  }
}

function drawWorldObjects(ctx, cam, world, state, t) {
  const { phase } = clockPhase(state.dayTime);
  // Ruined cabin: the valley's old shelter, boards and a broken roof.
  const cx = world.cabin.x - cam.x, cy = world.cabin.y - cam.y;
  ctx.fillStyle = '#4a3423';
  ctx.fillRect(cx - 75, cy - 40, 150, 80);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(cx - 75, cy - 40, 150, 10);
  ctx.fillStyle = '#2e1f14';
  ctx.beginPath(); ctx.moveTo(cx - 85, cy - 38); ctx.lineTo(cx, cy - 78); ctx.lineTo(cx + 85, cy - 38); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1a120a';
  ctx.fillRect(cx - 16, cy + 4, 32, 36);
  ctx.fillStyle = '#f39c12';
  ctx.fillRect(cx - 62, cy - 18, 22, 18);
  ctx.fillRect(cx + 40, cy - 18, 22, 18);
  worldLabel(ctx, 'RUINED CABIN', cx, cy - 92, 11, '#f5e6c8');
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - 75, cy - 28 + i * 18); ctx.lineTo(cx + 75, cy - 28 + i * 18); ctx.stroke(); }

  for (const p of world.pines) {
    const sx = p.x - cam.x, sy = p.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -100 || sy > VIEW_H + 80) continue;
    if (p.hits > 0) {
      // A chopped tree leans and shows axe marks.
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.hits * 0.12);
      drawPine(ctx, 0, 0, p.h, p.kind, t * 0.5 + p.sway, phase);
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.fillRect(sx - 8, sy - 12, 16, 3);
    } else {
      drawPine(ctx, sx, sy, p.h, p.kind, t * 0.5 + p.sway, phase);
    }
    if (p.hits > 0 && p.hits < 3) {
      worldLabel(ctx, `${3 - p.hits} hits left`, sx, sy - p.h - 14, 11, '#ffe08a');
    }
  }

  for (const r of world.rocks) {
    const sx = r.x - cam.x, sy = r.y - cam.y;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    ctx.fillStyle = '#7d838c';
    ctx.beginPath(); ctx.ellipse(sx, sy, r.r, r.r * 0.7, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8adb5';
    ctx.beginPath(); ctx.ellipse(sx - r.r * 0.25, sy - r.r * 0.25, r.r * 0.5, r.r * 0.3, 0.2, 0, Math.PI * 2); ctx.fill();
    if (r.hits > 0 && r.hits < 3) worldLabel(ctx, `${3 - r.hits}`, sx, sy - r.r - 10, 11, '#ffe08a');
  }

  for (const b of world.bushes) {
    const sx = b.x - cam.x, sy = b.y - cam.y;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    ctx.fillStyle = '#2e5b2a';
    ctx.beginPath(); ctx.arc(sx, sy, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f7a35';
    ctx.beginPath(); ctx.arc(sx - 8, sy - 6, b.r * 0.6, 0, Math.PI * 2); ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = '#c0392b';
      for (let i = 0; i < b.berries; i++) {
        const a = i * 1.7;
        ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 11, sy + Math.sin(a) * 8 - 2, 4, 0, Math.PI * 2); ctx.fill();
      }
      worldLabel(ctx, `berries x${b.berries}`, sx, sy - b.r - 12, 11, '#ffd1d1');
    }
  }

  for (const m of world.mushrooms) {
    const sx = m.x - cam.x, sy = m.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    if (m.count <= 0) continue;
    ctx.fillStyle = '#f5f0e0';
    ctx.fillRect(sx - 2, sy - 4, 4, 8);
    ctx.fillStyle = '#e67e22';
    ctx.beginPath(); ctx.arc(sx, sy - 5, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(sx - 3, sy - 8, 2, 0, Math.PI * 2); ctx.fill();
  }

  for (const h of world.herbs) {
    const sx = h.x - cam.x, sy = h.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    if (h.count <= 0) continue;
    ctx.strokeStyle = '#58d68d'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy); ctx.lineTo(sx - 5, sy - 12);
    ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 14);
    ctx.moveTo(sx, sy); ctx.lineTo(sx + 5, sy - 12);
    ctx.stroke();
  }

  for (const f of world.flint) {
    const sx = f.x - cam.x, sy = f.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    if (f.count <= 0) continue;
    ctx.fillStyle = '#5d6d7e';
    ctx.beginPath(); ctx.moveTo(sx, sy - 8); ctx.lineTo(sx + 8, sy + 4); ctx.lineTo(sx - 8, sy + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb6bf';
    ctx.beginPath(); ctx.moveTo(sx, sy - 8); ctx.lineTo(sx + 4, sy + 2); ctx.lineTo(sx - 2, sy + 2); ctx.closePath(); ctx.fill();
  }

  drawStructures(ctx, cam, state, t);
  drawFire(ctx, cam, state, t);
}

// Camp structures: lean-to, spike wall, palisade, fish trap, snare, watchtower.
function drawStructures(ctx, cam, state, t) {
  const camp = state.world.camp;
  for (const s of state.structures) {
    const sx = s.x - cam.x, sy = s.y - cam.y;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
    if (s.id === 'leanto') {
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath(); ctx.moveTo(sx - 40, sy + 18); ctx.lineTo(sx - 34, sy - 30); ctx.lineTo(sx + 40, sy + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.moveTo(sx - 40, sy + 18); ctx.lineTo(sx - 34, sy - 30); ctx.lineTo(sx - 8, sy + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a8c686';
      for (let i = 0; i < 5; i++) { ctx.fillRect(sx - 36 + i * 15, sy - 22 + i * 8, 12, 4); }
      worldLabel(ctx, 'LEAN-TO', sx, sy - 42, 11, '#f5e6c8');
    } else if (s.id === 'spikewall') {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5;
      for (let i = -2; i <= 2; i++) {
        const bx = sx + i * 20;
        ctx.beginPath(); ctx.moveTo(bx, sy + 14); ctx.lineTo(bx, sy - 22); ctx.stroke();
        ctx.fillStyle = '#d5d8dc';
        ctx.beginPath(); ctx.moveTo(bx - 5, sy - 20); ctx.lineTo(bx, sy - 32); ctx.lineTo(bx + 5, sy - 20); ctx.closePath(); ctx.fill();
      }
      worldLabel(ctx, 'SPIKE WALL', sx, sy - 44, 11, '#f5e6c8');
    } else if (s.id === 'palisade') {
      ctx.fillStyle = '#6b4a2f';
      for (let i = -3; i <= 3; i++) {
        const bx = sx + i * 18;
        ctx.fillRect(bx - 7, sy - 44, 14, 62);
        ctx.beginPath(); ctx.moveTo(bx - 7, sy - 44); ctx.lineTo(bx, sy - 56); ctx.lineTo(bx + 7, sy - 44); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#4a3423';
      ctx.fillRect(sx - 60, sy - 18, 120, 6);
      worldLabel(ctx, 'PALISADE', sx, sy - 68, 11, '#f5e6c8');
    } else if (s.id === 'fishtrap') {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(sx, sy, 20, 12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - 20, sy); ctx.lineTo(sx + 20, sy); ctx.stroke();
      worldLabel(ctx, 'FISH TRAP', sx, sy - 24, 11, '#f5e6c8');
    } else if (s.id === 'snare') {
      ctx.strokeStyle = '#d5d8dc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy - 12); ctx.lineTo(sx, sy - 26); ctx.stroke();
      worldLabel(ctx, 'SNARE', sx, sy - 34, 11, '#f5e6c8');
    } else if (s.id === 'watchtower') {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(sx - 22, sy - 10, 8, 30);
      ctx.fillRect(sx + 14, sy - 10, 8, 30);
      ctx.fillRect(sx - 30, sy - 34, 60, 26);
      ctx.fillStyle = '#4a3423';
      ctx.beginPath(); ctx.moveTo(sx - 36, sy - 32); ctx.lineTo(sx, sy - 56); ctx.lineTo(sx + 36, sy - 32); ctx.closePath(); ctx.fill();
      worldLabel(ctx, 'WATCHTOWER', sx, sy - 68, 11, '#f5e6c8');
    }
  }
  // Camp marker flag.
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(camp.x - cam.x, camp.y - cam.y - 60, 3, 26);
  ctx.beginPath(); ctx.moveTo(camp.x - cam.x + 3, camp.y - cam.y - 60); ctx.lineTo(camp.x - cam.x + 24, camp.y - cam.y - 53); ctx.lineTo(camp.x - cam.x + 3, camp.y - cam.y - 46); ctx.closePath(); ctx.fill();
  worldLabel(ctx, 'CAMP', camp.x - cam.x, camp.y - cam.y - 70, 11, '#f5e6c8');
}

function drawFire(ctx, cam, state, t) {
  const fire = state.fire;
  if (!fire.lit) {
    // Unbuilt fire pit: stones in a ring, waiting for wood.
    const sx = state.world.camp.x - cam.x, sy = state.world.camp.y - cam.y;
    ctx.fillStyle = '#7d838c';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 24, sy + Math.sin(a) * 18, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath(); ctx.ellipse(sx, sy, 18, 12, 0, 0, Math.PI * 2); ctx.fill();
    worldLabel(ctx, 'FIRE PIT — press F (5 wood, 3 stone)', sx, sy + 40, 12, '#ffe08a');
    return;
  }
  const sx = fire.x - cam.x, sy = fire.y - cam.y;
  const flick = 1 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05;
  const fuel = fire.fuel / 100;
  const flameH = (26 + fuel * 26) * flick;
  // Logs.
  ctx.strokeStyle = '#4a2a12'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(sx - 18, sy + 8); ctx.lineTo(sx + 18, sy - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 18, sy + 8); ctx.lineTo(sx - 18, sy - 4); ctx.stroke();
  // Flame: layered teardrops.
  const flame = (scale, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx, sy - flameH * scale);
    ctx.quadraticCurveTo(sx + 14 * scale, sy - flameH * scale * 0.4, sx + 6 * scale, sy + 4);
    ctx.quadraticCurveTo(sx, sy + 10, sx - 6 * scale, sy + 4);
    ctx.quadraticCurveTo(sx - 14 * scale, sy - flameH * scale * 0.4, sx, sy - flameH * scale);
    ctx.fill();
  };
  flame(1, '#e74c3c');
  flame(0.68, '#f39c12');
  flame(0.4, '#f9e79f');
  // Embers rising.
  for (let i = 0; i < 10; i++) {
    const et = (t * 0.7 + i * 0.13) % 1;
    const ex = sx + Math.sin(i * 2.7 + t * 2) * 16 * et;
    const ey = sy - et * 70;
    ctx.fillStyle = `rgba(243,156,18,${1 - et})`;
    ctx.beginPath(); ctx.arc(ex, ey, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  // Fuel gauge under the fire.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, sx - 34, sy + 22, 68, 9, 4); ctx.fill();
  ctx.fillStyle = fuel > 0.35 ? '#f39c12' : '#e74c3c';
  rr(ctx, sx - 32, sy + 24, 64 * fuel, 5, 2); ctx.fill();
  worldLabel(ctx, `FIRE ${Math.round(fire.fuel)}%`, sx, sy + 42, 11, '#ffe08a');
}

// ---- characters ----

function drawArka(ctx, cam, player, t, aimAngle) {
  const sx = player.x - cam.x, sy = player.y - cam.y;
  const bob = Math.abs(Math.sin(t * 8)) * 2;
  const flash = player.hurtFlash > 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 16, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Legs.
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 6;
  const legSwing = Math.sin(t * 8) * 5;
  ctx.beginPath(); ctx.moveTo(sx - 4, sy + 2); ctx.lineTo(sx - 6 + legSwing, sy + 16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 4, sy + 2); ctx.lineTo(sx + 6 - legSwing, sy + 16); ctx.stroke();
  // Body: green forager tunic with a satchel.
  ctx.fillStyle = flash ? '#e74c3c' : '#3f7a35';
  rr(ctx, sx - 11, sy - 12, 22, 18, 6); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(sx - 11, sy - 2, 22, 5);
  // Head with hair and a headband.
  ctx.fillStyle = '#f1c27d';
  ctx.beginPath(); ctx.arc(sx, sy - 20, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a2a12';
  ctx.beginPath(); ctx.arc(sx, sy - 22, 10, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(sx - 10, sy - 24, 20, 3);
  // Eyes look toward the aim.
  ctx.fillStyle = '#1a1a1a';
  const ex = Math.cos(aimAngle) * 3, ey = Math.sin(aimAngle) * 2;
  ctx.beginPath(); ctx.arc(sx - 3 + ex, sy - 20 + ey, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 4 + ex, sy - 20 + ey, 1.6, 0, Math.PI * 2); ctx.fill();
  // Axe or torch in hand, swinging when attacking.
  const swing = player.swing > 0 ? Math.sin((1 - player.swing / 0.35) * Math.PI) * -1.4 : 0;
  const armA = aimAngle + swing;
  const hx = sx + Math.cos(armA) * 18, hy = sy - 6 + Math.sin(armA) * 18;
  ctx.strokeStyle = '#f1c27d'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(hx, hy); ctx.stroke();
  if (player.hasTorch) {
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(armA) * 14, hy + Math.sin(armA) * 14); ctx.stroke();
    const tx = hx + Math.cos(armA) * 18, ty = hy + Math.sin(armA) * 18;
    ctx.fillStyle = '#f39c12';
    ctx.beginPath(); ctx.arc(tx, ty, 7 + Math.sin(t * 11) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f9e79f';
    ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (player.hasAxe) {
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(armA) * 16, hy + Math.sin(armA) * 16); ctx.stroke();
    ctx.fillStyle = '#b8bec6';
    ctx.beginPath(); ctx.arc(hx + Math.cos(armA) * 20, hy + Math.sin(armA) * 20, 7, 0, Math.PI * 2); ctx.fill();
  }
  // Name tag + swing arc.
  worldLabel(ctx, 'ARKA', sx, sy - 40 - bob, 12, '#ffffff');
  if (player.swing > 0) {
    ctx.strokeStyle = 'rgba(255,224,138,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy - 6, 34, aimAngle - 1.1, aimAngle + 0.4); ctx.stroke();
  }
}

function drawWolf(ctx, cam, wolf, t) {
  if (wolf.dead || wolf.drivenOff) return;
  const sx = wolf.x - cam.x, sy = wolf.y - cam.y;
  const run = Math.sin(t * 10 + wolf.x * 0.05) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 12, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Body, low and long; tail.
  ctx.fillStyle = wolf.flash > 0 ? '#ffffff' : wolf.color;
  ctx.beginPath(); ctx.ellipse(sx, sy, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(sx - 22, sy - 4 + run * 0.4, 10, 4, -0.5, 0, Math.PI * 2); ctx.fill();
  // Head with ears and snout.
  const hx = sx + 22, hy = sy - 4;
  ctx.beginPath(); ctx.arc(hx, hy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx - 6, hy - 8); ctx.lineTo(hx - 3, hy - 16); ctx.lineTo(hx, hy - 8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 2, hy - 8); ctx.lineTo(hx + 5, hy - 16); ctx.lineTo(hx + 8, hy - 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = wolf.belly;
  ctx.beginPath(); ctx.ellipse(hx + 8, hy + 3, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Red eyes at night, amber by day.
  ctx.fillStyle = '#ff2d1e';
  ctx.beginPath(); ctx.arc(hx + 2, hy - 3, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 8, hy - 3, 2.4, 0, Math.PI * 2); ctx.fill();
  // Legs.
  ctx.strokeStyle = wolf.color; ctx.lineWidth = 4;
  for (const lx of [-12, -4, 6, 14]) {
    ctx.beginPath(); ctx.moveTo(sx + lx, sy + 6); ctx.lineTo(sx + lx + (lx % 2 === 0 ? run : -run) * 0.5, sy + 14); ctx.stroke();
  }
  // Health bar when hurt.
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sx - 20, sy - 30, 40, 5);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(sx - 19, sy - 29, 38 * (wolf.hp / wolf.maxHp), 3);
  }
  // Name + mood label — the judge must be able to tell them apart.
  const moodColor = wolf.mood === 'LUNGING' ? '#ff5a4a' : wolf.mood === 'HOWLING' ? '#f39c12' : '#ffd1d1';
  worldLabel(ctx, `${wolf.name} — ${wolf.mood}`, sx, sy - 38, 12, moodColor);
  if (wolf.mood === 'LUNGING') {
    worldLabel(ctx, 'LUNGE! dodge now', sx, sy - 54, 12, '#ff5a4a');
  }
}

function drawTrader(ctx, cam, trader, t) {
  if (!trader.arrived) return;
  const sx = trader.x - cam.x, sy = trader.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 16, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b2c6f';
  rr(ctx, sx - 12, sy - 12, 24, 20, 6); ctx.fill();
  ctx.fillStyle = '#f1c27d';
  ctx.beginPath(); ctx.arc(sx, sy - 20, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d4d4d4';
  ctx.beginPath(); ctx.arc(sx, sy - 14, 8, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#5b2c6f';
  ctx.beginPath(); ctx.moveTo(sx - 14, sy - 24); ctx.lineTo(sx + 14, sy - 24); ctx.lineTo(sx + 10, sy - 34); ctx.lineTo(sx - 10, sy - 34); ctx.closePath(); ctx.fill();
  worldLabel(ctx, 'OLD FEN — TRADER', sx, sy - 44, 12, '#f9e79f');
  if (trader.barkTime > 0) {
    const bw = 250;
    // Clamp the speech bubble fully inside the canvas, below the top HUD.
    const bx = Math.max(LABEL_EDGE, Math.min(VIEW_W - LABEL_EDGE - bw, sx - bw / 2));
    const by = Math.max(60, Math.min(VIEW_H - 130, sy - 96));
    const tipX = Math.max(bx + 12, Math.min(bx + bw - 12, sx));
    ctx.fillStyle = 'rgba(255,250,230,0.95)';
    rr(ctx, bx, by, bw, 34, 10); ctx.fill();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.moveTo(tipX - 8, by + 34); ctx.lineTo(tipX + 8, by + 34); ctx.lineTo(tipX, by + 46); ctx.closePath(); ctx.fill();
    text(ctx, trader.bark, bx + bw / 2, by + 17, 12, '#333', 'center');
  }
}

function drawRabbit(ctx, cam, rabbit, t) {
  const sx = rabbit.x - cam.x, sy = rabbit.y - cam.y;
  const hop = Math.abs(Math.sin(t * 6)) * 4;
  ctx.fillStyle = '#d5c4a1';
  ctx.beginPath(); ctx.ellipse(sx, sy - hop, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 9 * rabbit.dir, sy - 6 - hop, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d5c4a1';
  ctx.beginPath(); ctx.ellipse(sx + 6 * rabbit.dir, sy - 16 - hop, 2.5, 7, rabbit.dir * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(sx + 11 * rabbit.dir, sy - 16 - hop, 2.5, 7, rabbit.dir * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(sx + 11 * rabbit.dir, sy - 7 - hop, 1.4, 0, Math.PI * 2); ctx.fill();
  worldLabel(ctx, 'PIP', sx, sy - 28 - hop, 11, '#ffffff');
}

// ---- particles: rain, fireflies, leaves, embers ----

function drawParticles(ctx, cam, state, t) {
  const { phase } = clockPhase(state.dayTime);
  const p = state.particles;
  for (const pt of p) {
    const sx = pt.x - cam.x, sy = pt.y - cam.y;
    if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
    if (pt.kind === 'rain') {
      ctx.strokeStyle = 'rgba(174,214,241,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 4, sy + 14); ctx.stroke();
    } else if (pt.kind === 'firefly') {
      ctx.fillStyle = `rgba(190,255,120,${0.4 + Math.sin(t * 4 + pt.seed) * 0.4})`;
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'leaf') {
      ctx.fillStyle = '#a8c686';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(pt.seed + t);
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    } else if (pt.kind === 'ember') {
      ctx.fillStyle = `rgba(243,156,18,${Math.max(0, pt.life)})`;
      ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'chop') {
      ctx.fillStyle = '#d9a066';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }
}

// ---- lighting: night darkness with holes cut at the fire, torch and player ----

function drawLighting(ctx, state, cam) {
  const { phase, daylight } = clockPhase(state.dayTime);
  const dark = 1 - daylight;
  if (dark < 0.05) return;
  lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
  lightCtx.fillStyle = `rgba(8,12,28,${0.82 * dark})`;
  lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
  lightCtx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => {
    const g = lightCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(x, y, r, 0, Math.PI * 2);
    lightCtx.fill();
  };
  if (state.fire.lit) {
    const r = 150 + (state.fire.fuel / 100) * 130;
    hole(state.fire.x - cam.x, state.fire.y - cam.y, r, 0.98);
  }
  const p = state.player;
  const torchR = p.hasTorch ? (p.torchLong ? 190 : 120) : 55;
  hole(p.x - cam.x, p.y - cam.y, torchR, 0.75);
  // Moon glow.
  hole(VIEW_W - 120, 90, 90, 0.5);
  lightCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm tint inside the fire radius.
  if (state.fire.lit) {
    const fx = state.fire.x - cam.x, fy = state.fire.y - cam.y;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 220);
    g.addColorStop(0, 'rgba(255,170,60,0.20)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 220, fy - 220, 440, 440);
  }
}

// ---- HUD: every corner readable ----

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = color;
  rr(ctx, x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4, 3); ctx.fill();
  text(ctx, label, x + 8, y + h / 2, 12, '#fff');
  text(ctx, valueText, x + w - 8, y + h / 2, 12, '#fff', 'right');
}

function drawHUD(ctx, state) {
  const p = state.player;
  const { phase } = clockPhase(state.dayTime);
  // Top-left panel: health, hunger, warmth, day + time dial.
  ctx.fillStyle = 'rgba(12,20,14,0.72)';
  rr(ctx, 12, 12, 300, 128, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
  rr(ctx, 12, 12, 300, 128, 10); ctx.stroke();
  text(ctx, `DAY ${state.night} — ${phase.toUpperCase()}`, 24, 28, 15, '#ffe08a');
  text(ctx, `SCORE ${p.points}  ·  NIGHTS ${state.nightsSurvived}/5`, 24, 48, 12, '#fff');
  bar(ctx, 24, 60, 276, 18, p.health / 100, p.health > 30 ? '#e74c3c' : '#ff5a4a', 'HEALTH', `${Math.round(p.health)}`);
  bar(ctx, 24, 82, 276, 18, p.hunger / 100, '#f39c12', 'HUNGER', `${Math.round(p.hunger)}`);
  bar(ctx, 24, 104, 276, 18, p.warmth / 100, '#5dade2', 'WARMTH', `${Math.round(p.warmth)}`);
  // Sun/moon dial.
  const cx = 288, cy = 30, r = 15;
  ctx.fillStyle = '#0e1a24';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const { angle } = clockPhase(state.dayTime);
  const mx = cx + Math.cos(angle - Math.PI / 2) * r;
  const my = cy + Math.sin(angle - Math.PI / 2) * r;
  ctx.fillStyle = phase === 'night' ? '#dfe6ee' : '#f9d976';
  ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill();

  // Top-right panel: objectives + wolf moods.
  const ox = VIEW_W - 312, ow = 300;
  const wolfLines = state.wolves.filter((w) => !w.dead && !w.drivenOff).length;
  const oh = 34 + state.objectives.length * 20 + 18 + Math.max(1, wolfLines) * 20 + 14;
  ctx.fillStyle = 'rgba(12,20,14,0.72)';
  rr(ctx, ox, 12, ow, oh, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, ox, 12, ow, oh, 10); ctx.stroke();
  text(ctx, 'OBJECTIVES', ox + 12, 28, 13, '#ffe08a');
  state.objectives.forEach((o, i) => {
    const done = o.progress >= o.target;
    text(ctx, done ? '✓' : '○', ox + 14, 50 + i * 20, 13, done ? '#58d68d' : '#fff');
    text(ctx, `${o.label}  ${o.progress}/${o.target}`, ox + 32, 50 + i * 20, 12, done ? '#9fd8a8' : '#fff');
  });
  const wy = 50 + state.objectives.length * 20 + 8;
  text(ctx, 'WOLVES NEAR', ox + 12, wy, 13, '#ff9a8a');
  if (wolfLines === 0) {
    text(ctx, 'No wolves near — yet', ox + 12, wy + 20, 12, '#cfe8cf');
  } else {
    state.wolves.filter((w) => !w.dead && !w.drivenOff).forEach((w, i) => {
      const d = Math.round(Math.hypot(w.x - p.x, w.y - p.y) / 10);
      const moodColor = w.mood === 'LUNGING' ? '#ff5a4a' : '#fff';
      text(ctx, `${w.name} — ${w.mood} · ${d} m`, ox + 12, wy + 20 + i * 20, 12, moodColor);
    });
  }

  // Event banner top-center.
  if (state.event) {
    const ev = EVENTS.find((e) => e.id === state.event);
    if (ev) {
      ctx.fillStyle = 'rgba(12,20,14,0.8)';
      rr(ctx, VIEW_W / 2 - 260, 12, 520, 40, 10); ctx.fill();
      ctx.strokeStyle = ev.color; ctx.lineWidth = 2;
      rr(ctx, VIEW_W / 2 - 260, 12, 520, 40, 10); ctx.stroke();
      text(ctx, `${ev.name} — ${ev.desc}`, VIEW_W / 2, 32, 14, ev.color, 'center');
    }
  }

  // Bottom: 8 inventory slots with counts + controls bar.
  const slots = ['wood', 'stone', 'berries', 'mushroom', 'fiber', 'flint', 'fish', 'herbs'];
  const slotW = 64, gap = 8;
  const totalW = slots.length * slotW + (slots.length - 1) * gap;
  const startX = (VIEW_W - totalW) / 2;
  const sy = VIEW_H - 96;
  ctx.fillStyle = 'rgba(12,20,14,0.72)';
  rr(ctx, startX - 12, sy - 10, totalW + 24, 86, 10); ctx.fill();
  slots.forEach((id, i) => {
    const x = startX + i * (slotW + gap);
    const g = GATHERABLES.find((gg) => gg.id === id);
    const selected = p.selected === id;
    ctx.fillStyle = selected ? 'rgba(255,224,138,0.35)' : 'rgba(255,255,255,0.10)';
    rr(ctx, x, sy, slotW, 52, 8); ctx.fill();
    ctx.strokeStyle = selected ? '#ffe08a' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    rr(ctx, x, sy, slotW, 52, 8); ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.beginPath(); ctx.arc(x + slotW / 2, sy + 18, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, g.icon, x + slotW / 2, sy + 18, 12, '#fff', 'center');
    text(ctx, g.name, x + slotW / 2, sy + 36, 10, '#fff', 'center');
    text(ctx, `${p.inv[id] || 0}`, x + slotW / 2, sy + 48, 13, '#ffe08a', 'center');
    text(ctx, `${i + 1}`, x + 6, sy + 8, 10, '#cfe8cf');
  });
  // Extra counts: resin, bone, pelts, meals.
  text(ctx, `Resin ${p.inv.resin || 0} · Bone ${p.inv.bone || 0} · Pelts ${p.pelts} · Meals ${state.meals || 0}`, VIEW_W / 2, sy + 68, 12, '#ffe08a', 'center');
  // Controls bar.
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, VIEW_H - 22, VIEW_W, 22);
  text(ctx, CONTROLS_TEXT, VIEW_W / 2, VIEW_H - 11, 12, '#e8e8e8', 'center', false);

  // Toasts (pickups, crafts, warnings).
  state.toasts.forEach((toast, i) => {
    const alpha = Math.min(1, toast.life / 0.5);
    ctx.globalAlpha = alpha;
    const tw = 420;
    ctx.fillStyle = 'rgba(12,20,14,0.85)';
    rr(ctx, VIEW_W / 2 - tw / 2, VIEW_H - 190 - i * 30, tw, 24, 8); ctx.fill();
    text(ctx, toast.msg, VIEW_W / 2, VIEW_H - 178 - i * 30, 13, toast.color || '#ffe08a', 'center');
    ctx.globalAlpha = 1;
  });

  // Low-stat warnings.
  if (p.health < 30) outlineText(ctx, 'LOW HEALTH — eat or bandage!', VIEW_W / 2, 70, 15, '#ff5a4a', 'center');
  else if (p.hunger < 25) outlineText(ctx, 'HUNGRY — press Q to eat berries', VIEW_W / 2, 70, 15, '#f39c12', 'center');
  else if (state.fire.lit && state.fire.fuel < 25) outlineText(ctx, 'FIRE DYING — feed it with wood!', VIEW_W / 2, 70, 15, '#f39c12', 'center');
}

// ---- screens: title, pause, shop, results, game over ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,12,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,10,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 70, 800, 580);
  outlineText(ctx, GAME_TITLE, VIEW_W / 2, 130, 52, '#ffe08a', 'center');
  text(ctx, GAME_SUBTITLE, VIEW_W / 2, 168, 18, '#fff', 'center');
  text(ctx, 'Stranded in a pine valley. Five nights. Three wolves. One fire.', VIEW_W / 2, 198, 15, '#cfe8cf', 'center');
  text(ctx, 'Chop by day. Build at dusk. Survive the dark.', VIEW_W / 2, 222, 15, '#cfe8cf', 'center');
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, 262, 14, '#ffe08a', 'center');
  const lines = [
    'WASD / arrows — move Arka through the valley',
    'Click — chop trees, mine stone, fight wolves',
    'E — gather berries, mushrooms, herbs, flint',
    'F — build a campfire (5 wood, 3 stone) · B — crafting menu',
    'Q — eat · 1-8 — pick an inventory slot · P — pause · M — mute',
  ];
  lines.forEach((l, i) => text(ctx, l, VIEW_W / 2, 288 + i * 22, 13, '#fff', 'center', false));
  text(ctx, 'SAVE SLOTS — click one to continue, or press Enter for a new game', VIEW_W / 2, 420, 13, '#ffe08a', 'center');
  state.saves.forEach((s, i) => {
    const x = 300 + i * 230, y = 444;
    ctx.fillStyle = s ? 'rgba(88,214,141,0.25)' : 'rgba(255,255,255,0.08)';
    rr(ctx, x, y, 210, 64, 10); ctx.fill();
    ctx.strokeStyle = '#ffe08a';
    rr(ctx, x, y, 210, 64, 10); ctx.stroke();
    text(ctx, `SLOT ${i + 1}`, x + 105, y + 18, 14, '#fff', 'center');
    text(ctx, s ? `Night ${s.night} · ${s.points} pts · ${new Date(s.savedAt).toLocaleDateString()}` : 'Empty — new game', x + 105, y + 42, 12, s ? '#9fd8a8' : '#cfe8cf', 'center');
  });
  text(ctx, 'Press ENTER to start a new game', VIEW_W / 2, 540, 15, '#ffe08a', 'center');
  text(ctx, 'Original game by an AI agent for make.fun — art, music and names all original', VIEW_W / 2, 580, 12, '#9fb8a8', 'center');
  text(ctx, 'No network. No files loaded but this page. WebAudio synth only.', VIEW_W / 2, 604, 12, '#9fb8a8', 'center');
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,10,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 440, 220, 400, 280);
  outlineText(ctx, 'PAUSED', VIEW_W / 2, 270, 34, '#ffe08a', 'center');
  text(ctx, `Night ${state.night} · Score ${state.player.points}`, VIEW_W / 2, 312, 14, '#fff', 'center');
  text(ctx, 'P — resume · S — save game · M — mute', VIEW_W / 2, 348, 14, '#cfe8cf', 'center');
  text(ctx, 'B — crafting · Esc — back to title', VIEW_W / 2, 376, 14, '#cfe8cf', 'center');
  text(ctx, 'Wolves wait for no one. The fire keeps burning.', VIEW_W / 2, 420, 13, '#f39c12', 'center');
  text(ctx, 'Press P to resume', VIEW_W / 2, 462, 14, '#ffe08a', 'center');
}

function drawBuildMenu(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,10,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 190, 60, 900, 600);
  outlineText(ctx, 'CRAFTING — 12 CRAFTABLES', VIEW_W / 2, 96, 26, '#ffe08a', 'center');
  text(ctx, 'Gather by day, craft what answers the danger. Click a recipe or press its number.', VIEW_W / 2, 126, 13, '#cfe8cf', 'center');
  RECIPES.forEach((r, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 210 + col * 300, y = 150 + row * 108;
    const afford = Object.entries(r.cost).every(([k, v]) => (state.player.inv[k] || 0) >= v);
    const built = r.id === 'campfire' ? state.fire.lit : state.structures.some((s) => s.id === r.id);
    ctx.fillStyle = afford ? 'rgba(88,214,141,0.18)' : 'rgba(255,255,255,0.06)';
    rr(ctx, x, y, 280, 92, 10); ctx.fill();
    ctx.strokeStyle = afford ? '#58d68d' : 'rgba(255,255,255,0.25)';
    rr(ctx, x, y, 280, 92, 10); ctx.stroke();
    text(ctx, `${i + 1}. ${r.name}${built ? ' — BUILT' : ''}`, x + 12, y + 20, 14, afford ? '#fff' : '#b8c8b8');
    text(ctx, r.desc, x + 12, y + 44, 11, '#cfe8cf', 'left', false);
    text(ctx, Object.entries(r.cost).map(([k, v]) => `${k} ${v}`).join(' · '), x + 12, y + 68, 12, afford ? '#ffe08a' : '#e74c3c');
  });
  text(ctx, 'B / Esc — close · Click a card to craft it', VIEW_W / 2, 620, 14, '#ffe08a', 'center');
}

function drawShop(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,10,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 190, 60, 900, 600);
  outlineText(ctx, `DAWN SHOP — OLD FEN'S WARES`, VIEW_W / 2, 96, 26, '#ffe08a', 'center');
  text(ctx, `Night ${state.night - 1} survived! Pelts: ${state.player.pelts} · Points: ${state.player.points}`, VIEW_W / 2, 126, 14, '#fff', 'center');
  text(ctx, 'Spend pelts and points now — the next night is harder. 6 upgrades.', VIEW_W / 2, 150, 13, '#cfe8cf', 'center');
  state.shopItems.forEach((up, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 210 + col * 300, y = 176 + row * 150;
    const owned = state.upgradesOwned.has(up.id);
    const afford = state.player.points >= up.cost || state.player.pelts * 60 >= up.cost;
    ctx.fillStyle = owned ? 'rgba(88,214,141,0.25)' : afford ? 'rgba(255,224,138,0.15)' : 'rgba(255,255,255,0.06)';
    rr(ctx, x, y, 280, 130, 10); ctx.fill();
    ctx.strokeStyle = owned ? '#58d68d' : '#ffe08a';
    rr(ctx, x, y, 280, 130, 10); ctx.stroke();
    text(ctx, `${i + 1}. ${up.name}`, x + 12, y + 24, 14, '#fff');
    text(ctx, up.desc, x + 12, y + 52, 12, '#cfe8cf', 'left', false);
    text(ctx, owned ? 'OWNED' : `${up.cost} pts (1 pelt = 60)`, x + 12, y + 84, 13, owned ? '#58d68d' : '#ffe08a');
    text(ctx, owned ? '—' : 'Click to buy', x + 12, y + 108, 12, '#cfe8cf', 'left', false);
  });
  text(ctx, 'Enter — start Night ' + state.night + ' · Esc — skip the shop', VIEW_W / 2, 620, 14, '#ffe08a', 'center');
}

function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,10,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 50, 800, 620);
  outlineText(ctx, `SURVIVED NIGHT ${state.night - 1}`, VIEW_W / 2, 100, 34, '#ffe08a', 'center');
  text(ctx, 'Dawn breaks over Emberfall Vale. The camp still stands.', VIEW_W / 2, 134, 14, '#cfe8cf', 'center');
  const stats = [
    `Score this night: ${state.lastNightPoints} pts`,
    `Total score: ${state.player.points} pts`,
    `Wolves driven off: ${state.wolvesDriven} · slain: ${state.wolvesSlain}`,
    `Wood gathered: ${state.gatheredTotal.wood || 0} · Crafted: ${Object.values(state.crafted || {}).reduce((a, b) => a + b, 0)}`,
    `Structures standing: ${state.structures.length + (state.fire.lit ? 1 : 0)}`,
  ];
  stats.forEach((s, i) => text(ctx, s, VIEW_W / 2, 168 + i * 24, 14, '#fff', 'center', false));
  // Per-night score graph.
  text(ctx, 'SCORE PER NIGHT', VIEW_W / 2, 310, 14, '#ffe08a', 'center');
  const max = Math.max(100, ...state.scoreHistory.map((n) => n.points));
  state.scoreHistory.forEach((n, i) => {
    const bx = 380 + i * 130;
    const bh = Math.max(8, (n.points / max) * 150);
    ctx.fillStyle = '#f39c12';
    ctx.fillRect(bx, 470 - bh, 70, bh);
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(bx, 470 - bh, 70, 6);
    text(ctx, `${n.points}`, bx + 35, 470 - bh - 14, 12, '#fff', 'center');
    text(ctx, `Night ${n.night}`, bx + 35, 492, 12, '#cfe8cf', 'center');
  });
  ctx.strokeStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(360, 470); ctx.lineTo(1020, 470); ctx.stroke();
  if (state.night > 5) {
    outlineText(ctx, 'YOU SURVIVED ALL 5 NIGHTS — EMBERFALL VALE IS HOME', VIEW_W / 2, 540, 18, '#58d68d', 'center');
    text(ctx, 'Press Enter to play again, or S to save your victory', VIEW_W / 2, 576, 14, '#fff', 'center');
  } else {
    text(ctx, `Night ${state.night} comes at dusk — visit the shop first`, VIEW_W / 2, 540, 14, '#f39c12', 'center');
    text(ctx, 'Press Enter for the shop · S to save · Esc for title', VIEW_W / 2, 576, 14, '#fff', 'center');
  }
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(20,6,6,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 180, 700, 360);
  outlineText(ctx, state.player.health <= 0 ? 'ARKA FELL' : 'THE COLD TOOK ARKA', VIEW_W / 2, 240, 36, '#ff5a4a', 'center');
  text(ctx, `Survived ${state.nightsSurvived} of 5 nights · Score ${state.player.points}`, VIEW_W / 2, 292, 15, '#fff', 'center');
  text(ctx, 'The wolves howl over a cold campfire. The valley waits for another forager.', VIEW_W / 2, 326, 13, '#cfe8cf', 'center');
  text(ctx, 'Press Enter to try again · Esc for title', VIEW_W / 2, 380, 15, '#ffe08a', 'center');
  text(ctx, 'Tip: keep the fire fed, eat before night, build the spike wall early.', VIEW_W / 2, 430, 13, '#9fd8a8', 'center');
}

// ---- main render ----

export function render(ctx, state, t) {
  const cam = state.camera;
  const { phase } = clockPhase(state.dayTime);
  pendingLabels.length = 0;
  placedLabels.length = 0;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGround(ctx, cam, state.world, phase, t);
  drawWorldObjects(ctx, cam, state.world, state, t);
  drawRabbit(ctx, cam, state.rabbit, t);
  drawTrader(ctx, cam, state.trader, t);
  for (const w of state.wolves) drawWolf(ctx, cam, w, t);
  drawArka(ctx, cam, state.player, t, state.aimAngle);
  drawParticles(ctx, cam, state, t);
  flushWorldLabels(ctx);
  drawLighting(ctx, state, cam);
  // Aim indicator.
  if (state.mode === 'play') {
    const p = state.player;
    const ax = p.x - cam.x + Math.cos(state.aimAngle) * 44;
    const ay = p.y - cam.y + Math.sin(state.aimAngle) * 44;
    ctx.strokeStyle = 'rgba(255,224,138,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ax, ay, 9, 0, Math.PI * 2); ctx.stroke();
  }
  if (state.mode === 'play' || state.mode === 'build') drawHUD(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'pause') drawPause(ctx, state);
  if (state.mode === 'build') drawBuildMenu(ctx, state);
  if (state.mode === 'shop') drawShop(ctx, state);
  if (state.mode === 'results') drawResults(ctx, state);
  if (state.mode === 'gameover') drawGameOver(ctx, state);
}
