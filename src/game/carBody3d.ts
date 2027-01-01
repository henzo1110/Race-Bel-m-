import * as THREE from 'three';
import { CarDims } from './cars3d';
import { CarId } from './types';

/**
 * High-precision procedural 3D automotive bodywork builder.
 * Generates taut, sharp-creased, authentically proportioned classic car shells,
 * crisp raked greenhouses (zero collapsed windshields!), beveled wrap-around
 * bumpers, flat-flanged riveted overfender flares, aero blades, and airfoil wings.
 */

export interface CarBodyBlueprint {
  /** Longitudinal bounds */
  noseZ: number;
  tailZ: number;
  /** Subtle plan-view corner rounding pullback at nose/tail edge */
  nosePullZ: number;
  tailPullZ: number;
  /** Corner plan-view width taper (0.04..0.18) */
  noseTaperX: number;
  tailTaperX: number;
  /** Lower body heights */
  sillY: number;
  beltY: number;
  /** Hood front height & trunk rear height */
  hoodFrontY: number;
  trunkRearY: number;
  /** Beltline shoulder crease normalized height (0..1) */
  shoulderV: number;
  /** Deck crown across hood/trunk width */
  deckCrownY: number;
  /** Exact 4-corner greenhouse specification (in real car coordinates — never collapses!) */
  cabin: {
    zFrontBase: number;
    zFrontTop: number;
    zRearTop: number;
    zRearBase: number;
    yBase: number;
    yRoof: number;
    hwBase: number;
    hwTop: number;
    roofCrownY: number;
    /** Optional arched roof points (normalized 0=rearTop..1=frontTop -> Y offset) */
    roofArchBoost: number;
    /** Windshield/backlight bow outward along Z center */
    glassBowZ: number;
    /** Position of B-pillar along base (0=rearBase..1=frontBase) */
    bPillarT: number;
    /** Whether car has a rear quarter window behind B-pillar */
    hasQuarterWindow: boolean;
    /** Thick fastback sail panel width */
    cPillarWidth: number;
    /** Chrome or dark rubber window frame trim */
    chromeTrim: boolean;
    /** Optional soft-top convertible canvas ribs */
    softTopRibs?: number;
  };
  /** Custom profile override for hood/trunk upper edge Y(z) */
  upperY: (z: number) => number;
  /** Custom lower sill Y(z) before wheel arch cutouts */
  lowerY: (z: number) => number;
  /** Classic fender-mounted mirrors (Hakosuka/Opala style) */
  fenderMirrors?: boolean;
  /** Iconic Fusca sloped rounded dome & bulging fenders */
  isBeetle?: boolean;
  /** Classic bumper blade height */
  bumperH: number;
  /** Door shutline normalized coordinates [0=tailZ..1=noseZ] */
  rearDoorU: number;
  midDoorU: number;
  frontDoorU: number;
  handleU: number;
  fuelCapU: number;
  circularFuel: boolean;
  /** Headlamp Y & recessed inset */
  headlightY: number;
  taillightY: number;
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
}

