// All drawing: sunset sky, pseudo-3D road, scenery, karts, HUD and screens.
// The projector turns track segments into screen polygons each frame;
// sprites and karts are then painted far-to-near over them.

import { SEG_LEN, ROAD_W, RUMBLE, DRAW_DIST, trackLength } from './track.js';
import { drawKart, drawItemIcon, ITEMS } from './karts.js';

export const W = 1280, H = 720;
export const CAM_H = 1150;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_H * CAM_DEPTH;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (x1, w1, x2, w2) => Math.abs(x1 - x2) < (w1 + w2) / 2;

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, camX, camY, camZ, worldX, worldY, worldZ) {
  const dz = Math.max(1, worldZ - camZ);
  p.scale = CAM_DEPTH / dz;
  p.x = Math.round(W / 2 + p.scale * (worldX - camX) * W / 2);
  p.y = Math.round(H / 2 - p.scale * (worldY - camY) * H / 2);
  p.w = Math.round(p.scale * ROAD_W * W / 2);
}

export function playerSegmentOf(S) {
  const len = trackLength(S.segments);
  const z = ((S.position + PLAYER_Z) % len + len) % len;
  return S.segments[Math.floor(z / SEG_LEN) % S.segments.length];
}

function drawSky(ctx, S) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, '#2b1055');
  grad.addColorStop(0.38, '#7597de');
  grad.addColorStop(0.62, '#ff7e5f');
  grad.addColorStop(0.85, '#feb47b');
  grad.addColorStop(1, '#ffd98e');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Sun with a soft halo, drifting slowly against the steering.
  const sunX = W * 0.72 - S.skyOffset * 30, sunY = H * 0.40;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,236,170,0.95)');
  halo.addColorStop(0.25, 'rgba(255,190,110,0.55)');
  halo.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 54, 0, Math.PI * 2); ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255,214,196,0.75)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 263 - S.skyOffset * 90) % (W + 320) + W + 320) % (W + 320) - 160;
    const cy = 46 + (i % 4) * 44 + Math.sin(S.time * 0.1 + i) * 3;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44 * s, cy + 6 * s, 52 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 48 * s, cy + 8 * s, 46 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far headland and sea.
  ctx.fillStyle = '#5b4a8a';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.52);
  for (let x = 0; x <= W; x += 64) {
    const px = x + (S.hillOffset * 40) % 64;
    ctx.lineTo(px, H * 0.52 - 44 - Math.abs(Math.sin((x + S.hillOffset * 40) * 0.004)) * 86);
  }
  ctx.lineTo(W, H * 0.56); ctx.lineTo(0, H * 0.56); ctx.closePath(); ctx.fill();
  const sea = ctx.createLinearGradient(0, H * 0.52, 0, H * 0.62);
  sea.addColorStop(0, '#ffb37b'); sea.addColorStop(1, '#2a9d8f');
  ctx.fillStyle = sea; ctx.fillRect(0, H * 0.545, W, H * 0.075);
  ctx.fillStyle = 'rgba(255,240,200,0.5)';
  for (let i = 0; i < 26; i++) {
    const sx = ((i * 173 - S.skyOffset * 160) % W + W) % W;
    ctx.fillRect(sx, H * 0.555 + (i % 5) * 9, 34, 3);
  }
  // Sailboats.
  for (const [bx, by, s] of [[0.16, 0.545, 1], [0.86, 0.552, 0.7], [0.55, 0.54, 0.55]]) {
    const x = W * bx - S.skyOffset * 60, y = H * by;
    ctx.fillStyle = '#fff8ec';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34 * s); ctx.lineTo(x + 22 * s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(x - 16 * s, y + 3); ctx.lineTo(x + 26 * s, y + 3); ctx.lineTo(x + 18 * s, y + 10 * s); ctx.lineTo(x - 9 * s, y + 10 * s); ctx.closePath(); ctx.fill();
  }
}

const GROUND = ['#2e8b6e', '#35a07c'];
const SAND = ['#f2d492', '#ecca7d'];

