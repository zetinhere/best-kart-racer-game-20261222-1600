// Ember Cove Karts — race logic: player physics, drift, items, rival AI,
// laps, places and screens. Drawing lives in render.js, the circuit in
// track.js, kart art in karts.js and sound in audio.js.

import { buildTrack, segmentAt, trackLength, minimapOutline, SEG_LEN, TOTAL_LAPS } from './track.js';
import { RACERS, ITEMS } from './karts.js';
import { KartAudio } from './audio.js';
import { W, H, PLAYER_Z, drawWorld, drawHud, drawCountdown, drawTitle, drawResults, drawPause, playerSegmentOf } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ACCEL = 8200, BRAKE = 15000, DECEL = 2600, OFFROAD_DECEL = 9000;

const S = {
  screen: 'title',           // title | countdown | race | pause | results
  segments: buildTrack(),
  minimap: null,
  time: 0,
  position: 0,               // camera z (kart z minus PLAYER_Z)
  progress: 0,               // player kart z, total across laps
  playerX: 0, speed: 0, maxSpeed: SEG_LEN * 62,
  steerVis: 0, offroad: false,
  lap: 1, place: 8, raceTime: 0, lapStart: 0, bestLap: Infinity, finishTime: 0,
  countdownT: 0, lastCount: 4,
  item: null, rouletteT: 0, pendingItem: null,
  boostT: 0, kiteT: 0, shieldT: 0, spinT: 0,
  drifting: false, driftDir: 0, driftCharge: 0, driftTierAnnounced: 0,
  message: '', messageT: 0,
  racers: [], mines: [], particles: [],
  skyOffset: 0, hillOffset: 0, muted: false,
  checkpointSeen: 0,
  playerProgress() { return this.progress; },
};
S.minimap = minimapOutline(S.segments);
const TRACK_LEN = trackLength(S.segments);

function makeRacers() {
  // Grid: rivals staggered ahead, the player starts 8th and hunts.
  const grid = [0, -3, -6, -9, -12, -15, -18, -21];
  const lanes = [0.45, -0.45, 0.45, -0.45, 0.45, -0.45, 0.45, -0.45];
  return RACERS.map((def, i) => ({
    def: { ...def, number: i + 1 },
    isPlayer: i === 0,
    progress: (i === 0 ? -24 : grid[i]) * SEG_LEN,
    offset: i === 0 ? -0.45 : lanes[i],
    speed: 0, place: i + 1, steerVis: 0,
    spinT: 0, boostT: 0, shieldT: 0,
    laneBias: (Math.random() - 0.5) * 0.7,
    itemTimer: 6 + Math.random() * 9,
    finishTime: 0,
  }));
}

function resetRace(toCountdown = true) {
  S.racers = makeRacers();
  S.progress = S.racers[0].progress;
  S.position = S.progress - PLAYER_Z;
  S.playerX = -0.45;
  S.speed = 0; S.steerVis = 0; S.offroad = false;
  S.lap = 1; S.place = 8; S.raceTime = 0; S.lapStart = 0;
  S.bestLap = Infinity; S.finishTime = 0;
  S.item = null; S.rouletteT = 0; S.pendingItem = null;
  S.boostT = 0; S.kiteT = 0; S.shieldT = 0; S.spinT = 0;
  S.drifting = false; S.driftCharge = 0; S.driftTierAnnounced = 0;
  S.mines = []; S.particles = []; S.checkpointSeen = 0;
  for (const seg of S.segments) seg.boxCooldown = 0;
  updatePlaces();
  if (toCountdown) {
    S.screen = 'countdown';
    S.countdownT = 3.4; S.lastCount = 4;
    showMessage('ON YOUR MARKS…', 1.2);
  }
}

function showMessage(text, dur = 2.2) { S.message = text; S.messageT = dur; }

function updatePlaces() {
  const sorted = [...S.racers].sort((a, b) => b.progress - a.progress);
  sorted.forEach((r, i) => { r.place = i + 1; });
  S.place = S.racers[0].place;
}