/** Exact per-car engineering blueprints calibrated for all 5 Brazilian icons. */
export function getCarBlueprint(carId: CarId, d: CarDims): CarBodyBlueprint {
  const len = d.noseZ - d.tailZ;
  const toU = (z: number) => clamp01((z - d.tailZ) / len);

  if (carId === 'fusca') {
    const zFrontBase = 0.72;
    const zRearBase = -1.24;
    return {
      noseZ: d.noseZ,
      tailZ: d.tailZ,
      nosePullZ: 0.14,
      tailPullZ: 0.14,
      noseTaperX: 0.22,
      tailTaperX: 0.2,
      sillY: d.sillY,
      beltY: 0.94,
      hoodFrontY: 0.64,
      trunkRearY: 0.6,
      shoulderV: 0.74,
      deckCrownY: 0.085,
      cabin: {
        zFrontBase,
        zFrontTop: 0.34,
        zRearTop: -0.58,
        zRearBase,
        yBase: 0.92,
        yRoof: 1.5,
        hwBase: 0.64,
        hwTop: 0.51,
        roofCrownY: 0.075,
        roofArchBoost: 0.085,
        glassBowZ: 0.06,
        bPillarT: 0.56,
        hasQuarterWindow: true,
        cPillarWidth: 0.1,
        chromeTrim: true,
      },
      upperY: (z) => {
        if (z > zFrontBase) {
          const t = clamp01((z - zFrontBase) / (d.noseZ - zFrontBase));
          return 0.94 - 0.3 * Math.pow(t, 1.5);
        }
        if (z < zRearBase) {
          const t = clamp01((zRearBase - z) / (zRearBase - d.tailZ));
          return 0.92 - 0.32 * Math.pow(t, 1.45);
        }
        return 0.94;
      },
      lowerY: (z) => {
        if (z > d.noseZ - 0.22) return d.sillY + 0.08 * smoothstep(d.noseZ - 0.22, d.noseZ, z);
        if (z < d.tailZ + 0.22) return d.sillY + 0.08 * smoothstep(d.tailZ + 0.22, d.tailZ, z);
        return d.sillY;
      },
      isBeetle: true,
      bumperH: 0.11,
      rearDoorU: toU(-0.36),
      midDoorU: -1,
      frontDoorU: toU(0.66),
      handleU: toU(-0.22),
      fuelCapU: toU(1.16),
      circularFuel: true,
      headlightY: 0.72,
      taillightY: 0.56,
    };
  }

  if (carId === 'uno') {
    const zFrontBase = 0.82;
    const zRearBase = -1.72;
    return {
      noseZ: d.noseZ,
      tailZ: d.tailZ,
      nosePullZ: 0.06,
      tailPullZ: 0.04,
      noseTaperX: 0.06,
      tailTaperX: 0.04,
      sillY: d.sillY,
      beltY: 0.94,
      hoodFrontY: 0.76,
      trunkRearY: 0.92,
      shoulderV: 0.72,
      deckCrownY: 0.028,
      cabin: {
        zFrontBase,
        zFrontTop: 0.44,
        zRearTop: -1.48,
        zRearBase,
        yBase: 0.92,
        yRoof: 1.49,
        hwBase: 0.74,
        hwTop: 0.63,
        roofCrownY: 0.036,
        roofArchBoost: 0.022,
        glassBowZ: 0.03,
        bPillarT: 0.56,
        hasQuarterWindow: true,
        cPillarWidth: 0.09,
        chromeTrim: false,
      },
      upperY: (z) => {
        if (z > zFrontBase) {
          const t = clamp01((z - zFrontBase) / (d.noseZ - zFrontBase));
          return 0.93 - 0.17 * Math.pow(t, 1.35);
        }
        return 0.94;
      },
      lowerY: () => d.sillY,
      bumperH: 0.17,
      rearDoorU: toU(-0.98),
      midDoorU: toU(-0.14),
      frontDoorU: toU(0.76),
      handleU: toU(-0.02),
      fuelCapU: toU(-1.42),
      circularFuel: false,
      headlightY: 0.64,
      taillightY: 0.72,
    };
  }

  if (carId === 'gol') {
    const zFrontBase = 0.84;
    const zRearBase = -1.72;
    return {
      noseZ: d.noseZ,
      tailZ: d.tailZ,
      nosePullZ: 0.07,
      tailPullZ: 0.05,
      noseTaperX: 0.07,
      tailTaperX: 0.05,
      sillY: d.sillY,
      beltY: 0.87,
      hoodFrontY: 0.71,
      trunkRearY: 0.85,
      shoulderV: 0.7,
      deckCrownY: 0.03,
      cabin: {
        zFrontBase,
        zFrontTop: 0.34,
        zRearTop: -1.24,
        zRearBase,
        yBase: 0.85,
        yRoof: 1.36,
        hwBase: 0.78,
        hwTop: 0.64,
        roofCrownY: 0.038,
        roofArchBoost: 0.025,
        glassBowZ: 0.04,
        bPillarT: 0.54,
        hasQuarterWindow: true,
        cPillarWidth: 0.12,
        chromeTrim: true,
      },
      upperY: (z) => {
        if (z > zFrontBase) {
          const t = clamp01((z - zFrontBase) / (d.noseZ - zFrontBase));
          return 0.86 - 0.15 * Math.pow(t, 1.3);
        }
        return 0.87;
      },
      lowerY: () => d.sillY,
      bumperH: 0.165,
      rearDoorU: toU(-0.46),
      midDoorU: -1,
      frontDoorU: toU(0.76),
      handleU: toU(-0.3),
      fuelCapU: toU(-1.26),
      circularFuel: true,
      headlightY: 0.59,
      taillightY: 0.67,
    };
  }

  if (carId === 'chrysler') {
    const zFrontBase = 0.96;
    const zRearBase = -1.26;
    return {
      noseZ: d.noseZ,
      tailZ: d.tailZ,
      nosePullZ: 0.09,
      tailPullZ: 0.08,
      noseTaperX: 0.08,
      tailTaperX: 0.07,
      sillY: d.sillY,
      beltY: 0.9,
      hoodFrontY: 0.78,
      trunkRearY: 0.76,
      shoulderV: 0.74,
      deckCrownY: 0.042,
      cabin: {
        zFrontBase,
        zFrontTop: 0.42,
        zRearTop: -0.84,
        zRearBase,
        yBase: 0.88,
        yRoof: 1.32,
        hwBase: 0.87,
        hwTop: 0.72,
        roofCrownY: 0.045,
        roofArchBoost: 0.035,
        glassBowZ: 0.055,
        bPillarT: 0.55,
        hasQuarterWindow: true,
        cPillarWidth: 0.14,
        chromeTrim: true,
        softTopRibs: 4,
      },
      upperY: (z) => {
        if (z > zFrontBase) {
          const t = clamp01((z - zFrontBase) / (d.noseZ - zFrontBase));
          return 0.9 - 0.12 * Math.pow(t, 1.45);
        }
        if (z < zRearBase) {
          const t = clamp01((zRearBase - z) / (zRearBase - d.tailZ));
          return 0.89 - 0.13 * Math.pow(t, 1.35);
        }
        return 0.9;
      },
      lowerY: (z) => {
        if (z > d.noseZ - 0.24) return d.sillY + 0.05 * smoothstep(d.noseZ - 0.24, d.noseZ, z);
        if (z < d.tailZ + 0.24) return d.sillY + 0.06 * smoothstep(d.tailZ + 0.24, d.tailZ, z);
        return d.sillY;
      },
      bumperH: 0.13,
      rearDoorU: toU(-0.52),
      midDoorU: -1,
      frontDoorU: toU(0.88),
      handleU: toU(-0.34),
      fuelCapU: toU(-1.72),
      circularFuel: true,
      headlightY: 0.63,
      taillightY: 0.6,
    };
  }

  // OPALA SS (Flagship long-hood fastback coupe inspired directly by the white Hakosuka GT-R!)
  const zFrontBase = 0.86;
  const zRearBase = -1.36;
  return {
    noseZ: d.noseZ,
    tailZ: d.tailZ,
    nosePullZ: 0.08,
    tailPullZ: 0.07,
    noseTaperX: 0.075,
    tailTaperX: 0.075,
    sillY: d.sillY,
    beltY: 0.88,
    hoodFrontY: 0.74,
    trunkRearY: 0.72,
    shoulderV: 0.72,
    deckCrownY: 0.04,
    cabin: {
      zFrontBase,
      zFrontTop: 0.32,
      zRearTop: -0.74,
      zRearBase,
      yBase: 0.86,
      yRoof: 1.32,
      hwBase: 0.81,
      hwTop: 0.64,
      roofCrownY: 0.042,
      roofArchBoost: 0.025,
      glassBowZ: 0.055,
      bPillarT: 0.56,
      hasQuarterWindow: true,
      cPillarWidth: 0.16,
      chromeTrim: true,
    },
    upperY: (z) => {
      if (z > zFrontBase) {
        const t = clamp01((z - zFrontBase) / (d.noseZ - zFrontBase));
        return 0.88 - 0.14 * Math.pow(t, 1.35);
      }
      if (z < zRearBase) {
        const t = clamp01((zRearBase - z) / (zRearBase - d.tailZ));
        return 0.87 - 0.15 * Math.pow(t, 1.3);
      }
      // Subtle classic rear fender haunch lift
      const haunch = Math.exp(-Math.pow((z - d.rearWheelZ) / 0.54, 2)) * 0.02;
      return 0.88 + haunch;
    },
    lowerY: (z) => {
      if (z > d.noseZ - 0.22) return d.sillY + 0.04 * smoothstep(d.noseZ - 0.22, d.noseZ, z);
      if (z < d.tailZ + 0.24) return d.sillY + 0.07 * smoothstep(d.tailZ + 0.24, d.tailZ, z);
      return d.sillY;
    },
    fenderMirrors: true,
    bumperH: 0.115,
    rearDoorU: toU(-0.46),
    midDoorU: -1,
    frontDoorU: toU(0.76),
    handleU: toU(-0.3),
    fuelCapU: toU(-1.42),
    circularFuel: true,
    headlightY: 0.61,
    taillightY: 0.58,
  };
}

