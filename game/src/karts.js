// The eight racers of Ember Cove and how a kart is drawn from behind.
// Every kart is canvas shapes: body, spoiler, wheels, driver, helmet.

export const RACERS = [
  { name: 'YOU',    body: '#12b5a5', dark: '#0a7a6e', helmet: '#ffd23f', skill: 1.0 },
  { name: 'CORAL',  body: '#ff5d5d', dark: '#c73e3e', helmet: '#ffffff', skill: 1.004 },
  { name: 'MANGO',  body: '#ff9f1c', dark: '#d97c06', helmet: '#264653', skill: 0.996 },
  { name: 'VIOLET', body: '#8b5cf6', dark: '#6d3fd4', helmet: '#ffd23f', skill: 0.988 },
  { name: 'KELP',   body: '#3fae4a', dark: '#2c7d35', helmet: '#f4f1de', skill: 0.98 },
  { name: 'PEARL',  body: '#f2e9e4', dark: '#c9b8b0', helmet: '#e63946', skill: 0.972 },
  { name: 'SLATE',  body: '#4a6fa5', dark: '#35547f', helmet: '#ffd23f', skill: 0.964 },
  { name: 'BERRY',  body: '#e6397a', dark: '#b8255c', helmet: '#a8dadc', skill: 0.956 },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Draw a kart centred at (x, y) with y on the ground, `w` pixels wide.
// opts: steer (-1..1 lean), spin (radians), boost (flames), shield, drift.
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.78;
  const steer = opts.steer || 0;
  ctx.save();
  ctx.translate(x, y);
  if (opts.spin) ctx.rotate(Math.sin(opts.spin) * 0.35);
  ctx.rotate(steer * 0.06);
  // Shadow.
  ctx.fillStyle = 'rgba(20,10,40,0.35)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const fx = side * w * 0.20, fy = -h * 0.16;
      const len = h * (0.55 + Math.random() * 0.35);
      const grad = ctx.createLinearGradient(fx, fy, fx, fy + len);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ff9f1c'); grad.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.07, fy); ctx.lineTo(fx + w * 0.07, fy); ctx.lineTo(fx, fy + len);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#191924';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.50 - w * 0.11, -h * 0.34, w * 0.22, h * 0.34, w * 0.06); ctx.fill();
    ctx.fillStyle = '#3a3a4a';
    roundRect(ctx, side * w * 0.50 - w * 0.07, -h * 0.28, w * 0.14, h * 0.22, w * 0.04); ctx.fill();
    ctx.fillStyle = '#191924';
  }
  // Body shell.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, 0);
  bodyGrad.addColorStop(0, racer.body); bodyGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -w * 0.46, -h * 0.52, w * 0.92, h * 0.42, w * 0.16); ctx.fill();
  // Side pods.
  ctx.fillStyle = racer.dark;
  roundRect(ctx, -w * 0.52, -h * 0.40, w * 0.20, h * 0.26, w * 0.07); ctx.fill();
  roundRect(ctx, w * 0.32, -h * 0.40, w * 0.20, h * 0.26, w * 0.07); ctx.fill();
  // Seat and driver torso.
  ctx.fillStyle = '#23232e';
  roundRect(ctx, -w * 0.24, -h * 0.78, w * 0.48, h * 0.42, w * 0.10); ctx.fill();
  ctx.fillStyle = racer.dark;
  roundRect(ctx, -w * 0.20, -h * 0.72, w * 0.40, h * 0.34, w * 0.12); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = racer.dark; ctx.lineWidth = w * 0.09; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.18, -h * 0.62); ctx.lineTo(-w * 0.30, -h * 0.46); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.18, -h * 0.62); ctx.lineTo(w * 0.30, -h * 0.46); ctx.stroke();
  // Helmet with stripe and visor shadow.
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(steer * w * 0.04, -h * 0.84, w * 0.165, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(steer * w * 0.04, -h * 0.84, w * 0.165, Math.PI * 1.15, Math.PI * 1.85); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-w * 0.07 + steer * w * 0.04, -h * 0.95, w * 0.06, h * 0.05, -0.6, 0, Math.PI * 2); ctx.fill();
  // Spoiler.
  ctx.fillStyle = '#23232e';
  ctx.fillRect(-w * 0.34, -h * 0.62, w * 0.07, h * 0.16);
  ctx.fillRect(w * 0.27, -h * 0.62, w * 0.07, h * 0.16);
  ctx.fillStyle = racer.body;
  roundRect(ctx, -w * 0.48, -h * 0.72, w * 0.96, h * 0.11, w * 0.04); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-w * 0.48, -h * 0.72, w * 0.96, h * 0.03);
  // Exhausts.
  ctx.fillStyle = '#55556a';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * w * 0.20, -h * 0.14, w * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#191924';
    ctx.beginPath(); ctx.arc(side * w * 0.20, -h * 0.14, w * 0.034, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#55556a';
  }
  // Number plate.
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -w * 0.13, -h * 0.40, w * 0.26, h * 0.20, w * 0.04); ctx.fill();
  ctx.fillStyle = racer.dark;
  ctx.font = `900 ${Math.max(8, w * 0.16)}px "Trebuchet MS", sans-serif`;
  if (w > 40) ctx.fillText(String(racer.number || ''), 0, -h * 0.295);
  // Tide Bubble shield.
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(120,220,255,0.9)'; ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.fillStyle = 'rgba(120,220,255,0.14)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.45, w * 0.62, h * 0.58, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 0.78, w * 0.12, h * 0.07, -0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Item catalogue: name, colour and a one-line promise shown in the HUD.
export const ITEMS = {
  ember:  { name: 'EMBER BOOST',  color: '#ff9f1c', hint: 'SPACE: burst of flame speed' },
  bubble: { name: 'TIDE BUBBLE',  color: '#4cc9f0', hint: 'SPACE: shield blocks one hit' },
  comet:  { name: 'COMET PEBBLE', color: '#e6397a', hint: 'SPACE: homes to the kart ahead' },
  kite:   { name: 'TAILWIND KITE', color: '#80ed99', hint: 'SPACE: long gentle speed + grip' },
};

export function drawItemIcon(ctx, kind, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  if (kind === 'ember') {
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(0.55, '#ff9f1c'); g.addColorStop(1, '#e63946');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.8, -s * 0.2, s * 0.55, s * 0.5, 0, s);
    ctx.bezierCurveTo(-s * 0.55, s * 0.5, -s * 0.8, -s * 0.2, 0, -s);
    ctx.fill();
  } else if (kind === 'bubble') {
    ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = s * 0.16;
    ctx.fillStyle = 'rgba(76,201,240,0.25)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-s * 0.3, -s * 0.35, s * 0.22, s * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'comet') {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = s * 0.18; ctx.lineCap = 'round';
    for (const [dx, dy] of [[-0.9, -0.5], [-1.0, 0], [-0.9, 0.5]]) {
      ctx.beginPath(); ctx.moveTo(dx * s, dy * s); ctx.lineTo(-s * 0.1, dy * s * 0.3); ctx.stroke();
    }
    ctx.fillStyle = '#e6397a';
    ctx.beginPath(); ctx.arc(s * 0.35, 0, s * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.18, s * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'kite') {
    ctx.fillStyle = '#80ed99';
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.75, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38b000';
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.moveTo(0, s); ctx.quadraticCurveTo(s * 0.4, s * 1.4, 0, s * 1.7); ctx.stroke();
  }
  ctx.restore();
}