// --- input ------------------------------------------------------------------
const keys = {};
let mouseSteer = 0, mouseSteerUntil = 0;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  audio.ensure();
  if (e.code === 'KeyM') { S.muted = audio.toggleMute(); showMessage(S.muted ? 'SOUND OFF' : 'SOUND ON', 1); }
  if (S.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (S.screen === 'results' && e.code === 'Enter') startRace();
  else if (S.screen === 'race' && (e.code === 'KeyP' || e.code === 'Escape')) S.screen = 'pause';
  else if (S.screen === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) S.screen = 'race';
  else if (S.screen === 'pause' && e.code === 'KeyR') startRace();
  else if (S.screen === 'race' && (e.code === 'Space' || e.code === 'KeyE')) useItem();
  else if (S.screen === 'race' && e.code === 'KeyR' && S.speed < 600) {
    S.playerX = 0; showMessage('BACK ON TRACK', 1.2);
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
}
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPoint(e);
  mouseSteer = clamp((p.x - W / 2) / (W * 0.32), -1, 1);
  mouseSteerUntil = S.time + 1.6;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const p = canvasPoint(e);
  if (S.screen === 'title' && Math.abs(p.x - W / 2) < 210 && Math.abs(p.y - 348) < 52) startRace();
  else if (S.screen === 'results' && Math.abs(p.x - W / 2) < 220 && Math.abs(p.y - 614) < 42) startRace();
  else if (S.screen === 'race' && Math.abs(p.x - W / 2) < 100 && p.y < 140) useItem();
  else if (S.screen === 'race') useItem();
});

function startRace() { audio.ensure(); resetRace(true); }

// --- items ------------------------------------------------------------------
function rollItem() {
  // Comeback weighting: the further back you are, the stronger the draw.
  const back = (S.place - 1) / 7; // 0 leading … 1 last
  const table = [
    ['ember', 3 + back * 2],
    ['bubble', 2.4 - back],
    ['comet', 1 + back * 3.2],
    ['kite', 1.2 + back * 2.6],
  ];
  let total = 0; for (const [, w] of table) total += w;
  let roll = Math.random() * total;
  for (const [kind, w] of table) { roll -= w; if (roll <= 0) return kind; }
  return 'ember';
}

function useItem() {
  if (!S.item || S.screen !== 'race' || S.spinT > 0) return;
  const kind = S.item;
  S.item = null;
  if (kind === 'ember') {
    S.boostT = Math.max(S.boostT, 2.1);
    audio.boost(); showMessage('EMBER BOOST!', 1.4);
  } else if (kind === 'bubble') {
    S.shieldT = 9; audio.shieldPop(); showMessage('TIDE BUBBLE UP!', 1.4);
  } else if (kind === 'kite') {
    S.kiteT = 4.2; S.boostT = Math.max(S.boostT, 1.2);
    audio.boost(); showMessage('TAILWIND KITE!', 1.4);
  } else if (kind === 'comet') {
    // Homes to the nearest rival ahead; with nobody in range it drops
    // behind as a pebble mine instead.
    let target = null, best = SEG_LEN * 70;
    for (const r of S.racers) {
      if (r.isPlayer) continue;
      const rel = r.progress - S.progress;
      if (rel > 0 && rel < best) { best = rel; target = r; }
    }
    if (target) {
      spinRacer(target);
      audio.hit();
      showMessage(`COMET HIT ${target.def.name}!`, 1.8);
      burstAtKart(target, '#ffd23f');
    } else {
      dropMine(S.progress - SEG_LEN * 1.5, S.playerX);
      showMessage('PEBBLE MINE DROPPED', 1.4);
    }
  }
}

function dropMine(z, offset) {
  S.mines.push({ z, offset, segIndex: segmentAt(S.segments, z).index, armed: 0.8 });
  if (S.mines.length > 14) S.mines.shift();
}

function spinRacer(r) {
  if (r.shieldT > 0) { r.shieldT = 0; return false; }
  r.spinT = 1.25;
  return true;
}