/** Plan-view half-width multiplier at longitudinal coordinate z. */
export function planHalfWAtZ(z: number, d: CarDims, bp: CarBodyBlueprint): number {
  const halfW = d.width * 0.5;
  const frontZone = bp.noseZ - 0.58;
  const rearZone = bp.tailZ + 0.58;
  if (z > frontZone) {
    const t = smoothstep(frontZone, bp.noseZ, z);
    return halfW * (1 - bp.noseTaperX * t * t);
  }
  if (z < rearZone) {
    const t = smoothstep(rearZone, bp.tailZ, z);
    return halfW * (1 - bp.tailTaperX * t * t);
  }
  return halfW;
}

/** Returns exact outer fascia Z coordinate at lateral X (accounting for curved nose/tail corners). */
export function fasciaZAtX(x: number, isFront: boolean, d: CarDims, bp: CarBodyBlueprint): number {
  const zEdge = isFront ? bp.noseZ : bp.tailZ;
  const hw = planHalfWAtZ(zEdge, d, bp);
  const f = Math.min(1, Math.abs(x) / Math.max(0.1, hw));
  const pull = (isFront ? bp.nosePullZ : bp.tailPullZ) * Math.pow(f, 2.2);
  return isFront ? zEdge - pull : zEdge + pull;
}

/** Taut automotive side cross-section width multiplier given height fraction v (0=sill..1=top edge). */
export function sideCrossSectionFactor(v: number, shoulderV: number): number {
  // Subtle rocker tuck -> flat muscular lower door -> sharp shoulder line -> clean upper chamfer!
  if (v < 0.22) {
    return THREE.MathUtils.lerp(0.91, 0.99, v / 0.22);
  }
  if (v < shoulderV) {
    const t = (v - 0.22) / Math.max(0.05, shoulderV - 0.22);
    return THREE.MathUtils.lerp(0.99, 1.005, Math.sin(t * Math.PI * 0.5));
  }
  const t = (v - shoulderV) / Math.max(0.05, 1 - shoulderV);
  return THREE.MathUtils.lerp(1.005, 0.935, t * t);
}

/** Computes wheel-arch cutout Y height at longitudinal coordinate z. */
function archBottomY(z: number, d: CarDims, bp: CarBodyBlueprint): number {
  let y = bp.lowerY(z);
  const cy = d.wheelRadius - 0.015;
  const r = d.archRadius;
  for (const wz of [d.frontWheelZ, d.rearWheelZ]) {
    const dz = Math.abs(z - wz);
    if (dz < r) {
      const ay = cy + Math.sqrt(Math.max(0, r * r - dz * dz));
      if (ay > y) y = ay;
    }
  }
  return y;
}

