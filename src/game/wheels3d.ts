import * as THREE from 'three';
import { CarId, WheelStyle } from './types';

export interface WheelBuildParams {
  carId: CarId;
  radius: number;
  width: number;
  style: WheelStyle;
  wheelColor: string;
  tireTreadMap: THREE.CanvasTexture;
  tireSideMap: THREE.CanvasTexture;
  rotorMap: THREE.CanvasTexture;
  isLeftSide: boolean;
  track: <T extends { dispose: () => void }>(item: T) => T;
}

const _polar = (r: number, a: number): THREE.Vector2 =>
  new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);

/** Ensures a 2D polygon winds clockwise (required for THREE.Shape cutout holes). */
function ensureClockwise(pts: THREE.Vector2[]): THREE.Vector2[] {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area > 0 ? [...pts].reverse() : pts;
}

/** Converts a closed polygon into a smooth rounded-corner THREE.Path (cast/CNC alloy fillet radii). */
function makeRoundedHole(rawPts: THREE.Vector2[], fillet = 0.22): THREE.Path {
  const pts = ensureClockwise(rawPts);
  const path = new THREE.Path();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1 = new THREE.Vector2().subVectors(prev, curr);
    const v2 = new THREE.Vector2().subVectors(next, curr);
    const d1 = Math.min(v1.length() * 0.42, v1.length() * fillet);
    const d2 = Math.min(v2.length() * 0.42, v2.length() * fillet);
    const pStart = curr.clone().addScaledVector(v1.normalize(), d1);
    const pEnd = curr.clone().addScaledVector(v2.normalize(), d2);
    if (i === 0) path.moveTo(pStart.x, pStart.y);
    else path.lineTo(pStart.x, pStart.y);
    path.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
  }
  path.closePath();
  return path;
}

