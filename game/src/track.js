// Sunset Cove Circuit: a hand-built loop of road segments.
// Each segment carries its curve, height, roadside scenery, and any
// item box / boost pad / shortcut sand that lives on it.

export const SEG_LEN = 200;          // world units per segment
export const ROAD_W = 2100;          // half-width of the tarmac
export const RUMBLE = 3;             // segments per rumble stripe
export const DRAW_DIST = 110;         // segments drawn ahead
export const TOTAL_LAPS = 3;

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const lastY = (segs) => (segs.length === 0 ? 0 : segs[segs.length - 1].y2);

function addSegment(segs, curve, y) {
  const n = segs.length;
  segs.push({
    index: n,
    curve,
    y1: lastY(segs),
    y2: y,
    sprites: [],
    itemBox: null,      // lateral offset of a floating item crate
    boostPad: false,    // chevron pad on the tarmac
    shortcut: false,    // golden sand you may cut across at full speed
    banner: null,       // overhead banner text ('START' | 'CHECKPOINT')
    // filled in by the projector each frame:
    p1: { x: 0, y: 0, w: 0, scale: 0 },
    p2: { x: 0, y: 0, w: 0, scale: 0 },
    clip: 0,
    fog: 0,
    looped: false,
  });
}

function addRoad(segs, enter, hold, leave, curve, dy) {
  const startY = lastY(segs);
  const endY = startY + dy * SEG_LEN * 0.32;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++)
    addSegment(segs, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++)
    addSegment(segs, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++)
    addSegment(segs, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

// Deterministic pseudo-random so every load builds the same cove.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrack() {
  const segs = [];
  // The lap, corner by corner. Curves: + bends right, - bends left.
  addRoad(segs, 25, 25, 25, 0, 0);        // start straight past the grandstand
  addRoad(segs, 30, 30, 30, 2.2, 6);      // Palm Sweep, climbing
  addRoad(segs, 25, 25, 25, -3.4, -4);    // Lighthouse Left
  addRoad(segs, 20, 20, 20, 0, 10);       // the big crest — sea view
  addRoad(segs, 35, 35, 35, 4.6, -12);    // Ember Hairpin (shortcut inside)
  addRoad(segs, 25, 25, 25, -2.0, 3);     // Umbrella esses, part one
  addRoad(segs, 25, 25, 25, 2.6, -3);     // Umbrella esses, part two
  addRoad(segs, 30, 30, 30, -4.2, 8);     // Kelp Cliff climb
  addRoad(segs, 20, 20, 20, 0, -14);      // plunge to the beach
  addRoad(segs, 30, 30, 30, 3.2, 2);      // Shell Bend
  addRoad(segs, 25, 25, 25, -1.6, 0);     // run home to the line
  // Flatten the join so the loop is seamless.
  const total = segs.length;
  const drift = lastY(segs);
  for (let i = 0; i < total; i++) {
    const f = i / total;
    segs[i].y1 -= drift * f;
    segs[i].y2 -= drift * ((i + 1) / total);
  }

  const rnd = mulberry(20261222);
  const scenery = ['palm', 'palm', 'rock', 'umbrella', 'hut', 'sign', 'pine'];
  for (let i = 0; i < total; i++) {
    const s = segs[i];
    // Roadside dressing, kept off the racing surface.
    if (i % 2 === 0 && rnd() < 0.82) {
      const side = rnd() < 0.5 ? -1 : 1;
      s.sprites.push({ type: scenery[(rnd() * scenery.length) | 0], offset: side * (1.7 + rnd() * 2.6) });
    }
    if (i % 5 === 0 && rnd() < 0.5) {
      const side = rnd() < 0.5 ? -1 : 1;
      s.sprites.push({ type: 'lamp', offset: side * 1.35 });
    }
    // Chevron boards warn of the sharp corners.
    if (Math.abs(s.curve) > 3.4 && i % 6 === 0)
      s.sprites.push({ type: s.curve > 0 ? 'chevronL' : 'chevronR', offset: (s.curve > 0 ? -1 : 1) * 1.75 });
  }
  // Landmarks.
  const at = (frac) => segs[Math.floor(total * frac) % total];
  at(0.02).sprites.push({ type: 'grandstand', offset: -3.4 });
  at(0.03).sprites.push({ type: 'grandstand', offset: 3.4 });
  at(0.24).sprites.push({ type: 'lighthouse', offset: -4.2 });
  at(0.52).sprites.push({ type: 'lighthouse', offset: 4.6 });
  at(0.78).sprites.push({ type: 'arch', offset: 0 });
  segs[0].banner = 'START';
  at(0.34).banner = 'CHECKPOINT';
  at(0.67).banner = 'CHECKPOINT';

  // Item crates in rows of three, spread around the lap.
  for (const frac of [0.10, 0.30, 0.47, 0.62, 0.83, 0.95]) {
    const base = Math.floor(total * frac);
    for (const off of [-0.55, 0, 0.55]) {
      const s = segs[(base + Math.round(off * 4) + total) % total];
      s.itemBox = off;
      s.boxCooldown = 0;
    }
  }
  // Boost pads reward the brave line through two corners.
  for (const frac of [0.155, 0.16, 0.165, 0.585, 0.59, 0.595, 0.905, 0.91])
    at(frac).boostPad = true;
  // The Ember Hairpin shortcut: golden sand on the inside (right side of a
  // right-hander is the outside, so the cut is the left apron here).
  const hairpinStart = Math.floor(total * 0.375);
  for (let i = 0; i < 26; i++) {
    const s = segs[(hairpinStart + i) % total];
    s.shortcut = true;
    if (i === 0) s.sprites.push({ type: 'shortcutSign', offset: -2.7 });
  }
  return segs;
}

export const trackLength = (segs) => segs.length * SEG_LEN;
export const segmentAt = (segs, z) =>
  segs[Math.floor(((z % trackLength(segs)) + trackLength(segs)) % trackLength(segs) / SEG_LEN) % segs.length];

// A stylised closed outline of the circuit for the minimap: one point
// per segment, shaped like the cove loop with its hairpin kink, so a
// racer's lap fraction maps straight onto the outline.
export function minimapOutline(segs) {
  const pts = [];
  for (let i = 0; i < segs.length; i++) {
    const t = (i / segs.length) * Math.PI * 2;
    const r = 0.40 + 0.10 * Math.sin(t * 3 + 0.7) + 0.05 * Math.cos(t * 5);
    pts.push({
      x: 0.5 + Math.cos(t - Math.PI / 2) * r * 1.12,
      y: 0.52 + Math.sin(t - Math.PI / 2) * r * 0.92,
    });
  }
  return pts;
}