/** Dense longitudinal station array clustered cleanly over circular wheel arches & rounded corners. */
function makeStations(d: CarDims, bp: CarBodyBlueprint): number[] {
  const pts: number[] = [];
  const addLin = (a: number, b: number, n: number) => {
    for (let i = 0; i <= n; i++) pts.push(THREE.MathUtils.lerp(a, b, i / n));
  };
  const r = d.archRadius;
  addLin(bp.tailZ, bp.tailZ + 0.22, 3);
  addLin(bp.tailZ + 0.22, d.rearWheelZ - r, 2);
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    pts.push(d.rearWheelZ + Math.cos(a) * r);
  }
  addLin(d.rearWheelZ + r, d.frontWheelZ - r, 6);
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    pts.push(d.frontWheelZ + Math.cos(a) * r);
  }
  addLin(d.frontWheelZ + r, bp.noseZ - 0.22, 2);
  addLin(bp.noseZ - 0.22, bp.noseZ, 3);
  pts.sort((a, b) => a - b);
  const out: number[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i] - out[out.length - 1] > 0.005) out.push(pts[i]);
  }
  return out;
}

export interface CrispHullGeometries {
  rightSide: THREE.BufferGeometry;
  leftSide: THREE.BufferGeometry;
  topDeck: THREE.BufferGeometry;
  frontFascia: THREE.BufferGeometry;
  rearFascia: THREE.BufferGeometry;
  /** Raised horizontal shoulder crease trim line geometry on both sides for instant realism! */
  shoulderLines: THREE.BufferGeometry[];
}

/** Builds clean, taut, crease-matched car hull BufferGeometries (zero sausages, zero box gaps!). */
export function buildCrispHullGeometries(d: CarDims, bp: CarBodyBlueprint): CrispHullGeometries {
  const zStations = makeStations(d, bp);
  const nz = zStations.length;
  const vLevels = [0, 0.14, 0.24, 0.5, bp.shoulderV - 0.02, bp.shoulderV, bp.shoulderV + 0.06, 0.9, 1.0];
  const nv = vLevels.length - 1;
  const len = bp.noseZ - bp.tailZ;

  const sideZ = (zRaw: number): number => {
    const fZone = bp.noseZ - 0.28;
    const rZone = bp.tailZ + 0.28;
    if (zRaw > fZone) {
      const t = clamp01((zRaw - fZone) / (bp.noseZ - fZone));
      return THREE.MathUtils.lerp(fZone, bp.noseZ - bp.nosePullZ, t);
    }
    if (zRaw < rZone) {
      const t = clamp01((rZone - zRaw) / (rZone - bp.tailZ));
      return THREE.MathUtils.lerp(rZone, bp.tailZ + bp.tailPullZ, t);
    }
    return zRaw;
  };

  const makeSide = (side: 1 | -1): THREE.BufferGeometry => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let iz = 0; iz < nz; iz++) {
      const z = zStations[iz];
      const zAdj = sideZ(z);
      const yBot = archBottomY(z, d, bp);
      const yTop = bp.upperY(z);
      const planW = planHalfWAtZ(z, d, bp);
      const u = (z - bp.tailZ) / len;
      for (let iv = 0; iv <= nv; iv++) {
        const vl = vLevels[iv];
        const y = THREE.MathUtils.lerp(yBot, yTop, vl);
        const vAbs = clamp01((y - bp.sillY) / Math.max(0.08, bp.beltY - bp.sillY));
        const hw = planW * sideCrossSectionFactor(vAbs, bp.shoulderV);
        pos.push(side * hw, y, zAdj);
        uv.push(u, vAbs);
      }
    }
    const row = nv + 1;
    for (let iz = 0; iz < nz - 1; iz++) {
      for (let iv = 0; iv < nv; iv++) {
        const a = iz * row + iv;
        const b = (iz + 1) * row + iv;
        const c = a + 1;
        const e = b + 1;
        if (side === 1) idx.push(a, c, b, c, e, b);
        else idx.push(a, b, c, b, e, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Top deck (hood -> cowl -> belt ledge -> trunk) cleanly meeting side top edges!
  const nx = 10;
  const topPos: number[] = [];
  const topUv: number[] = [];
  const topIdx: number[] = [];
  for (let iz = 0; iz < nz; iz++) {
    const zRaw = zStations[iz];
    const yEdge = bp.upperY(zRaw);
    const hwTop = planHalfWAtZ(zRaw, d, bp) * sideCrossSectionFactor(1, bp.shoulderV);
    const inCabin = zRaw > bp.cabin.zRearBase + 0.04 && zRaw < bp.cabin.zFrontBase - 0.04;
    const fZone = bp.noseZ - 0.28;
    const rZone = bp.tailZ + 0.28;
    for (let ix = 0; ix <= nx; ix++) {
      const xNorm = ix / nx;
      const xFrac = xNorm * 2 - 1;
      const x = xFrac * hwTop;
      const crown = inCabin ? 0 : (1 - xFrac * xFrac) * bp.deckCrownY;
      // Blend smoothly toward fasciaZAtX across outer 0.28m so zero triangles fold backwards!
      let z = zRaw;
      if (zRaw > fZone) {
        const t = clamp01((zRaw - fZone) / (bp.noseZ - fZone));
        z = THREE.MathUtils.lerp(fZone, fasciaZAtX(x, true, d, bp), t);
      } else if (zRaw < rZone) {
        const t = clamp01((rZone - zRaw) / (rZone - bp.tailZ));
        z = THREE.MathUtils.lerp(rZone, fasciaZAtX(x, false, d, bp), t);
      }
      topPos.push(x, yEdge + crown, z);
      topUv.push(xNorm, (zRaw - bp.tailZ) / len);
    }
  }
  const tRow = nx + 1;
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * tRow + ix;
      const b = a + 1;
      const c = (iz + 1) * tRow + ix;
      const e = c + 1;
      topIdx.push(a, c, b, c, e, b);
    }
  }
  const topDeck = new THREE.BufferGeometry();
  topDeck.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topDeck.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
  topDeck.setIndex(topIdx);
  topDeck.computeVertexNormals();

  // Crisp slightly bowed front & rear fascias matching corner pullback EXACTLY!
  const makeFascia = (isFront: boolean): THREE.BufferGeometry => {
    const zEdge = isFront ? bp.noseZ : bp.tailZ;
    const yBot = bp.lowerY(zEdge);
    const yTop = bp.upperY(zEdge);
    const planW = planHalfWAtZ(zEdge, d, bp);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];

    for (let iv = 0; iv <= nv; iv++) {
      const vl = vLevels[iv];
      const y = THREE.MathUtils.lerp(yBot, yTop, vl);
      const vAbs = clamp01((y - bp.sillY) / Math.max(0.08, bp.beltY - bp.sillY));
      const hw = planW * sideCrossSectionFactor(vAbs, bp.shoulderV);
      for (let ix = 0; ix <= nx; ix++) {
        const xNorm = ix / nx;
        const xFrac = xNorm * 2 - 1;
        const x = xFrac * hw;
        const z = fasciaZAtX(x, isFront, d, bp);
        const topCrown = vl === 1 ? (1 - xFrac * xFrac) * bp.deckCrownY : 0;
        pos.push(x, y + topCrown, z);
        uv.push(xNorm, vl);
      }
    }
    const row = nx + 1;
    for (let iv = 0; iv < nv; iv++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iv * row + ix;
        const b = a + 1;
        const c = (iv + 1) * row + ix;
        const e = c + 1;
        if (isFront) idx.push(a, b, c, b, e, c);
        else idx.push(a, c, b, c, e, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Subtle sharp horizontal beltline highlight ridge strip along sides
  const shoulderLines: THREE.BufferGeometry[] = [];
  if (!bp.isBeetle) {
    ([-1, 1] as const).forEach((side) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const z = THREE.MathUtils.lerp(bp.tailZ + 0.14, bp.noseZ - 0.14, i / 16);
        const y = bp.sillY + (bp.beltY - bp.sillY) * bp.shoulderV;
        const hw = planHalfWAtZ(z, d, bp) * sideCrossSectionFactor(bp.shoulderV, bp.shoulderV) + 0.004;
        pts.push(new THREE.Vector3(side * hw, Math.min(y, bp.upperY(z) - 0.06), z));
      }
      const c = new THREE.CatmullRomCurve3(pts);
      shoulderLines.push(new THREE.TubeGeometry(c, 20, 0.008, 4, false));
    });
  }

  return {
    rightSide: makeSide(1),
    leftSide: makeSide(-1),
    topDeck,
    frontFascia: makeFascia(true),
    rearFascia: makeFascia(false),
    shoulderLines,
  };
}

