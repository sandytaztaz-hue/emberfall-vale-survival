// Emberfall Vale — renderer: every pixel of the valley, the characters
// and the HUD is drawn on one canvas. Shaded 3D-style art: layered
// ridges, long dusk shadows, firelight falloff, glowing embers. No emoji.

import { VIEW_W, VIEW_H, PALETTE, INVENTORY_SLOTS, CONTROLS, NIGHTS_TOTAL } from './config.js';
import { phaseFor, clockLabel } from './world.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(12, 10, 22, ${alpha ?? 0.78})`;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) { rr(ctx, x + 1, y + 1, Math.max(4, (w - 2) * Math.min(1, frac)), h - 2, 4); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 6, y + h / 2 + 0.5);
}

function text(ctx, s, x, y, size, color, align, bold) {
  ctx.fillStyle = color || PALETTE.ink;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function label(ctx, s, x, y, color) {
  ctx.font = 'bold 11px Georgia, serif';
  const w = ctx.measureText(s).width + 12;
  ctx.fillStyle = 'rgba(10, 8, 18, 0.72)';
  rr(ctx, x - w / 2, y - 15, w, 17, 8);
  ctx.fill();
  ctx.fillStyle = color || '#ffe9b0';
  ctx.textAlign = 'center';
  ctx.fillText(s, x, y - 3);
}

// ---- sky, ridges, ground -------------------------------------------------

function drawSky(ctx, state, t) {
  const ph = phaseFor(state.hour);
  const skies = {
    day: [PALETTE.dayTop, PALETTE.dayMid, PALETTE.dayLow],
    dusk: [PALETTE.duskTop, PALETTE.duskMid, PALETTE.duskLow],
    night: [PALETTE.nightTop, PALETTE.nightMid, PALETTE.nightLow],
    dawn: [PALETTE.dawnTop, PALETTE.dawnMid, PALETTE.dawnLow],
  };
  const [top, mid, low] = skies[ph.sky];
  const g = ctx.createLinearGradient(0, 0, 0, 330);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, 340);
  // Sun or moon on the dial's arc.
  const sunA = ((state.hour - 6) / 12) * Math.PI;
  if (ph.sky === 'day' || ph.sky === 'dawn') {
    const sx = 640 + Math.cos(sunA) * 420, sy = 300 - Math.sin(sunA) * 190;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 215, 106, 0.25)';
    ctx.beginPath(); ctx.arc(sx, sy, 44, 0, Math.PI * 2); ctx.fill();
  } else {
    const mx = 980, my = 92;
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190, 200, 220, 0.5)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 8, 4, 0, Math.PI * 2); ctx.fill();
    if (state.event && state.event.id === 'bloodmoon') {
      ctx.fillStyle = 'rgba(200, 60, 50, 0.55)';
      ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    }
    if (state.event && state.event.id === 'aurora') {
      ctx.strokeStyle = 'rgba(120, 255, 170, 0.5)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let x = 0; x <= 1280; x += 40) ctx.lineTo(x, 60 + Math.sin(x * 0.01 + t * 0.7) * 22);
      ctx.stroke();
    }
  }
  // Stars at night.
  if (ph.sky === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 137.5) % 1280, sy = (i * 89.3) % 180;
      ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

