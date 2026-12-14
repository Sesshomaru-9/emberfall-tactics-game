// Canvas painting for Emberfall Tactics: terrain tiles, chibi unit
// sprites drawn from shapes (no image assets), and UI helpers.
import { TILE, BOARD_X, BOARD_Y } from './config.js';
import { hash2, clamp } from './random.js';

export const tileCX = (x) => BOARD_X + x * TILE + TILE / 2;
export const tileCY = (y) => BOARD_Y + y * TILE + TILE / 2;

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = 'rgba(24,20,38,0.92)', stroke = 'rgba(242,182,79,0.55)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 14);
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
}

export function wrapText(ctx, text, x, y, maxW, lineH, align = 'left') {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  ctx.textAlign = align;
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length;
}

function pine(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(cx - 2.5 * s, cy + 8 * s, 5 * s, 9 * s);
  const greens = ['#1e5c3a', '#27754a', '#2f8a57'];
  for (let i = 0; i < 3; i++) {
    const wdt = (26 - i * 6) * s;
    const top = cy - (26 - i * 11) * s;
    ctx.fillStyle = greens[(i + tone) % 3];
    ctx.beginPath();
    ctx.moveTo(cx - wdt / 2, top + 18 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + wdt / 2, top + 18 * s);
    ctx.closePath(); ctx.fill();
  }
}