function burstAtKart(r, color) {
  // Screen-space burst near a rival: approximated from its relative z.
  const rel = Math.max(1, r.progress - S.progress);
  const scale = 0.84 / rel;
  const x = W / 2 + scale * (r.offset - S.playerX) * 2100 * W / 2;
  const y = H / 2 + scale * 1150 * H / 2 - 60;
  for (let i = 0; i < 22; i++) {
    S.particles.push({
      x, y, vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 260,
      size: 3 + Math.random() * 6, life: 0.7, maxLife: 0.7, color,
    });
  }
}

// --- rival AI ---------------------------------------------------------------
function updateRival(r, dt) {
  const seg = segmentAt(S.segments, r.progress + SEG_LEN * 6);
  const curveSlow = 1 - Math.min(0.20, Math.abs(seg.curve) * 0.034);
  // Gentle rubber-banding keeps the pack honest but catchable.
  const gap = r.progress - S.progress;
  const rubber = clamp(1 - gap / (SEG_LEN * 170), 0.94, 1.065);
  let target = S.maxSpeed * r.def.skill * curveSlow * rubber;
  if (r.boostT > 0) { target *= 1.38; r.boostT -= dt; }
  if (r.shieldT > 0) r.shieldT -= dt;
  if (r.spinT > 0) { r.spinT -= dt; target = S.maxSpeed * 0.12; }
  r.speed += clamp(target - r.speed, -14000 * dt, 9200 * dt);
  // Racing line: lean to the inside, keep a personal lane, dodge mines.
  let want = clamp(-seg.curve * 0.11 + r.laneBias, -0.78, 0.78);
  for (const mine of S.mines) {
    const rel = mine.z - r.progress;
    if (rel > 0 && rel < SEG_LEN * 7 && Math.abs(mine.offset - r.offset) < 0.4)
      want = clamp(mine.offset + (r.offset >= mine.offset ? 0.75 : -0.75), -0.85, 0.85);
  }
  const steerRate = 1.15 * dt;
  const before = r.offset;
  r.offset += clamp(want - r.offset, -steerRate, steerRate);
  r.steerVis = clamp((r.offset - before) / Math.max(dt, 0.001) * 0.7, -1, 1);
  r.progress += r.speed * dt;
  // Rival item play: boosts and dropped mines, never sniping the player.
  r.itemTimer -= dt;
  if (r.itemTimer <= 0 && S.screen === 'race') {
    r.itemTimer = 8 + Math.random() * 10;
    if (Math.random() < 0.55) r.boostT = 1.6;
    else if (gap > SEG_LEN * 4) dropMine(r.progress - SEG_LEN * 1.5, r.offset);
    else r.shieldT = 6;
  }
  // Mine hits.
  for (let i = S.mines.length - 1; i >= 0; i--) {
    const mine = S.mines[i];
    if (mine.armed > 0) continue;
    if (Math.abs(mine.z - r.progress) < SEG_LEN * 0.8 && Math.abs(mine.offset - r.offset) < 0.38) {
      S.mines.splice(i, 1);
      if (spinRacer(r)) { burstAtKart(r, '#ff5d5d'); }
    }
  }
  if (!r.finishTime && r.progress >= TOTAL_LAPS * TRACK_LEN)
    r.finishTime = S.raceTime;
}

