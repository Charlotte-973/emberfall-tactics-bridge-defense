// Emberfall Tactics — renderer: painted terrain, vector unit sprites with
// distinct silhouettes per class, range overlays that keep the board readable,
// the turn-order strip, unit cards, damage forecast and end screens.
import { COLS, MAP, OBJECTIVE, ROWS, TERRAIN } from './data.js';
import { attackTilesFrom, key, terrainAt, turnOrder } from './engine.js';

export const W = 1280;
export const H = 720;
export const TILE = 62;
export const BOARD_X = 24;
export const BOARD_Y = 88;
export const PANEL_X = 792;
export const tileCenter = (x, y) => ({ cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 });

const FONT = '"Segoe UI", system-ui, sans-serif';
const TITLE_FONT = 'Georgia, "Times New Roman", serif';

// Deterministic per-tile speckle so the grass does not swim between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,19,16,0.92)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 12);
  ctx.strokeStyle = 'rgba(242,193,78,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, weight = 600, align = 'left', font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1, offX = 0, offY = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    scale = Math.min(canvas.width / W, canvas.height / H);
    offX = (canvas.width - W * scale) / 2;
    offY = (canvas.height - H * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Screen pixels -> logical 1280x720 coordinates (for mouse input). */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - offX) / scale, y: (py - offY) / scale };
  }

  // ---------- terrain ----------
  function drawTile(x, y, time) {
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    const ch = MAP[y][x];
    const checker = (x + y) % 2 === 0;
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    if (ch === '~') { grad.addColorStop(0, '#2e6f9e'); grad.addColorStop(1, '#1d4e73'); }
    else if (ch === 'f') { grad.addColorStop(0, checker ? '#3d6b3a' : '#376334'); grad.addColorStop(1, '#2c5229'); }
    else if (ch === 'h') { grad.addColorStop(0, checker ? '#9a8a5c' : '#918253'); grad.addColorStop(1, '#77693f'); }
    else if (ch === 'r') { grad.addColorStop(0, checker ? '#8b8578' : '#7f796c'); grad.addColorStop(1, '#665f52'); }
    else if (ch === '=') { grad.addColorStop(0, '#a89a86'); grad.addColorStop(1, '#8a7c66'); }
    else { grad.addColorStop(0, checker ? '#7fa653' : '#76a04c'); grad.addColorStop(1, checker ? '#6b9046' : '#648a40'); }
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);

    // Speckle: grass tufts, pebbles, foam — texture without noise files.
    for (let i = 0; i < 7; i++) {
      const sx = px + 5 + hash(x, y, i) * (TILE - 10);
      const sy = py + 5 + hash(x, y, i + 20) * (TILE - 10);
      if (ch === '~') {
        ctx.strokeStyle = 'rgba(190,225,250,0.5)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const wob = Math.sin(time / 700 + x * 1.3 + y + i) * 2;
        ctx.arc(sx, sy + wob * 0.3, 4 + hash(x, y, i + 40) * 4, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (ch === '.' || ch === 'f') {
        ctx.strokeStyle = 'rgba(40,80,30,0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy); ctx.lineTo(sx - 2, sy - 5);
        ctx.moveTo(sx + 2, sy); ctx.lineTo(sx + 3, sy - 6);
        ctx.stroke();
        if (hash(x, y, i + 60) > 0.86 && ch === '.') {
          ctx.fillStyle = hash(x, y, i + 61) > 0.5 ? '#f2d06b' : '#e8e0f0';
          ctx.beginPath(); ctx.arc(sx + 4, sy - 3, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.beginPath(); ctx.arc(sx, sy, 1.8 + hash(x, y, i + 40) * 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (ch === 'f') drawPines(px, py, x, y);
    if (ch === 'h') drawHill(px, py);
    if (ch === 'r') drawRuins(px, py, x, y);
    if (ch === '=') drawBridge(px, py);
    if (ch === '~') { // sandy banks where water meets land
      ctx.fillStyle = 'rgba(222,200,150,0.75)';
      if (x > 0 && MAP[y][x - 1] !== '~') ctx.fillRect(px, py, 4, TILE);
      if (x < COLS - 1 && MAP[y][x + 1] !== '~') ctx.fillRect(px + TILE - 4, py, 4, TILE);
    }
    ctx.strokeStyle = 'rgba(20,26,14,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  function drawPines(px, py, x, y) {
    const spots = [[0.3, 0.62, 1], [0.68, 0.5, 0.85], [0.5, 0.8, 0.7]];
    for (const [fx, fy, s] of spots) {
      const cx = px + fx * TILE + (hash(x, y, fx * 100) - 0.5) * 6;
      const base = py + fy * TILE + 12 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(cx + 3, base + 2, 13 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(cx - 2 * s, base - 8 * s, 4 * s, 9 * s);
      for (let tier = 0; tier < 3; tier++) {
        const wTier = (17 - tier * 4.5) * s;
        const yTier = base - 8 * s - tier * 10 * s;
        const g = ctx.createLinearGradient(cx - wTier, yTier, cx + wTier, yTier);
        g.addColorStop(0, '#26512e'); g.addColorStop(0.5, '#35703d'); g.addColorStop(1, '#1e4226');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - wTier, yTier);
        ctx.lineTo(cx, yTier - 15 * s);
        ctx.lineTo(cx + wTier, yTier);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawHill(px, py) {
    ctx.fillStyle = 'rgba(255,240,200,0.20)';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 6);
    ctx.quadraticCurveTo(px + TILE / 2, py + 8, px + TILE - 4, py + TILE - 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,74,40,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 12, py + TILE - 14);
    ctx.quadraticCurveTo(px + TILE / 2, py + 20, px + TILE - 12, py + TILE - 14);
    ctx.stroke();
    // little summit flag of nobody in particular
    ctx.strokeStyle = '#5a4230'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + TILE / 2, py + 16); ctx.lineTo(px + TILE / 2, py + 30); ctx.stroke();
    ctx.fillStyle = '#c9b458';
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 16); ctx.lineTo(px + TILE / 2 + 10, py + 19.5); ctx.lineTo(px + TILE / 2, py + 23);
    ctx.closePath(); ctx.fill();
  }

  function drawRuins(px, py, x, y) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(px + 6, py + TILE - 12, TILE - 12, 6);
    const cols = [[10, 30], [26, 42], [44, 24]];
    for (const [off, hgt] of cols) {
      const h = hgt * (0.8 + hash(x, y, off) * 0.4);
      const g = ctx.createLinearGradient(px + off, py, px + off + 10, py);
      g.addColorStop(0, '#b8b0a0'); g.addColorStop(1, '#8d8574');
      ctx.fillStyle = g;
      ctx.fillRect(px + off, py + TILE - 10 - h, 10, h);
      ctx.fillStyle = '#c9c1ae';
      ctx.fillRect(px + off - 2, py + TILE - 14 - h, 14, 5);
      ctx.strokeStyle = 'rgba(70,64,52,0.6)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + off + 0.5, py + TILE - 10 - h, 9, h);
    }
    ctx.fillStyle = '#9a927f';
    ctx.save();
    ctx.translate(px + 34, py + TILE - 8);
    ctx.rotate(0.5);
    ctx.fillRect(-12, -4, 24, 8);
    ctx.restore();
  }

  function drawBridge(px, py) {
    ctx.fillStyle = '#6e5a44';
    ctx.fillRect(px, py + 4, TILE, 7);
    ctx.fillRect(px, py + TILE - 11, TILE, 7);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#9c8a6e' : '#a89478';
      ctx.fillRect(px + 2 + i * 15, py + 11, 13, TILE - 22);
      ctx.strokeStyle = 'rgba(60,48,34,0.5)';
      ctx.strokeRect(px + 2.5 + i * 15, py + 11.5, 12, TILE - 23);
    }
    ctx.fillStyle = '#54432f';
    for (const bx of [6, TILE - 10]) {
      ctx.fillRect(px + bx, py + 1, 5, 12);
      ctx.fillRect(px + bx, py + TILE - 13, 5, 12);
    }
  }

  // ---------- unit sprites ----------
  // Each class gets a silhouette you can name at thumbnail size: shield+sword,
  // bow+hood, tall hat+orb staff, white robe+cross mace, wolf on four legs,
  // horned warlord with a huge axe.
  function drawUnit(u, time) {
    const { cx, cy } = tileCenter(u.px, u.py);
    const bob = Math.sin(time / 480 + u.bob) * 1.6;
    const baseY = cy + 20;
    const dim = u.side === 'hero' && u.acted;
    ctx.save();
    if (dim) ctx.globalAlpha = 0.55;

    // team ring + soft shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(cx, baseY + 3, 19, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5a4e';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 19, 6.5, 0, 0, Math.PI * 2); ctx.stroke();

    const flash = u.flash > 0;
    const cloak = flash ? '#ffffff' : u.cloak;
    const accent = flash ? '#ffe9e9' : u.accent;
    const skin = u.side === 'hero' ? '#f2c79b' : '#c9a189';
    const topY = cy - 16 + bob;

    if (u.cls === 'wolf') {
      drawWolf(cx, baseY, bob, cloak, accent);
    } else {
      // cloak / robe body
      const g = ctx.createLinearGradient(cx - 15, topY, cx + 15, baseY);
      g.addColorStop(0, cloak); g.addColorStop(1, shade(cloak, -42));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 8, topY + 8);
      ctx.quadraticCurveTo(cx - 16, baseY - 8, cx - 14, baseY + 1);
      ctx.lineTo(cx + 14, baseY + 1);
      ctx.quadraticCurveTo(cx + 16, baseY - 8, cx + 8, topY + 8);
      ctx.quadraticCurveTo(cx, topY + 2, cx - 8, topY + 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      // belt / sash
      ctx.fillStyle = accent;
      ctx.fillRect(cx - 10, baseY - 12 + bob * 0.4, 20, 4);
      // head
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(cx, topY, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
      // eyes
      ctx.fillStyle = '#241a12';
      ctx.beginPath(); ctx.arc(cx - 3, topY + 0.5, 1.3, 0, Math.PI * 2); ctx.arc(cx + 3, topY + 0.5, 1.3, 0, Math.PI * 2); ctx.fill();
      drawClassGear(u, cx, topY, baseY, bob, cloak, accent);
    }
    ctx.restore();

    // HP bar with numbers — tactics readability first
    const bw = 40, bx = cx - bw / 2, by = cy - 34 + bob * 0.5;
    ctx.fillStyle = 'rgba(10,8,6,0.78)';
    roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 4); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? '#5ec95e' : '#f2c14e') : '#e5484d';
    if (frac > 0) { roundRect(ctx, bx, by, Math.max(5, bw * frac), 6, 3); ctx.fill(); }
    text(ctx, `${u.hp}`, cx, by - 7, 11, '#ffffff', 800, 'center');
    ctx.save();
    ctx.font = `800 11px ${FONT}`;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText(`${u.hp}`, cx, by - 7);
    ctx.restore();
    text(ctx, `${u.hp}`, cx, by - 7, 11, '#ffffff', 800, 'center');
    if (u.boss) text(ctx, '★', cx + 24, by - 6, 14, '#f2c14e', 800, 'center');
  }

  function drawWolf(cx, baseY, bob, fur, accent) {
    // Side profile, head to the left: four legs, raised hackles, ember tail.
    const y = baseY - 17 + bob * 0.6;
    ctx.lineCap = 'round';
    // far legs (darker), then near legs
    ctx.strokeStyle = shade(fur, -44); ctx.lineWidth = 4.6;
    for (const lx of [-13, 13]) {
      ctx.beginPath(); ctx.moveTo(cx + lx, y + 7); ctx.lineTo(cx + lx - 1, baseY + 1); ctx.stroke();
    }
    ctx.strokeStyle = shade(fur, -22);
    for (const lx of [-7, 18]) {
      ctx.beginPath(); ctx.moveTo(cx + lx, y + 7); ctx.lineTo(cx + lx + 1, baseY + 1); ctx.stroke();
    }
    // tail sweeping up behind, ember tip
    ctx.strokeStyle = shade(fur, -8); ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx + 19, y - 4);
    ctx.quadraticCurveTo(cx + 30, y - 12, cx + 28, y - 24); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(cx + 28, y - 25, 4, 0, Math.PI * 2); ctx.fill();
    // body
    const g = ctx.createLinearGradient(cx, y - 12, cx, y + 10);
    g.addColorStop(0, shade(fur, 30)); g.addColorStop(0.55, fur); g.addColorStop(1, shade(fur, -34));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 17, y + 6);
    ctx.quadraticCurveTo(cx - 19, y - 8, cx - 8, y - 11);
    ctx.quadraticCurveTo(cx + 8, y - 13, cx + 18, y - 7);
    ctx.quadraticCurveTo(cx + 22, y + 2, cx + 16, y + 7);
    ctx.quadraticCurveTo(cx, y + 11, cx - 17, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.3; ctx.stroke();
    // pale belly
    ctx.fillStyle = 'rgba(240,238,230,0.35)';
    ctx.beginPath(); ctx.ellipse(cx + 1, y + 6, 13, 4.4, 0, 0, Math.PI); ctx.fill();
    // ember hackle spikes along the spine
    ctx.fillStyle = accent;
    for (let i = 0; i < 5; i++) {
      const mx = cx - 12 + i * 7;
      const my = y - 11 + Math.abs(i - 2) * 1.4;
      ctx.beginPath();
      ctx.moveTo(mx, my + 2); ctx.lineTo(mx + 3.4, my - 7); ctx.lineTo(mx + 6.4, my + 2);
      ctx.closePath(); ctx.fill();
    }
    // neck + head
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx - 19, y - 9, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    // pointed ears
    ctx.fillStyle = shade(fur, -26);
    for (const [ex, tilt] of [[-26, -2], [-16, 2]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ex, y - 15);
      ctx.lineTo(cx + ex + tilt, y - 26);
      ctx.lineTo(cx + ex + 6, y - 14);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#e8a0a0';
    ctx.beginPath();
    ctx.moveTo(cx - 24.4, y - 16); ctx.lineTo(cx - 26, y - 22.6); ctx.lineTo(cx - 21.4, y - 15);
    ctx.closePath(); ctx.fill();
    // muzzle, nose, fang
    ctx.fillStyle = shade(fur, 38);
    ctx.beginPath(); ctx.ellipse(cx - 28, y - 5, 7, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1410';
    ctx.beginPath(); ctx.arc(cx - 34, y - 6.4, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 30, y - 2.4); ctx.lineTo(cx - 28.2, y + 1.6); ctx.lineTo(cx - 26.6, y - 2.4);
    ctx.closePath(); ctx.fill();
    // glowing amber eye + brow
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(cx - 21, y - 11, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1410';
    ctx.beginPath(); ctx.arc(cx - 21.6, y - 11, 1, 0, Math.PI * 2); ctx.fill();
  }

  function drawClassGear(u, cx, topY, baseY, bob, cloak, accent) {
    const handY = baseY - 16 + bob * 0.5;
    ctx.lineCap = 'round';
    switch (u.cls) {
      case 'knight': {
        // plume helmet
        ctx.fillStyle = '#c8ccd4';
        ctx.beginPath(); ctx.arc(cx, topY - 2, 9.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillRect(cx - 9.5, topY - 3, 19, 3);
        ctx.strokeStyle = '#7d838f'; ctx.lineWidth = 1.2; ctx.strokeRect(cx - 9.5, topY - 3, 19, 3);
        ctx.fillStyle = '#3f6fb5';
        ctx.beginPath(); ctx.ellipse(cx, topY - 13, 4, 6, 0.35, 0, Math.PI * 2); ctx.fill();
        // shield (left) with ember sigil
        const sg = ctx.createLinearGradient(cx - 24, handY - 14, cx - 8, handY + 14);
        sg.addColorStop(0, '#d7dbe2'); sg.addColorStop(1, '#8f96a3');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(cx - 23, handY - 13); ctx.lineTo(cx - 9, handY - 13); ctx.lineTo(cx - 9, handY + 4);
        ctx.quadraticCurveTo(cx - 16, handY + 15, cx - 23, handY + 4);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#5c626e'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#e07b2e';
        ctx.beginPath(); ctx.arc(cx - 16, handY - 3, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f2c14e';
        ctx.beginPath(); ctx.arc(cx - 16, handY - 4, 2.2, 0, Math.PI * 2); ctx.fill();
        // sword raised (right)
        ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx + 13, handY); ctx.lineTo(cx + 24, handY - 22); ctx.stroke();
        ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx + 10, handY - 4); ctx.lineTo(cx + 17, handY + 2); ctx.stroke();
        break;
      }
      case 'archer': {
        // hood
        ctx.fillStyle = shade(cloak, -16);
        ctx.beginPath(); ctx.arc(cx, topY - 1, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx - 10, topY - 2); ctx.lineTo(cx, topY - 16); ctx.lineTo(cx + 10, topY - 2); ctx.closePath(); ctx.fill();
        // bow (left), arrow nocked
        ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(cx - 17, handY - 4, 15, -Math.PI * 0.42, Math.PI * 0.42, true); ctx.stroke();
        ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
        const bowTop = { x: cx - 17 + 15 * Math.cos(-Math.PI * 0.42 + Math.PI), y: handY - 4 + 15 * Math.sin(-Math.PI * 0.42) };
        ctx.beginPath();
        ctx.moveTo(cx - 28.5, handY - 18); ctx.lineTo(cx - 28.5, handY + 10); ctx.stroke();
        ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx - 28, handY - 4); ctx.lineTo(cx - 8, handY - 4); ctx.stroke();
        ctx.fillStyle = '#e8ecf2';
        ctx.beginPath(); ctx.moveTo(cx - 8, handY - 4); ctx.lineTo(cx - 13, handY - 7); ctx.lineTo(cx - 13, handY - 1); ctx.closePath(); ctx.fill();
        // quiver
        ctx.fillStyle = '#6e4a2c';
        ctx.save(); ctx.translate(cx + 13, handY - 2); ctx.rotate(0.4); ctx.fillRect(-3, -12, 7, 20); ctx.restore();
        ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx + 16, handY - 14); ctx.lineTo(cx + 19, handY - 22); ctx.stroke();
        break;
      }
      case 'mage': {
        // tall pointed hat
        ctx.fillStyle = shade(cloak, -10);
        ctx.beginPath();
        ctx.moveTo(cx - 11, topY - 4); ctx.quadraticCurveTo(cx - 2, topY - 26, cx + 7, topY - 30);
        ctx.quadraticCurveTo(cx + 6, topY - 16, cx + 11, topY - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(cloak, -34);
        ctx.beginPath(); ctx.ellipse(cx, topY - 4, 13, 3.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillRect(cx - 8, topY - 8, 16, 3.4);
        // staff with glowing orb (right)
        ctx.strokeStyle = '#5a4230'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(cx + 16, baseY); ctx.lineTo(cx + 18, handY - 26); ctx.stroke();
        const orb = ctx.createRadialGradient(cx + 18, handY - 31, 1, cx + 18, handY - 31, 10);
        orb.addColorStop(0, '#fff3c9'); orb.addColorStop(0.45, '#ffb347'); orb.addColorStop(1, 'rgba(255,110,40,0)');
        ctx.fillStyle = orb;
        ctx.beginPath(); ctx.arc(cx + 18, handY - 31, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff8a3c';
        ctx.beginPath(); ctx.arc(cx + 18, handY - 31, 4.6, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'cleric': {
        // circlet + hair
        ctx.fillStyle = '#8a5a34';
        ctx.beginPath(); ctx.arc(cx, topY - 2, 9.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillRect(cx - 10, topY - 3, 4, 14); ctx.fillRect(cx + 6, topY - 3, 4, 14);
        ctx.strokeStyle = accent; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(cx, topY - 2, 9, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(cx, topY - 10.5, 2.6, 0, Math.PI * 2); ctx.fill();
        // cross mace raised (right), dawn glow
        const glow = ctx.createRadialGradient(cx + 19, handY - 24, 1, cx + 19, handY - 24, 13);
        glow.addColorStop(0, 'rgba(255,240,190,0.95)'); glow.addColorStop(1, 'rgba(255,210,110,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(cx + 19, handY - 24, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(cx + 13, handY + 2); ctx.lineTo(cx + 19, handY - 18); ctx.stroke();
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(cx + 16.6, handY - 30, 4.8, 14);
        ctx.fillRect(cx + 13.4, handY - 26, 11.2, 4.4);
        break;
      }
      case 'brute': {
        ctx.fillStyle = '#3a3f47';
        ctx.beginPath(); ctx.arc(cx, topY - 2, 10, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c9c9c9'; // horn stubs
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + s * 8, topY - 8); ctx.lineTo(cx + s * 15, topY - 15); ctx.lineTo(cx + s * 10, topY - 4);
          ctx.closePath(); ctx.fill();
        }
        // huge maul
        ctx.strokeStyle = '#5a4230'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx + 12, handY + 4); ctx.lineTo(cx + 22, handY - 16); ctx.stroke();
        ctx.fillStyle = '#6b7280';
        ctx.save(); ctx.translate(cx + 23, handY - 19); ctx.rotate(0.5); ctx.fillRect(-7, -8, 14, 16); ctx.restore();
        ctx.strokeStyle = '#454b54'; ctx.lineWidth = 1.4;
        ctx.save(); ctx.translate(cx + 23, handY - 19); ctx.rotate(0.5); ctx.strokeRect(-7, -8, 14, 16); ctx.restore();
        break;
      }
      case 'cultist': {
        ctx.fillStyle = shade(cloak, -14);
        ctx.beginPath(); ctx.arc(cx, topY - 1, 10.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx - 10, topY - 2); ctx.lineTo(cx + 2, topY - 19); ctx.lineTo(cx + 10, topY - 2); ctx.closePath(); ctx.fill();
        // ash wand with violet flame
        ctx.strokeStyle = '#3a2b4a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx + 13, handY + 2); ctx.lineTo(cx + 20, handY - 18); ctx.stroke();
        const flame = ctx.createRadialGradient(cx + 21, handY - 23, 1, cx + 21, handY - 23, 11);
        flame.addColorStop(0, '#f3e8ff'); flame.addColorStop(0.45, '#c084fc'); flame.addColorStop(1, 'rgba(139,92,246,0)');
        ctx.fillStyle = flame;
        ctx.beginPath(); ctx.arc(cx + 21, handY - 23, 11, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'skirmisher': {
        ctx.fillStyle = '#2e2a26';
        ctx.beginPath(); ctx.arc(cx, topY - 3, 9.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillRect(cx - 9.5, topY - 4, 19, 4); // headband
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.moveTo(cx + 9, topY - 4); ctx.lineTo(cx + 16, topY + 2); ctx.lineTo(cx + 9, topY + 1); ctx.closePath(); ctx.fill();
        // twin hooked blades
        ctx.strokeStyle = '#dfe5ee'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(cx - 12, handY); ctx.quadraticCurveTo(cx - 24, handY - 6, cx - 22, handY - 17); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 12, handY); ctx.quadraticCurveTo(cx + 24, handY - 6, cx + 22, handY - 17); ctx.stroke();
        break;
      }
      case 'warlord': {
        // horned helm + crown spikes
        ctx.fillStyle = '#2b2126';
        ctx.beginPath(); ctx.arc(cx, topY - 2, 10.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillRect(cx - 10.5, topY - 3, 21, 4);
        ctx.fillStyle = '#e8dcc8';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + s * 9, topY - 9);
          ctx.quadraticCurveTo(cx + s * 19, topY - 14, cx + s * 18, topY - 24);
          ctx.quadraticCurveTo(cx + s * 13, topY - 15, cx + s * 8, topY - 4);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#f2c14e';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(cx + i * 6 - 2.4, topY - 11); ctx.lineTo(cx + i * 6, topY - 18); ctx.lineTo(cx + i * 6 + 2.4, topY - 11);
          ctx.closePath(); ctx.fill();
        }
        // Widowmaker: big crescent axe
        ctx.strokeStyle = '#4a3423'; ctx.lineWidth = 4.4;
        ctx.beginPath(); ctx.moveTo(cx + 12, baseY); ctx.lineTo(cx + 20, handY - 24); ctx.stroke();
        ctx.fillStyle = '#c8ccd4';
        ctx.beginPath();
        ctx.moveTo(cx + 20, handY - 32);
        ctx.quadraticCurveTo(cx + 36, handY - 26, cx + 34, handY - 8);
        ctx.quadraticCurveTo(cx + 26, handY - 16, cx + 20, handY - 14);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7d838f'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#e5484d';
        ctx.beginPath(); ctx.arc(cx + 20, handY - 23, 3, 0, Math.PI * 2); ctx.fill();
        break;
      }
      default: break;
    }
  }

  function shade(hex, amt) {
    const n = Number.parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
    const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
    return `rgb(${r},${g},${b})`;
  }

  // ---------- overlays ----------
  function drawRanges(state, time) {
    const sel = state.selected;
    if (!sel || state.phase !== 'player' || sel.acted) return;
    if (!sel.moved) {
      for (const node of state.moveRange.values()) {
        if (node.x === sel.x && node.y === sel.y) continue;
        const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
        ctx.fillStyle = 'rgba(80,170,255,0.34)';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = 'rgba(150,210,255,0.85)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        text(ctx, `${node.cost}`, px + TILE - 10, py + 11, 11, 'rgba(220,240,255,0.95)', 700, 'center');
      }
    }
    // Attack / heal reach from where the unit stands now.
    const pulse = 0.30 + Math.sin(time / 260) * 0.08;
    for (const t of attackTilesFrom(sel, sel.x, sel.y)) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      const occupant = state.units.find((u) => u.alive && u.x === t.x && u.y === t.y);
      if (sel.heal) {
        if (occupant && occupant.side === 'hero' && occupant.hp < occupant.maxHp) {
          ctx.fillStyle = `rgba(90,230,140,${pulse + 0.14})`;
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
          ctx.strokeStyle = '#7dffa8'; ctx.lineWidth = 2.4;
          ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
          text(ctx, '+', px + TILE / 2, py + 13, 20, '#d8ffe2', 800, 'center');
        }
      } else if (occupant && occupant.side === 'foe') {
        ctx.fillStyle = `rgba(255,60,45,${pulse + 0.30})`;
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 3.6;
        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
        // crosshair corners
        ctx.strokeStyle = '#ffd9d4'; ctx.lineWidth = 2.4;
        const c = 9;
        for (const [cx2, cy2, sx, sy] of [[px + 4, py + 4, 1, 1], [px + TILE - 4, py + 4, -1, 1], [px + 4, py + TILE - 4, 1, -1], [px + TILE - 4, py + TILE - 4, -1, -1]]) {
          ctx.beginPath();
          ctx.moveTo(cx2 + sx * c, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + sy * c);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(255,90,70,0.13)';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
    }
    // Path preview to the hovered move tile.
    if (state.hoverPath && state.hoverPath.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.hoverPath.forEach((node, i) => {
        const { cx, cy } = tileCenter(node.x, node.y);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Selected ring
    const { cx, cy } = tileCenter(sel.px, sel.py);
    ctx.strokeStyle = '#ffd94e';
    ctx.lineWidth = 3;
    const r = 24 + Math.sin(time / 220) * 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, r, r * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    // bobbing chevron
    const chy = cy - 52 + Math.sin(time / 240) * 3;
    ctx.fillStyle = '#ffd94e';
    ctx.beginPath();
    ctx.moveTo(cx - 8, chy); ctx.lineTo(cx + 8, chy); ctx.lineTo(cx, chy + 9);
    ctx.closePath(); ctx.fill();
  }

  function drawCursor(state, time) {
    if (!state.cursor || state.phase !== 'player') return;
    const { x, y } = state.cursor;
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    ctx.strokeStyle = `rgba(255,255,255,${0.75 + Math.sin(time / 200) * 0.25})`;
    ctx.lineWidth = 2.6;
    const c = 13, inset = 3;
    for (const [cx2, cy2, sx, sy] of [[px + inset, py + inset, 1, 1], [px + TILE - inset, py + inset, -1, 1], [px + inset, py + TILE - inset, 1, -1], [px + TILE - inset, py + TILE - inset, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx2 + sx * c, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + sy * c);
      ctx.stroke();
    }
  }

  // ---------- chrome: backdrop, top bar, side panel ----------
  function drawBackdrop() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#241a12');
    g.addColorStop(0.55, '#1a130e');
    g.addColorStop(1, '#120d0a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // drifting embers
    for (let i = 0; i < 46; i++) {
      const ex = hash(i, 7, 1) * W;
      const ey = hash(i, 7, 2) * H;
      ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 7, 3) * 70)},60,${0.10 + hash(i, 7, 4) * 0.22})`;
      ctx.beginPath(); ctx.arc(ex, ey, 1 + hash(i, 7, 5) * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    // board frame
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#3a2a1c';
    roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
    ctx.fill();
    ctx.restore();
    roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
    ctx.strokeStyle = 'rgba(242,193,78,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawTopBar(state) {
    panel(ctx, 16, 12, W - 32, 62, 'rgba(26,20,15,0.95)');
    text(ctx, 'EMBERFALL', 36, 34, 25, '#f2c14e', 800, 'left', TITLE_FONT);
    text(ctx, 'T A C T I C S', 37, 58, 12, '#cbb98f', 700);
    // phase + round
    const phaseLabel = state.phase === 'player' ? 'YOUR TURN' : state.phase === 'enemy' ? 'RAIDER TURN' : state.phase === 'title' ? 'HOLD THE BRIDGE' : 'BATTLE OVER';
    const phaseColor = state.phase === 'player' ? '#7dd3fc' : state.phase === 'enemy' ? '#ff8a7a' : '#f2c14e';
    text(ctx, phaseLabel, 250, 32, 19, phaseColor, 800);
    text(ctx, `Round ${state.round}`, 250, 56, 13, '#b8a888', 600);
    // turn order strip
    text(ctx, 'TURN ORDER', 420, 24, 10.5, '#9a8a6e', 700);
    const order = turnOrder(state.units);
    order.forEach((u, i) => {
      const cx = 448 + i * 52, cy = 50;
      const isNext = state.phase === 'player' && u.side === 'hero' && !u.acted && order.find((o) => o.side === 'hero' && !o.acted) === u;
      ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.fillStyle = u.cloak; ctx.fill();
      ctx.lineWidth = isNext ? 3.4 : 2.2;
      ctx.strokeStyle = u.acted && u.side === 'hero' ? 'rgba(150,140,120,0.6)' : u.side === 'hero' ? '#57b6ff' : '#ff5a4e';
      ctx.stroke();
      const pale = u.cloak === '#e8e0cc';
      text(ctx, u.name[0], cx, cy - 3, 16, pale ? '#5a4632' : '#ffffff', 800, 'center');
      text(ctx, `${u.hp}`, cx, cy + 11, 10, pale ? '#7a6248' : 'rgba(255,255,255,0.92)', 700, 'center');
      if (u.acted && u.side === 'hero') {
        ctx.fillStyle = 'rgba(10,8,6,0.45)';
        ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3e8e5a';
        ctx.beginPath(); ctx.arc(cx + 14, cy + 14, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#dff5e2'; ctx.lineWidth = 1.4; ctx.stroke();
        text(ctx, '✓', cx + 14, cy + 15, 11, '#ffffff', 800, 'center');
      }
      if (i < order.length - 1) text(ctx, '›', cx + 26, cy, 16, '#8a7a5c', 700, 'center');
    });
    const heroesLeft = state.units.filter((u) => u.alive && u.side === 'hero').length;
    const foesLeft = state.units.filter((u) => u.alive && u.side === 'foe').length;
    text(ctx, `Heroes ${heroesLeft}/4`, W - 170, 32, 15, '#7dd3fc', 800, 'right');
    text(ctx, `Raiders ${foesLeft}/6`, W - 170, 56, 15, '#ff8a7a', 800, 'right');
    // mute button
    const mb = state.buttons.mute;
    roundRect(ctx, mb.x, mb.y, mb.w, mb.h, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
    text(ctx, state.muted ? '♪̸' : '♪', mb.x + mb.w / 2, mb.y + mb.h / 2 + 1, 19, '#e8dcc0', 700, 'center');
  }

  function statChip(x, y, label, value, color) {
    roundRect(ctx, x, y, 96, 44, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, label, x + 48, y + 13, 10, '#9a8a6e', 700, 'center');
    text(ctx, value, x + 48, y + 31, 17, color, 800, 'center');
  }

  function wrapLines(str, maxChars) {
    const words = str.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line) { lines.push(line); line = word; }
      else line = (line + ' ' + word).trim();
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawSidePanel(state) {
    const x = PANEL_X, w = W - PANEL_X - 16;
    panel(ctx, x, BOARD_Y - 8, w, ROWS * TILE + 16);
    const ix = x + 20;
    // objective
    text(ctx, '⚔ OBJECTIVE', ix, BOARD_Y + 16, 13, '#f2c14e', 800);
    wrapLines(OBJECTIVE, 44).forEach((line, i) => text(ctx, line, ix, BOARD_Y + 38 + i * 19, 15, '#efe6d2', 600));
    ctx.strokeStyle = 'rgba(242,193,78,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ix, BOARD_Y + 76); ctx.lineTo(x + w - 20, BOARD_Y + 76); ctx.stroke();

    const focus = state.hoverUnit || state.selected;
    if (focus) drawUnitCard(state, focus, ix, BOARD_Y + 92, w - 40);
    else {
      text(ctx, 'Select a hero to see their orders.', ix, BOARD_Y + 116, 15, '#cbb98f', 600);
      text(ctx, 'Blue tiles: move.  Red tiles: strike.', ix, BOARD_Y + 142, 14, '#9a8a6e', 600);
    }

    // forecast / hint box
    const fy = BOARD_Y + 302;
    roundRect(ctx, ix, fy, w - 40, 92, 10);
    ctx.fillStyle = state.forecast ? 'rgba(120,30,24,0.35)' : 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = state.forecast ? 'rgba(255,122,107,0.65)' : 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.4; ctx.stroke();
    if (state.forecast) {
      const f = state.forecast;
      text(ctx, `⚔ ${f.attacker.name} → ${f.defender.name}`, ix + 14, fy + 18, 15.5, '#ffd9d4', 800);
      text(ctx, `${f.hit}% to hit · ${f.dmg}–${f.dmg + 2} damage`, ix + 14, fy + 42, 15, '#ffffff', 700);
      const why = f.cover > 0 ? `${f.groundName} cover −${f.cover}% hit` : 'No cover — clean shot';
      const counter = f.counter ? `Counter: ${f.counterDmg} back` : 'No counterattack';
      text(ctx, `${why} · ${counter}`, ix + 14, fy + 65, 13, '#e8c9a8', 600);
      if (f.dmg >= f.defender.hp) text(ctx, '☠ LETHAL', x + w - 34, fy + 18, 14, '#ff5a4e', 800, 'right');
    } else if (state.healForecast) {
      const f = state.healForecast;
      text(ctx, `✚ ${f.attacker.name} mends ${f.defender.name}`, ix + 14, fy + 18, 15.5, '#c9f5d4', 800);
      text(ctx, `Restores ${f.amount} HP (${f.defender.hp} → ${Math.min(f.defender.maxHp, f.defender.hp + f.amount)})`, ix + 14, fy + 44, 15, '#ffffff', 700);
    } else {
      text(ctx, 'FORECAST', ix + 14, fy + 18, 12, '#9a8a6e', 800);
      const hint = state.phase === 'enemy' ? 'The raiders are moving… watch the wolves.'
        : state.selected && !state.selected.moved ? `${state.selected.name}: click a blue tile to move, a red foe to strike.`
        : state.selected ? `${state.selected.name} has moved — strike, mend, or Wait.`
        : 'Hover a raider with a hero selected to preview the trade.';
      wrapLines(hint, 46).slice(0, 3).forEach((line, i) => text(ctx, line, ix + 14, fy + 42 + i * 19, 13.5, '#cbb98f', 600));
    }

    // buttons
    drawButton(state, state.buttons.endTurn, state.phase === 'player' ? 'END TURN  (E)' : 'RAIDERS MOVING…',
      state.phase === 'player' ? '#b5452e' : '#4a423a', state.phase === 'player');
    drawButton(state, state.buttons.wait, 'WAIT  (W)', '#3c4a5a', !!(state.selected && state.phase === 'player' && !state.selected.acted));
    drawButton(state, state.buttons.restart, 'RESTART  (R)', '#3c4a5a', true);

    // battle log
    const ly = BOARD_Y + 462;
    text(ctx, 'BATTLE LOG', ix, ly, 11, '#9a8a6e', 800);
    state.log.slice(-4).forEach((line, i) => {
      text(ctx, line, ix, ly + 20 + i * 18, 12.5, i === Math.min(3, state.log.length - 1) ? '#efe6d2' : '#a89878', 600);
    });
  }

  function drawUnitCard(state, u, x, y, w) {
    // portrait medallion
    ctx.beginPath(); ctx.arc(x + 30, y + 30, 29, 0, Math.PI * 2);
    ctx.fillStyle = u.cloak; ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5a4e';
    ctx.stroke();
    text(ctx, u.name[0], x + 30, y + 24, 27, u.cloak === '#e8e0cc' ? '#5a4632' : '#ffffff', 800, 'center', TITLE_FONT);
    text(ctx, u.cls === 'wolf' ? '🐺' : u.heal ? '✚' : u.splash ? '🔥' : u.maxRange > 1 ? '🏹' : '⚔', x + 30, y + 46, 14, '#ffffff', 700, 'center');
    text(ctx, `${u.name} — ${u.title}`, x + 72, y + 16, 20, '#ffffff', 800);
    text(ctx, `${u.weapon} · ${terrainAt(u.x, u.y).name}${terrainAt(u.x, u.y).cover ? ` (cover −${terrainAt(u.x, u.y).cover}%)` : ''}`,
      x + 72, y + 40, 13, '#cbb98f', 600);
    // hp bar
    const bx = x + 72, bw = w - 72;
    roundRect(ctx, bx, y + 52, bw, 13, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = u.side === 'hero' ? '#5ec95e' : '#e5484d';
    if (frac > 0) { roundRect(ctx, bx + 1.5, y + 53.5, Math.max(8, (bw - 3) * frac), 10, 5); ctx.fill(); }
    text(ctx, `${u.hp} / ${u.maxHp} HP`, bx + bw / 2, y + 59, 11.5, '#ffffff', 800, 'center');
    // stat chips
    const cy = y + 78;
    statChip(x, cy, u.heal ? 'MEND' : 'ATTACK', u.heal ? `+${u.heal}` : `${u.atk}`, '#ffb347');
    statChip(x + 104, cy, 'ARMOUR', `${u.armor}`, '#a8c8e8');
    statChip(x + 208, cy, 'MOVE', `${u.move}`, '#7dd3fc');
    statChip(x + 312, cy, 'RANGE', u.minRange === u.maxRange ? `${u.maxRange}` : `${u.minRange}–${u.maxRange}`, '#f28bb4');
    wrapLines(u.skill, 52).slice(0, 2).forEach((line, i) =>
      text(ctx, line, x, cy + 62 + i * 18, 13, '#b8a888', 600));
    if (u.side === 'hero') {
      const status = u.acted ? '✓ Done this round' : u.moved ? 'Moved — may still act' : 'Ready';
      text(ctx, status, x + w, cy + 62, 13, u.acted ? '#8a9a7a' : '#7dd3fc', 700, 'right');
    }
  }

  function drawButton(state, btn, label, fill, enabled) {
    const hover = enabled && state.mouse.x >= btn.x && state.mouse.x <= btn.x + btn.w &&
      state.mouse.y >= btn.y && state.mouse.y <= btn.y + btn.h;
    ctx.save();
    if (!enabled) ctx.globalAlpha = 0.45;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    const g = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    g.addColorStop(0, shade(fill, hover ? 34 : 16));
    g.addColorStop(1, shade(fill, -22));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, btn.h > 44 ? 17 : 14, '#ffffff', 800, 'center');
    ctx.restore();
  }

  function drawBottomBar(state) {
    text(ctx, 'Click hero → blue moves · red strikes · Tab next · Arrows + Enter play · E end turn',
      BOARD_X, H - 26, 13.5, '#9a8a6e', 600);
    const heroes = state.units.filter((u) => u.alive && u.side === 'hero' && !u.acted).length;
    if (state.phase === 'player') {
      text(ctx, heroes ? `${heroes} hero${heroes > 1 ? 'es' : ''} still to act` : 'All heroes acted — end the turn!',
        BOARD_X + COLS * TILE, H - 26, 13.5, heroes ? '#7dd3fc' : '#ffd94e', 700, 'right');
    }
  }

  function drawFloaters(state) {
    for (const f of state.floaters) {
      const { cx, cy } = tileCenter(f.x, f.y);
      const rise = (1 - f.life) * 44;
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 2.2);
      ctx.font = `800 ${f.big ? 30 : 23}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(20,10,5,0.9)'; ctx.lineWidth = 5;
      ctx.strokeText(f.text, cx, cy - 40 - rise);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, cx, cy - 40 - rise);
      ctx.restore();
    }
  }

  function drawProjectiles(state) {
    for (const p of state.projectiles) {
      const a = tileCenter(p.fromX, p.fromY), b = tileCenter(p.toX, p.toY);
      const t = 1 - p.life;
      const x = a.cx + (b.cx - a.cx) * t;
      const y = a.cy - 18 + (b.cy - 18 - (a.cy - 18)) * t - Math.sin(t * Math.PI) * p.arc;
      if (p.kind === 'arrow') {
        const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(9, 0); ctx.stroke();
        ctx.fillStyle = '#e8ecf2';
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(6, -3.6); ctx.lineTo(6, 3.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e5484d';
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-18, -4); ctx.lineTo(-16, 0); ctx.lineTo(-18, 4); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else {
        const g = ctx.createRadialGradient(x, y, 1, x, y, 15);
        g.addColorStop(0, '#fff3c9');
        g.addColorStop(0.4, p.kind === 'ash' ? '#c084fc' : '#ffb347');
        g.addColorStop(1, 'rgba(255,110,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
        // ember trail
        for (let i = 1; i <= 4; i++) {
          const tt = Math.max(0, t - i * 0.05);
          const tx = a.cx + (b.cx - a.cx) * tt;
          const ty = a.cy - 18 + (b.cy - 18 - (a.cy - 18)) * tt - Math.sin(tt * Math.PI) * p.arc;
          ctx.fillStyle = `rgba(255,150,60,${0.35 - i * 0.07})`;
          ctx.beginPath(); ctx.arc(tx, ty, 6 - i, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const { title, sub, color } = state.banner;
    const bw = 560, bx = (W - bw) / 2, by = 300;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.banner.life * 2);
    panel(ctx, bx, by, bw, 104, 'rgba(20,14,10,0.94)');
    text(ctx, title, W / 2, by + 38, 34, color, 800, 'center', TITLE_FONT);
    text(ctx, sub, W / 2, by + 74, 16, '#e8dcc0', 600, 'center');
    ctx.restore();
  }

  function drawTitle(state, time) {
    ctx.fillStyle = 'rgba(14,10,7,0.62)';
    ctx.fillRect(0, 0, W, H);
    const bw = 720, bx = (W - bw) / 2, by = 128;
    panel(ctx, bx, by, bw, 440, 'rgba(26,19,13,0.96)');
    text(ctx, '🔥', W / 2, by + 52, 40, '#ffb347', 800, 'center');
    text(ctx, 'EMBERFALL TACTICS', W / 2, by + 108, 46, '#f2c14e', 800, 'center', TITLE_FONT);
    text(ctx, 'Four heroes. Six raiders. One stone bridge.', W / 2, by + 148, 18, '#e8dcc0', 600, 'center');
    const lines = [
      '⚔  Bram the Knight holds the bridge — Wren, Sola and Mira cover him.',
      '🏹  Click a hero: blue tiles move, red foes can be struck. Hover to preview damage.',
      '🌲  Pinewood and ruins give cover; high ground empowers Wren; the river blocks all.',
      '🐺  Ember wolves will flank for your soft targets. Vex, their warlord, hits hardest.',
      '✚  Mira mends 13 HP. Sola\'s cinderburst splashes everyone beside her target.',
    ];
    lines.forEach((line, i) => text(ctx, line, bx + 56, by + 196 + i * 32, 15.5, '#d8cbb0', 600));
    const pulse = 1 + Math.sin(time / 320) * 0.02;
    ctx.save();
    ctx.translate(W / 2, by + 392);
    ctx.scale(pulse, pulse);
    roundRect(ctx, -170, -26, 340, 52, 12);
    const g = ctx.createLinearGradient(0, -26, 0, 26);
    g.addColorStop(0, '#d95f38'); g.addColorStop(1, '#9c3a20');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '▶  TO BATTLE', 0, 1, 21, '#ffffff', 800, 'center');
    ctx.restore();
    text(ctx, 'Mouse or keyboard · Tab cycles heroes · E ends turn', W / 2, by + 472 > H - 20 ? H - 24 : by + 472, 13, '#9a8a6e', 600, 'center');
  }

  function drawEnd(state) {
    const won = state.phase === 'won';
    ctx.fillStyle = won ? 'rgba(30,24,8,0.55)' : 'rgba(20,8,8,0.62)';
    ctx.fillRect(0, 0, W, H);
    const bw = 640, bx = (W - bw) / 2, by = 138;
    panel(ctx, bx, by, bw, 432, 'rgba(26,19,13,0.97)');
    text(ctx, won ? '🏆' : '💀', W / 2, by + 54, 44, '#f2c14e', 800, 'center');
    text(ctx, won ? 'VICTORY — THE BRIDGE HOLDS' : 'DEFEAT — THE EMBERS FADE', W / 2, by + 112, 31,
      won ? '#f2c14e' : '#ff8a7a', 800, 'center', TITLE_FONT);
    text(ctx, won ? 'Vex and his raiders are routed. Emberfall sleeps safe tonight.'
      : 'The raiders cross the bridge. The valley will remember who stood here.',
      W / 2, by + 148, 15.5, '#e8dcc0', 600, 'center');
    const s = state.stats;
    const rows = [
      ['Rounds fought', `${state.round}`],
      ['Raiders defeated', `${s.kills} / 6`],
      ['Heroes standing', `${state.units.filter((u) => u.alive && u.side === 'hero').length} / 4`],
      ['Damage dealt', `${s.damageDealt}`],
      ['Damage taken', `${s.damageTaken}`],
      ['HP mended by Mira', `${s.healed}`],
    ];
    rows.forEach(([label, value], i) => {
      const ry = by + 188 + i * 27;
      text(ctx, label, bx + 150, ry, 15.5, '#cbb98f', 600);
      text(ctx, value, bx + bw - 150, ry, 16.5, '#ffffff', 800, 'right');
    });
    roundRect(ctx, W / 2 - 160, by + 360, 320, 50, 12);
    const g = ctx.createLinearGradient(0, by + 360, 0, by + 410);
    g.addColorStop(0, '#d95f38'); g.addColorStop(1, '#9c3a20');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '↻  PLAY AGAIN  (R)', W / 2, by + 386, 19, '#ffffff', 800, 'center');
  }

  function draw(state, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14100d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX + (state.shake ? (Math.random() - 0.5) * state.shake : 0) * scale,
      offY + (state.shake ? (Math.random() - 0.5) * state.shake : 0) * scale);
    drawBackdrop();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, time);
    drawRanges(state, time);
    // units back-to-front so lower rows overlap correctly
    const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
    for (const u of sorted) drawUnit(u, time);
    drawProjectiles(state);
    drawCursor(state, time);
    drawFloaters(state);
    drawTopBar(state);
    drawSidePanel(state);
    drawBottomBar(state);
    drawBanner(state);
    if (state.phase === 'title') drawTitle(state, time);
    if (state.phase === 'won' || state.phase === 'lost') drawEnd(state);
    // terrain name tooltip near cursor tile
    if (state.cursor && state.phase === 'player') {
      const t = TERRAIN[MAP[state.cursor.y][state.cursor.x]];
      const { cx, cy } = tileCenter(state.cursor.x, state.cursor.y);
      const label = t.cover ? `${t.name} · cover −${t.cover}%` : t.name;
      ctx.font = `700 12px ${FONT}`;
      const tw = ctx.measureText(label).width + 16;
      const tx = Math.min(BOARD_X + COLS * TILE - tw, Math.max(BOARD_X, cx - tw / 2));
      roundRect(ctx, tx, cy - TILE / 2 - 26, tw, 21, 6);
      ctx.fillStyle = 'rgba(16,12,9,0.88)'; ctx.fill();
      ctx.strokeStyle = 'rgba(242,193,78,0.4)'; ctx.lineWidth = 1; ctx.stroke();
      text(ctx, label, tx + tw / 2, cy - TILE / 2 - 15, 12, '#efe6d2', 700, 'center');
    }
  }

  return { draw, toLogical, resize };
}

export { key };