export function drawTile(ctx, code, gx, gy, time, mapSeed) {
  const x = BOARD_X + gx * TILE;
  const y = BOARD_Y + gy * TILE;
  const h = hash2(gx, gy, mapSeed);
  const checker = (gx + gy) % 2 === 0;
  // Base meadow with hand-painted variation.
  const base = code === 'w' || code === 'b'
    ? (checker ? '#2e6ea8' : '#2a649c')
    : (checker ? '#5d9c4e' : '#549246');
  ctx.fillStyle = base;
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = `rgba(255,255,220,${0.03 + h * 0.05})`;
  ctx.fillRect(x, y, TILE, TILE / 2);
  // Grass speckles / dirt flecks, deterministic per tile.
  for (let i = 0; i < 7; i++) {
    const sx = x + 6 + hash2(gx * 7 + i, gy, mapSeed) * (TILE - 12);
    const sy = y + 6 + hash2(gx, gy * 7 + i, mapSeed + 3) * (TILE - 12);
    if (code === 'w' || code === 'b') {
      ctx.strokeStyle = 'rgba(200,235,255,0.5)';
      ctx.lineWidth = 1.6;
      const off = Math.sin(time / 700 + sx * 0.05 + sy * 0.03) * 3;
      ctx.beginPath();
      ctx.moveTo(sx - 6 + off, sy);
      ctx.quadraticCurveTo(sx + off, sy - 3, sx + 6 + off, sy);
      ctx.stroke();
    } else {
      ctx.strokeStyle = i % 3 ? 'rgba(30,80,30,0.55)' : 'rgba(190,220,120,0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx - 2, sy - 5);
      ctx.moveTo(sx + 3, sy); ctx.lineTo(sx + 4, sy - 6);
      ctx.stroke();
    }
  }
  const cx = x + TILE / 2, cy = y + TILE / 2;
  if (code === 'f') {
    ctx.fillStyle = 'rgba(20,60,35,0.35)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
    pine(ctx, cx - 17, cy + 6, 0.95, 0);
    pine(ctx, cx + 16, cy + 10, 1.1, 1);
    pine(ctx, cx + 1, cy - 4, 1.25, 2);
  } else if (code === 'h') {
    ctx.fillStyle = '#8a7a4a';
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, 31, 17, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#a8925a';
    ctx.beginPath(); ctx.ellipse(cx, cy + 12, 24, 14, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c9b678';
    ctx.beginPath(); ctx.ellipse(cx - 4, cy + 6, 14, 8, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,35,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 20, cy + 14); ctx.lineTo(cx - 8, cy + 4); ctx.lineTo(cx + 2, cy + 12); ctx.stroke();
    // little summit flag
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 2); ctx.lineTo(cx + 12, cy - 16); ctx.stroke();
    ctx.fillStyle = '#f2b64f';
    ctx.beginPath(); ctx.moveTo(cx + 12, cy - 16); ctx.lineTo(cx + 24, cy - 12); ctx.lineTo(cx + 12, cy - 8); ctx.closePath(); ctx.fill();
  } else if (code === 'r') {
    ctx.fillStyle = 'rgba(60,55,70,0.35)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 31, 8, 0, 0, Math.PI * 2); ctx.fill();
    const stones = [[-20, 8, 20, 26], [2, -2, 22, 36], [18, 12, 16, 20], [-6, 16, 26, 14]];
    for (const [dx, dy, wdt, hgt] of stones) {
      ctx.fillStyle = '#7d8494';
      rr(ctx, cx + dx - wdt / 2, cy + dy - hgt / 2, wdt, hgt, 3); ctx.fill();
      ctx.fillStyle = '#9aa2b1';
      rr(ctx, cx + dx - wdt / 2, cy + dy - hgt / 2, wdt, 6, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(40,44,56,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + dx - wdt / 4, cy + dy - hgt / 2 + 4);
      ctx.lineTo(cx + dx + 2, cy + dy);
      ctx.lineTo(cx + dx - 3, cy + dy + hgt / 2 - 3);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,160,80,0.8)';
    ctx.beginPath(); ctx.ellipse(cx - 14, cy - 8, 9, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (code === '+') {
    ctx.fillStyle = '#b8a888';
    rr(ctx, x + 7, y + 7, TILE - 14, TILE - 14, 8); ctx.fill();
    ctx.fillStyle = '#cbbd9c';
    rr(ctx, x + 12, y + 12, TILE - 24, TILE - 24, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,60,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 12, cy); ctx.lineTo(x + TILE - 12, cy);
    ctx.moveTo(cx, y + 12); ctx.lineTo(cx, y + TILE - 12);
    ctx.stroke();
    // glowing lantern post
    const glow = 0.55 + Math.sin(time / 420 + gx) * 0.18;
    const grad = ctx.createRadialGradient(cx, cy - 12, 2, cx, cy - 12, 30);
    grad.addColorStop(0, `rgba(255,205,90,${glow})`);
    grad.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy - 12, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 18, cy + 20); ctx.lineTo(cx + 18, cy - 20); ctx.stroke();
    ctx.fillStyle = '#ffcf5a';
    rr(ctx, cx + 12, cy - 28, 12, 15, 3); ctx.fill();
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 1.6;
    rr(ctx, cx + 12, cy - 28, 12, 15, 3); ctx.stroke();
  } else if (code === 'b') {
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(x, cy - 17, TILE, 34);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#966c3e' : '#7d5830';
      ctx.fillRect(x + i * 12 + 1, cy - 16, 10, 32);
    }
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, cy - 17); ctx.lineTo(x + TILE, cy - 17);
    ctx.moveTo(x, cy + 17); ctx.lineTo(x + TILE, cy + 17);
    ctx.stroke();
    ctx.fillStyle = '#4a2f16';
    for (const px of [x + 6, x + TILE - 6]) {
      ctx.beginPath(); ctx.arc(px, cy - 20, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px, cy + 20, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Grid line, soft.
  ctx.strokeStyle = 'rgba(18,30,20,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

function drawWeapon(ctx, icon, color, dark) {
  ctx.save();
  ctx.translate(17, 2);
  ctx.lineCap = 'round';
  if (icon === 'sword' || icon === 'blade') {
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(11, -17); ctx.stroke();
    ctx.strokeStyle = '#f2b64f'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(5, 8); ctx.stroke();
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(-4, 12); ctx.stroke();
  } else if (icon === 'bow' || icon === 'dart') {
    ctx.strokeStyle = '#7d4f24'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(2, -4, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2 + 15 * Math.cos(-1.25), -4 + 15 * Math.sin(-1.25));
    ctx.lineTo(2 + 15 * Math.cos(1.25), -4 + 15 * Math.sin(1.25));
    ctx.stroke();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(14, -4); ctx.stroke();
  } else if (icon === 'staff' || icon === 'hex') {
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-2, 14); ctx.lineTo(6, -18); ctx.stroke();
    const grad = ctx.createRadialGradient(7, -21, 1, 7, -21, 10);
    grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.45, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(7, -21, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(7, -21, 4.6, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'mace' || icon === 'hammer') {
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(-2, 12); ctx.lineTo(7, -10); ctx.stroke();
    ctx.fillStyle = '#c9d2de';
    rr(ctx, 0, -20, 15, 12, 3); ctx.fill();
    ctx.fillStyle = '#f2b64f';
    ctx.beginPath(); ctx.arc(7, -14, 3.2, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'axe') {
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(-3, 13); ctx.lineTo(6, -14); ctx.stroke();
    ctx.fillStyle = '#c9d2de';
    ctx.beginPath();
    ctx.moveTo(6, -17); ctx.quadraticCurveTo(20, -12, 17, 1);
    ctx.quadraticCurveTo(10, -3, 5, -5); ctx.closePath(); ctx.fill();
  } else if (icon === 'dagger' || icon === 'claw') {
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(10, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, 9); ctx.lineTo(14, -3); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-3, 9); ctx.lineTo(3, 4); ctx.stroke();
  }
  ctx.restore();
}

// One chibi unit. opts: {team, acted, selected, bob, flash, scale, alpha}
export function drawUnit(ctx, u, cx, cy, time, opts = {}) {
  const s = opts.scale || 1;
  const bob = opts.bob ? Math.sin(time / 340 + u.seed * 6) * 2.2 : 0;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  // shadow + team ring
  ctx.fillStyle = 'rgba(10,20,12,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 27 - bob, 21, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.team === 'hero' ? 'rgba(255,205,90,0.95)' : 'rgba(255,90,110,0.95)';
  ctx.lineWidth = opts.selected ? 3.6 : 2.4;
  ctx.beginPath(); ctx.ellipse(0, 27 - bob, 22, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
  if (opts.acted) ctx.globalAlpha *= 0.55;
  // cloak / body
  const bodyGrad = ctx.createLinearGradient(0, -8, 0, 28);
  bodyGrad.addColorStop(0, u.color);
  bodyGrad.addColorStop(1, u.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-15, 26);
  ctx.quadraticCurveTo(-17, 2, -10, -8);
  ctx.lineTo(10, -8);
  ctx.quadraticCurveTo(17, 2, 15, 26);
  ctx.quadraticCurveTo(0, 30, -15, 26);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  // chest emblem + belt
  ctx.fillStyle = 'rgba(255,246,220,0.92)';
  ctx.beginPath(); ctx.arc(0, 3, 5.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = u.dark;
  ctx.beginPath(); ctx.arc(0, 3, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(40,26,12,0.85)';
  ctx.fillRect(-13, 15, 26, 4.4);
  ctx.fillStyle = '#f2b64f';
  ctx.fillRect(-3, 15.4, 6, 3.6);
  // shield for knight / warden on the left arm
  if (u.icon === 'sword' || u.icon === 'hammer') {
    ctx.fillStyle = u.dark;
    ctx.beginPath();
    ctx.moveTo(-24, -4); ctx.lineTo(-11, -7); ctx.lineTo(-11, 8);
    ctx.quadraticCurveTo(-17, 17, -24, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2b64f'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#f2b64f';
    ctx.beginPath(); ctx.arc(-17.5, 2, 3, 0, Math.PI * 2); ctx.fill();
  }
  drawWeapon(ctx, u.icon, u.color, u.dark);
  // head
  ctx.fillStyle = u.skin;
  ctx.beginPath(); ctx.arc(0, -19, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,35,15,0.4)'; ctx.lineWidth = 1.3; ctx.stroke();
  // hair / hood / horns by team and class
  ctx.fillStyle = u.hair;
  if (u.team === 'foe' && (u.icon === 'claw' || u.icon === 'blade')) {
    ctx.beginPath();
    ctx.moveTo(-11, -24); ctx.quadraticCurveTo(-19, -36, -13, -38);
    ctx.quadraticCurveTo(-8, -31, -5, -27); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(11, -24); ctx.quadraticCurveTo(19, -36, 13, -38);
    ctx.quadraticCurveTo(8, -31, 5, -27); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -24, 12, Math.PI, 0); ctx.fill();
  } else if (u.icon === 'staff' || u.icon === 'hex' || u.icon === 'dagger') {
    ctx.fillStyle = u.dark;
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.quadraticCurveTo(-15, -34, 0, -37);
    ctx.quadraticCurveTo(15, -34, 14, -12);
    ctx.quadraticCurveTo(7, -20, 0, -20);
    ctx.quadraticCurveTo(-7, -20, -14, -12);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, -22, 12.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(6, -27, 0, -25);
    ctx.quadraticCurveTo(-7, -27, -12.5, -22);
    ctx.closePath(); ctx.fill();
    if (u.icon === 'bow') { // ponytail
      ctx.beginPath(); ctx.ellipse(-13, -14, 4.5, 10, 0.35, 0, Math.PI * 2); ctx.fill();
    }
  }
  // face
  const blink = (time / 2600 + u.seed) % 1 > 0.965;
  ctx.fillStyle = '#241a12';
  if (blink) {
    ctx.fillRect(-7, -19, 4.4, 1.6); ctx.fillRect(3, -19, 4.4, 1.6);
  } else {
    ctx.beginPath(); ctx.arc(-4.6, -18.5, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(4.6, -18.5, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-4, -19.2, 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5.2, -19.2, 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,45,25,0.85)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (u.team === 'foe') { ctx.moveTo(-3, -11.5); ctx.lineTo(3, -13); }
  else ctx.arc(0, -13.5, 3.4, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,130,130,0.4)';
  ctx.beginPath(); ctx.ellipse(-8.5, -14, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8.5, -14, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  if (opts.flash > 0) {
    ctx.globalAlpha = clamp(opts.flash, 0, 0.85);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, -4, 30, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawHpBar(ctx, u, cx, cy, wdt = 52) {
  const pct = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(12,10,18,0.78)';
  rr(ctx, cx - wdt / 2 - 1.5, cy - 1.5, wdt + 3, 9, 4); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#6fe07a' : pct > 0.25 ? '#f2c14f' : '#f2604f';
  if (pct > 0) { rr(ctx, cx - wdt / 2, cy, Math.max(5, wdt * pct), 6, 3); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.hp + '/' + u.maxHp, cx, cy + 3.4);
}