/** Helper to evaluate exact flat-quad point inside the taut 4-corner greenhouse. */
function makeQuadPatch(
  p00: THREE.Vector3,
  p10: THREE.Vector3,
  p01: THREE.Vector3,
  p11: THREE.Vector3,
  segU: number,
  segV: number,
  bowFn: (u: number, v: number, p: THREE.Vector3) => void,
  flip: boolean,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const pBot = new THREE.Vector3().lerpVectors(p00, p10, u);
      const pTop = new THREE.Vector3().lerpVectors(p01, p11, u);
      const p = pBot.lerp(pTop, v);
      bowFn(u, v, p);
      pos.push(p.x, p.y, p.z);
      uv.push(u, v);
    }
  }
  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const e = c + 1;
      if (flip) idx.push(a, c, b, c, e, b);
      else idx.push(a, b, c, b, e, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a clean tapered flat-sided structural pillar connecting bottom and top rails. */
function makeFlatPillar(
  botRear: THREE.Vector3,
  botFront: THREE.Vector3,
  topRear: THREE.Vector3,
  topFront: THREE.Vector3,
  side: 1 | -1,
  thickness = 0.036,
): THREE.BufferGeometry {
  // Extrude outer & inner face so pillar has true 3D thickness from EVERY angle!
  const inward = new THREE.Vector3(-side * thickness, 0, 0);
  const oBR = botRear;
  const oBF = botFront;
  const oTR = topRear;
  const oTF = topFront;
  const iBR = botRear.clone().add(inward);
  const iBF = botFront.clone().add(inward);
  const iTR = topRear.clone().add(inward);
  const iTF = topFront.clone().add(inward);

  const verts = [
    oBR, oBF, oTF, oTR, // 0..3 outer
    iBR, iBF, iTF, iTR, // 4..7 inner
  ];
  const pos: number[] = [];
  verts.forEach((v) => pos.push(v.x, v.y, v.z));

  const idx =
    side === 1
      ? [
          0, 3, 1, 3, 2, 1, // outer (+X)
          4, 5, 7, 5, 6, 7, // inner (-X)
          1, 2, 5, 5, 2, 6, // front edge (+Z)
          4, 7, 0, 7, 3, 0, // rear edge (-Z)
          3, 7, 2, 7, 6, 2, // top edge
          0, 1, 4, 1, 5, 4, // bot edge
        ]
      : [
          0, 1, 3, 1, 2, 3, // outer (-X)
          4, 7, 5, 7, 6, 5, // inner (+X)
          1, 5, 2, 2, 5, 6, // front
          4, 0, 7, 0, 3, 7, // rear
          3, 2, 7, 2, 6, 7, // top
          0, 4, 1, 4, 5, 1, // bot
        ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export interface CrispCabinAssembly {
  glassGeos: THREE.BufferGeometry[];
  roofGeo: THREE.BufferGeometry;
  pillars: { geo: THREE.BufferGeometry; matKind: 'body' | 'dark' | 'roof' }[];
  trimGeos: THREE.BufferGeometry[];
  softTopRibs: THREE.BufferGeometry[];
  innerCabinGeo: THREE.BufferGeometry;
}

/**
 * Builds a razor-sharp, full-height, authentically proportioned 3D automotive greenhouse!
 * Every single car gets a proper tall windshield, taut arched roof, distinct angled pillars,
 * thin flat window moldings, and dark interior backing floor so zero light leaks through.
 */
export function buildCrispCabin(bp: CarBodyBlueprint): CrispCabinAssembly {
  const c = bp.cabin;
  const glassInset = 0.022;
  const roofYAt = (t: number) => c.yRoof + Math.sin(clamp01(t) * Math.PI) * c.roofArchBoost;

  const pCorner = (isFront: boolean, isTop: boolean, side: 1 | -1, insetX = 0): THREE.Vector3 => {
    const z = isTop ? (isFront ? c.zFrontTop : c.zRearTop) : (isFront ? c.zFrontBase : c.zRearBase);
    const y = isTop ? c.yRoof : c.yBase;
    const hw = (isTop ? c.hwTop : c.hwBase) - insetX;
    return new THREE.Vector3(side * hw, y, z);
  };

  // Sample exact point along side window rail
  const sideRail = (t: number, isTop: boolean, side: 1 | -1, insetX = 0): THREE.Vector3 => {
    const z = isTop
      ? THREE.MathUtils.lerp(c.zRearTop, c.zFrontTop, t)
      : THREE.MathUtils.lerp(c.zRearBase, c.zFrontBase, t);
    const y = isTop ? roofYAt(t) : c.yBase;
    const hw = (isTop ? c.hwTop : c.hwBase) - insetX;
    return new THREE.Vector3(side * hw, y, z);
  };

  const glassGeos: THREE.BufferGeometry[] = [];
  const pillars: { geo: THREE.BufferGeometry; matKind: 'body' | 'dark' | 'roof' }[] = [];
  const trimGeos: THREE.BufferGeometry[] = [];
  const softTopRibs: THREE.BufferGeometry[] = [];

  const mainPillarMat: 'body' | 'roof' = c.softTopRibs ? 'roof' : 'body';

  // 1. Curved Taut Front Windshield (full real height from cowl to roof edge!)
  glassGeos.push(
    makeQuadPatch(
      pCorner(true, false, -1, glassInset),
      pCorner(true, false, 1, glassInset),
      pCorner(true, true, -1, glassInset),
      pCorner(true, true, 1, glassInset),
      10,
      4,
      (u, v, p) => {
        const xf = u * 2 - 1;
        p.z += (1 - xf * xf) * c.glassBowZ - 0.01;
        p.y += (1 - xf * xf) * c.roofCrownY * v;
      },
      false,
    ),
  );

  // 2. Curved Taut Rear Backlight Window
  glassGeos.push(
    makeQuadPatch(
      pCorner(false, false, -1, glassInset),
      pCorner(false, false, 1, glassInset),
      pCorner(false, true, -1, glassInset),
      pCorner(false, true, 1, glassInset),
      10,
      4,
      (u, v, p) => {
        const xf = u * 2 - 1;
        p.z -= (1 - xf * xf) * (c.glassBowZ * 0.85) - 0.01;
        p.y += (1 - xf * xf) * c.roofCrownY * v;
      },
      true,
    ),
  );

  // 3. Left & Right Recessed Side Glass + Real Angled A / B / C Pillars + Thin Chrome Moldings!
  ([-1, 1] as const).forEach((side) => {
    const isRight = side === 1;
    // Continuous recessed side glass spanning between front & rear corners
    glassGeos.push(
      makeQuadPatch(
        sideRail(0.06, false, side, glassInset),
        sideRail(0.97, false, side, glassInset),
        sideRail(0.06, true, side, glassInset),
        sideRail(0.97, true, side, glassInset),
        14,
        4,
        (u, v, p) => {
          // Subtle real automotive curved side-glass bow
          p.x += side * Math.sin(v * Math.PI) * 0.016 * Math.sin(u * Math.PI);
          p.y = THREE.MathUtils.lerp(c.yBase, roofYAt(THREE.MathUtils.lerp(0.06, 0.97, u)), v);
        },
        isRight,
      ),
    );

    // A-pillar (front windshield frame — crisp, sleek, angled!)
    pillars.push({
      geo: makeFlatPillar(
        sideRail(0.94, false, side, -0.008),
        sideRail(1.0, false, side, -0.008),
        sideRail(0.94, true, side, -0.008),
        sideRail(1.0, true, side, -0.008),
        side,
        0.042,
      ),
      matKind: mainPillarMat,
    });

    // B-pillar (slender dark door window divider)
    const bt = c.bPillarT;
    pillars.push({
      geo: makeFlatPillar(
        sideRail(bt - 0.025, false, side, 0.008),
        sideRail(bt + 0.025, false, side, 0.008),
        sideRail(bt - 0.025, true, side, 0.008),
        sideRail(bt + 0.025, true, side, 0.008),
        side,
        0.03,
      ),
      matKind: 'dark',
    });

    // C-pillar (muscular sculpted sail panel matching Hakosuka / Gol / Uno!)
    const cSpanBase = c.cPillarWidth / Math.max(0.8, c.zFrontBase - c.zRearBase);
    const cSpanTop = c.cPillarWidth / Math.max(0.8, c.zFrontTop - c.zRearTop);
    pillars.push({
      geo: makeFlatPillar(
        sideRail(0.0, false, side, -0.008),
        sideRail(Math.min(0.28, cSpanBase), false, side, -0.008),
        sideRail(0.0, true, side, -0.008),
        sideRail(Math.min(0.28, cSpanTop), true, side, -0.008),
        side,
        0.046,
      ),
      matKind: mainPillarMat,
    });

    // Crisp slim window-frame trim molding loop (bottom beltline + roof drip rail + A & C trim!)
    const beltTrimPts = [
      sideRail(Math.min(0.28, cSpanBase), false, side, -0.006),
      sideRail(0.94, false, side, -0.006),
    ];
    trimGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltTrimPts), 12, 0.012, 5, false));

    const topTrimPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = THREE.MathUtils.lerp(0.0, 1.0, i / 12);
      const p = sideRail(t, true, side, -0.008);
      p.y += 0.006;
      topTrimPts.push(p);
    }
    trimGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topTrimPts), 18, 0.012, 5, false));

    // Thin chrome divider on B-pillar front edge / quarter glass frame
    const aTrim = [
      sideRail(0.94, false, side, -0.008),
      sideRail(0.94, true, side, -0.008),
    ];
    trimGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(aTrim), 6, 0.009, 4, false));

    const cTrim = [
      sideRail(Math.min(0.28, cSpanBase), false, side, -0.008),
      sideRail(Math.min(0.28, cSpanTop), true, side, -0.008),
    ];
    trimGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cTrim), 6, 0.009, 4, false));
  });

  // 4. Taut Slightly Crowned Solid Roof Panel (connects seamlessly to ALL pillar tops!)
  const rxSeg = 10;
  const rtSeg = 12;
  const rPos: number[] = [];
  const rUv: number[] = [];
  const rIdx: number[] = [];
  for (let it = 0; it <= rtSeg; it++) {
    const t = it / rtSeg;
    const pL = sideRail(t, true, -1, -0.014);
    const pR = sideRail(t, true, 1, -0.014);
    const bowEdge = it === 0 ? -c.glassBowZ * 0.72 : it === rtSeg ? c.glassBowZ * 0.85 : 0;
    for (let ix = 0; ix <= rxSeg; ix++) {
      const u = ix / rxSeg;
      const xf = u * 2 - 1;
      const p = pL.clone().lerp(pR, u);
      p.y += (1 - xf * xf) * c.roofCrownY;
      p.z += (1 - xf * xf) * bowEdge;
      rPos.push(p.x, p.y, p.z);
      rUv.push(u, t);
    }
  }
  const rRow = rxSeg + 1;
  for (let it = 0; it < rtSeg; it++) {
    for (let ix = 0; ix < rxSeg; ix++) {
      const a = it * rRow + ix;
      const b = a + 1;
      const cIdx = (it + 1) * rRow + ix;
      const e = cIdx + 1;
      rIdx.push(a, cIdx, b, cIdx, e, b);
    }
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
  roofGeo.setIndex(rIdx);
  roofGeo.computeVertexNormals();

  // Convertible canvas top ribs for Chrysler 300
  if (c.softTopRibs) {
    for (let r = 0; r < c.softTopRibs; r++) {
      const t = THREE.MathUtils.lerp(0.16, 0.84, r / Math.max(1, c.softTopRibs - 1));
      const pL = sideRail(t, true, -1, -0.01);
      const pR = sideRail(t, true, 1, -0.01);
      const pts: THREE.Vector3[] = [];
      for (let ix = 0; ix <= 8; ix++) {
        const u = ix / 8;
        const xf = u * 2 - 1;
        const p = pL.clone().lerp(pR, u);
        p.y += (1 - xf * xf) * c.roofCrownY + 0.012;
        pts.push(p);
      }
      softTopRibs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.012, 5, false));
    }
  }

  // Solid dark inner floor/cabin block so glass never looks hollow or see-through to asphalt
  const innerLen = (c.zFrontBase - c.zRearBase) * 0.88;
  const innerCabinGeo = new THREE.BoxGeometry(c.hwBase * 1.8, 0.08, innerLen);
  innerCabinGeo.translate(0, c.yBase - 0.03, (c.zFrontBase + c.zRearBase) * 0.5);

  return { glassGeos, roofGeo, pillars, trimGeos, softTopRibs, innerCabinGeo };
}