function drawSegment(ctx, S, seg) {
  const p1 = seg.p1, p2 = seg.p2;
  const alt = Math.floor(seg.index / RUMBLE) % 2 === 0;
  // Ground: grass-green cove turf with sandy bands near the beach.
  const beach = seg.index > S.segments.length * 0.66 && seg.index < S.segments.length * 0.86;
  ctx.fillStyle = beach ? (alt ? SAND[0] : SAND[1]) : (alt ? GROUND[0] : GROUND[1]);
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  // Shortcut apron: golden sand on the inside of the hairpin.
  if (seg.shortcut) {
    poly(ctx, p1.x - p1.w * 2.5, p1.y, p1.x - p1.w * 1.02, p1.y,
         p2.x - p2.w * 1.02, p2.y, p2.x - p2.w * 2.5, p2.y, alt ? '#ffd166' : '#f4c95d');
  }
  // Rumble strips.
  const r1 = p1.w * 0.14, r2 = p2.w * 0.14;
  const rumble = alt ? '#ff5d5d' : '#fff6ec';
  poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
  poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
  // Tarmac.
  poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
       alt ? '#4a4a5e' : '#525268');
  // Start / finish checker.
  if (seg.index < 2) {
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      const f1 = -1 + (2 * c) / cols, f2 = -1 + (2 * (c + 1)) / cols;
      poly(ctx, p1.x + p1.w * f1, p1.y, p1.x + p1.w * f2, p1.y,
           p2.x + p2.w * f2, p2.y, p2.x + p2.w * f1, p2.y,
           (c + seg.index) % 2 ? '#191924' : '#ffffff');
    }
  }
  // Lane dashes.
  if (alt) {
    for (const lane of [-0.34, 0.34]) {
      const lw1 = p1.w * 0.016, lw2 = p2.w * 0.016;
      poly(ctx, p1.x + p1.w * lane - lw1, p1.y, p1.x + p1.w * lane + lw1, p1.y,
           p2.x + p2.w * lane + lw2, p2.y, p2.x + p2.w * lane - lw2, p2.y, 'rgba(255,246,236,0.85)');
    }
  }
  // Boost pad chevrons.
  if (seg.boostPad) {
    const glow = 0.65 + Math.sin(S.time * 9 + seg.index) * 0.3;
    ctx.fillStyle = `rgba(255,170,40,${glow})`;
    poly(ctx, p1.x - p1.w * 0.42, p1.y, p1.x, p1.y - (p1.y - p2.y) * 0.7,
         p2.x + p2.w * 0.42, p2.y, p2.x, p2.y + (p1.y - p2.y) * 0.3, ctx.fillStyle);
    ctx.fillStyle = `rgba(255,240,180,${glow})`;
    poly(ctx, p1.x - p1.w * 0.22, p1.y, p1.x, p1.y - (p1.y - p2.y) * 0.45,
         p2.x + p2.w * 0.22, p2.y, p2.x, p2.y + (p1.y - p2.y) * 0.18, ctx.fillStyle);
  }
  // Sunset haze with distance.
  if (seg.fog > 0.01) {
    ctx.fillStyle = `rgba(255,178,128,${seg.fog * 0.75})`;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  }
}

// --- roadside scenery -------------------------------------------------------
function drawPalm(ctx, x, y, w) {
  const h = w * 1.5;
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = w * 0.09; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w * 0.12, y - h * 0.55, x + w * 0.3, y - h); ctx.stroke();
  ctx.strokeStyle = '#1f9d66'; ctx.lineWidth = w * 0.07;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.95 + i * 0.42;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.3, y - h);
    ctx.quadraticCurveTo(x + w * 0.3 + Math.cos(a) * w * 0.55, y - h + Math.sin(a) * w * 0.5 - w * 0.18,
                         x + w * 0.3 + Math.cos(a) * w * 0.85, y - h + Math.sin(a) * w * 0.55 + w * 0.28);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4226';
  ctx.beginPath(); ctx.arc(x + w * 0.24, y - h * 0.97, w * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + w * 0.38, y - h * 0.95, w * 0.08, 0, Math.PI * 2); ctx.fill();
}