// --- player -----------------------------------------------------------------
function updatePlayer(dt) {
  const seg = playerSegmentOf(S);
  const speedFrac = S.speed / S.maxSpeed;
  const steerInput = ((keys.ArrowRight || keys.KeyD) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA) ? 1 : 0)
    + (S.time < mouseSteerUntil && Math.abs(mouseSteer) > 0.22 ? mouseSteer : 0);
  const steer = clamp(steerInput, -1, 1);
  S.steerVis += (steer - S.steerVis) * Math.min(1, dt * 10);

  const wantDrift = (keys.ShiftLeft || keys.ShiftRight) && steer !== 0 && speedFrac > 0.34 && S.spinT <= 0;
  if (wantDrift && !S.drifting) { S.drifting = true; S.driftDir = Math.sign(steer); }
  if (S.drifting) {
    if (!(keys.ShiftLeft || keys.ShiftRight) || speedFrac < 0.22) {
      // Release: cash the charge in as a boost.
      if (S.driftCharge >= 0.45) {
        S.boostT = Math.max(S.boostT, S.driftCharge >= 1 ? 1.7 : 0.9);
        audio.boost();
        showMessage(S.driftCharge >= 1 ? 'SUPER DRIFT BOOST!' : 'DRIFT BOOST!', 1.3);
      }
      S.drifting = false; S.driftCharge = 0; S.driftTierAnnounced = 0;
    } else {
      S.driftCharge = Math.min(1.25, S.driftCharge + dt / 1.35);
      const tier = S.driftCharge >= 1 ? 2 : S.driftCharge >= 0.45 ? 1 : 0;
      if (tier > S.driftTierAnnounced) { S.driftTierAnnounced = tier; audio.driftTier(tier - 1); }
      if (Math.random() < 0.75) spawnParticle(
        W / 2 + (Math.random() - 0.5) * 240, H - 52, (Math.random() - 0.5) * 90, -40 - Math.random() * 70,
        7 + Math.random() * 10, 0.55, S.driftCharge >= 1 ? '#ffb703' : '#e8f6ff');
    }
  }

  const dx = dt * (S.drifting ? 2.9 : 2.15) * Math.max(0.25, speedFrac);
  S.playerX += steer * dx;
  // Centrifugal push flings you wide; the kite's grip softens it.
  const grip = S.kiteT > 0 ? 0.55 : 1;
  S.playerX -= seg.curve * speedFrac * dt * 0.46 * grip * (S.drifting ? 0.55 : 1);
  S.playerX = clamp(S.playerX, -2.6, 2.6);

  const onShortcut = seg.shortcut && S.playerX < -1.0 && S.playerX > -2.45;
  S.offroad = Math.abs(S.playerX) > 1.04 && !onShortcut;
  if (onShortcut && S.speed > S.maxSpeed * 0.5 && Math.random() < 0.4)
    spawnParticle(W / 2 + (Math.random() - 0.5) * 260, H - 46, (Math.random() - 0.5) * 120, -90,
      6 + Math.random() * 8, 0.5, '#ffd166');
  if (S.offroad && S.speed > 900 && Math.random() < 0.8)
    spawnParticle(W / 2 + (Math.random() - 0.5) * 280, H - 44, (Math.random() - 0.5) * 160, -120,
      6 + Math.random() * 9, 0.5, '#e9c46a');

  let topSpeed = S.maxSpeed;
  if (S.boostT > 0) topSpeed *= 1.42;
  if (S.kiteT > 0) topSpeed *= 1.16;
  topSpeed = Math.min(topSpeed, S.maxSpeed * 1.52);
  if (S.offroad) topSpeed = Math.min(topSpeed, S.maxSpeed * 0.38);
  if (S.spinT > 0) topSpeed = S.maxSpeed * 0.14;

  if (S.speed > topSpeed) {
    // Above the cap (boost just ended, or off in the turf): bleed speed
    // back down instead of letting acceleration stack past it.
    S.speed = Math.max(topSpeed, S.speed - (S.offroad ? OFFROAD_DECEL : 7000) * dt);
  } else if (keys.ArrowUp || keys.KeyW) {
    S.speed = Math.min(topSpeed, S.speed + ACCEL * dt * (S.boostT > 0 ? 1.5 : 1));
  } else {
    S.speed -= DECEL * dt;
  }
  if (keys.ArrowDown || keys.KeyS) S.speed -= BRAKE * dt;
  if (S.drifting) S.speed -= 900 * dt;
  S.speed = clamp(S.speed, 0, S.maxSpeed * 1.65);
  if (S.spinT > 0) { S.spinT -= dt; S.speed = Math.min(S.speed, S.maxSpeed * 0.2); }
  if (S.boostT > 0) {
    S.boostT -= dt;
    if (Math.random() < 0.9) spawnParticle(W / 2 + (Math.random() - 0.5) * 150, H - 40,
      (Math.random() - 0.5) * 60, 130, 5 + Math.random() * 7, 0.34, '#ff9f1c');
  }
  if (S.kiteT > 0) S.kiteT -= dt;
  if (S.shieldT > 0) S.shieldT -= dt;

  S.progress += S.speed * dt;
  S.position = S.progress - PLAYER_Z;
  S.racers[0].progress = S.progress;
  S.racers[0].offset = S.playerX;
  S.skyOffset += seg.curve * speedFrac * dt * 0.24;
  S.hillOffset += seg.curve * speedFrac * dt * 0.11;

  // Boost pads.
  if (seg.boostPad && Math.abs(S.playerX) < 0.55 && S.boostT < 0.55) {
    S.boostT = 0.95; audio.boost();
  }
  // Item crates.
  if (seg.itemBox !== null && seg.boxCooldown <= 0 && !S.item && S.rouletteT <= 0
      && Math.abs(S.playerX - seg.itemBox) < 0.42 && S.speed > 1200) {
    seg.boxCooldown = 9;
    S.rouletteT = 0.85;
    S.pendingItem = rollItem();
    audio.pickup();
  }
  if (S.rouletteT > 0) {
    S.rouletteT -= dt;
    if (Math.random() < 0.5) audio.rouletteTick();
    if (S.rouletteT <= 0) {
      S.item = S.pendingItem; S.pendingItem = null;
      audio.itemReady();
      showMessage(`${ITEMS[S.item].name} — ${ITEMS[S.item].hint.split(': ')[1]}`, 1.8);
    }
  }
  // Mines.
  for (let i = S.mines.length - 1; i >= 0; i--) {
    const mine = S.mines[i];
    if (mine.armed > 0) continue;
    if (Math.abs(mine.z - S.progress) < SEG_LEN * 0.8 && Math.abs(mine.offset - S.playerX) < 0.38) {
      S.mines.splice(i, 1);
      if (S.shieldT > 0) { S.shieldT = 0; audio.shieldPop(); showMessage('BUBBLE SAVED YOU!', 1.6); }
      else if (S.spinT <= 0) {
        S.spinT = 1.25; S.drifting = false; S.driftCharge = 0;
        audio.hit(); showMessage('PEBBLE MINE! SPIN OUT!', 1.8);
      }
    }
  }
  // Rival contact: bump, or punt them if you arrive boosted.
  for (const r of S.racers) {
    if (r.isPlayer || r.spinT > 0) continue;
    const rel = r.progress - S.progress;
    if (Math.abs(rel) < SEG_LEN * 1.15 && Math.abs(r.offset - S.playerX) < 0.44) {
      if (S.boostT > 0 || S.kiteT > 0) {
        if (spinRacer(r)) { audio.hit(); showMessage(`YOU PUNTED ${r.def.name}!`, 1.5); burstAtKart(r, '#ffd23f'); }
        S.speed *= 0.94;
      } else if (S.speed > r.speed) {
        S.speed = Math.max(r.speed * 0.9, S.speed * 0.82);
        S.playerX += (S.playerX >= r.offset ? 1 : -1) * 0.16;
        audio.bump();
      }
    }
  }
  // Laps and checkpoints.
  const lapNow = Math.floor(S.progress / TRACK_LEN) + 1;
  if (lapNow > S.lap && S.progress > 0) {
    const lapTime = S.raceTime - S.lapStart;
    S.lapStart = S.raceTime;
    if (S.lap >= 1 && lapTime > 5) S.bestLap = Math.min(S.bestLap, lapTime);
    S.lap = lapNow;
    S.checkpointSeen = 0;
    if (S.lap === TOTAL_LAPS) { showMessage('FINAL LAP!', 2.4); audio.lap(); }
    else if (S.lap <= TOTAL_LAPS) { showMessage(`LAP ${S.lap} — ${lapTime.toFixed(1)}s`, 2); audio.lap(); }
  }
  const frac = ((S.progress % TRACK_LEN) + TRACK_LEN) % TRACK_LEN / TRACK_LEN;
  const cp = frac > 0.67 ? 2 : frac > 0.34 ? 1 : 0;
  if (cp > S.checkpointSeen && S.progress > 0) {
    S.checkpointSeen = cp;
    showMessage(`CHECKPOINT · ${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][S.place]}`, 1.4);
  }
  if (S.progress >= TOTAL_LAPS * TRACK_LEN && S.screen === 'race') finishRace();
}