function drawRidges(ctx) {
  const layers = [
    { y: 250, c: '#5a4a72', amp: 26 }, { y: 285, c: '#3c3458', amp: 22 }, { y: 315, c: '#2a2f47', amp: 16 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.c;
    ctx.beginPath();
    ctx.moveTo(0, L.y + 30);
    for (let x = 0; x <= 1280; x += 32) ctx.lineTo(x, L.y + Math.sin(x * 0.012 + L.amp) * L.amp * 0.4 - 10);
    ctx.lineTo(1280, L.y + 30);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGround(ctx, state) {
  const ph = phaseFor(state.hour);
  const g = ctx.createLinearGradient(0, 300, 0, 720);
  if (ph.sky === 'night') { g.addColorStop(0, '#23331f'); g.addColorStop(1, '#141f12'); }
  else if (ph.sky === 'dusk') { g.addColorStop(0, '#4a5a2e'); g.addColorStop(1, '#2c3a1e'); }
  else { g.addColorStop(0, PALETTE.grassLight); g.addColorStop(1, PALETTE.grassDark); }
  ctx.fillStyle = g;
  ctx.fillRect(0, 300, VIEW_W, 420);
  // Pine-needle scatter and footprints near camp.
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 60; i++) {
    const x = (i * 173.3) % 1280, y = 320 + ((i * 271.7) % 380);
    ctx.fillRect(x, y, 9, 2);
  }
}

// ---- valley features ------------------------------------------------------

function drawPine(ctx, x, y, s, dark) {
  const h = 92 * s;
  ctx.fillStyle = dark ? '#3a2415' : PALETTE.trunk;
  ctx.fillRect(x - 3 * s, y - 14 * s, 6 * s, 14 * s);
  const tiers = [[0, 0.62], [1, 0.5], [2, 0.38]];
  for (let i = 0; i < 3; i++) {
    const [ti, w] = tiers[i];
    const ty = y - 12 * s - ti * h * 0.3;
    const grad = ctx.createLinearGradient(x - 40 * s * w, ty, x + 40 * s * w, ty);
    grad.addColorStop(0, dark ? PALETTE.pineDark : PALETTE.pineLight);
    grad.addColorStop(0.5, dark ? PALETTE.pine : '#3a7d46');
    grad.addColorStop(1, dark ? '#0e2a15' : PALETTE.pineDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, ty - h * 0.34);
    ctx.lineTo(x - 42 * s * w, ty + h * 0.12);
    ctx.lineTo(x + 42 * s * w, ty + h * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 220, 140, 0.16)';
  ctx.beginPath();
  ctx.moveTo(x, y - 12 * s - h * 0.62);
  ctx.lineTo(x - 10 * s, y - 12 * s);
  ctx.lineTo(x + 2 * s, y - 12 * s);
  ctx.closePath();
  ctx.fill();
}

function drawRiver(ctx, state) {
  const w = state.world;
  ctx.fillStyle = phaseFor(state.hour).sky === 'night' ? '#1d2f4a' : '#4a7fa5';
  ctx.beginPath();
  ctx.moveTo(0, 330);
  ctx.bezierCurveTo(60, 400, 40, 520, 90, 720);
  ctx.lineTo(150, 720);
  ctx.bezierCurveTo(120, 520, 150, 400, 150, 330);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const y = 380 + i * 70;
    ctx.beginPath();
    ctx.moveTo(30 + ((i * 17) % 40), y);
    ctx.quadraticCurveTo(75, y + 8, 120, y);
    ctx.stroke();
  }
  // Footbridge planks.
  const b = w.bridge;
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(b.x - 8, b.y - 6, b.w + 16, b.h + 12);
  ctx.fillStyle = '#8a6234';
  for (let i = 0; i < 6; i++) ctx.fillRect(b.x + i * 18, b.y, 14, b.h);
}

function drawOutcrop(ctx, state) {
  const o = state.world.outcrop;
  const g = ctx.createLinearGradient(o.x, o.y - 40, o.x, o.y + o.h);
  g.addColorStop(0, '#9a958a'); g.addColorStop(1, '#55524a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(o.x, o.y + o.h);
  ctx.lineTo(o.x + 14, o.y);
  ctx.lineTo(o.x + 70, o.y - 34);
  ctx.lineTo(o.x + 118, o.y + 6);
  ctx.lineTo(o.x + o.w, o.y + o.h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.moveTo(o.x + 40, o.y + 10); ctx.lineTo(o.x + 60, o.y + 60); ctx.lineTo(o.x + 30, o.y + 60); ctx.closePath(); ctx.fill();
}

// ---- structures -----------------------------------------------------------

function drawStructures(ctx, state, t) {
  const s = state.structures;
  const c = state.world.camp;
  // Timber + stone piles.
  ctx.fillStyle = '#7a5230';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(s.timberPile.x - 20, s.timberPile.y + i * 9, 44, 8);
    ctx.fillStyle = i % 2 ? '#6b4423' : '#8a6238';
  }
  ctx.fillStyle = PALETTE.rock;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(s.stonePile.x - 14 + i * 10, s.stonePile.y - (i % 2) * 8, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  label(ctx, `TIMBER ${s.timberPile.count}`, s.timberPile.x, s.timberPile.y - 14, '#ffe9b0');
  label(ctx, `STONE ${s.stonePile.count}`, s.stonePile.x, s.stonePile.y - 22, '#ffe9b0');
  // Lean-to: hide roof + posts.
  const lt = s.leanTo;
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(lt.x - 34, lt.y, 5, 44);
  ctx.fillRect(lt.x + 30, lt.y, 5, 44);
  const lg = ctx.createLinearGradient(lt.x - 40, lt.y - 30, lt.x + 40, lt.y + 10);
  lg.addColorStop(0, '#8a6a3c'); lg.addColorStop(1, '#5a4122');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.moveTo(lt.x - 44, lt.y - 34); ctx.lineTo(lt.x + 44, lt.y - 6); ctx.lineTo(lt.x + 44, lt.y + 8); ctx.lineTo(lt.x - 44, lt.y - 18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c9a86a';
  ctx.fillRect(lt.x - 26, lt.y + 34, 52, 8);
  // Palisade: built segments as sharpened stakes in an arc behind the fire.
  for (let i = 0; i < s.palisade.built; i++) {
    const a = -0.5 + i * 0.5;
    const px = c.x + Math.cos(a + Math.PI) * 150 + 150 * 0.4;
    const py = c.y - 60 - i * 4;
    drawStake(ctx, px, py, 46);
  }
  // Half-built segment: leaning stakes + rope, with progress label.
  const hx = c.x - 170, hy = c.y - 52;
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(hx, hy + 40); ctx.lineTo(hx + 8, hy - 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 18, hy + 40); ctx.lineTo(hx + 26, hy - 2); ctx.stroke();
  label(ctx, `PALISADE ${s.palisade.built}/${s.palisade.total} — BUILDING`, hx + 12, hy - 18, '#ffd76a');
  // Spike wall in front.
  ctx.fillStyle = '#6b4423';
  for (let i = 0; i < s.spikes.count; i++) {
    const sx = c.x - 90 + i * 26, sy = c.y + 74;
    ctx.beginPath(); ctx.moveTo(sx - 8, sy); ctx.lineTo(sx, sy - 22); ctx.lineTo(sx + 8, sy); ctx.closePath(); ctx.fill();
  }
  // Drying rack with hanging meat.
  const rk = s.rack;
  ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(rk.x - 22, rk.y + 26); ctx.lineTo(rk.x - 22, rk.y - 18); ctx.moveTo(rk.x + 22, rk.y + 26); ctx.lineTo(rk.x + 22, rk.y - 18); ctx.moveTo(rk.x - 24, rk.y - 16); ctx.lineTo(rk.x + 24, rk.y - 16); ctx.stroke();
  ctx.fillStyle = '#a34a2e';
  for (let i = 0; i < rk.meat; i++) ctx.fillRect(rk.x - 18 + i * 10, rk.y - 14, 7, 16);
  // Smokehouse, half-finished: stone base + timber frame + smoke.
  const sh = s.smokehouse;
  ctx.fillStyle = '#6e6a60';
  ctx.fillRect(sh.x - 26, sh.y, 52, 30);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(sh.x - 28, sh.y - 22, 56, 8);
  ctx.fillRect(sh.x - 28, sh.y - 22, 6, 22);
  ctx.fillRect(sh.x + 22, sh.y - 22, 6, 22);
  label(ctx, sh.done ? 'SMOKEHOUSE' : `SMOKEHOUSE ${Math.round(sh.progress * 100)}%`, sh.x, sh.y - 30, '#ffe9b0');
  // Firelight glow over the whole camp (drawn after structures, before actors).
  const fg = ctx.createRadialGradient(c.x, c.y - 10, 10, c.x, c.y - 10, 260);
  fg.addColorStop(0, `rgba(255, 150, 50, ${0.34 * state.fire.strength})`);
  fg.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = fg;
  ctx.fillRect(c.x - 260, c.y - 270, 520, 520);
}

function drawStake(ctx, x, y, h) {
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.moveTo(x - 7, y); ctx.lineTo(x, y - h); ctx.lineTo(x + 7, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(x - 7, y - 4, 14, 4);
}

// ---- fire ------------------------------------------------------------------

function drawFire(ctx, state, t) {
  const f = state.fire;
  // Stone ring.
  ctx.fillStyle = '#6e6a60';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 26, f.y + Math.sin(a) * 9, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f.x - 20, f.y - 2); ctx.lineTo(f.x + 20, f.y - 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(f.x - 18, f.y - 8); ctx.lineTo(f.x + 18, f.y - 2); ctx.stroke();
  // Flames: three layered tongues, flickering with crackle.
  const fl = f.strength * (0.9 + f.crackle * 0.25);
  const flames = [
    { w: 30, h: 52, c: '#ff8c2e' }, { w: 20, h: 40, c: '#ffc23e' }, { w: 11, h: 28, c: '#ffe98a' },
  ];
  for (const fm of flames) {
    ctx.fillStyle = fm.c;
    ctx.beginPath();
    ctx.moveTo(f.x - fm.w / 2 * fl, f.y - 4);
    ctx.quadraticCurveTo(f.x - fm.w * 0.42 * fl, f.y - fm.h * 0.55 * fl, f.x + Math.sin(t * 7) * 3, f.y - fm.h * fl);
    ctx.quadraticCurveTo(f.x + fm.w * 0.42 * fl, f.y - fm.h * 0.55 * fl, f.x + fm.w / 2 * fl, f.y - 4);
    ctx.closePath(); ctx.fill();
  }
  // Embers.
  for (const e of f.embers) {
    ctx.fillStyle = `rgba(255, ${140 + Math.floor(e.life * 80)}, 40, ${e.life})`;
    ctx.fillRect(e.x, e.y, 2.5, 2.5);
  }
  // Smoke.
  for (const s of f.smoke) {
    ctx.fillStyle = `rgba(200, 200, 210, ${s.life * 0.16})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  // Fuel gauge under the fire.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, f.x - 30, f.y + 16, 60, 7, 3); ctx.fill();
  ctx.fillStyle = '#ff8c2e';
  rr(ctx, f.x - 29, f.y + 17, 58 * (f.fuel / 100), 5, 2); ctx.fill();
  label(ctx, `CAMPFIRE — FUEL ${Math.round(f.fuel)}%`, f.x, f.y + 40, '#ffd76a');
}

// ---- actors ----------------------------------------------------------------

function drawShadow(ctx, x, y, w) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2); ctx.fill();
}

function drawArka(ctx, hero, t) {
  const x = hero.x, y = hero.y;
  const bob = Math.sin(t * 2.2) * 1.5;
  drawShadow(ctx, x, y + 2, 26);
  // Legs: steel greaves, mid-stride.
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(x - 12, y - 34 + bob, 9, 32);
  ctx.fillRect(x + 3, y - 34 - bob, 9, 32);
  ctx.fillStyle = '#6e7480';
  ctx.fillRect(x - 12, y - 6, 9, 6);
  ctx.fillRect(x + 3, y - 6, 9, 6);
  // Torso: steel armor with brass trim.
  const tg = ctx.createLinearGradient(x - 18, y - 78, x + 18, y - 78);
  tg.addColorStop(0, '#8b93a1'); tg.addColorStop(0.5, '#c7ccd6'); tg.addColorStop(1, '#6e7480');
  ctx.fillStyle = tg;
  rr(ctx, x - 18, y - 78 + bob, 36, 46, 8); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 18, y - 56 + bob); ctx.lineTo(x + 18, y - 56 + bob); ctx.stroke();
  // Red cloak behind.
  ctx.fillStyle = '#8a2f24';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 76 + bob); ctx.lineTo(x - 30, y - 6); ctx.lineTo(x - 8, y - 10); ctx.closePath(); ctx.fill();
  // Round shield on his back (left side, rimmed).
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(x - 22, y - 52 + bob, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a2e';
  ctx.beginPath(); ctx.arc(x - 22, y - 52 + bob, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(x - 22, y - 52 + bob, 4, 0, Math.PI * 2); ctx.fill();
  // Axe arm: raised mid-swing.
  const sw = hero.swing > 0 ? Math.sin(hero.swing * Math.PI) * 0.7 : 0;
  ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 14, y - 66 + bob); ctx.lineTo(x + 34, y - 96 + bob - sw * 18); ctx.stroke();
  ctx.fillStyle = '#b9c0cc';
  ctx.beginPath();
  ctx.moveTo(x + 34, y - 96 + bob - sw * 18);
  ctx.lineTo(x + 52, y - 88 + bob - sw * 18);
  ctx.lineTo(x + 48, y - 74 + bob - sw * 18);
  ctx.lineTo(x + 34, y - 80 + bob - sw * 18);
  ctx.closePath(); ctx.fill();
  // Head: Viking helmet with horns, beard, determined face.
  ctx.fillStyle = '#d9a986';
  ctx.beginPath(); ctx.arc(x, y - 88 + bob, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8b93a1';
  ctx.beginPath(); ctx.arc(x, y - 90 + bob, 12, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 12, y - 92 + bob, 24, 4);
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 11, y - 96 + bob); ctx.quadraticCurveTo(x - 22, y - 106 + bob, x - 20, y - 112 + bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 11, y - 96 + bob); ctx.quadraticCurveTo(x + 22, y - 106 + bob, x + 20, y - 112 + bob); ctx.stroke();
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - 6, y - 80 + bob, 12, 7);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(x - 7, y - 90 + bob, 3, 3);
  ctx.fillRect(x + 4, y - 90 + bob, 3, 3);
  // Torch in the off hand when lit.
  if (hero.torchLit) {
    ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 14, y - 62 + bob); ctx.lineTo(x - 26, y - 84 + bob); ctx.stroke();
    ctx.fillStyle = '#ff9c2e';
    ctx.beginPath(); ctx.arc(x - 26, y - 88 + bob, 7 + Math.sin(t * 11) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 160, 50, 0.3)';
    ctx.beginPath(); ctx.arc(x - 26, y - 88 + bob, 15, 0, Math.PI * 2); ctx.fill();
  }
  label(ctx, 'ARKA — BARBARIAN', x, y - 134 + bob, '#ffe9b0');
}

function drawKestrel(ctx, scout, t) {
  const x = scout.x, y = scout.y;
  const bob = Math.sin(t * 2.6 + 1) * 1.5;
  drawShadow(ctx, x, y + 2, 20);
  ctx.fillStyle = '#4a5a3a';
  ctx.fillRect(x - 9, y - 30 + bob, 7, 28);
  ctx.fillRect(x + 2, y - 30 - bob, 7, 28);
  const tg = ctx.createLinearGradient(x - 14, y - 64, x + 14, y - 64);
  tg.addColorStop(0, '#5a6b44'); tg.addColorStop(0.5, '#7d915f'); tg.addColorStop(1, '#46543a');
  ctx.fillStyle = tg;
  rr(ctx, x - 14, y - 64 + bob, 28, 36, 7); ctx.fill();
  // Bow drawn toward the treeline.
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 22, y - 50 + bob, 20, -1.2, 1.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 22, y - 70 + bob); ctx.lineTo(x + 10, y - 50 + bob); ctx.lineTo(x + 22, y - 30 + bob); ctx.stroke();
  // Quiver + hood.
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(x - 20, y - 66 + bob, 6, 18);
  ctx.fillStyle = '#3a4a2e';
  ctx.beginPath(); ctx.arc(x, y - 72 + bob, 10, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9a986';
  ctx.beginPath(); ctx.arc(x, y - 70 + bob, 8, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'KESTREL — SCOUT', x, y - 92 + bob, '#d8f0c0');
  text(ctx, scout.task, x, y + 20, 10, '#cbbd9a', 'center');
}

function drawWolf(ctx, wolf, t) {
  const x = wolf.x, y = wolf.y, s = wolf.size;
  const step = Math.sin(t * 6 + wolf.x * 0.05) * 3 * s;
  drawShadow(ctx, x, y + 2, 26 * s);
  // Warm rim light so the pack reads at night, not just its eyes.
  const glow = ctx.createRadialGradient(x, y - 22 * s, 4, x, y - 22 * s, 52 * s);
  glow.addColorStop(0, 'rgba(255, 150, 60, 0.22)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y - 22 * s, 52 * s, 0, Math.PI * 2); ctx.fill();
  // Tail.
  ctx.strokeStyle = wolf.coat; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 26 * s, y - 26 * s); ctx.quadraticCurveTo(x - 40 * s, y - 34 * s, x - 38 * s, y - 18 * s); ctx.stroke();
  // Body.
  const bg = ctx.createLinearGradient(x - 30 * s, y - 40 * s, x + 30 * s, y);
  bg.addColorStop(0, wolf.belly); bg.addColorStop(0.5, wolf.coat); bg.addColorStop(1, '#2a2a30');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(x, y - 22 * s, 30 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
  // Legs, pacing.
  ctx.fillStyle = '#2e2a28';
  ctx.fillRect(x - 20 * s, y - 14 * s, 5 * s, 14 * s + step * 0.3);
  ctx.fillRect(x - 6 * s, y - 14 * s, 5 * s, 14 * s - step * 0.3);
  ctx.fillRect(x + 8 * s, y - 14 * s, 5 * s, 14 * s + step * 0.3);
  ctx.fillRect(x + 20 * s, y - 14 * s, 5 * s, 14 * s - step * 0.3);
  // Head + ears + snout, facing the fire.
  const dir = wolf.x < 640 ? 1 : -1;
  const hx = x + 30 * s * dir;
  ctx.fillStyle = wolf.coat;
  ctx.beginPath(); ctx.arc(hx, y - 34 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx - 8 * s, y - 42 * s); ctx.lineTo(hx - 4 * s, y - 54 * s); ctx.lineTo(hx, y - 42 * s); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 2 * s, y - 42 * s); ctx.lineTo(hx + 6 * s, y - 54 * s); ctx.lineTo(hx + 10 * s, y - 42 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = wolf.belly;
  ctx.beginPath(); ctx.ellipse(hx + 8 * s * dir, y - 30 * s, 7 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  // Red eyes, with a glow so the threat reads in the dark.
  ctx.fillStyle = 'rgba(255, 42, 26, 0.35)';
  ctx.beginPath(); ctx.arc(hx + 2 * s * dir, y - 36 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 8 * s * dir, y - 36 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff2a1a';
  ctx.beginPath(); ctx.arc(hx + 2 * s * dir, y - 36 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 8 * s * dir, y - 36 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  const moodColor = wolf.mood === 'LUNGING' ? '#ff5a3c' : wolf.mood === 'STALKING' ? '#ffb03c' : '#ffd76a';
  label(ctx, `${wolf.name.toUpperCase()} — ${wolf.mood}`, x, y - 62 * s, moodColor);
}

function drawPup(ctx, pup, t) {
  const x = pup.x, y = pup.y;
  const wag = Math.sin(t * 8) * 4;
  drawShadow(ctx, x, y + 2, 12);
  ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 12, y - 12); ctx.quadraticCurveTo(x - 22, y - 18, x - 20, y - 24 + wag * 0.4); ctx.stroke();
  ctx.fillStyle = '#a08058';
  ctx.beginPath(); ctx.ellipse(x, y - 10, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 13, y - 16, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 9, y - 21); ctx.lineTo(x + 11, y - 28); ctx.lineTo(x + 14, y - 21); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff2a1a';
  ctx.fillRect(x + 12, y - 18, 2, 2);
  label(ctx, 'EMBER — TAMED PUP', x, y - 34, '#ffd76a');
}

function drawDeer(ctx, deer, t) {
  for (const d of deer) {
    if (d.down) continue;
    const x = d.x, y = d.y;
    const run = d.fleeing ? Math.sin(t * 9) * 4 : 0;
    drawShadow(ctx, x, y + 2, 16);
    ctx.fillStyle = '#8a6a4a';
    ctx.beginPath(); ctx.ellipse(x, y - 16, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 14, y - 10, 4, 10 + run * 0.4);
    ctx.fillRect(x + 10, y - 10, 4, 10 - run * 0.4);
    ctx.beginPath(); ctx.arc(x + 18 * d.dir, y - 26, 6, 0, Math.PI * 2); ctx.fill();
    if (d.name === 'Stag') {
      ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x + 16 * d.dir, y - 30); ctx.lineTo(x + 12 * d.dir, y - 44); ctx.moveTo(x + 20 * d.dir, y - 30); ctx.lineTo(x + 24 * d.dir, y - 42); ctx.stroke();
    }
    label(ctx, `${d.name.toUpperCase()}${d.fleeing ? ' — FLEEING' : ''}`, x, y - 48, '#e8dcc0');
  }
}

// ---- HUD -------------------------------------------------------------------

function drawDial(ctx, state) {
  // Day/night dial: a ring with sun and moon markers and a hand for the hour.
  // Sits in the free gap between the event banner and the objectives panel.
  const cx = 880, cy = 32, r = 22;
  ctx.fillStyle = 'rgba(12, 10, 22, 0.78)';
  ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.hudEdge; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(cx, cy - r, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8e4d8';
  ctx.beginPath(); ctx.arc(cx, cy + r, 6, 0, Math.PI * 2); ctx.fill();
  const a = ((state.hour - 6) / 24) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 0, Math.PI * 2); ctx.fill();
  text(ctx, clockLabel(state.hour), cx, cy + 38, 12, PALETTE.ink, 'center', true);
}

function drawHud(ctx, state) {
  const hero = state.hero;
  // Top-left: identity + vitals + day counter.
  panel(ctx, 14, 12, 320, 118, 0.8);
  text(ctx, `ARKA  ·  NIGHT ${state.night} OF ${NIGHTS_TOTAL}`, 26, 36, 15, '#ffe9b0', 'left', true);
  bar(ctx, 26, 46, 296, 16, hero.health / 100, '#c0392b', 'HEALTH', `${Math.round(hero.health)}`);
  bar(ctx, 26, 66, 296, 16, hero.hunger / 100, '#d4852a', 'HUNGER', `${Math.round(hero.hunger)}`);
  bar(ctx, 26, 86, 296, 16, hero.warmth / 100, '#3a86c9', 'WARMTH', `${Math.round(hero.warmth)}`);
  text(ctx, `POINTS ${state.points}  ·  PELTS ${state.inv.pelt ?? 0}`, 26, 118, 12, PALETTE.dim, 'left');
  drawDial(ctx, state);
  // Top-right: objectives + threat counter.
  panel(ctx, 928, 12, 300, 118, 0.8);
  text(ctx, 'TONIGHT — DUSK SIEGE', 944, 36, 13, '#ffe9b0', 'left', true);
  const objs = [
    [`Gather timber  ${state.inv.timber}/8`, state.inv.timber >= 8],
    [`Raise palisade  ${state.structures.palisade.built}/5`, state.structures.palisade.built >= 5],
    [`Survive the night`, false],
  ];
  objs.forEach(([labelText, done], i) => {
    text(ctx, done ? '✓' : '○', 944, 58 + i * 18, 13, done ? '#7ddc7d' : '#cbbd9a', 'left', true);
    text(ctx, labelText, 962, 58 + i * 18, 12, done ? '#9ecf9e' : PALETTE.ink, 'left');
  });
  const circling = state.wolves.filter((w) => w.mood === 'CIRCLING').length;
  text(ctx, `THREAT — WOLVES ${state.wolves.length} · ${circling} CIRCLING`, 944, 118, 12, '#ff9a7a', 'left', true);
  // Event banner.
  if (state.event) {
    panel(ctx, 470, 12, 340, 34, 0.85);
    text(ctx, `${state.event.name.toUpperCase()} — ${state.event.blurb}`, 640, 34, 12, '#ffb03c', 'center', true);
  }
  // Craft queue (right edge, mid).
  panel(ctx, 1058, 170, 208, 96, 0.8);
  text(ctx, 'CRAFT QUEUE', 1070, 192, 12, '#ffe9b0', 'left', true);
  state.structures.palisade.queue.forEach((q, i) => text(ctx, `› ${q}`, 1070, 212 + i * 18, 12, PALETTE.ink, 'left'));
  text(ctx, `GORM THE TRADER — 7 UPGRADES`, 1070, 252, 11, PALETTE.dim, 'left');
  // Bottom: inventory + controls.
  panel(ctx, 14, 596, 760, 110, 0.82);
  text(ctx, 'INVENTORY — 8 SLOTS', 26, 618, 12, '#ffe9b0', 'left', true);
  INVENTORY_SLOTS.forEach((slot, i) => {
    const x = 26 + i * 92, y = 628;
    ctx.fillStyle = i === state.selectedSlot ? 'rgba(201, 168, 106, 0.4)' : 'rgba(255,255,255,0.07)';
    rr(ctx, x, y, 84, 62, 8); ctx.fill();
    ctx.strokeStyle = i === state.selectedSlot ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `${i + 1}`, x + 6, y + 14, 10, PALETTE.dim, 'left');
    text(ctx, slot.name.toUpperCase(), x + 42, y + 30, 10, PALETTE.ink, 'center', true);
    text(ctx, `${state.inv[slot.id] ?? 0}`, x + 42, y + 52, 18, '#fff', 'center', true);
  });
  // Controls bar.
  panel(ctx, 790, 596, 476, 110, 0.82);
  text(ctx, 'CONTROLS', 806, 618, 12, '#ffe9b0', 'left', true);
  CONTROLS.forEach(([k, v], i) => {
    const x = 806 + (i % 4) * 118, y = 636 + Math.floor(i / 4) * 30;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, x, y, 30, 20, 4); ctx.fill();
    text(ctx, k, x + 15, y + 14, 10, '#fff', 'center', true);
    text(ctx, v, x + 36, y + 14, 10, PALETTE.ink, 'left');
  });
  // Toasts.
  state.toasts.forEach((toast, i) => {
    ctx.globalAlpha = Math.min(1, toast.life);
    panel(ctx, 470, 560 - i * 30, 340, 24, 0.85);
    text(ctx, toast.msg, 640, 577 - i * 30, 12, '#ffe9b0', 'center');
    ctx.globalAlpha = 1;
  });
}

function drawCraftMenu(ctx, state) {
  ctx.fillStyle = 'rgba(6, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 60, 800, 600, 0.95);
  text(ctx, 'CRAFTING — 14 CRAFTABLES  ·  click to craft, B to close', 640, 96, 16, '#ffe9b0', 'center', true);
  const { CRAFTABLES } = state;
  CRAFTABLES.forEach((c, i) => {
    const x = 260 + (i % 2) * 390, y = 116 + Math.floor(i / 2) * 66;
    const afford = c.cost && Object.entries(c.cost).every(([k, v]) => (state.inv[k] ?? 0) >= v);
    ctx.fillStyle = afford ? 'rgba(125, 220, 125, 0.14)' : 'rgba(255,255,255,0.05)';
    rr(ctx, x, y, 370, 56, 8); ctx.fill();
    ctx.strokeStyle = afford ? '#7ddc7d' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, c.name, x + 12, y + 22, 14, PALETTE.ink, 'left', true);
    text(ctx, c.blurb, x + 12, y + 42, 11, PALETTE.dim, 'left');
    const cost = Object.entries(c.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    text(ctx, cost, x + 358, y + 22, 11, afford ? '#7ddc7d' : '#ff9a7a', 'right');
  });
}

function drawTitle(ctx, state, t) {
  drawSky(ctx, state, t);
  drawRidges(ctx);
  drawGround(ctx, state);
  ctx.fillStyle = 'rgba(6, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'EMBERFALL VALE', 640, 190, 64, '#ffd76a', 'center', true);
  text(ctx, "— ARKA'S DUSK SIEGE —", 640, 232, 24, PALETTE.ink, 'center', true);
  text(ctx, 'Six nights. Four wolves. One campfire. Hold the vale.', 640, 272, 17, '#e8dcc0', 'center');
  panel(ctx, 390, 310, 500, 190, 0.85);
  text(ctx, 'HOW TO SURVIVE', 640, 340, 15, '#ffe9b0', 'center', true);
  text(ctx, 'Day — chop pines, pick berries, mine stone.', 640, 368, 14, PALETTE.ink, 'center');
  text(ctx, 'Dusk — raise the palisade, feed the campfire.', 640, 392, 14, PALETTE.ink, 'center');
  text(ctx, 'Night — wolves circle the firelight. Torch them back.', 640, 416, 14, PALETTE.ink, 'center');
  text(ctx, 'Dawn — count the night, trade with Gorm, go again.', 640, 440, 14, PALETTE.ink, 'center');
  text(ctx, 'Press ENTER to start  ·  14 craftables  ·  7 upgrades  ·  5 events  ·  3 save slots', 640, 480, 13, '#ffd76a', 'center', true);
  text(ctx, 'WASD move · Click chop / fight · E gather · F campfire · B craft · Q eat', 640, 540, 13, PALETTE.dim, 'center');
}

function drawDawn(ctx, state) {
  const scores = state.scores;
  const total = scores.reduce((a, s) => a + s.total, 0);
  panel(ctx, 330, 120, 620, 440, 0.92);
  text(ctx, `SURVIVED NIGHT ${state.night - 1} — DAWN OVER THE VALE`, 640, 164, 20, '#ffd76a', 'center', true);
  text(ctx, `Total points ${total}  ·  Pelts ${state.inv.pelt ?? 0}  ·  Gorm the trader is open`, 640, 192, 13, PALETTE.ink, 'center');
  // Per-night score graph.
  const gx = 390, gy = 230, gw = 500, gh = 170;
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.strokeRect(gx, gy, gw, gh);
  const max = Math.max(100, ...scores.map((s) => s.total));
  scores.forEach((s, i) => {
    const bx = gx + 20 + i * ((gw - 40) / NIGHTS_TOTAL);
    const bh = (s.total / max) * (gh - 30);
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(bx, gy + gh - bh - 10, 52, bh);
    text(ctx, `N${s.night}`, bx + 26, gy + gh + 16, 11, PALETTE.ink, 'center');
    text(ctx, `${s.total}`, bx + 26, gy + gh - bh - 16, 12, '#fff', 'center', true);
  });
  text(ctx, 'PER-NIGHT SCORE', gx, gy - 12, 12, '#ffe9b0', 'left', true);
  const last = scores[scores.length - 1];
  if (last) {
    text(ctx, `Night ${last.night}: survived ${last.survived} + gathered ${last.gathered} + built ${last.built} + wolves ${last.wolves}`, 640, 452, 13, PALETTE.ink, 'center');
  }
  text(ctx, 'Press ENTER for the next night  ·  S save  ·  Gorm sells 7 upgrades for pelts', 640, 486, 13, '#ffd76a', 'center');
  text(ctx, 'The palisade held. The fire never went out. Arka fights on.', 640, 522, 13, PALETTE.dim, 'center');
}

// ---- main scene -------------------------------------------------------------

export function drawScene(ctx, state, t) {
  if (state.screen === 'title') { drawTitle(ctx, state, t); return; }
  drawSky(ctx, state, t);
  drawRidges(ctx);
  drawGround(ctx, state);
  drawRiver(ctx, state);
  // Back pines.
  for (const p of state.world.pines.filter((p) => p.layer === 0)) drawPine(ctx, p.x, p.y, p.s, true);
  drawOutcrop(ctx, state);
  // Ground features.
  for (const r of state.world.rocks) {
    ctx.fillStyle = '#7d7a72';
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.3, r.y - r.r * 0.25, r.r * 0.4, r.r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of state.world.bushes) {
    ctx.fillStyle = '#2f6b3a';
    ctx.beginPath(); ctx.arc(b.x, b.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x + 12, b.y - 4, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c0392b';
    for (let i = 0; i < 4; i++) ctx.fillRect(b.x - 10 + i * 7, b.y - 8 + (i % 2) * 5, 3, 3);
  }
  for (const m of state.world.mushrooms) {
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.arc(m.x, m.y - 4, 6, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f4ead2';
    ctx.fillRect(m.x - 2, m.y - 4, 4, 6);
  }
  // Mid pines + front pines.
  for (const p of state.world.pines.filter((p) => p.layer === 1)) drawPine(ctx, p.x, p.y, p.s, false);
  drawStructures(ctx, state, t);
  drawFire(ctx, state, t);
  drawDeer(ctx, state.deer, t);
  for (const w of state.wolves) drawWolf(ctx, w, t);
  drawPup(ctx, state.pup, t);
  drawKestrel(ctx, state.scout, t);
  drawArka(ctx, state.hero, t);
  for (const p of state.world.pines.filter((p) => p.layer === 2)) drawPine(ctx, p.x, p.y, p.s, false);
  // Night darkens everything except the firelight.
  const ph = phaseFor(state.hour);
  if (ph.sky === 'night') {
    ctx.fillStyle = 'rgba(8, 10, 30, 0.34)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const fg = ctx.createRadialGradient(state.fire.x, state.fire.y - 10, 20, state.fire.x, state.fire.y - 10, 300);
    fg.addColorStop(0, 'rgba(255, 150, 50, 0.30)');
    fg.addColorStop(1, 'rgba(255, 150, 50, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(state.fire.x - 300, state.fire.y - 310, 600, 600);
  }
  drawHud(ctx, state);
  if (state.screen === 'dawn') drawDawn(ctx, state);
  if (state.craftOpen) drawCraftMenu(ctx, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(6, 5, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', 640, 340, 48, '#ffd76a', 'center', true);
    text(ctx, 'P resume  ·  S save  ·  M mute', 640, 384, 15, PALETTE.ink, 'center');
  }
}