function drawScenery(ctx, type, x, y, w, S) {
  if (w < 4) return;
  ctx.save();
  if (type === 'palm') drawPalm(ctx, x, y, w);
  else if (type === 'pine') {
    ctx.fillStyle = '#6b4226'; ctx.fillRect(x - w * 0.05, y - w * 0.4, w * 0.1, w * 0.4);
    ctx.fillStyle = '#17604a';
    for (let i = 0; i < 3; i++) {
      const tw = w * (1 - i * 0.24), ty = y - w * 0.35 - i * w * 0.5;
      ctx.beginPath(); ctx.moveTo(x - tw / 2, ty); ctx.lineTo(x + tw / 2, ty); ctx.lineTo(x, ty - w * 0.75); ctx.closePath(); ctx.fill();
    }
  } else if (type === 'rock') {
    ctx.fillStyle = '#7d7d94';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w * 0.28, y - w * 0.55); ctx.lineTo(x + w * 0.1, y - w * 0.72);
    ctx.lineTo(x + w / 2, y - w * 0.3); ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a9ab2';
    ctx.beginPath(); ctx.moveTo(x - w * 0.28, y - w * 0.55); ctx.lineTo(x + w * 0.1, y - w * 0.72); ctx.lineTo(x + w * 0.05, y - w * 0.2); ctx.closePath(); ctx.fill();
  } else if (type === 'umbrella') {
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = w * 0.05;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.08, y - w * 0.95); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#ff5d5d' : '#fff6ec';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.08, y - w * 1.05);
      ctx.arc(x + w * 0.08, y - w * 0.82, w * 0.62, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6);
      ctx.closePath(); ctx.fill();
    }
  } else if (type === 'hut') {
    ctx.fillStyle = '#f4e3c1'; ctx.fillRect(x - w / 2, y - w * 0.62, w, w * 0.62);
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(x - w * 0.62, y - w * 0.62); ctx.lineTo(x, y - w * 1.05); ctx.lineTo(x + w * 0.62, y - w * 0.62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#264653'; ctx.fillRect(x - w * 0.16, y - w * 0.45, w * 0.32, w * 0.45);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - w * 0.42, y - w * 0.5, w * 0.18, w * 0.18);
    ctx.fillRect(x + w * 0.24, y - w * 0.5, w * 0.18, w * 0.18);
  } else if (type === 'lamp') {
    ctx.strokeStyle = '#2b2b3a'; ctx.lineWidth = Math.max(1.5, w * 0.06);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - w * 2.4); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y - w * 2.45, 1, x, y - w * 2.45, w * 0.7);
    glow.addColorStop(0, 'rgba(255,230,160,0.95)'); glow.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y - w * 2.45, w * 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(x, y - w * 2.45, w * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'sign' || type === 'shortcutSign') {
    ctx.fillStyle = '#5a3d26'; ctx.fillRect(x - w * 0.04, y - w * 0.8, w * 0.08, w * 0.8);
    ctx.fillStyle = type === 'shortcutSign' ? '#ffd166' : '#12b5a5';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.55, y - w * 1.35, w * 1.1, w * 0.58, w * 0.08); ctx.fill();
    ctx.fillStyle = '#1b1030';
    ctx.font = `900 ${w * 0.155}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(type === 'shortcutSign' ? 'SHORTCUT →' : 'EMBER COVE', x, y - w * 1.05);
  } else if (type === 'chevronL' || type === 'chevronR') {
    ctx.fillStyle = '#2b2b3a'; ctx.fillRect(x - w * 0.04, y - w * 0.55, w * 0.08, w * 0.55);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.roundRect(x - w * 0.5, y - w * 1.1, w, w * 0.58, w * 0.07); ctx.fill();
    ctx.strokeStyle = '#1b1030'; ctx.lineWidth = w * 0.13; ctx.lineCap = 'round';
    const dir = type === 'chevronL' ? -1 : 1;
    for (const off of [-0.22, 0.14]) {
      ctx.beginPath();
      ctx.moveTo(x + (off - dir * 0.12) * w, y - w * 1.0);
      ctx.lineTo(x + (off + dir * 0.14) * w, y - w * 0.81);
      ctx.lineTo(x + (off - dir * 0.12) * w, y - w * 0.62);
      ctx.stroke();
    }
  } else if (type === 'grandstand') {
    ctx.fillStyle = '#3a2a5e'; ctx.fillRect(x - w / 2, y - w * 0.34, w, w * 0.34);
    const crowd = ['#ff5d5d', '#ffd23f', '#4cc9f0', '#80ed99', '#f2e9e4', '#ff9f1c'];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 22; c++) {
        ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
        const bob = Math.sin(S.time * 6 + c * 1.7 + r) * w * 0.006;
        ctx.beginPath();
        ctx.arc(x - w / 2 + (c + 0.5) * w / 22, y - w * 0.30 + r * w * 0.075 + bob, w * 0.016, 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.56, y - w * 0.36); ctx.lineTo(x, y - w * 0.52); ctx.lineTo(x + w * 0.56, y - w * 0.36);
    ctx.lineTo(x + w * 0.56, y - w * 0.30); ctx.lineTo(x - w * 0.56, y - w * 0.30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${w * 0.052}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('EMBER COVE GRAND PRIX', x, y - w * 0.40);
  } else if (type === 'lighthouse') {
    const h = w * 2.6;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#fff6ec';
      const bw = w * (0.52 - i * 0.045);
      ctx.fillRect(x - bw / 2, y - h * (i + 1) / 5, bw, h / 5 + 1);
    }
    ctx.fillStyle = '#264653'; ctx.fillRect(x - w * 0.24, y - h - w * 0.22, w * 0.48, w * 0.24);
    ctx.beginPath(); ctx.moveTo(x - w * 0.3, y - h - w * 0.22); ctx.lineTo(x, y - h - w * 0.52); ctx.lineTo(x + w * 0.3, y - h - w * 0.22); ctx.closePath(); ctx.fill();
    const beam = 0.35 + Math.sin(S.time * 1.4) * 0.25;
    ctx.fillStyle = `rgba(255,240,180,${beam})`;
    ctx.beginPath();
    ctx.moveTo(x, y - h - w * 0.1);
    ctx.lineTo(x + w * 3.4, y - h - w * 0.75);
    ctx.lineTo(x + w * 3.4, y - h + w * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(x, y - h - w * 0.1, w * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'arch') {
    ctx.fillStyle = '#7d5a3b';
    ctx.fillRect(x - w * 1.55, y - w * 1.15, w * 0.16, w * 1.15);
    ctx.fillRect(x + w * 1.39, y - w * 1.15, w * 0.16, w * 1.15);
    ctx.fillStyle = '#12b5a5';
    ctx.beginPath(); ctx.roundRect(x - w * 1.62, y - w * 1.5, w * 3.24, w * 0.42, w * 0.1); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${w * 0.27}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SHELL BEND', x, y - w * 1.28);
  }
  ctx.restore();
}

const SPRITE_W = { palm: 950, pine: 900, rock: 760, umbrella: 820, hut: 1500, lamp: 260,
                   sign: 900, shortcutSign: 1050, chevronL: 820, chevronR: 820,
                   grandstand: 4600, lighthouse: 1250, arch: 2100 };

function drawItemCrate(ctx, x, y, w, time, index) {
  const bob = Math.sin(time * 3.2 + index) * w * 0.08;
  const s = w * (0.92 + Math.sin(time * 5 + index) * 0.06);
  ctx.save(); ctx.translate(x, y - w * 0.55 + bob);
  ctx.rotate(Math.sin(time * 2.4 + index) * 0.14);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#ffe29a'); grad.addColorStop(0.5, '#ff9f1c'); grad.addColorStop(1, '#e6397a');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = s * 0.07;
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${s * 0.72}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 0.04);
  ctx.restore();
  // Sparkle ring on the ground so crates read from far away.
  ctx.strokeStyle = 'rgba(255,210,63,0.65)'; ctx.lineWidth = Math.max(1.5, w * 0.05);
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, w * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawMine(ctx, x, y, w) {
  ctx.fillStyle = '#2b2b3a';
  ctx.beginPath(); ctx.ellipse(x, y - w * 0.12, w * 0.5, w * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(x, y - w * 0.34, w * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(x, y - w * 0.34, w * 0.06, 0, Math.PI * 2); ctx.fill();
}

export function drawWorld(ctx, S) {
  drawSky(ctx, S);
  const segs = S.segments, N = segs.length, len = trackLength(segs);
  // Normalise the camera into [0, len): the grid sits behind the start
  // line at negative z, which must wrap to the end of the lap.
  const posNorm = ((S.position % len) + len) % len;
  const base = segs[Math.floor(posNorm / SEG_LEN) % N];
  const basePct = (posNorm % SEG_LEN) / SEG_LEN;
  const pSeg = playerSegmentOf(S);
  const pPct = ((((S.position + PLAYER_Z) % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const camY = CAM_H + lerp(pSeg.y1, pSeg.y2, pPct);
  let maxY = H;
  let x = 0, dx = -(base.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segs[(base.index + n) % N];
    seg.looped = seg.index < base.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2.1) * 0.92;
    seg.clip = maxY;
    const camZ = posNorm - (seg.looped ? len : 0);
    project(seg.p1, S.playerX * ROAD_W - x, camY, camZ, 0, seg.y1, seg.index * SEG_LEN);
    project(seg.p2, S.playerX * ROAD_W - x - dx, camY, camZ, 0, seg.y2, (seg.index + 1) * SEG_LEN);
    x += dx; dx += seg.curve;
    if (seg.index * SEG_LEN - camZ < 12) continue; // at/behind the camera
    if (seg.p1.y <= seg.p2.y || seg.p2.y >= maxY) continue;
    drawSegment(ctx, S, seg);
    drawn.push(seg);
    maxY = seg.p1.y;
  }
  // Sprites, mines, item crates and rival karts, far to near.
  const playerProgress = S.playerProgress();
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const scale = seg.p1.scale;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
    for (const spr of seg.sprites) {
      const destW = scale * (SPRITE_W[spr.type] || 800) * W / 2;
      const destX = seg.p1.x + scale * spr.offset * ROAD_W * W / 2;
      drawScenery(ctx, spr.type, destX, seg.p1.y, destW, S);
    }
    if (seg.banner) {
      const bw = seg.p1.w * 2.3, bh = Math.max(10, seg.p1.w * 0.34);
      const by = seg.p1.y - seg.p1.w * 1.05;
      ctx.fillStyle = '#2b2b3a';
      ctx.fillRect(seg.p1.x - bw / 2, by, Math.max(2, seg.p1.w * 0.05), seg.p1.y - by);
      ctx.fillRect(seg.p1.x + bw / 2 - seg.p1.w * 0.05, by, Math.max(2, seg.p1.w * 0.05), seg.p1.y - by);
      const cols = ['#ff5d5d', '#ffd23f', '#12b5a5', '#4cc9f0', '#e6397a'];
      for (let c = 0; c < 12; c++) {
        ctx.fillStyle = cols[c % cols.length];
        const fx = seg.p1.x - bw / 2 + (c / 12) * bw;
        ctx.beginPath();
        ctx.moveTo(fx, by); ctx.lineTo(fx + bw / 12, by); ctx.lineTo(fx + bw / 24, by + bh * 0.8);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = seg.banner === 'START' ? '#191924' : '#12b5a5';
      ctx.beginPath(); ctx.roundRect(seg.p1.x - bw * 0.30, by - bh * 0.75, bw * 0.60, bh * 0.8, bh * 0.2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${bh * 0.52}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(seg.banner === 'START' ? '★ START ★' : seg.banner, seg.p1.x, by - bh * 0.34);
    }
    if (seg.itemBox !== null && seg.boxCooldown <= 0) {
      const destW = scale * 560 * W / 2;
      const destX = seg.p1.x + scale * seg.itemBox * ROAD_W * W / 2;
      drawItemCrate(ctx, destX, seg.p1.y, destW, S.time, seg.index);
    }
    for (const mine of S.mines) {
      if (mine.segIndex !== seg.index) continue;
      const rel = mine.z - playerProgress;
      if (rel < -SEG_LEN * 2 || rel > DRAW_DIST * SEG_LEN) continue;
      const destW = scale * 420 * W / 2;
      const destX = seg.p1.x + scale * mine.offset * ROAD_W * W / 2;
      drawMine(ctx, destX, seg.p1.y, destW);
    }
    for (const r of S.racers) {
      if (r.isPlayer) continue;
      const rel = r.progress - playerProgress;
      if (rel < -SEG_LEN * 3 || rel > DRAW_DIST * SEG_LEN) continue;
      const rSegIdx = Math.floor((((r.progress % len) + len) % len) / SEG_LEN) % N;
      if (rSegIdx !== seg.index) continue;
      const destW = scale * 540 * W / 2;
      const destX = seg.p1.x + scale * r.offset * ROAD_W * W / 2;
      drawKart(ctx, destX, seg.p1.y, destW, r.def, {
        steer: r.steerVis, spin: r.spinT > 0 ? (1.2 - r.spinT) * 9 : 0,
        boost: r.boostT > 0, shield: r.shieldT > 0,
      });
      if (destW > 34) {
        ctx.fillStyle = 'rgba(20,10,40,0.55)';
        const label = `${r.place} ${r.def.name}`;
        ctx.font = '800 13px "Trebuchet MS", sans-serif';
        const tw = ctx.measureText(label).width + 14;
        ctx.beginPath(); ctx.roundRect(destX - tw / 2, seg.p1.y - destW * 1.12, tw, 20, 9); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, destX, seg.p1.y - destW * 1.12 + 10);
      }
    }
    ctx.restore();
  }
  // Particles (drift smoke, sand, sparks).
  for (const p of S.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.8;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The player's kart, big at the bottom centre.
  if (S.screen !== 'title') {
    const bounce = Math.sin(S.time * 22) * (S.speed / S.maxSpeed) * 3;
    const shake = S.offroad && S.speed > 800 ? (Math.random() - 0.5) * 7 : 0;
    const kartW = 308 * (S.boostT > 0 ? 1.05 : 1);
    drawKart(ctx, W / 2 + S.steerVis * 26 + shake, H - 26 + bounce, kartW, S.racers[0].def, {
      steer: S.steerVis, spin: S.spinT > 0 ? (1.2 - S.spinT) * 9 : 0,
      boost: S.boostT > 0, shield: S.shieldT > 0,
    });
  }
}

// --- HUD and screens --------------------------------------------------------
function panel(ctx, x, y, w, h, fill = 'rgba(24,12,48,0.92)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.stroke();
}

export function fmtTime(t) {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function drawHud(ctx, S) {
  ctx.textBaseline = 'middle';
  // Lap + position, top left.
  panel(ctx, 22, 20, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${Math.min(S.lap, 3)}/3`, 42, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 25px "Trebuchet MS", sans-serif';
  ctx.fillText(`POS ${ORDINAL[S.place - 1]} of 8`, 42, 98);
  // Item slot, top centre.
  panel(ctx, W / 2 - 92, 20, 184, 104);
  if (S.rouletteT > 0) {
    const kinds = Object.keys(ITEMS);
    drawItemIcon(ctx, kinds[Math.floor(S.time * 14) % kinds.length], W / 2, 62, 30);
    ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'center';
    ctx.font = '900 19px "Trebuchet MS", sans-serif';
    ctx.fillText('ROLLING…', W / 2, 104);
  } else if (S.item) {
    drawItemIcon(ctx, S.item, W / 2, 58, 30);
    ctx.fillStyle = ITEMS[S.item].color; ctx.textAlign = 'center';
    ctx.font = '900 19px "Trebuchet MS", sans-serif';
    ctx.fillText(ITEMS[S.item].name, W / 2, 102);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.textAlign = 'center';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.fillText('?', W / 2, 58);
    ctx.font = '800 16px "Trebuchet MS", sans-serif';
    ctx.fillText('grab a ? crate', W / 2, 102);
  }
  // Time + speed, top right.
  panel(ctx, W - 274, 20, 252, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px "Trebuchet MS", sans-serif';
  ctx.fillText(fmtTime(S.raceTime), W - 42, 54);
  ctx.fillStyle = '#a8dadc';
  ctx.font = '800 20px "Trebuchet MS", sans-serif';
  ctx.fillText(`best lap ${fmtTime(S.bestLap)}`, W - 42, 92);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText(`${Math.round(S.speed / S.maxSpeed * 168)}`, W - 108, H - 64);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 19px "Trebuchet MS", sans-serif';
  ctx.fillText('km/h', W - 42, H - 58);
  // Drift charge bar.
  if (S.driftCharge > 0.02 || S.drifting) {
    const bw = 300, bx = 34, by = H - 118;
    panel(ctx, bx - 12, by - 26, bw + 24, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 14, 7); ctx.fill();
    ctx.fillStyle = S.driftCharge >= 1 ? '#ff9f1c' : S.driftCharge >= 0.45 ? '#4cc9f0' : '#a8dadc';
    ctx.beginPath(); ctx.roundRect(bx, by, bw * clamp(S.driftCharge, 0, 1), 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.font = '900 17px "Trebuchet MS", sans-serif';
    ctx.fillText(S.driftCharge >= 1 ? 'DRIFT BOOST READY — RELEASE SHIFT!' : 'DRIFTING…', bx + bw / 2, by - 12);
  }
  // Minimap with live dots.
  const mx = W - 196, my = 150, mw = 164, mh = 132;
  panel(ctx, mx - 10, my - 10, mw + 20, mh + 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  S.minimap.forEach((p, i) => {
    const px = mx + p.x * mw, py = my + p.y * mh;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  const len = trackLength(S.segments);
  for (const r of S.racers) {
    const frac = (((r.progress % len) + len) % len) / len;
    const p = S.minimap[Math.floor(frac * S.minimap.length) % S.minimap.length];
    ctx.fillStyle = r.def.body;
    ctx.strokeStyle = r.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = r.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(mx + p.x * mw, my + p.y * mh, r.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText('SUNSET COVE', mx, my + mh + 4);
  // Banner message.
  if (S.messageT > 0) {
    ctx.globalAlpha = clamp(S.messageT, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(24,12,48,0.85)';
    ctx.strokeText(S.message, W / 2, 196);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(S.message, W / 2, 196);
    ctx.globalAlpha = 1;
  }
  // Controls footer.
  ctx.fillStyle = 'rgba(24,12,48,0.55)';
  ctx.beginPath(); ctx.roundRect(18, H - 46, 560, 34, 10); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillText('↑ drive · ←→ steer · SHIFT drift · SPACE item · ↓ brake · P pause · M mute', 32, H - 28);
}

export function drawCountdown(ctx, S) {
  const n = Math.ceil(S.countdownT);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Start lights.
  panel(ctx, W / 2 - 150, 150, 300, 86);
  for (let i = 0; i < 3; i++) {
    const lit = S.countdownT <= 3 - i;
    ctx.fillStyle = lit ? (n === 0 ? '#80ed99' : '#ff5d5d') : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W / 2 - 84 + i * 84, 193, 30, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '900 110px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(24,12,48,0.85)';
  const label = S.countdownT > 0.15 ? String(Math.max(1, n)) : 'GO!';
  ctx.strokeText(label, W / 2, 330);
  ctx.fillStyle = label === 'GO!' ? '#80ed99' : '#ffd23f';
  ctx.fillText(label, W / 2, 330);
  ctx.font = '800 24px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Sunset Cove Circuit · 3 laps · 8 racers · finish 1st!', W / 2, 420);
}

export function drawTitle(ctx, S) {
  ctx.fillStyle = 'rgba(24,10,48,0.34)';
  ctx.fillRect(0, 0, W, H);
  const shade = ctx.createLinearGradient(0, 0, 0, 300);
  shade.addColorStop(0, 'rgba(24,10,48,0.55)');
  shade.addColorStop(1, 'rgba(24,10,48,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, 300);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 96px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(24,12,48,0.9)';
  ctx.strokeText('EMBER COVE', W / 2, 128);
  const grad = ctx.createLinearGradient(0, 70, 0, 190);
  grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grad;
  ctx.fillText('EMBER COVE', W / 2, 128);
  ctx.font = '900 58px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 11;
  ctx.strokeText('K A R T S', W / 2, 202);
  ctx.fillStyle = '#a8f0e4';
  ctx.fillText('K A R T S', W / 2, 202);
  ctx.font = '800 24px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Sunset Cove Circuit — 3 laps, 8 racers, one golden shortcut', W / 2, 258);
  // Start button.
  const pulse = 1 + Math.sin(S.time * 4) * 0.03;
  ctx.save(); ctx.translate(W / 2, 348); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#12b5a5';
  ctx.beginPath(); ctx.roundRect(-190, -40, 380, 80, 40); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-190, -40, 380, 80, 40); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px "Trebuchet MS", sans-serif';
  ctx.fillText('▶  START RACE', 0, 2);
  ctx.restore();
  // How to play card.
  panel(ctx, W / 2 - 430, 420, 860, 196);
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 24px "Trebuchet MS", sans-serif';
  ctx.fillText('HOW TO RACE', W / 2, 452);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 21px "Trebuchet MS", sans-serif';
  const lines = [
    '↑ / W drive · ↓ / S brake · ← → / A D steer · mouse steers too',
    'Hold SHIFT while steering to drift — release for a boost burst',
    'Drive through ? crates, then SPACE fires your item at the pack',
    'Cut the golden sand inside Ember Hairpin — the shortcut is real',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 492 + i * 34));
  ctx.font = '700 18px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#a8dadc';
  ctx.fillText('ENTER or click START · M mute · original karts, track and tunes', W / 2, 652);
}

export function drawResults(ctx, S) {
  ctx.fillStyle = 'rgba(24,10,48,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 360, 84, 720, 520, 'rgba(24,12,48,0.88)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 56px "Trebuchet MS", sans-serif';
  ctx.fillStyle = S.place === 1 ? '#ffd23f' : '#ffffff';
  ctx.fillText(S.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${ORDINAL[S.place - 1].toUpperCase()}`, W / 2, 140);
  ctx.font = '800 23px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#a8dadc';
  ctx.fillText(`Your time ${fmtTime(S.finishTime)} · best lap ${fmtTime(S.bestLap)}`, W / 2, 188);
  const rows = [...S.racers].sort((a, b) => a.place - b.place);
  rows.forEach((r, i) => {
    const y = 238 + i * 42;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(18,181,165,0.35)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 320, y - 19, 640, 38, 12); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = r.place === 1 ? '#ffd23f' : '#ffffff';
    ctx.font = '900 25px "Trebuchet MS", sans-serif';
    ctx.fillText(`${r.place}.`, W / 2 - 290, y);
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.arc(W / 2 - 228, y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.def.name, W / 2 - 200, y);
    ctx.textAlign = 'right';
    ctx.font = '800 22px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#a8dadc';
    ctx.fillText(r.finishTime ? fmtTime(r.finishTime) : 'racing…', W / 2 + 290, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#12b5a5';
  ctx.beginPath(); ctx.roundRect(W / 2 - 200, 584, 400, 58, 29); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(W / 2 - 200, 584, 400, 58, 29); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 27px "Trebuchet MS", sans-serif';
  ctx.fillText('↻ RACE AGAIN (ENTER)', W / 2, 614);
}

export function drawPause(ctx, S) {
  ctx.fillStyle = 'rgba(24,10,48,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 280, 220, 560, 250, 'rgba(24,12,48,0.9)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.fillText('PAUSED', W / 2, 286);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 22px "Trebuchet MS", sans-serif';
  ctx.fillText('P / ESC resume · R restart race', W / 2, 348);
  ctx.fillText(`M sound ${S.muted ? 'off' : 'on'} · lap ${Math.min(S.lap, 3)}/3 · ${ORDINAL[S.place - 1]} of 8`, W / 2, 392);
}
