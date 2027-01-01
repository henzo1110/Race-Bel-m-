import * as THREE from 'three';
import { CarBodyBlueprint } from './carBody3d';
import { CarId, VisualCustomization } from './types';

/**
 * High-resolution procedural automotive textures.
 * Flank decals are TRANSPARENT RGBA overlays aligned precisely with the
 * 3D blueprint's door/pillar anchors so real-time clearcoat paint lighting
 * wraps seamlessly across the entire car with zero seam mismatches!
 */

export interface CarTextureSet {
  decalMapLeft: THREE.CanvasTexture;
  decalMapRight: THREE.CanvasTexture;
  headlightMap: THREE.CanvasTexture;
  taillightMap: THREE.CanvasTexture;
  grilleMap: THREE.CanvasTexture;
  tireSideMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  rotorMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 8,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Draws crisp text either normally or horizontally flipped (so right-side camera reads left-to-right!). */
function drawBadgeText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  mirrorX: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  if (mirrorX) ctx.scale(-1, 1);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillText(text, 2, 2);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/**
 * Generates a TRANSPARENT RGBA overlay containing ONLY crisp painted details:
 * door shutlines, handles, fuel cap, badges, liveries, factory cladding & chrome strips.
 * Underlying 3D clearcoat bodyPaintMat handles 100% of seamless reflections & color!
 */
function createTransparentFlankDecal(
  carId: CarId,
  bp: CarBodyBlueprint,
  visual: VisualCustomization,
  mirrorText: boolean,
  maxAnisotropy = 8,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const livery = visual.livery;
  const sc = visual.stripeColor || '#111827';
  const rx = w * bp.rearDoorU;
  const fx = w * bp.frontDoorU;

  // 1. Subtle factory cladding / racing liveries
  if (carId === 'gol' && (livery === 'side' || livery === 'none')) {
    // Classic Gol GTI "saia e blusa" lower satin grey cladding + red pinstripe
    ctx.fillStyle = livery === 'side' ? sc : '#aeb7c4';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h * 0.59, w, 14);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, h * 0.594, w, 5);
    drawBadgeText(ctx, 'GTI', w * 0.57, h * 0.72, 'italic 900 32px sans-serif', '#ef4444', mirrorText);
  } else if (carId === 'opala' && livery === 'side') {
    // Classic Opala SS side band + SS 4100 badge
    ctx.fillStyle = sc;
    ctx.fillRect(w * 0.04, h * 0.42, w * 0.92, h * 0.13);
    ctx.fillRect(w * 0.04, h * 0.57, w * 0.92, 8);
    drawBadgeText(ctx, 'SS', w * 0.58, h * 0.525, 'italic 900 48px sans-serif', '#f8fafc', mirrorText);
    drawBadgeText(ctx, '4100', w * 0.47, h * 0.515, 'bold 21px sans-serif', '#fb923c', mirrorText);
  } else if (carId === 'uno' && livery === 'side') {
    ctx.fillStyle = '#2d3644';
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
    ctx.fillStyle = sc;
    ctx.fillRect(w * 0.06, h * 0.62, w * 0.88, 12);
    ctx.fillRect(w * 0.06, h * 0.66, w * 0.88, 5);
    drawBadgeText(ctx, 'Way', w * 0.29, h * 0.58, 'italic 800 32px sans-serif', '#f1f5f9', mirrorText);
  } else if (livery === 'side') {
    // Sleek street-racer diagonal side slash + rocker stripe
    ctx.fillStyle = sc;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.78);
    ctx.lineTo(w * 0.8, h * 0.34);
    ctx.lineTo(w * 0.84, h * 0.46);
    ctx.lineTo(w * 0.2, h * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(0, h * 0.8, w, h * 0.065);
  }

  // 2. Crisp factory chrome trim spears
  if (carId === 'fusca') {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, h * 0.26, w, 9);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, h * 0.278, w, 3);
  } else if (carId === 'opala') {
    ctx.fillStyle = '#e5e9f0';
    ctx.fillRect(rx, h * 0.86, fx - rx, 7);
    ctx.fillStyle = '#475569';
    ctx.fillRect(rx, h * 0.874, fx - rx, 3);
  } else if (carId === 'chrysler') {
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(0, h * 0.84, w, 10);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, h * 0.86, w, 4);
    drawBadgeText(ctx, '300', w * 0.16, h * 0.48, 'bold 28px serif', '#f8fafc', mirrorText);
  }

  // 3. Razor-sharp anime horizontal shoulder crease (crisp light top + fine ink line right on 3D ridge)
  const shY = h * (1 - bp.shoulderV);
  ctx.fillStyle = 'rgba(255,255,255,0.46)';
  ctx.fillRect(0, shY - 3.5, w, 2.5);
  ctx.fillStyle = 'rgba(10,13,22,0.82)';
  ctx.fillRect(0, shY, w, 2.2);

  // Subtle crisp anime lower-door cel shadow band hugging the rocker sill
  ctx.fillStyle = 'rgba(12, 16, 30, 0.2)';
  ctx.fillRect(0, h * 0.88, w, h * 0.12);
  ctx.fillStyle = 'rgba(10, 13, 22, 0.72)';
  ctx.fillRect(0, h * 0.875, w, 2.4);

  // 4. Crisp anime inked door panel shutlines & seams (aligned directly with 3D A/B/C pillars!)
  const drawSeam = (x: number, yTop: number, yBot: number) => {
    ctx.strokeStyle = 'rgba(9, 12, 20, 0.94)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, yBot);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 3.6, yTop);
    ctx.lineTo(x + 3.6, yBot);
    ctx.stroke();
  };

  drawSeam(rx, h * 0.015, h * 0.88);
  drawSeam(fx, h * 0.015, h * 0.88);
  if (bp.midDoorU > 0) drawSeam(w * bp.midDoorU, h * 0.015, h * 0.88);

  // Bottom door shutline with fine ink accent
  ctx.strokeStyle = 'rgba(9, 12, 20, 0.92)';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(rx, h * 0.875);
  ctx.lineTo(fx, h * 0.875);
  ctx.stroke();

  // Hood / trunk side shutlines
  drawSeam(w * 0.89, h * 0.01, h * 0.17);
  drawSeam(w * 0.09, h * 0.01, h * 0.16);

  // Upper beltline drip ink accent across flank
  ctx.strokeStyle = 'rgba(9, 12, 20, 0.88)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.016);
  ctx.lineTo(w, h * 0.016);
  ctx.stroke();

  // 5. Realistic inked door handles + keyhole dots
  const handleColor = carId === 'fusca' || carId === 'chrysler' || carId === 'opala' ? '#eef2f7' : '#161b26';
  const drawHandle = (hx: number, hy: number) => {
    ctx.fillStyle = 'rgba(9,12,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(hx - 4, hy - 3, 46, 20, 5);
    ctx.fill();
    ctx.fillStyle = handleColor;
    ctx.beginPath();
    ctx.roundRect(hx, hy, 38, 11, 3);
    ctx.fill();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillRect(hx + 4, hy + 2, 30, 3);
    ctx.fillStyle = '#0b0f18';
    ctx.beginPath();
    ctx.arc(hx + 48, hy + 6, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };
  drawHandle(w * bp.handleU, h * 0.25);
  if (bp.midDoorU > 0) drawHandle(w * (bp.rearDoorU + 0.04), h * 0.25);

  // 6. Crisp inked circular fuel filler cap (or square lid on Uno)
  const fcx = w * bp.fuelCapU;
  const fcy = h * 0.24;
  if (bp.circularFuel) {
    ctx.fillStyle = 'rgba(9,12,20,0.92)';
    ctx.beginPath();
    ctx.arc(fcx, fcy, 17.5, 0, Math.PI * 2);
    ctx.fill();
    const capGrad = ctx.createRadialGradient(fcx - 4, fcy - 4, 2, fcx, fcy, 14);
    capGrad.addColorStop(0, '#f8fafc');
    capGrad.addColorStop(0.58, '#cbd5e1');
    capGrad.addColorStop(1, '#475569');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(fcx, fcy, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Crisp fuel cap center notch
    ctx.strokeStyle = 'rgba(9,12,20,0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fcx - 7, fcy);
    ctx.lineTo(fcx + 7, fcy);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(9,12,20,0.92)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.roundRect(fcx - 16, fcy - 14, 32, 28, 3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(fcx - 13, fcy - 11, 26, 22, 2);
    ctx.stroke();
  }

  // 7. Crisp amber side marker reflector near front nose
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(w * 0.905, h * 0.56, 22, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(w * 0.908, h * 0.563, 14, 3);
  ctx.strokeStyle = '#090c14';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(w * 0.905, h * 0.56, 22, 9, 2);
  ctx.stroke();

  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** Multi-reflector glass headlight lens texture. */
export function createHeadlightTexture(round = false, maxAnisotropy = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f141e';
  ctx.fillRect(0, 0, 256, 128);

  if (round) {
    const grad = ctx.createRadialGradient(128, 64, 4, 128, 64, 60);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.42, '#ffffff');
    grad.addColorStop(0.66, '#e0f2fe');
    grad.addColorStop(0.9, '#64748b');
    grad.addColorStop(1.0, '#090c14');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else {
    const bowl = ctx.createRadialGradient(104, 64, 8, 104, 64, 96);
    bowl.addColorStop(0.0, '#ffffff');
    bowl.addColorStop(0.46, '#ffffff');
    bowl.addColorStop(0.76, '#dbeafe');
    bowl.addColorStop(1.0, '#334155');
    ctx.fillStyle = bowl;
    ctx.fillRect(8, 10, 176, 108);

    const amb = ctx.createRadialGradient(218, 64, 4, 218, 64, 46);
    amb.addColorStop(0.0, '#fef9c3');
    amb.addColorStop(0.48, '#f59e0b');
    amb.addColorStop(1.0, '#78350f');
    ctx.fillStyle = amb;
    ctx.fillRect(190, 10, 58, 108);

    // Crisp dark ink divider between main lens & corner amber signal
    ctx.fillStyle = '#090c14';
    ctx.fillRect(184, 8, 7, 112);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 2;
  for (let x = 14; x < 180; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 116);
    ctx.stroke();
  }
  ctx.strokeStyle = '#090c14';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 118);
  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** Multi-segment ruby/amber/white taillight lens texture. */
export function createTaillightTexture(carId: CarId, maxAnisotropy = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b12';
  ctx.fillRect(0, 0, 256, 128);

  if (carId === 'opala') {
    [72, 184].forEach((cx) => {
      const g = ctx.createRadialGradient(cx, 64, 4, cx, 64, 48);
      g.addColorStop(0.0, '#ff8a8a');
      g.addColorStop(0.42, '#ef4444');
      g.addColorStop(0.82, '#7f1d1d');
      g.addColorStop(1.0, '#180505');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, 64, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, 64, 49, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else {
    const redG = ctx.createLinearGradient(0, 10, 0, 118);
    redG.addColorStop(0.0, '#ff4d5a');
    redG.addColorStop(0.5, '#dc2626');
    redG.addColorStop(1.0, '#7f1d1d');
    ctx.fillStyle = redG;
    ctx.fillRect(8, 10, 152, 108);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(20, 44, 128, 36);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(166, 10, 44, 108);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(216, 10, 32, 108);
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 3;
    for (let y = 26; y < 116; y += 16) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(248, y);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#07090e';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** Detailed front radiator grille texture with slats, honeycomb & center emblem. */
export function createGrilleTexture(carId: CarId, maxAnisotropy = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, 512, 128);

  // Recessed honeycomb mesh pattern (crisp Initial D front grille look!)
  ctx.strokeStyle = '#232a3d';
  ctx.lineWidth = 2.5;
  for (let y = 10; y < 120; y += 16) {
    const offset = Math.floor(y / 16) % 2 === 0 ? 0 : 11;
    for (let x = -10 + offset; x < 520; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x + 21, y + 8);
      ctx.lineTo(x + 16, y + 16);
      ctx.lineTo(x + 6, y + 16);
      ctx.lineTo(x + 1, y + 8);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const slatColor = carId === 'chrysler' ? '#f1f5f9' : carId === 'uno' ? '#334155' : '#64748b';
  const slats = carId === 'gol' ? 4 : carId === 'uno' ? 3 : 6;
  for (let i = 0; i < slats; i++) {
    const sy = 14 + (i / Math.max(1, slats - 1)) * 96;
    ctx.fillStyle = '#05070c';
    ctx.fillRect(8, sy - 2, 496, carId === 'chrysler' ? 12 : 9);
    ctx.fillStyle = slatColor;
    ctx.fillRect(10, sy, 492, carId === 'chrysler' ? 7 : 5);
  }
  ctx.strokeStyle = carId === 'chrysler' || carId === 'opala' ? '#f1f5f9' : '#0b0f18';
  ctx.lineWidth = carId === 'chrysler' || carId === 'opala' ? 10 : 8;
  ctx.strokeRect(5, 5, 502, 118);

  const cx = 256;
  const cy = 64;
  if (carId === 'uno') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
  } else if (carId === 'gol' || carId === 'fusca') {
    ctx.fillStyle = '#141925';
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VW', cx, cy + 8);
  } else if (carId === 'opala') {
    ctx.font = 'italic 900 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090c14';
    ctx.strokeText('SS', cx, cy + 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('SS', cx, cy + 16);
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx, cy, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** Realistic radial rubber tire sidewall with optional whitewall band. */
export function createTireSidewallTexture(whitewall: boolean, maxAnisotropy = 8): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, s, s);
  const g = ctx.createRadialGradient(cx, cy, 62, cx, cy, 126);
  g.addColorStop(0.0, '#0a0c10');
  g.addColorStop(0.32, '#222734');
  g.addColorStop(0.55, '#171b24');
  g.addColorStop(0.84, '#252a38');
  g.addColorStop(1.0, '#0d1016');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 126, 0, Math.PI * 2);
  ctx.fill();

  if (whitewall) {
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 22]);
    ctx.beginPath();
    ctx.arc(cx, cy, 106, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 38, 38, 0.45)';
    [0, Math.PI].forEach((a) => {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** High-resolution cross-drilled & slotted brushed steel motorsport brake rotor! */
export function createBrakeRotorTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  ctx.fillStyle = '#0f131b';
  ctx.fillRect(0, 0, s, s);
  const discGrad = ctx.createRadialGradient(cx, cy, 36, cx, cy, 122);
  discGrad.addColorStop(0.0, '#334155');
  discGrad.addColorStop(0.32, '#1e293b');
  discGrad.addColorStop(0.36, '#94a3b8');
  discGrad.addColorStop(0.66, '#cbd5e1');
  discGrad.addColorStop(0.92, '#64748b');
  discGrad.addColorStop(1.0, '#1e293b');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 1.5;
  for (let r = 48; r < 118; r += 5) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const baseA = (i / 8) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(baseA) * 52, cy + Math.sin(baseA) * 52);
    ctx.lineTo(cx + Math.cos(baseA + 0.24) * 112, cy + Math.sin(baseA + 0.24) * 112);
    ctx.stroke();
    const holeA = baseA + Math.PI / 8;
    [62, 82, 102].forEach((hr, idx) => {
      const a = holeA + idx * 0.08;
      ctx.fillStyle = '#090c12';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * hr, cy + Math.sin(a) * hr, 3.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();
  return finalizeTex(c, 1, 1, maxAnisotropy);
}

/** Realistic radial tire tread pattern texture. */
export function createTireTreadTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#07080d';
  [36, 62, 88].forEach((y) => ctx.fillRect(0, y, 256, 7));
  ctx.strokeStyle = '#252b3b';
  ctx.lineWidth = 5;
  for (let x = -32; x < 288; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 60);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  return finalizeTex(c, 3, 1, maxAnisotropy);
}

/** Crisp twill carbon-fiber weave texture. */
export function createSharpCarbonTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#10131a';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#283042' : '#141824';
      ctx.fillRect(x, y, 6, 4);
      ctx.fillStyle = alt ? '#3a455e' : '#1c2231';
      ctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  return finalizeTex(c, 8, 8, maxAnisotropy);
}

const staticTexCache = new Map<string, THREE.CanvasTexture>();
const decalPairCache = new Map<string, { left: THREE.CanvasTexture; right: THREE.CanvasTexture }>();

function getStaticTex(key: string, build: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = staticTexCache.get(key);
  if (existing) return existing;
  const tex = build();
  staticTexCache.set(key, tex);
  return tex;
}

export function buildCarTextureSet(
  carId: CarId,
  bp: CarBodyBlueprint,
  visual: VisualCustomization,
  maxAnisotropy = 8,
): CarTextureSet {
  const isRoundHeadlight = carId === 'fusca' || carId === 'opala';
  const isWhitewall = carId === 'chrysler' && visual.wheel === 'stock';

  const decalKey = `${carId}|${visual.livery}|${visual.stripeColor || '#111827'}`;
  let decals = decalPairCache.get(decalKey);
  if (!decals) {
    decals = {
      left: createTransparentFlankDecal(carId, bp, visual, false, maxAnisotropy),
      right: createTransparentFlankDecal(carId, bp, visual, true, maxAnisotropy),
    };
    if (decalPairCache.size >= 24) {
      const oldestKey = decalPairCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = decalPairCache.get(oldestKey);
        oldest?.left.dispose();
        oldest?.right.dispose();
        decalPairCache.delete(oldestKey);
      }
    }
    decalPairCache.set(decalKey, decals);
  }

  const headlightMap = getStaticTex(`headlight_${isRoundHeadlight ? 'round' : 'rect'}`, () =>
    createHeadlightTexture(isRoundHeadlight, maxAnisotropy),
  );
  const taillightMap = getStaticTex(`taillight_${carId}`, () =>
    createTaillightTexture(carId, maxAnisotropy),
  );
  const grilleMap = getStaticTex(`grille_${carId}`, () =>
    createGrilleTexture(carId, maxAnisotropy),
  );
  const tireSideMap = getStaticTex(`tireSide_${isWhitewall ? 'ww' : 'std'}`, () =>
    createTireSidewallTexture(isWhitewall, maxAnisotropy),
  );
  const tireTreadMap = getStaticTex('tireTread', () => createTireTreadTexture(maxAnisotropy));
  const rotorMap = getStaticTex('rotor', () => createBrakeRotorTexture(maxAnisotropy));
  const carbonMap = getStaticTex('carbon', () => createSharpCarbonTexture(maxAnisotropy));

  return {
    decalMapLeft: decals.left,
    decalMapRight: decals.right,
    headlightMap,
    taillightMap,
    grilleMap,
    tireSideMap,
    tireTreadMap,
    rotorMap,
    carbonMap,
    // Cached textures remain alive across car switches & rebuilds for instant zero-lag swaps.
    dispose: () => {},
  };
}