/** Builds a circular hole path for lug bolt bores (guaranteed CW winding). */
function makeCircleHole(cx: number, cy: number, r: number, segs = 16): THREE.Path {
  const p = new THREE.Path();
  for (let i = 0; i < segs; i++) {
    const a = -(i / segs) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

/** Builds a seamless rounded-shoulder radial tire profile via LatheGeometry. */
function createRadialTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.485;
  const beadR = radius * 0.725;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(beadR, -hw * 0.88),
    new THREE.Vector2(radius * 0.78, -hw * 0.96),
    new THREE.Vector2(radius * 0.88, -hw * 0.98),
    new THREE.Vector2(radius * 0.955, -hw * 0.975),
    new THREE.Vector2(radius * 0.992, -hw * 0.86),
    new THREE.Vector2(radius, -hw * 0.74),
    new THREE.Vector2(radius, hw * 0.74),
    new THREE.Vector2(radius * 0.992, hw * 0.86),
    new THREE.Vector2(radius * 0.955, hw * 0.975),
    new THREE.Vector2(radius * 0.88, hw * 0.98),
    new THREE.Vector2(radius * 0.78, hw * 0.96),
    new THREE.Vector2(beadR, hw * 0.88),
    new THREE.Vector2(beadR, -hw * 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a seamless stepped deep-dish wheel barrel via LatheGeometry.
 * Local +Y maps to outward axial direction (+X for left side, -X for right side).
 */
function createSteppedBarrelGeometry(
  rimR: number,
  width: number,
  dishDepth: number,
  sideSign: number,
): THREE.LatheGeometry {
  const hw = width * 0.47;
  const innerLipY = hw - dishDepth;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.86, -hw),
    new THREE.Vector2(rimR * 0.96, -hw),
    new THREE.Vector2(rimR * 0.96, -hw + 0.022),
    new THREE.Vector2(rimR * 0.89, -hw + 0.028),
    new THREE.Vector2(rimR * 0.89, innerLipY),
    new THREE.Vector2(rimR * 0.935, innerLipY + 0.01),
    new THREE.Vector2(rimR * 0.935, innerLipY + dishDepth * 0.44),
    new THREE.Vector2(rimR * 0.975, innerLipY + dishDepth * 0.52),
    new THREE.Vector2(rimR * 0.975, hw - 0.018),
    new THREE.Vector2(rimR * 1.022, hw - 0.006),
    new THREE.Vector2(rimR * 1.022, hw + 0.012),
    new THREE.Vector2(rimR * 0.965, hw + 0.015),
    new THREE.Vector2(rimR * 0.92, hw - 0.004),
    new THREE.Vector2(rimR * 0.855, innerLipY),
    new THREE.Vector2(rimR * 0.855, -hw),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(-sideSign * (Math.PI / 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extrudes a seamless single-piece wheel casting (outer disc minus curved holes),
 * rotates it onto the wheel YZ plane facing outward (`sideSign`), applies smooth
 * forged-alloy radial concave bend, and assigns planar radial UVs so CNC brushed
 * metal, AO, and crisp decal artwork wrap accurately with zero seams!
 */
function buildConcaveRimFaceGeometry(opts: {
  shape: THREE.Shape;
  depth: number;
  bevelThickness: number;
  bevelSize: number;
  rimR: number;
  hubR: number;
  dishDepth: number;
  sideSign: number;
  curveSegments?: number;
  bevelSegments?: number;
  axialOffset?: number;
}): THREE.ExtrudeGeometry {
  const {
    shape,
    depth,
    bevelThickness,
    bevelSize,
    rimR,
    hubR,
    dishDepth,
    sideSign,
    curveSegments = 16,
    bevelSegments = 3,
    axialOffset = 0,
  } = opts;

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });

  // Center thickness around Z = 0, then rotate so local +Z faces outward along sideSign * X
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(sideSign * (Math.PI / 2));

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const span = Math.max(0.01, rimR - hubR);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(y, z);
    const t = Math.max(0, Math.min(1, (r - hubR) / span));
    // Authentic smooth concave sweep (recessed hub flaring gracefully out to rim lip!)
    const concave = dishDepth * Math.pow(t, 1.38);
    pos.setX(i, x + sideSign * (concave + axialOffset));

    // Planar radial UV mapping matched to outward face view (reads L->R on both sides!)
    const u = ((sideSign > 0 ? -z : z) / rimR) * 0.5 + 0.5;
    const v = (y / rimR) * 0.5 + 0.5;
    uv.setXY(i, u, v);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Creates a seamless scalloped 16-tooth motorsport center-lock nut shape (Photo 3). */
function createScallopedCenterLockShape(outerR: number, teeth = 16): THREE.Shape {
  const s = new THREE.Shape();
  const steps = teeth * 4;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wave = Math.cos(a * teeth);
    const r = outerR * (0.9 + 0.1 * Math.max(-1, Math.min(1, wave * 1.45)));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Generates subtle 512x512 radial CNC lathe brushed metallic texture (bump + specular sheen!). */
function createRadialBrushedTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;
  ctx.fillStyle = '#d4d8df';
  ctx.fillRect(0, 0, s, s);

  // Fine concentric CNC lathe grooves
  for (let r = 8; r < 256; r += 2) {
    const v = 195 + Math.floor(Math.sin(r * 1.7) * 20 + Math.cos(r * 0.43) * 14);
    ctx.strokeStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle anisotropic star sheen catching light across spokes
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const gx = Math.cos(a) * 240;
    const gy = Math.sin(a) * 240;
    const g = ctx.createLinearGradient(cx - gx, cy - gy, cx + gx, cy + gy);
    g.addColorStop(0.0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(20,25,35,0.1)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const wheelTexCache = new Map<string, THREE.CanvasTexture>();
const rsDiamondMapCache = new Map<string, { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }>();
const wheelMatCache = new Map<string, THREE.Material>();
const wheelGeoCache = new Map<string, THREE.BufferGeometry>();

function getCachedWheelTex(key: string, build: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = wheelTexCache.get(key);
  if (existing) return existing;
  const tex = build();
  wheelTexCache.set(key, tex);
  return tex;
}

function getCachedWheelGeo<T extends THREE.BufferGeometry>(key: string, build: () => T): T {
  const existing = wheelGeoCache.get(key);
  if (existing) return existing as T;
  const geo = build();
  wheelGeoCache.set(key, geo);
  return geo;
}

function getCachedWheelMat<T extends THREE.Material>(key: string, build: () => T): T {
  const existing = wheelMatCache.get(key);
  if (existing) return existing as T;
  const mat = build();
  wheelMatCache.set(key, mat);
  return mat;
}

function getCachedRsDiamondMaps(baseBlackHex: string) {
  const key = baseBlackHex.toLowerCase();
  const existing = rsDiamondMapCache.get(key);
  if (existing) return existing;
  const built = createRsDiamondMaps(baseBlackHex);
  if (rsDiamondMapCache.size >= 12) {
    const firstKey = rsDiamondMapCache.keys().next().value;
    if (firstKey !== undefined) {
      const old = rsDiamondMapCache.get(firstKey);
      old?.map.dispose();
      old?.roughnessMap.dispose();
      rsDiamondMapCache.delete(firstKey);
    }
  }
  rsDiamondMapCache.set(key, built);
  return built;
}

/** Generates high-resolution planar face map for GT-7 Sports (gunmetal + CNC sheen + spoke logo!). */
function createGt7FaceTexture(baseHex: string): THREE.CanvasTexture {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  // Satin metallic graphite radial gradient
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
  bg.addColorStop(0.0, '#2a2e36');
  bg.addColorStop(0.28, baseHex);
  bg.addColorStop(0.84, baseHex);
  bg.addColorStop(0.95, '#7a818c');
  bg.addColorStop(1.0, '#3e434d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Fine concentric CNC lathe shimmer
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let r = 60; r < 510; r += 5) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle dark spoke AO rings around the 4-lug hub dish
  const hubAO = ctx.createRadialGradient(cx, cy, 80, cx, cy, 175);
  hubAO.addColorStop(0.0, 'rgba(0,0,0,0.45)');
  hubAO.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = hubAO;
  ctx.fillRect(0, 0, s, s);

  // Crisp "GT-7 Sports" branding right along spoke #0 (horizontal right spoke at angle 0!)
  ctx.save();
  ctx.translate(cx + 312, cy);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 44px sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#181b21';
  ctx.strokeText('GT-7', -38, 0);
  ctx.fillStyle = '#aeb6c2';
  ctx.fillText('GT-7', -38, 0);

  ctx.font = 'italic 900 32px sans-serif';
  ctx.strokeText('Sports', 66, 3);
  ctx.fillStyle = '#ef4444';
  ctx.fillText('Sports', 66, 3);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates ultra-crisp 1024x1024 diamond-cut CNC map + roughness map for R.S. Diamond (Photo 2)!
 * Paints the exact sleek piano-black + razor-sharp machined silver chamfer accents directly
 * aligned onto our 15-cutout seamless sculpted 3D alloy casting!
 */
function createRsDiamondMaps(baseBlackHex: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = s;
  rc.height = s;
  const rctx = rc.getContext('2d')!;

  const cx = s * 0.5;
  const cy = s * 0.5;

  // Gloss piano black wheel base
  ctx.fillStyle = baseBlackHex;
  ctx.fillRect(0, 0, s, s);
  rctx.fillStyle = '#2e2e2e';
  rctx.fillRect(0, 0, s, s);

  // Subtle concentric machined highlight accents around perimeter & Y-ribs
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);

    rctx.save();
    rctx.translate(cx, cy);
    rctx.rotate(a);

    // Sculpted diamond-cut silver edge chevron along outer rim corner (signature Photo 2 flash!)
    const drawRibbon = (targetCtx: CanvasRenderingContext2D, color: string, width: number) => {
      targetCtx.strokeStyle = color;
      targetCtx.lineWidth = width;
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      [-1, 1].forEach((sgn) => {
        targetCtx.beginPath();
        targetCtx.moveTo(148, sgn * 32);
        targetCtx.lineTo(285, sgn * 72);
        targetCtx.lineTo(445, sgn * 165);
        targetCtx.stroke();

        // Outer angular fork highlight connecting diagonally
        targetCtx.beginPath();
        targetCtx.moveTo(285, sgn * 72);
        targetCtx.lineTo(395, sgn * 24);
        targetCtx.lineTo(476, sgn * 96);
        targetCtx.stroke();
      });

      // Outer perimeter machined diamond-cut silver arc tab!
      targetCtx.beginPath();
      targetCtx.arc(0, 0, 480, -0.22, 0.22);
      targetCtx.stroke();
    };

    drawRibbon(ctx, '#e2e8f0', 22);
    drawRibbon(ctx, '#f8fafc', 10);
    drawRibbon(rctx, '#181818', 22);

    ctx.restore();
    rctx.restore();
  }

  // Small crisp "R.S." engraving accent on one outer corner lip
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI * 0.14);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'italic 900 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R.S.', 450, 0);
  ctx.restore();

  // Subtle dark center lug pocket halo
  const hubG = ctx.createRadialGradient(cx, cy, 45, cx, cy, 130);
  hubG.addColorStop(0.0, 'rgba(0,0,0,0.4)');
  hubG.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = hubG;
  ctx.fillRect(0, 0, s, s);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

/** Generates crisp center cap emblem textures matching all 5 user reference photos. */
function createCenterCapTexture(kind: 'gt7' | 'rs' | 'kr' | 'splitv' | 'voxr'): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  if (kind === 'gt7') {
    const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 128);
    bg.addColorStop(0.0, '#181a1f');
    bg.addColorStop(0.66, '#0d0f13');
    bg.addColorStop(0.72, '#ef4444');
    bg.addColorStop(0.83, '#b91c1c');
    bg.addColorStop(0.88, '#d4d8df');
    bg.addColorStop(1.0, '#858c99');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 62px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GT-7', cx, cy - 6);

    ctx.fillStyle = '#ef4444';
    ctx.font = 'italic bold 24px sans-serif';
    ctx.fillText('Sports', cx + 4, cy + 36);
  } else if (kind === 'rs') {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(220,230,245,0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 82);
    ctx.lineTo(cx + 58, cy);
    ctx.lineTo(cx, cy + 82);
    ctx.lineTo(cx - 58, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 46);
    ctx.lineTo(cx + 28, cy);
    ctx.lineTo(cx, cy + 46);
    ctx.lineTo(cx - 28, cy);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'kr') {
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 90px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KR', cx - 2, cy - 6);
    ctx.fillRect(cx - 62, cy + 38, 124, 7);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('RACING', cx, cy + 62);
  } else if (kind === 'splitv') {
    ctx.fillStyle = '#0f1116';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#e5ebf2';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#111419';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#d4dbe4';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VOXR', cx, cy - 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('WHEELS', cx, cy + 32);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Generates machined torque-ring texture surrounding the KR Center-Lock nut (Photo 3). */
function createKrCollarTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  const g = ctx.createRadialGradient(cx, cy, 42, cx, cy, 128);
  g.addColorStop(0.0, '#2a2e36');
  g.addColorStop(0.55, '#68707d');
  g.addColorStop(0.88, '#858e9c');
  g.addColorStop(1.0, '#363b45');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(18, 22, 28, 0.55)';
  for (let i = 0; i < 28; i++) {
    ctx.rotate((Math.PI * 2) / 28);
    ctx.fillRect(-1.5, -109, 3, 7);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an ultra-detailed, seamless, sculpted concave CNC 3D wheel:
 * - Seamless rounded-shoulder LatheGeometry radial tire
 * - Single-piece ExtrudeGeometry alloy casting with smooth rounded Bezier-cutout spoke windows
 * - Real forged-alloy concave curvature bent smoothly inward to the hub
 * - Dual-tone matching CNC diamond-cut machined front face veneers
 * - 1024px planar radial brushed metal, branding & torque collar maps
 * - Cross-drilled rotor + 6-piston red racing caliper clearly visible behind the carved windows
 */
export function buildDetailedWheel({
  carId,
  radius,
  width,
  style,
  wheelColor,
  tireTreadMap,
  tireSideMap,
  rotorMap,
  isLeftSide,
  track,
}: WheelBuildParams): THREE.Group {
  const wg = new THREE.Group();
  const sideSign = isLeftSide ? 1 : -1;

  const isStock = style === 'stock';
  const rimR = isStock ? radius * 0.64 : radius * 0.74;
  const hw = width * 0.5;
  const hasCustomColor = Boolean(wheelColor && wheelColor.toLowerCase() !== '#d1d5db');
  const customTint = new THREE.Color(wheelColor || '#d1d5db');

  // Shared core materials (cached across ALL wheels & cars — zero shader/GC churn!)
  const treadMat = getCachedWheelMat('tread', () =>
    new THREE.MeshStandardMaterial({ map: tireTreadMap, roughness: 0.88, metalness: 0.04 }),
  );
  const sideMatKey = `side_${tireSideMap.uuid}`;
  const sideMat = getCachedWheelMat(sideMatKey, () =>
    new THREE.MeshStandardMaterial({
      map: tireSideMap,
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const tireMat = getCachedWheelMat('tire', () =>
    new THREE.MeshStandardMaterial({ color: 0x12151b, roughness: 0.86, metalness: 0.04 }),
  );
  const chromeMat = getCachedWheelMat('chrome', () =>
    new THREE.MeshStandardMaterial({ color: 0xeef3f9, metalness: 0.96, roughness: 0.09, envMapIntensity: 1.85 }),
  );
  const brushedMap = getCachedWheelTex('brushed_radial', createRadialBrushedTexture);
  const diamondCutMat = getCachedWheelMat('diamondCut', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      map: brushedMap,
      metalness: 0.95,
      roughness: 0.11,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.75,
    }),
  );
  const glossBlackMat = getCachedWheelMat('glossBlack', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0e14,
      metalness: 0.52,
      roughness: 0.15,
      clearcoat: 0.96,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.55,
    }),
  );
  const satinBlackMat = getCachedWheelMat('satinBlack', () =>
    new THREE.MeshStandardMaterial({
      color: 0x11141c,
      metalness: 0.36,
      roughness: 0.36,
      envMapIntensity: 1.2,
    }),
  );
  const darkAlloyMat = getCachedWheelMat('darkAlloy', () =>
    new THREE.MeshStandardMaterial({ color: 0x0c0e14, metalness: 0.48, roughness: 0.45 }),
  );
  const redAnodizedMat = getCachedWheelMat('redAnodized', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      metalness: 0.78,
      roughness: 0.18,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6,
    }),
  );
  const tintHex = customTint.getHexString();
  const stockRimMat = getCachedWheelMat(`stockRim_${tintHex}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: customTint,
      metalness: wheelColor === '#f8fafc' ? 0.18 : 0.78,
      roughness: wheelColor === '#f8fafc' ? 0.24 : 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    }),
  );
  const gunmetalKey = hasCustomColor ? tintHex : 'default';
  const gunmetalMat = getCachedWheelMat(`gunmetal_${gunmetalKey}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: hasCustomColor ? customTint : 0x626873,
      map: brushedMap,
      metalness: 0.82,
      roughness: 0.24,
      clearcoat: 0.58,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.5,
    }),
  );
  const hyperGreyMat = getCachedWheelMat(`hyperGrey_${gunmetalKey}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: hasCustomColor ? customTint : 0x828a97,
      map: brushedMap,
      metalness: 0.92,
      roughness: 0.14,
      clearcoat: 0.88,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.7,
    }),
  );
  const voxrAnthraciteMat = getCachedWheelMat(`voxrAnth_${gunmetalKey}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: hasCustomColor ? customTint : 0x4f5662,
      map: brushedMap,
      metalness: 0.84,
      roughness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.52,
    }),
  );
  const _noUnusedTrack = track;
  void _noUnusedTrack;

  const dimKey = `${radius.toFixed(3)}_${width.toFixed(3)}`;

  // 1. Seamless sculpted rounded-shoulder radial tire (LatheGeometry + mapped sidewall ring!)
  if (isStock) {
    const tireCyl = new THREE.Mesh(
      getCachedWheelGeo(`tireCyl_${dimKey}`, () =>
        new THREE.CylinderGeometry(radius, radius, width * 0.88, 40).rotateZ(Math.PI / 2),
      ),
      [treadMat, sideMat, sideMat],
    );
    tireCyl.castShadow = true;
    wg.add(tireCyl);
  } else {
    const radialTire = new THREE.Mesh(
      getCachedWheelGeo(`radialTire_${dimKey}`, () => createRadialTireGeometry(radius, width)),
      tireMat,
    );
    radialTire.castShadow = true;
    wg.add(radialTire);
    // Crisp radial sidewall lettering ring layered cleanly onto both outer faces
    const swGeo = getCachedWheelGeo(`swRing_${dimKey}`, () =>
      new THREE.RingGeometry(rimR * 1.01, radius * 0.945, 48),
    );
    [-1, 1].forEach((s) => {
      const sw = new THREE.Mesh(swGeo, sideMat);
      sw.rotation.y = s * (Math.PI / 2);
      sw.position.x = s * (hw * 0.985);
      wg.add(sw);
    });
  }

  // 2. Stepped deep-dish wheel barrel
  const dishDepth = isStock ? width * 0.15 : style === 'te37' ? width * 0.24 : width * 0.21;
  const barrelMat =
    style === 'stock'
      ? chromeMat
      : style === 'te37'
      ? gunmetalMat
      : style === 'bbs_lm'
      ? hasCustomColor
        ? gunmetalMat
        : glossBlackMat
      : style === 'work_meister'
      ? glossBlackMat
      : style === 'enkei_rpf1'
      ? hasCustomColor
        ? gunmetalMat
        : satinBlackMat
      : voxrAnthraciteMat;

  const barrel = new THREE.Mesh(
    getCachedWheelGeo(`barrel_${dimKey}_${dishDepth.toFixed(3)}_${sideSign}`, () =>
      createSteppedBarrelGeometry(rimR, width, dishDepth, sideSign),
    ),
    barrelMat,
  );
  wg.add(barrel);

  // Deep inner dark drum behind brake rotor
  const drum = new THREE.Mesh(
    getCachedWheelGeo(`drum_${dimKey}`, () =>
      new THREE.CylinderGeometry(rimR * 0.85, rimR * 0.85, width * 0.56, 32).rotateZ(Math.PI / 2),
    ),
    darkAlloyMat,
  );
  drum.position.x = -sideSign * (width * 0.14);
  wg.add(drum);

  // 3. Cross-drilled & slotted steel brake rotor + 6-piston red caliper visible through spoke windows!
  const rotorR = rimR * 0.78;
  const rotorMat = getCachedWheelMat('rotor', () =>
    new THREE.MeshStandardMaterial({
      map: rotorMap,
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.5,
    }),
  );
  const rotor = new THREE.Mesh(
    getCachedWheelGeo(`rotor_${dimKey}`, () =>
      new THREE.CylinderGeometry(rotorR, rotorR, width * 0.075, 32).rotateZ(Math.PI / 2),
    ),
    [darkAlloyMat, rotorMat, rotorMat],
  );
  rotor.position.x = sideSign * (width * 0.02);
  wg.add(rotor);

  const caliperGroup = new THREE.Group();
  const calBody = new THREE.Mesh(
    getCachedWheelGeo(`calBody_${dimKey}`, () => new THREE.BoxGeometry(width * 0.17, rotorR * 0.56, rotorR * 0.3)),
    redAnodizedMat,
  );
  caliperGroup.add(calBody);
  const calBridge = new THREE.Mesh(
    getCachedWheelGeo(`calBridge_${dimKey}`, () => new THREE.BoxGeometry(width * 0.19, rotorR * 0.11, rotorR * 0.24)),
    chromeMat,
  );
  calBridge.position.y = rotorR * 0.02;
  caliperGroup.add(calBridge);
  const pinGeo = getCachedWheelGeo(`calPin_${dimKey}`, () =>
    new THREE.CylinderGeometry(0.011, 0.011, width * 0.21, 8).rotateZ(Math.PI / 2),
  );
  [-0.14, 0.14].forEach((by) => {
    const pin = new THREE.Mesh(pinGeo, chromeMat);
    pin.position.set(0, rotorR * by, 0);
    caliperGroup.add(pin);
  });
  caliperGroup.position.set(sideSign * (width * 0.08), rotorR * 0.22, -rotorR * 0.52);
  caliperGroup.rotation.x = 0.42;
  wg.add(caliperGroup);

  // Helpers for recessed lug nuts, center cap badges & valve stems
  const addLugNuts = (
    count: number,
    boltR: number,
    xPos: number,
    lugMat: THREE.Material,
    angleOffset = 0,
    pocketR = 0.021,
    bevelMat?: THREE.Material,
  ) => {
    const pKey = pocketR.toFixed(4);
    const cupGeo = getCachedWheelGeo(`lugCup_${pKey}`, () =>
      new THREE.CylinderGeometry(pocketR, pocketR * 0.85, 0.032, 14).rotateZ(Math.PI / 2),
    );
    const lugGeo = getCachedWheelGeo(`lugBolt_${pKey}`, () =>
      new THREE.CylinderGeometry(pocketR * 0.54, pocketR * 0.54, 0.024, 6).rotateZ(Math.PI / 2),
    );
    const ringGeo = bevelMat
      ? getCachedWheelGeo(`lugRing_${pKey}`, () =>
          new THREE.TorusGeometry(pocketR * 0.96, 0.004, 6, 16).rotateY(Math.PI / 2),
        )
      : null;

    for (let i = 0; i < count; i++) {
      const a = angleOffset + (i / count) * Math.PI * 2;
      const ly = Math.sin(a) * boltR;
      const lz = Math.cos(a) * boltR;
      const cup = new THREE.Mesh(cupGeo, darkAlloyMat);
      cup.position.set(xPos - sideSign * 0.016, ly, lz);
      wg.add(cup);

      if (bevelMat && ringGeo) {
        const ring = new THREE.Mesh(ringGeo, bevelMat);
        ring.position.set(xPos + sideSign * 0.002, ly, lz);
        wg.add(ring);
      }

      const lug = new THREE.Mesh(lugGeo, lugMat);
      lug.position.set(xPos - sideSign * 0.006, ly, lz);
      wg.add(lug);
    }
  };

  const addCenterCap = (
    capR: number,
    xPos: number,
    tex: THREE.CanvasTexture,
    bezelMat: THREE.Material,
  ) => {
    const cKey = capR.toFixed(4);
    const body = new THREE.Mesh(
      getCachedWheelGeo(`capBody_${cKey}`, () =>
        new THREE.CylinderGeometry(capR, capR * 1.04, 0.03, 32).rotateZ(Math.PI / 2),
      ),
      glossBlackMat,
    );
    body.position.x = xPos;
    wg.add(body);

    const discMat = getCachedWheelMat(`capDisc_${tex.uuid}`, () =>
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.35 }),
    );
    const disc = new THREE.Mesh(
      getCachedWheelGeo(`capDiscGeo_${cKey}`, () => new THREE.CircleGeometry(capR * 0.96, 32)),
      discMat,
    );
    disc.rotation.y = sideSign * (Math.PI / 2);
    disc.position.x = xPos + sideSign * 0.0165;
    wg.add(disc);

    const bezel = new THREE.Mesh(
      getCachedWheelGeo(`capBezel_${cKey}`, () =>
        new THREE.TorusGeometry(capR, 0.005, 8, 32).rotateY(Math.PI / 2),
      ),
      bezelMat,
    );
    bezel.position.x = xPos + sideSign * 0.014;
    wg.add(bezel);
  };

  const addValveStem = (xPos: number, angle = -Math.PI * 0.5, mat: THREE.Material = darkAlloyMat) => {
    const stem = new THREE.Mesh(
      getCachedWheelGeo('valveStem', () => new THREE.CylinderGeometry(0.0052, 0.0052, 0.026, 8)),
      mat,
    );
    stem.position.set(xPos, Math.sin(angle) * rimR * 0.87, Math.cos(angle) * rimR * 0.87);
    stem.rotation.x = angle + Math.PI * 0.5;
    wg.add(stem);
  };

  const hubPlaneX = sideSign * (hw - dishDepth - 0.018);
  const rimTipX = sideSign * (hw - 0.018);

  if (style === 'stock') {
    // Authentic car-specific factory original wheel
    const faceX = sideSign * (hw - dishDepth - 0.006);
    if (carId === 'fusca' || carId === 'chrysler') {
      const dish = new THREE.Mesh(
        track(new THREE.CylinderGeometry(rimR * 0.86, rimR * 0.9, width * 0.1, 28).rotateZ(Math.PI / 2)),
        carId === 'chrysler' ? chromeMat : stockRimMat,
      );
      dish.position.x = faceX;
      wg.add(dish);
      const cap = new THREE.Mesh(
        track(new THREE.SphereGeometry(rimR * 0.56, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48)),
        chromeMat,
      );
      cap.rotation.z = sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
      cap.scale.set(1, 0.44, 1);
      cap.position.x = faceX + sideSign * 0.035;
      wg.add(cap);
      if (carId === 'fusca') addLugNuts(5, rimR * 0.68, faceX + sideSign * 0.042, chromeMat);
    } else if (carId === 'gol') {
      const dish = new THREE.Mesh(
        track(new THREE.CylinderGeometry(rimR * 0.87, rimR * 0.87, width * 0.1, 28).rotateZ(Math.PI / 2)),
        stockRimMat,
      );
      dish.position.x = faceX;
      wg.add(dish);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const slot = new THREE.Mesh(
          track(new THREE.BoxGeometry(width * 0.13, rimR * 0.24, rimR * 0.13)),
          darkAlloyMat,
        );
        slot.position.set(faceX + sideSign * 0.012, Math.sin(a) * rimR * 0.58, Math.cos(a) * rimR * 0.58);
        slot.rotation.x = -a;
        wg.add(slot);
      }
      const center = new THREE.Mesh(
        track(new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.24, 0.04, 18).rotateZ(Math.PI / 2)),
        chromeMat,
      );
      center.position.x = faceX + sideSign * 0.04;
      wg.add(center);
    } else if (carId === 'uno' || carId === 'opala') {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rimR * 0.96, 0, Math.PI * 2, false);
      const spW = carId === 'uno' ? rimR * 0.16 : rimR * 0.22;
      for (let i = 0; i < 5; i++) {
        const a0 = (i / 5) * Math.PI * 2;
        const a1 = ((i + 1) / 5) * Math.PI * 2;
        const rIn = rimR * 0.3;
        const rOut = rimR * 0.88;
        const mIn = Math.asin(Math.min(0.9, (spW * 0.5) / rIn));
        const mOut = Math.asin(Math.min(0.9, (spW * 0.5) / rOut));
        shape.holes.push(
          makeRoundedHole([
            _polar(rIn, a0 + mIn),
            _polar(rOut, a0 + mOut),
            _polar(rOut, a1 - mOut),
            _polar(rIn, a1 - mIn),
          ]),
        );
      }
      const geo = track(
        buildConcaveRimFaceGeometry({
          shape,
          depth: 0.026,
          bevelThickness: 0.006,
          bevelSize: 0.005,
          rimR,
          hubR: rimR * 0.28,
          dishDepth: width * 0.08,
          sideSign,
        }),
      );
      const mesh = new THREE.Mesh(geo, stockRimMat);
      mesh.position.x = faceX;
      wg.add(mesh);
      addLugNuts(carId === 'uno' ? 4 : 5, rimR * 0.2, faceX + sideSign * 0.022, chromeMat);
    }
    return wg;
  }

  // =========================================================================
  // 1. GT-7 SPORTS (Photo 1)
  //    ONE seamless gunmetal concave casting with 5 parallel-sided thick spokes,
  //    4 carved lug holes, candy crimson RED inner barrel liner, UV-mapped
  //    "GT-7 Sports" spoke logo & silver/red GT-7 center cap!
  // =========================================================================
  if (style === 'te37') {
    const faceR = rimR * 0.965;
    const hubR = rimR * 0.31;
    const faceDish = dishDepth * 0.78;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, faceR, 0, Math.PI * 2, false);

    // 5 big smooth rounded windows carving 5 parallel-sided thick rectangular spokes!
    const halfSpokeW = rimR * 0.118;
    const rIn = rimR * 0.35;
    const rOut = rimR * 0.895;
    const rMid = (rIn + rOut) * 0.5;
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * Math.PI * 2;
      const a1 = ((i + 1) / 5) * Math.PI * 2;
      const mIn = Math.asin(Math.min(0.92, halfSpokeW / rIn));
      const mMid = Math.asin(Math.min(0.92, halfSpokeW / rMid));
      const mOut = Math.asin(Math.min(0.92, halfSpokeW / rOut));
      shape.holes.push(
        makeRoundedHole(
          [
            _polar(rIn, a0 + mIn),
            _polar(rMid, a0 + mMid),
            _polar(rOut, a0 + mOut),
            _polar(rOut, (a0 + a1) * 0.5),
            _polar(rOut, a1 - mOut),
            _polar(rMid, a1 - mMid),
            _polar(rIn, a1 - mIn),
          ],
          0.26,
        ),
      );
    }

    // 4 real circular lug holes carved right through the hub!
    for (let i = 0; i < 4; i++) {
      const la = Math.PI * 0.25 + (i / 4) * Math.PI * 2;
      shape.holes.push(makeCircleHole(Math.cos(la) * rimR * 0.225, Math.sin(la) * rimR * 0.225, rimR * 0.052));
    }

    const gt7BaseHex = hasCustomColor ? `#${customTint.getHexString()}` : '#5c626d';
    const gt7FaceTex = getCachedWheelTex(`gt7Face_${gt7BaseHex.toLowerCase()}`, () =>
      createGt7FaceTexture(gt7BaseHex),
    );
    const gt7Mat = getCachedWheelMat(`gt7Mat_${gt7BaseHex.toLowerCase()}`, () =>
      new THREE.MeshPhysicalMaterial({
        map: gt7FaceTex,
        metalness: 0.78,
        roughness: 0.26,
        clearcoat: 0.62,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.5,
      }),
    );

    const faceGeo = getCachedWheelGeo(`gt7Face_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape,
        depth: 0.032,
        bevelThickness: 0.009,
        bevelSize: 0.007,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
      }),
    );
    const faceMesh = new THREE.Mesh(faceGeo, gt7Mat);
    faceMesh.position.x = hubPlaneX;
    wg.add(faceMesh);

    // Signature candy crimson RED inner barrel sleeve right behind the 5 thick spokes!
    const redSleeveMat = getCachedWheelMat('redSleeve', () =>
      new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        metalness: 0.78,
        roughness: 0.18,
        clearcoat: 0.96,
        side: THREE.DoubleSide,
        envMapIntensity: 1.6,
      }),
    );
    const redSleeve = new THREE.Mesh(
      getCachedWheelGeo(`redSleeve_${dimKey}`, () =>
        new THREE.CylinderGeometry(rimR * 0.905, rimR * 0.905, width * 0.14, 48, 1, true).rotateZ(Math.PI / 2),
      ),
      redSleeveMat,
    );
    redSleeve.position.x = rimTipX - sideSign * 0.042;
    wg.add(redSleeve);

    const redBead = new THREE.Mesh(
      getCachedWheelGeo(`redBead_${dimKey}`, () =>
        new THREE.TorusGeometry(rimR * 0.9, 0.0085, 8, 48).rotateY(Math.PI / 2),
      ),
      redAnodizedMat,
    );
    redBead.position.x = rimTipX - sideSign * 0.015;
    wg.add(redBead);

    // Recessed lug nuts + silver/crimson GT-7 center cap!
    addLugNuts(4, rimR * 0.225, hubPlaneX + sideSign * 0.018, darkAlloyMat, Math.PI * 0.25, rimR * 0.056);
    addCenterCap(
      rimR * 0.155,
      hubPlaneX + sideSign * 0.016,
      getCachedWheelTex('cap_gt7', () => createCenterCapTexture('gt7')),
      chromeMat,
    );
    addValveStem(rimTipX - sideSign * 0.032, -Math.PI * 0.62, darkAlloyMat);
    return wg;
  }

  // =========================================================================
  // 2. R.S. DIAMOND (Photo 2)
  //    ONE seamless gloss-black concave casting with 15 crisp rounded geometric
  //    Y/hex/diamond windows, razor-sharp 1024px machined diamond-cut silver
  //    edge accents, R.S. lip engraving, 4 lug holes & 3D silver diamond emblem!
  // =========================================================================
  if (style === 'bbs_lm') {
    const faceR = rimR * 0.968;
    const hubR = rimR * 0.28;
    const faceDish = dishDepth * 0.58;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, faceR, 0, Math.PI * 2, false);

    // 15 interlocking precision-cut geometric windows!
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const aMid = a + Math.PI / 5;

      // (a) Narrow central teardrop slot inside each sculpted Y-fork
      shape.holes.push(
        makeRoundedHole(
          [
            _polar(rimR * 0.34, a),
            _polar(rimR * 0.58, a + 0.1),
            _polar(rimR * 0.85, a + 0.18),
            _polar(rimR * 0.88, a),
            _polar(rimR * 0.85, a - 0.18),
            _polar(rimR * 0.58, a - 0.1),
          ],
          0.22,
        ),
      );

      // (b) Wide mid-shield window between neighboring Y groups
      shape.holes.push(
        makeRoundedHole(
          [
            _polar(rimR * 0.32, aMid - 0.14),
            _polar(rimR * 0.56, aMid - 0.26),
            _polar(rimR * 0.72, aMid),
            _polar(rimR * 0.56, aMid + 0.26),
            _polar(rimR * 0.32, aMid + 0.14),
          ],
          0.22,
        ),
      );

      // (c) Crisp outer perimeter chevron cutout window!
      shape.holes.push(
        makeRoundedHole(
          [
            _polar(rimR * 0.76, aMid - 0.24),
            _polar(rimR * 0.92, aMid - 0.18),
            _polar(rimR * 0.935, aMid),
            _polar(rimR * 0.92, aMid + 0.18),
            _polar(rimR * 0.76, aMid + 0.24),
            _polar(rimR * 0.81, aMid),
          ],
          0.2,
        ),
      );
    }

    for (let i = 0; i < 4; i++) {
      const la = Math.PI * 0.25 + (i / 4) * Math.PI * 2;
      shape.holes.push(makeCircleHole(Math.cos(la) * rimR * 0.215, Math.sin(la) * rimR * 0.215, rimR * 0.048));
    }

    const rsHex = hasCustomColor ? `#${customTint.getHexString()}` : '#0b0e14';
    const rsMaps = getCachedRsDiamondMaps(rsHex);

    const rsMat = getCachedWheelMat(`rsMat_${rsHex.toLowerCase()}`, () =>
      new THREE.MeshPhysicalMaterial({
        map: rsMaps.map,
        roughnessMap: rsMaps.roughnessMap,
        metalness: 0.84,
        roughness: 1.0,
        clearcoat: 0.96,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.7,
      }),
    );

    const faceGeo = getCachedWheelGeo(`rsFace_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape,
        depth: 0.03,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
      }),
    );
    const faceMesh = new THREE.Mesh(faceGeo, rsMat);
    faceMesh.position.x = hubPlaneX + sideSign * 0.01;
    wg.add(faceMesh);

    addLugNuts(4, rimR * 0.215, hubPlaneX + sideSign * 0.024, chromeMat, Math.PI * 0.25, rimR * 0.05);
    addCenterCap(
      rimR * 0.145,
      hubPlaneX + sideSign * 0.024,
      getCachedWheelTex('cap_rs', () => createCenterCapTexture('rs')),
      diamondCutMat,
    );

    // Subtle raised 3D silver Renault-style diamond rhombus emblem!
    const rhGeo = getCachedWheelGeo(`rsRhombus_${dimKey}`, () =>
      new THREE.RingGeometry(rimR * 0.04, rimR * 0.088, 4),
    );
    const rh = new THREE.Mesh(rhGeo, chromeMat);
    rh.rotation.y = sideSign * (Math.PI / 2);
    rh.scale.set(0.75, 1.05, 1);
    rh.position.x = hubPlaneX + sideSign * 0.043;
    wg.add(rh);

    addValveStem(rimTipX - sideSign * 0.032, -Math.PI * 0.36, darkAlloyMat);
    return wg;
  }

  // =========================================================================
  // 3. KR CENTER-LOCK (Photo 3)
  //    ONE seamless gloss-black casting + matching hyper-gunmetal CNC machined
  //    front veneer carving 5 tight parallel twin-spoke pairs (10 thin spokes),
  //    smooth machined collar, seamless 16-tooth scalloped center-lock nut & KR cap!
  // =========================================================================
  if (style === 'work_meister') {
    const faceR = rimR * 0.968;
    const hubR = rimR * 0.4;
    const faceDish = dishDepth * 0.62;

    const makeKrShape = (expandHole: number) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, faceR, 0, Math.PI * 2, false);
      const rIn = rimR * 0.42;
      const rOut = rimR * 0.905;
      const halfPair = rimR * 0.165;
      const halfSlot = rimR * 0.042 + expandHole;

      for (let i = 0; i < 5; i++) {
        const a0 = (i / 5) * Math.PI * 2;
        const a1 = ((i + 1) / 5) * Math.PI * 2;

        // (a) Narrow slim center slot splitting each twin-spoke pair
        const sIn = Math.asin(Math.min(0.9, halfSlot / rIn));
        const sOut = Math.asin(Math.min(0.9, halfSlot / rOut));
        s.holes.push(
          makeRoundedHole(
            [_polar(rIn, a0 - sIn), _polar(rOut, a0 - sOut), _polar(rOut, a0 + sOut), _polar(rIn, a0 + sIn)],
            0.35,
          ),
        );

        // (b) Wide open window between adjacent pairs showing rotor & red caliper!
        const pIn = Math.asin(Math.min(0.9, (halfPair - expandHole) / rIn));
        const pOut = Math.asin(Math.min(0.9, (halfPair - expandHole) / rOut));
        s.holes.push(
          makeRoundedHole(
            [
              _polar(rIn, a0 + pIn),
              _polar(rOut, a0 + pOut),
              _polar(rOut, (a0 + a1) * 0.5),
              _polar(rOut, a1 - pOut),
              _polar(rIn, a1 - pIn),
            ],
            0.24,
          ),
        );
      }
      return s;
    };

    // Deep gloss-black recessed casting
    const blackGeo = getCachedWheelGeo(`krBlack_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape: makeKrShape(0),
        depth: 0.032,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
      }),
    );
    const blackMesh = new THREE.Mesh(blackGeo, glossBlackMat);
    blackMesh.position.x = hubPlaneX;
    wg.add(blackMesh);

    // Matching razor-thin hyper-gunmetal CNC machined front face veneer!
    const veneerGeo = getCachedWheelGeo(`krVeneer_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape: makeKrShape(rimR * 0.011),
        depth: 0.006,
        bevelThickness: 0.0025,
        bevelSize: 0.0015,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
        bevelSegments: 2,
        axialOffset: 0.022,
      }),
    );
    const veneerMesh = new THREE.Mesh(veneerGeo, hyperGreyMat);
    veneerMesh.position.x = hubPlaneX;
    wg.add(veneerMesh);

    // Machined center-lock collar disc with radial torque engraving (NO lug nuts!)
    const collar = new THREE.Mesh(
      getCachedWheelGeo(`krCollar_${dimKey}`, () =>
        new THREE.CylinderGeometry(rimR * 0.39, rimR * 0.41, 0.038, 36).rotateZ(Math.PI / 2),
      ),
      hyperGreyMat,
    );
    collar.position.x = hubPlaneX + sideSign * 0.006;
    wg.add(collar);

    const krCollarTex = getCachedWheelTex('krCollar', createKrCollarTexture);
    const collarFaceMat = getCachedWheelMat('krCollarFace', () =>
      new THREE.MeshStandardMaterial({
        map: krCollarTex,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    const collarFace = new THREE.Mesh(
      getCachedWheelGeo(`krCollarFace_${dimKey}`, () => new THREE.CircleGeometry(rimR * 0.375, 36)),
      collarFaceMat,
    );
    collarFace.rotation.y = sideSign * (Math.PI / 2);
    collarFace.position.x = hubPlaneX + sideSign * 0.026;
    wg.add(collarFace);

    // Seamless single-piece 16-tooth scalloped gloss-black CENTER-LOCK nut!
    const nutGeo = getCachedWheelGeo(`krNut_${dimKey}_${sideSign}`, () => {
      const g = new THREE.ExtrudeGeometry(createScallopedCenterLockShape(rimR * 0.225, 16), {
        depth: 0.034,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 8,
      });
      g.translate(0, 0, -0.017);
      g.rotateY(sideSign * (Math.PI / 2));
      return g;
    });
    const nutMesh = new THREE.Mesh(nutGeo, glossBlackMat);
    nutMesh.position.x = hubPlaneX + sideSign * 0.038;
    wg.add(nutMesh);

    addCenterCap(
      rimR * 0.155,
      hubPlaneX + sideSign * 0.044,
      getCachedWheelTex('cap_kr', () => createCenterCapTexture('kr')),
      chromeMat,
    );
    addValveStem(rimTipX - sideSign * 0.032, -Math.PI * 0.55, chromeMat);
    return wg;
  }

  // =========================================================================
  // 4. SPLIT-V SPORT DIAMANTADA (Photo 4)
  //    ONE seamless satin-black casting + matching bright diamond-cut silver CNC
  //    front veneer carving 5 bold sharp V-spoke pairs (10 thin tapered spokes!),
  //    continuous silver outer rim lip, star hub halo, 4 chrome-rimmed lug holes!
  // =========================================================================
  if (style === 'enkei_rpf1') {
    const faceR = rimR * 0.968;
    const hubR = rimR * 0.29;
    const faceDish = dishDepth * 0.56;

    const makeSplitVShape = (expandHole: number) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, faceR, 0, Math.PI * 2, false);
      const rIn = rimR * 0.33;
      const rOut = rimR * 0.895;

      for (let i = 0; i < 5; i++) {
        const a0 = (i / 5) * Math.PI * 2;
        const aMid = a0 + Math.PI / 5;

        // (a) Narrow pointed V-triangle cutout inside each twin-spoke pair
        s.holes.push(
          makeRoundedHole(
            [
              _polar(rIn + rimR * 0.03, a0),
              _polar(rOut, a0 + 0.31 + expandHole),
              _polar(rOut, a0 - 0.31 - expandHole),
            ],
            0.18,
          ),
        );

        // (b) Wide clean open bell gap between neighboring V's
        s.holes.push(
          makeRoundedHole(
            [
              _polar(rIn - rimR * 0.015, aMid - 0.32 - expandHole * 0.6),
              _polar(rOut, aMid - 0.16 - expandHole),
              _polar(rOut, aMid + 0.16 + expandHole),
              _polar(rIn - rimR * 0.015, aMid + 0.32 + expandHole * 0.6),
              _polar(rIn - rimR * 0.04, aMid),
            ],
            0.22,
          ),
        );
      }

      for (let i = 0; i < 4; i++) {
        const la = Math.PI * 0.25 + (i / 4) * Math.PI * 2;
        s.holes.push(makeCircleHole(Math.cos(la) * rimR * 0.205, Math.sin(la) * rimR * 0.205, rimR * 0.05));
      }
      return s;
    };

    const bodyMat = hasCustomColor ? gunmetalMat : satinBlackMat;
    const baseGeo = getCachedWheelGeo(`splitVBase_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape: makeSplitVShape(0),
        depth: 0.032,
        bevelThickness: 0.008,
        bevelSize: 0.005,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
      }),
    );
    const baseMesh = new THREE.Mesh(baseGeo, bodyMat);
    baseMesh.position.x = hubPlaneX + sideSign * 0.008;
    wg.add(baseMesh);

    // Matching razor-sharp bright CNC machined silver front face veneer!
    const silverGeo = getCachedWheelGeo(`splitVSilver_${dimKey}_${sideSign}`, () =>
      buildConcaveRimFaceGeometry({
        shape: makeSplitVShape(0.025),
        depth: 0.005,
        bevelThickness: 0.0022,
        bevelSize: 0.0015,
        rimR,
        hubR,
        dishDepth: faceDish,
        sideSign,
        bevelSegments: 2,
        axialOffset: 0.021,
      }),
    );
    const silverMesh = new THREE.Mesh(silverGeo, diamondCutMat);
    silverMesh.position.x = hubPlaneX + sideSign * 0.008;
    wg.add(silverMesh);

    // Continuous sharp machined silver outer rim lip ring
    const outerLip = new THREE.Mesh(
      getCachedWheelGeo(`splitVLip_${dimKey}`, () =>
        new THREE.TorusGeometry(rimR * 0.96, 0.011, 10, 48).rotateY(Math.PI / 2),
      ),
      diamondCutMat,
    );
    outerLip.position.x = rimTipX + sideSign * 0.008;
    wg.add(outerLip);

    addLugNuts(4, rimR * 0.205, hubPlaneX + sideSign * 0.028, chromeMat, Math.PI * 0.25, rimR * 0.052, chromeMat);
    addCenterCap(
      rimR * 0.135,
      hubPlaneX + sideSign * 0.022,
      getCachedWheelTex('cap_splitv', () => createCenterCapTexture('splitv')),
      diamondCutMat,
    );
    addValveStem(rimTipX - sideSign * 0.032, -Math.PI * 0.5, darkAlloyMat);
    return wg;
  }

  // =========================================================================
  // 5. VOXR 15 RAIOS (Photo 5)
  //    ONE seamless dark anthracite gunmetal concave rally casting with EXACTLY
  //    15 crisp radial spokes, boxed outer stiffening rim ring, deep concave
  //    4-lug stepped center dish with chrome nuts & crisp white VOXR cap!
  // =========================================================================
  const faceR = rimR * 0.968;
  const hubR = rimR * 0.36;
  const faceDish = dishDepth * 0.65;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, faceR, 0, Math.PI * 2, false);

  const rIn = rimR * 0.375;
  const rOut = rimR * 0.885;
  const halfSpoke = rimR * 0.03;
  for (let i = 0; i < 15; i++) {
    const a0 = (i / 15) * Math.PI * 2;
    const a1 = ((i + 1) / 15) * Math.PI * 2;
    const mIn = Math.asin(Math.min(0.9, halfSpoke / rIn));
    const mOut = Math.asin(Math.min(0.9, halfSpoke / rOut));
    shape.holes.push(
      makeRoundedHole(
        [
          _polar(rIn, a0 + mIn),
          _polar(rOut, a0 + mOut),
          _polar(rOut, a1 - mOut),
          _polar(rIn, a1 - mIn),
        ],
        0.28,
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    const la = (i / 4) * Math.PI * 2;
    shape.holes.push(makeCircleHole(Math.cos(la) * rimR * 0.23, Math.sin(la) * rimR * 0.23, rimR * 0.056));
  }

  const voxrGeo = getCachedWheelGeo(`voxrFace_${dimKey}_${sideSign}`, () =>
    buildConcaveRimFaceGeometry({
      shape,
      depth: 0.034,
      bevelThickness: 0.0085,
      bevelSize: 0.0055,
      rimR,
      hubR,
      dishDepth: faceDish,
      sideSign,
      curveSegments: 10,
      bevelSegments: 2,
    }),
  );
  const voxrMesh = new THREE.Mesh(voxrGeo, voxrAnthraciteMat);
  voxrMesh.position.x = hubPlaneX + sideSign * 0.004;
  wg.add(voxrMesh);

  // Subtle recessed rally stiffening step ring around the center dish
  const dishStep = new THREE.Mesh(
    getCachedWheelGeo(`voxrStep_${dimKey}`, () =>
      new THREE.TorusGeometry(rimR * 0.34, 0.011, 8, 36).rotateY(Math.PI / 2),
    ),
    voxrAnthraciteMat,
  );
  dishStep.position.x = hubPlaneX + sideSign * 0.02;
  wg.add(dishStep);

  addLugNuts(4, rimR * 0.23, hubPlaneX + sideSign * 0.022, chromeMat, 0, rimR * 0.058);
  addCenterCap(
    rimR * 0.142,
    hubPlaneX + sideSign * 0.022,
    getCachedWheelTex('cap_voxr', () => createCenterCapTexture('voxr')),
    chromeMat,
  );
  addValveStem(rimTipX - sideSign * 0.034, -Math.PI * 0.5, voxrAnthraciteMat);
  return wg;
}