function spawnParticle(x, y, vx, vy, size, life, color) {
  S.particles.push({ x, y, vx, vy, size, life, maxLife: life, color });
  if (S.particles.length > 260) S.particles.shift();
}

function finishRace() {
  S.finishTime = S.raceTime;
  S.racers[0].finishTime = S.raceTime;
  updatePlaces();
  // Project the rivals' remaining distance so the table is complete,
  // keeping times in finishing order.
  const ordered = [...S.racers].sort((a, b) => a.place - b.place);
  let floor = 0;
  for (const r of ordered) {
    if (!r.finishTime) {
      const remaining = TOTAL_LAPS * TRACK_LEN - r.progress;
      r.finishTime = S.raceTime + remaining / Math.max(4000, r.speed || S.maxSpeed * 0.8);
    }
    r.finishTime = Math.max(r.finishTime, floor + 0.4);
    floor = r.finishTime;
  }
  S.screen = 'results';
  audio.finish(S.place === 1);
  showMessage(S.place === 1 ? 'CHAMPION OF THE COVE!' : 'RACE COMPLETE', 3);
}

// --- main loop ----------------------------------------------------------------
let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  S.time += dt;
  if (S.messageT > 0) S.messageT -= dt;
  for (const seg of S.segments) if (seg.boxCooldown > 0) seg.boxCooldown -= dt;
  for (const mine of S.mines) if (mine.armed > 0) mine.armed -= dt;
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const p = S.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
    if (p.life <= 0) S.particles.splice(i, 1);
  }

  if (S.screen === 'countdown') {
    S.countdownT -= dt;
    const n = Math.ceil(S.countdownT);
    if (n !== S.lastCount && n >= 1 && n <= 3) { S.lastCount = n; audio.countBeep(false); }
    if (S.countdownT <= 0) {
      S.screen = 'race'; S.raceTime = 0; S.lapStart = 0;
      audio.countBeep(true); showMessage('GO!', 1.1);
    }
  } else if (S.screen === 'race') {
    S.raceTime += dt;
    updatePlayer(dt);
    for (const r of S.racers) if (!r.isPlayer) updateRival(r, dt);
    updatePlaces();
  } else if (S.screen === 'results') {
    // Victory roll: everyone cruises on behind the table.
    S.speed = Math.max(2600, S.speed - 2400 * dt);
    S.progress += S.speed * dt;
    S.position = S.progress - PLAYER_Z;
    S.racers[0].progress = S.progress;
    for (const r of S.racers) if (!r.isPlayer) updateRival(r, dt);
  } else if (S.screen === 'title') {
    S.skyOffset += dt * 0.02;
  }

  audio.engine(S.speed / S.maxSpeed, S.screen === 'race' || S.screen === 'countdown');
  audio.music(dt, S.screen === 'race');

  drawWorld(ctx, S);
  if (S.screen === 'title') drawTitle(ctx, S);
  else if (S.screen === 'countdown') { drawHud(ctx, S); drawCountdown(ctx, S); }
  else if (S.screen === 'race') drawHud(ctx, S);
  else if (S.screen === 'pause') { drawHud(ctx, S); drawPause(ctx, S); }
  else if (S.screen === 'results') drawResults(ctx, S);
  requestAnimationFrame(frame);
}

resetRace(false);
S.screen = 'title';
requestAnimationFrame(frame);

// Handle for automated playtests: read state, start races, use items.
window.__kart = { state: S, startRace, useItem, segmentAt, playerSegmentOf };