/**
 * Builds a REAL sculpted wrap-around automotive bumper bar using X-Z ExtrudeGeometry (NOT a sausage pipe!).
 */
export function buildSculptedBumperGeo(
  d: CarDims,
  bp: CarBodyBlueprint,
  isFront: boolean,
  height: number,
  extraWidth = 0.04,
  protrude = 0.09,
  thickness = 0.11,
): THREE.BufferGeometry {
  const zSign = isFront ? 1 : -1;
  const zEdge = isFront ? bp.noseZ : bp.tailZ;
  const hw = planHalfWAtZ(zEdge, d, bp) + extraWidth;
  const pull = (isFront ? bp.nosePullZ : bp.tailPullZ) + 0.16;

  // Build crisp curved U-shaped bar in 2D (X, Z) plan view
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const f = (i / segs) * 2 - 1; // -1..+1
    const absF = Math.abs(f);
    const zCurve = -Math.pow(absF, 2.6) * pull;
    const xOut = f * hw;
    const zOut = zEdge + zSign * (protrude + zCurve);
    outer.push([xOut, zOut]);
    const xIn = f * (hw - (absF > 0.7 ? thickness : 0));
    const zIn = zEdge + zSign * (protrude + zCurve - thickness);
    inner.push([xIn, zIn]);
  }

  // Note: ExtrudeGeometry is in (x, y) extruded along +Z, then rotateX(-PI/2) maps y -> -z!
  // So pass -z to shape Y so after rotateX(-PI/2) coordinates land directly at world (x, z)!
  const shape = new THREE.Shape();
  shape.moveTo(outer[0][0], -outer[0][1]);
  for (let i = 1; i < outer.length; i++) shape.lineTo(outer[i][0], -outer[i][1]);
  for (let i = inner.length - 1; i >= 0; i--) shape.lineTo(inner[i][0], -inner[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, d.bumperY - height * 0.4, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat-flanged, crisp beveled crescent overfender flare (real Rocket Bunny / Hakosuka look — zero worm tubes!).
 */
export function buildCrispOverfenderGroup(
  d: CarDims,
  bp: CarBodyBlueprint,
  side: 1 | -1,
  wz: number,
  flareMat: THREE.Material,
  rivetMat: THREE.Material,
  wide: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  const rIn = d.archRadius - 0.004;
  const rOut = d.archRadius + (wide ? 0.095 : 0.056);
  const depth = wide ? 0.088 : 0.044;
  const cy = d.wheelRadius - 0.015;
  const hw = planHalfWAtZ(wz, d, bp) * 0.99;

  // Crescent arch profile in (Z, Y) plane -> rotateY(PI/2) extrudes outward along X!
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, Math.PI * 0.04, Math.PI * 0.96, false);
  shape.absarc(0, 0, rIn, Math.PI * 0.96, Math.PI * 0.04, true);
  shape.closePath();

  const geo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 16,
    }),
  );
  geo.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
  const mesh = new THREE.Mesh(geo, flareMat);
  mesh.position.set(side * (hw - 0.012), cy, wz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Subtle recessed metallic rivets along the crisp outer crescent flange
  const rivetGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 6).rotateZ(Math.PI / 2));
  const rivetR = (rIn + rOut) * 0.54;
  for (let i = 0; i < 7; i++) {
    const ang = Math.PI * (0.14 + (i / 6) * 0.72);
    const rv = new THREE.Mesh(rivetGeo, rivetMat);
    rv.position.set(
      side * (hw + depth - 0.002),
      cy + Math.sin(ang) * rivetR,
      wz + Math.cos(ang) * rivetR,
    );
    g.add(rv);
  }
  return g;
}

/** Builds a clean beveled airfoil rear wing blade. */
export function buildAirfoilBladeGeo(width: number, chord: number, thickness: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-chord * 0.5, thickness * 0.35);
  s.quadraticCurveTo(0, thickness * 1.15, chord * 0.5, -thickness * 0.1);
  s.quadraticCurveTo(0, -thickness * 0.75, -chord * 0.5, thickness * 0.35);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a crisp ducktail lip spoiler flush with rear deck. */
export function buildDucktailGeo(width: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.1, 0);
  s.lineTo(0.09, 0);
  s.lineTo(0.06, 0.11);
  s.lineTo(-0.07, 0.13);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a crisp tapered aero hood scoop. */
export function buildHoodScoopGeo(width: number, length: number, height: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-length * 0.5, 0);
  s.quadraticCurveTo(-length * 0.05, height * 1.05, length * 0.5, height * 0.92);
  s.lineTo(length * 0.5, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sharp, sculpted door mirror or classic Hakosuka fender mirror. */
export function buildCrispMirror(
  side: 1 | -1,
  mat: THREE.Material,
  darkMat: THREE.Material,
  isFender: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  const stalkH = isFender ? 0.13 : 0.06;
  const stalk = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.022, stalkH, 0.036)),
    darkMat,
  );
  stalk.rotation.z = side * (isFender ? -0.15 : -0.82);
  stalk.position.set(side * (isFender ? 0.015 : 0.035), stalkH * 0.45, 0);
  g.add(stalk);

  const housingGeo = track(
    new THREE.BoxGeometry(isFender ? 0.1 : 0.145, isFender ? 0.072 : 0.095, 0.085),
  );
  const housing = new THREE.Mesh(housingGeo, mat);
  housing.position.set(side * (isFender ? 0.032 : 0.095), isFender ? stalkH : 0.048, -0.01);
  g.add(housing);

  const glass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(isFender ? 0.08 : 0.12, isFender ? 0.055 : 0.074)),
    track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.94, roughness: 0.1 })),
  );
  glass.position.set(side * (isFender ? 0.032 : 0.095), isFender ? stalkH : 0.048, -0.055);
  glass.rotation.y = Math.PI;
  g.add(glass);

  return g;
}
