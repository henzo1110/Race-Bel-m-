import * as THREE from 'three';
import {
  addAnimeCreaseLines,
  addAnimeHullOutline,
  createAnimePaintMaterial,
  createGlowTexture,
  createPlateTexture,
  createUnderglowTexture,
  getAnimeGlassTexture,
  getAnimeToonRamp,
  getStarburstFlareTexture,
  getStarburstGlintTexture,
} from './animeTextures';
import {
  buildAirfoilBladeGeo,
  buildCrispCabin,
  buildCrispHullGeometries,
  buildCrispMirror,
  buildCrispOverfenderGroup,
  buildDucktailGeo,
  buildHoodScoopGeo,
  buildSculptedBumperGeo,
  fasciaZAtX,
  getCarBlueprint,
  planHalfWAtZ,
  sideCrossSectionFactor,
} from './carBody3d';
import { buildCarTextureSet } from './carTextures';
import { CAR_SPECS } from './catalog';
import { CarId, MechanicalUpgrades, VisualCustomization, WindowTint } from './types';
import { buildDetailedWheel } from './wheels3d';

export interface HeadlightFlareRef {
  main: THREE.Sprite;
  glint: THREE.Sprite;
  baseMainScale: number;
  baseGlintScale: number;
  baseMainOpacity: number;
  baseGlintOpacity: number;
  phaseOffset: number;
}

export interface Car3DHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  flames: THREE.Mesh[];
  headlightGlows: THREE.Sprite[];
  headlightFlares: HeadlightFlareRef[];
  underglowMesh: THREE.Mesh;
  underglowLight: THREE.PointLight | null;
  setPaintColor: (hex: string) => void;
  setStripeColor: (hex: string) => void;
  setWindowTint: (tint: WindowTint) => void;
  setPlate: (plate: string) => void;
  setNeonColor: (hex: string) => void;
  dispose: () => void;
}

export interface CarDims {
  width: number;
  cabinWidthBot: number;
  cabinWidthTop: number;
  noseZ: number;
  tailZ: number;
  frontWheelZ: number;
  rearWheelZ: number;
  wheelRadius: number;
  wheelWidth: number;
  archRadius: number;
  sillY: number;
  beltY: number;
  hoodY: number;
  trunkY: number;
  roofY: number;
  hoodZStart: number;
  roofZStart: number;
  roofZEnd: number;
  bumperY: number;
  roundHeadlights?: boolean;
  hasWideGrille?: boolean;
  convertibleTop?: string;
  hasFlares?: boolean;
  hasRoofRails?: boolean;
  hasRunningBoards?: boolean;
  hasAntenna?: boolean;
}

export const CAR_DIMS: Record<CarId, CarDims> = {
  fusca: {
    width: 1.56,
    cabinWidthBot: 1.28,
    cabinWidthTop: 1.02,
    noseZ: 1.98,
    tailZ: -1.96,
    frontWheelZ: 1.24,
    rearWheelZ: -1.2,
    wheelRadius: 0.34,
    wheelWidth: 0.22,
    archRadius: 0.43,
    sillY: 0.3,
    beltY: 0.94,
    hoodY: 0.88,
    trunkY: 0.84,
    roofY: 1.5,
    hoodZStart: 0.72,
    roofZStart: -0.58,
    roofZEnd: 0.34,
    bumperY: 0.38,
    roundHeadlights: true,
    hasRunningBoards: true,
    hasFlares: true,
  },
  uno: {
    width: 1.58,
    cabinWidthBot: 1.48,
    cabinWidthTop: 1.26,
    noseZ: 1.84,
    tailZ: -1.82,
    frontWheelZ: 1.24,
    rearWheelZ: -1.22,
    wheelRadius: 0.32,
    wheelWidth: 0.22,
    archRadius: 0.4,
    sillY: 0.27,
    beltY: 0.94,
    hoodY: 0.9,
    trunkY: 0.92,
    roofY: 1.49,
    hoodZStart: 0.82,
    roofZStart: -1.48,
    roofZEnd: 0.44,
    bumperY: 0.34,
    hasFlares: true,
    hasRoofRails: true,
  },
  gol: {
    width: 1.68,
    cabinWidthBot: 1.56,
    cabinWidthTop: 1.28,
    noseZ: 1.94,
    tailZ: -1.9,
    frontWheelZ: 1.26,
    rearWheelZ: -1.2,
    wheelRadius: 0.33,
    wheelWidth: 0.24,
    archRadius: 0.41,
    sillY: 0.25,
    beltY: 0.87,
    hoodY: 0.82,
    trunkY: 0.85,
    roofY: 1.36,
    hoodZStart: 0.84,
    roofZStart: -1.24,
    roofZEnd: 0.34,
    bumperY: 0.32,
  },
  opala: {
    width: 1.78,
    cabinWidthBot: 1.62,
    cabinWidthTop: 1.28,
    noseZ: 2.3,
    tailZ: -2.28,
    frontWheelZ: 1.42,
    rearWheelZ: -1.34,
    wheelRadius: 0.35,
    wheelWidth: 0.26,
    archRadius: 0.44,
    sillY: 0.25,
    beltY: 0.88,
    hoodY: 0.84,
    trunkY: 0.78,
    roofY: 1.32,
    hoodZStart: 0.86,
    roofZStart: -0.74,
    roofZEnd: 0.32,
    bumperY: 0.32,
    roundHeadlights: true,
    hasFlares: true,
  },
  chrysler: {
    width: 1.94,
    cabinWidthBot: 1.74,
    cabinWidthTop: 1.44,
    noseZ: 2.66,
    tailZ: -2.62,
    frontWheelZ: 1.62,
    rearWheelZ: -1.5,
    wheelRadius: 0.36,
    wheelWidth: 0.27,
    archRadius: 0.45,
    sillY: 0.26,
    beltY: 0.9,
    hoodY: 0.86,
    trunkY: 0.78,
    roofY: 1.32,
    hoodZStart: 0.96,
    roofZStart: -0.84,
    roofZEnd: 0.42,
    bumperY: 0.34,
    hasWideGrille: true,
    convertibleTop: '#eeede6',
    hasAntenna: true,
  },
};

let sharedUnderglowTex: THREE.CanvasTexture | null = null;
let sharedHeadlightGlow: THREE.CanvasTexture | null = null;
let sharedTailGlow: THREE.CanvasTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function getSharedSprites() {
  if (!sharedUnderglowTex) sharedUnderglowTex = createUnderglowTexture();
  if (!sharedHeadlightGlow) {
    sharedHeadlightGlow = getStarburstFlareTexture();
  }
  if (!sharedTailGlow) {
    sharedTailGlow = createGlowTexture('rgba(255,95,95,1)', 'rgba(239,68,68,0.68)');
  }
  if (!sharedShadowTex) {
    sharedShadowTex = createGlowTexture('rgba(0,0,0,0.88)', 'rgba(0,0,0,0.44)');
  }
  return {
    underglow: sharedUnderglowTex,
    headlight: sharedHeadlightGlow,
    headlightGlint: getStarburstGlintTexture(),
    tail: sharedTailGlow,
    shadow: sharedShadowTex,
  };
}

/**
 * Builds a sharp, taut, authentically proportioned 3D classic Brazilian street racer:
 * unified seamless clearcoat paint, transparent RGBA door/badge decals, crisp 4-corner
 * full-height greenhouse with chrome window trim, flat-flanged riveted overfender flares,
 * beveled wrap-around bumpers, airfoil wings, and high-detail sporty wheels.
 */
export function buildBrazilianCar3D(
  carId: CarId,
  visual: VisualCustomization,
  upgrades: MechanicalUpgrades,
  withNeonPointLight = false,
  maxAnisotropy = 8,
): Car3DHandle {
  const spec = CAR_SPECS[carId];
  const d = CAR_DIMS[carId];
  const bp = getCarBlueprint(carId, d);
  const sprites = getSharedSprites();
  const texSet = buildCarTextureSet(carId, bp, visual, maxAnisotropy);

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const disposables: { dispose: () => void }[] = [texSet];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const dropY = visual.stance === 2 ? -0.115 : visual.stance === 1 ? -0.06 : 0;
  bodyGroup.position.y = dropY;

  // Unified 90s JDM anime cel-shaded paint across EVERY body panel
  const paintColor = new THREE.Color(visual.color || spec.defaultColor);
  const paintFinish = visual.finish === 'matte' ? 'matte' : visual.finish === 'metallic' ? 'metallic' : 'gloss';
  const bodyPaintMat = createAnimePaintMaterial(paintColor, paintFinish, track);

  // Transparent RGBA flank decal overlays (ink shutlines, circular fuel cap, handles, badges, stripes)
  const decalMatProps = {
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    gradientMap: getAnimeToonRamp(paintFinish),
  };
  const decalRightMat = track(new THREE.MeshToonMaterial({ map: texSet.decalMapRight, ...decalMatProps }));
  const decalLeftMat = track(new THREE.MeshToonMaterial({ map: texSet.decalMapLeft, ...decalMatProps }));

  const darkTrimMat = track(
    new THREE.MeshToonMaterial({ color: 0x181c26, gradientMap: getAnimeToonRamp('matte') }),
  );
  const matteFlareMat = track(
    new THREE.MeshToonMaterial({ color: 0x1a1e29, gradientMap: getAnimeToonRamp('matte') }),
  );
  const chromeMat = track(
    new THREE.MeshPhongMaterial({
      color: 0xeaf1f8,
      specular: 0xffffff,
      shininess: 140,
      emissive: 0x263144,
      emissiveIntensity: 0.25,
    }),
  );
  const carbonMat = track(
    new THREE.MeshToonMaterial({
      map: texSet.carbonMap,
      color: 0xc8d2e2,
      gradientMap: getAnimeToonRamp('gloss'),
    }),
  );
  const stripeMat = createAnimePaintMaterial(
    new THREE.Color(visual.stripeColor || spec.defaultStripeColor),
    paintFinish,
    track,
  );

  // 1. TAUT UNIFIED LOWER BODY HULL + ANIME CEL OUTLINES, CREASES & TRANSPARENT DECALS
  const hull = buildCrispHullGeometries(d, bp);
  const rightSideGeo = track(hull.rightSide);
  const leftSideGeo = track(hull.leftSide);

  const rightBody = new THREE.Mesh(rightSideGeo, bodyPaintMat);
  const leftBody = new THREE.Mesh(leftSideGeo, bodyPaintMat);
  const topDeck = new THREE.Mesh(track(hull.topDeck), bodyPaintMat);
  const frontFascia = new THREE.Mesh(track(hull.frontFascia), bodyPaintMat);
  const rearFascia = new THREE.Mesh(track(hull.rearFascia), bodyPaintMat);

  [rightBody, leftBody, topDeck, frontFascia, rearFascia].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    bodyGroup.add(m);
    // Razor-thin watertight anime outer contour
    addAnimeHullOutline(m, 0.0085, track);
  });

  // Crisp ink crease lines along deck edges, nose/tail transitions & side folds
  addAnimeCreaseLines(topDeck, 18, track, 0.85);
  addAnimeCreaseLines(frontFascia, 22, track, 0.9);
  addAnimeCreaseLines(rearFascia, 22, track, 0.9);
  addAnimeCreaseLines(rightBody, 28, track, 0.72);
  addAnimeCreaseLines(leftBody, 28, track, 0.72);

  // Layer transparent ink shutlines / fuel cap / badges crisply onto the painted flanks
  const rightDecal = new THREE.Mesh(rightSideGeo, decalRightMat);
  const leftDecal = new THREE.Mesh(leftSideGeo, decalLeftMat);
  rightDecal.renderOrder = 1;
  leftDecal.renderOrder = 1;
  bodyGroup.add(rightDecal, leftDecal);

  // Crisp physical shoulder crease ridge with thin ink contour
  hull.shoulderLines.forEach((sg) => {
    const ridge = new THREE.Mesh(track(sg), bodyPaintMat);
    addAnimeCreaseLines(ridge, 24, track, 0.78);
    bodyGroup.add(ridge);
  });

  // Recessed dark inner wheel well tubs + crisp dark anime arch lip ink rings framing the CNC wheels
  const wellMat = track(new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.DoubleSide }));
  const archInkMat = track(new THREE.MeshBasicMaterial({ color: 0x0b0e16, side: THREE.DoubleSide }));
  [d.frontWheelZ, d.rearWheelZ].forEach((wz) => {
    [-1, 1].forEach((side) => {
      const hw = planHalfWAtZ(wz, d, bp) * 0.99;
      const liner = new THREE.Mesh(
        track(
          new THREE.CylinderGeometry(d.archRadius + 0.002, d.archRadius + 0.002, 0.44, 22, 1, true, 0, Math.PI).rotateZ(
            Math.PI / 2,
          ),
        ),
        wellMat,
      );
      liner.position.set(side * (hw - 0.22), d.wheelRadius - 0.015, wz);
      bodyGroup.add(liner);

      // Thin outer ink arc outlining the wheel well cutout cleanly
      const inkRing = new THREE.Mesh(
        track(new THREE.RingGeometry(d.archRadius - 0.002, d.archRadius + 0.016, 26, 1, 0, Math.PI)),
        archInkMat,
      );
      inkRing.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      inkRing.position.set(side * (hw + 0.004), d.wheelRadius - 0.015, wz);
      bodyGroup.add(inkRing);

      const back = new THREE.Mesh(
        track(new THREE.CircleGeometry(d.archRadius + 0.002, 20, 0, Math.PI)),
        wellMat,
      );
      back.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      back.position.set(side * (hw - 0.43), d.wheelRadius - 0.015, wz);
      bodyGroup.add(back);
    });
  });

  // Solid dark underbody chassis floorpan
  const floorPan = new THREE.Mesh(
    track(new THREE.BoxGeometry(d.width * 0.82, 0.08, d.noseZ - d.tailZ - 0.26)),
    darkTrimMat,
  );
  floorPan.position.set(0, d.sillY + 0.01, (d.noseZ + d.tailZ) * 0.5);
  bodyGroup.add(floorPan);

  // Iconic Fusca sculpted bulging fenders + running boards + amber bullet blinkers + rear louvers
  const doorMidZ = (d.frontWheelZ + d.rearWheelZ) * 0.5;
  const doorSpanZ = d.frontWheelZ - d.rearWheelZ - d.archRadius * 1.48;
  if (bp.isBeetle) {
    [d.frontWheelZ, d.rearWheelZ].forEach((wz) => {
      [-1, 1].forEach((side) => {
        const shape = new THREE.Shape();
        shape.absarc(0, 0, d.archRadius + 0.16, Math.PI * 0.02, Math.PI * 0.98, false);
        shape.absarc(0, 0, d.archRadius - 0.005, Math.PI * 0.98, Math.PI * 0.02, true);
        shape.closePath();
        const fGeo = track(
          new THREE.ExtrudeGeometry(shape, {
            depth: 0.17,
            bevelEnabled: true,
            bevelThickness: 0.045,
            bevelSize: 0.032,
            bevelSegments: 3,
            curveSegments: 18,
          }),
        );
        fGeo.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
        const fMesh = new THREE.Mesh(fGeo, bodyPaintMat);
        const hw = planHalfWAtZ(wz, d, bp) * 0.93;
        fMesh.position.set(side * (hw - 0.02), d.wheelRadius - 0.015, wz);
        fMesh.castShadow = true;
        fMesh.receiveShadow = true;
        addAnimeHullOutline(fMesh, 0.0075, track);
        addAnimeCreaseLines(fMesh, 26, track, 0.85);
        bodyGroup.add(fMesh);
      });
    });
    // Amber torpedo turn signals
    [-1, 1].forEach((side) => {
      const blinker = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.026, 0.068, 6, 10).rotateX(Math.PI / 2)),
        track(new THREE.MeshBasicMaterial({ color: 0xf59e0b })),
      );
      blinker.position.set(side * (d.width * 0.45), d.wheelRadius + d.archRadius + 0.12, d.frontWheelZ + 0.12);
      bodyGroup.add(blinker);
    });
    // Rear engine deck cooling louver slats
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.012, 0.024)), darkTrimMat);
      slat.position.set(0, bp.upperY(-1.55 - i * 0.045) + 0.055, -1.55 - i * 0.045);
      slat.rotation.x = 0.35;
      bodyGroup.add(slat);
    }
  }

  // Running boards for Fusca 1967
  if (d.hasRunningBoards) {
    const rbLen = d.frontWheelZ - d.rearWheelZ - d.archRadius * 1.94;
    [-1, 1].forEach((side) => {
      const rb = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.046, rbLen)), darkTrimMat);
      rb.position.set(side * (d.width * 0.5 + 0.015), d.sillY + 0.025, doorMidZ);
      bodyGroup.add(rb);
      const rbTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.032, rbLen)), chromeMat);
      rbTrim.position.set(side * (d.width * 0.5 + 0.11), d.sillY + 0.025, doorMidZ);
      bodyGroup.add(rbTrim);
    });
  }

  // 2. FULL-HEIGHT TAUT 4-CORNER GREENHOUSE, SMOKED ANIME GLASS, PILLARS & INKED TRIM!
  const tintOpacity = visual.tint === 'dark' ? 0.96 : visual.tint === 'medium' ? 0.86 : 0.64;
  const glassTint = visual.tint === 'dark' ? 0xb8c8e8 : visual.tint === 'medium' ? 0xdbeafe : 0xffffff;
  const glassMat = track(
    new THREE.MeshBasicMaterial({
      map: getAnimeGlassTexture(),
      color: glassTint,
      transparent: true,
      opacity: tintOpacity,
      side: THREE.DoubleSide,
    }),
  );

  const roofMat = d.convertibleTop
    ? track(new THREE.MeshToonMaterial({ color: d.convertibleTop, gradientMap: getAnimeToonRamp('matte') }))
    : bodyPaintMat;

  const cabin = buildCrispCabin(bp);
  cabin.glassGeos.forEach((g) => {
    const gm = new THREE.Mesh(track(g), glassMat);
    gm.renderOrder = 2;
    addAnimeCreaseLines(gm, 18, track, 0.92);
    bodyGroup.add(gm);
  });

  const roofMesh = new THREE.Mesh(track(cabin.roofGeo), roofMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  addAnimeHullOutline(roofMesh, 0.0085, track);
  addAnimeCreaseLines(roofMesh, 18, track, 0.86);
  bodyGroup.add(roofMesh);

  cabin.pillars.forEach((p) => {
    const mat = p.matKind === 'dark' ? darkTrimMat : p.matKind === 'roof' ? roofMat : bodyPaintMat;
    const pm = new THREE.Mesh(track(p.geo), mat);
    pm.castShadow = true;
    addAnimeHullOutline(pm, 0.006, track);
    addAnimeCreaseLines(pm, 20, track, 0.92);
    bodyGroup.add(pm);
  });

  const winTrimMat = bp.cabin.chromeTrim ? chromeMat : darkTrimMat;
  cabin.trimGeos.forEach((tg) => bodyGroup.add(new THREE.Mesh(track(tg), winTrimMat)));

  if (cabin.softTopRibs.length > 0) {
    const ribMat = track(new THREE.MeshToonMaterial({ color: 0xd9d6cc, gradientMap: getAnimeToonRamp('matte') }));
    cabin.softTopRibs.forEach((rg) => bodyGroup.add(new THREE.Mesh(track(rg), ribMat)));
  }

  // Dark inner cabin base floor so zero asphalt peeks through windows
  bodyGroup.add(new THREE.Mesh(track(cabin.innerCabinGeo), darkTrimMat));

  // Interior bucket seats + dashboard + steering wheel
  const seatMat = track(new THREE.MeshToonMaterial({ color: 0x1a1e28, gradientMap: getAnimeToonRamp('matte') }));
  const seatZ = (bp.cabin.zRearTop + bp.cabin.zFrontTop) * 0.5 - 0.14;
  [-0.36, 0.36].forEach((sx) => {
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.44, 0.1)), seatMat);
    back.position.set(sx, bp.cabin.yBase + 0.1, seatZ);
    back.rotation.x = -0.22;
    bodyGroup.add(back);
    const headrest = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.14, 0.085)), seatMat);
    headrest.position.set(sx, bp.cabin.yBase + 0.36, seatZ - 0.05);
    bodyGroup.add(headrest);
  });
  const dash = new THREE.Mesh(
    track(new THREE.BoxGeometry(bp.cabin.hwBase * 1.78, 0.18, 0.34)),
    seatMat,
  );
  dash.position.set(0, bp.cabin.yBase + 0.02, bp.cabin.zFrontBase - 0.18);
  bodyGroup.add(dash);
  const wheelRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.125, 0.02, 8, 16)), darkTrimMat);
  wheelRing.position.set(-0.36, bp.cabin.yBase + 0.14, bp.cabin.zFrontBase - 0.36);
  wheelRing.rotation.x = -0.35;
  bodyGroup.add(wheelRing);

  // Crisp anime-inked side door mirrors OR classic Hakosuka fender mirrors
  [-1, 1].forEach((side) => {
    const s = side as 1 | -1;
    const mirror = buildCrispMirror(
      s,
      carId === 'fusca' || carId === 'chrysler' || carId === 'opala' ? chromeMat : bodyPaintMat,
      darkTrimMat,
      Boolean(bp.fenderMirrors),
      track,
    );
    mirror.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry.type === 'BoxGeometry') {
        addAnimeCreaseLines(child, 25, track, 0.92);
        addAnimeHullOutline(child, 0.0055, track);
      }
    });
    if (bp.fenderMirrors) {
      const fz = d.noseZ - 0.56;
      const hw = planHalfWAtZ(fz, d, bp) * sideCrossSectionFactor(0.95, bp.shoulderV);
      mirror.position.set(s * (hw - 0.08), bp.upperY(fz) + 0.02, fz);
    } else {
      const mz = bp.cabin.zFrontBase - 0.16;
      const hw = planHalfWAtZ(mz, d, bp) * sideCrossSectionFactor(0.95, bp.shoulderV);
      mirror.position.set(s * (hw - 0.01), bp.beltY + 0.01, mz);
    }
    bodyGroup.add(mirror);
  });

  // Crisp inked windshield wipers resting at cowl
  [-0.26, 0.26].forEach((wx) => {
    const wiper = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.018, 0.024)), darkTrimMat);
    wiper.position.set(wx, bp.upperY(bp.cabin.zFrontBase) + 0.028, bp.cabin.zFrontBase + 0.042);
    wiper.rotation.y = 0.09;
    addAnimeCreaseLines(wiper, 30, track, 0.95);
    bodyGroup.add(wiper);
  });

  // Roof rails for Fiat Uno Mille Way
  if (d.hasRoofRails) {
    const railLen = (bp.cabin.zFrontTop - bp.cabin.zRearTop) * 0.84;
    const railMidZ = (bp.cabin.zFrontTop + bp.cabin.zRearTop) * 0.5;
    [-bp.cabin.hwTop * 0.82, bp.cabin.hwTop * 0.82].forEach((rx) => {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.044, railLen)), darkTrimMat);
      rail.position.set(rx, bp.cabin.yRoof + 0.048, railMidZ);
      bodyGroup.add(rail);
    });
  }

  // 3. HOOD, LIVERY, SCOOPS, LOUVERS & SUPERCHARGER BLOWER
  const hoodZ0 = bp.cabin.zFrontBase + 0.06;
  const hoodZ1 = d.noseZ - bp.nosePullZ - 0.04;
  const hoodLen = Math.max(0.4, hoodZ1 - hoodZ0);
  const hoodMidZ = (hoodZ0 + hoodZ1) * 0.5;
  const hoodY0 = bp.upperY(hoodZ0) + bp.deckCrownY;
  const hoodY1 = bp.upperY(hoodZ1) + bp.deckCrownY;
  const hoodMidY = (hoodY0 + hoodY1) * 0.5;
  const hoodPitch = Math.atan2(hoodY0 - hoodY1, hoodLen);
  const hoodStyle = visual.hoodStyle ?? 'stock';

  const makeHoodOverlay = (wFrac: number, lenScale: number, mat: THREE.Material, yLift = 0.008) => {
    const zStart = THREE.MathUtils.lerp(hoodZ0, hoodZ1, (1 - lenScale) * 0.5);
    const zEnd = THREE.MathUtils.lerp(hoodZ0, hoodZ1, 1 - (1 - lenScale) * 0.5);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const sx = 8;
    const sz = 8;
    for (let iz = 0; iz <= sz; iz++) {
      const vz = iz / sz;
      const z = THREE.MathUtils.lerp(zStart, zEnd, vz);
      const yBase = bp.upperY(z) + yLift;
      const hwFull = planHalfWAtZ(z, d, bp) * sideCrossSectionFactor(1, bp.shoulderV);
      for (let ix = 0; ix <= sx; ix++) {
        const vx = ix / sx;
        const x = (vx * 2 - 1) * hwFull * wFrac;
        const xf = Math.min(1, Math.abs(x) / Math.max(0.1, hwFull));
        pos.push(x, yBase + (1 - xf * xf) * bp.deckCrownY, z);
        uv.push(vx, vz);
      }
    }
    const row = sx + 1;
    for (let iz = 0; iz < sz; iz++) {
      for (let ix = 0; ix < sx; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = (iz + 1) * row + ix;
        const e = c + 1;
        idx.push(a, c, b, c, e, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(track(g), mat);
  };

  if (visual.livery === 'double') {
    const rLen = (bp.cabin.zFrontTop - bp.cabin.zRearTop) * 0.94;
    const rMidZ = (bp.cabin.zFrontTop + bp.cabin.zRearTop) * 0.5;
    [-0.17, 0.17].forEach((ox) => {
      const hs = makeHoodOverlay(0.11, 0.96, stripeMat, 0.009);
      hs.position.x = ox;
      bodyGroup.add(hs);
      const rs = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.015, rLen)), stripeMat);
      rs.position.set(ox, bp.cabin.yRoof + bp.cabin.roofCrownY + 0.016, rMidZ);
      bodyGroup.add(rs);
    });
  } else if (visual.livery === 'hood') {
    bodyGroup.add(makeHoodOverlay(0.76, 0.96, darkTrimMat, 0.01));
  }

  if (hoodStyle === 'carbon') {
    bodyGroup.add(makeHoodOverlay(0.84, 0.98, carbonMat, 0.012));
  } else if (hoodStyle === 'scoop') {
    const sc = new THREE.Mesh(track(buildHoodScoopGeo(0.46, hoodLen * 0.54, 0.12)), darkTrimMat);
    sc.position.set(0, hoodMidY - 0.008, hoodMidZ - 0.04);
    sc.rotation.x = hoodPitch;
    sc.castShadow = true;
    addAnimeHullOutline(sc, 0.006, track);
    addAnimeCreaseLines(sc, 20, track, 0.92);
    bodyGroup.add(sc);
    const hole = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.42, 0.085)),
      track(new THREE.MeshBasicMaterial({ color: 0x030408 })),
    );
    hole.position.set(0, hoodMidY + 0.052, hoodMidZ + hoodLen * 0.24);
    hole.rotation.x = hoodPitch;
    bodyGroup.add(hole);
  } else if (hoodStyle === 'vented') {
    bodyGroup.add(makeHoodOverlay(0.82, 0.96, carbonMat, 0.012));
    [-0.26, 0.26].forEach((ox) => {
      for (let i = 0; i < 3; i++) {
        const lz = hoodMidZ - 0.16 + i * 0.16;
        const ly = bp.upperY(lz) + bp.deckCrownY + 0.02;
        const louver = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.02, 0.072)), darkTrimMat);
        louver.position.set(ox, ly, lz);
        louver.rotation.x = hoodPitch - 0.26;
        addAnimeCreaseLines(louver, 25, track, 0.94);
        bodyGroup.add(louver);
      }
    });
  }

  // Turbo >= 3 chrome supercharger blower
  if (upgrades.turbo >= 3) {
    const blower = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.18, 0.44)), chromeMat);
    blower.position.set(0, hoodMidY + 0.1, hoodMidZ - 0.06);
    blower.rotation.x = hoodPitch * 0.35;
    blower.castShadow = true;
    bodyGroup.add(blower);
    const flap = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32, 0.075, 0.032)),
      track(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    );
    flap.position.set(0, hoodMidY + 0.145, hoodMidZ + 0.17);
    bodyGroup.add(flap);
  }

  // 4. FLUSH-FITTED FRONT & REAR FASCIA (Recessed Honeycomb Grille + Starburst Headlights + Taillights)
  const frontTopY = bp.upperY(d.noseZ);
  const grilleW = d.hasWideGrille ? d.width * 0.78 : d.width * 0.44;
  const grilleH = d.hasWideGrille ? 0.2 : 0.17;
  const grille = new THREE.Mesh(
    track(new THREE.BoxGeometry(grilleW, grilleH, 0.045)),
    track(new THREE.MeshBasicMaterial({ map: texSet.grilleMap })),
  );
  grille.position.set(0, bp.headlightY, fasciaZAtX(0, true, d, bp) + 0.016);
  addAnimeCreaseLines(grille, 28, track, 0.95);
  bodyGroup.add(grille);

  // Subtle recessed lower air dam intake flanking license plate on all 5 models (Initial D fascia richness!)
  const airDamW = d.width * 0.68;
  const airDam = new THREE.Mesh(
    track(new THREE.BoxGeometry(airDamW, 0.105, 0.036)),
    track(new THREE.MeshBasicMaterial({ color: 0x090c14 })),
  );
  airDam.position.set(0, d.sillY + 0.1, fasciaZAtX(0, true, d, bp) + 0.032);
  addAnimeCreaseLines(airDam, 30, track, 0.9);
  bodyGroup.add(airDam);

  // Subtle horizontal ink louver bar inside lower air dam
  const damBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(airDamW * 0.92, 0.018, 0.042)),
    darkTrimMat,
  );
  damBar.position.set(0, d.sillY + 0.1, fasciaZAtX(0, true, d, bp) + 0.034);
  bodyGroup.add(damBar);

  const headlightGlows: THREE.Sprite[] = [];
  const headlightFlares: HeadlightFlareRef[] = [];
  const headMat = track(new THREE.MeshBasicMaterial({ map: texSet.headlightMap }));
  const tailMat = track(new THREE.MeshBasicMaterial({ map: texSet.taillightMap }));

  [-1, 1].forEach((side) => {
    const s = side as 1 | -1;
    const hx = s * (d.width * (bp.isBeetle ? 0.37 : 0.31));
    const hy = bp.headlightY;
    const hz = fasciaZAtX(hx, true, d, bp) + 0.018;
    const hYaw = s * 0.12;

    if (d.roundHeadlights) {
      const bezel = new THREE.Mesh(track(new THREE.TorusGeometry(0.112, 0.02, 10, 22)), chromeMat);
      bezel.position.set(hx, hy, hz + 0.014);
      bezel.rotation.y = hYaw;
      addAnimeHullOutline(bezel, 0.0055, track);
      bodyGroup.add(bezel);
      const bucket = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.118, 0.125, 0.09, 20).rotateX(Math.PI / 2)),
        chromeMat,
      );
      bucket.position.set(hx, hy, hz - 0.02);
      bucket.rotation.y = hYaw;
      bodyGroup.add(bucket);
      const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.104, 20)), headMat);
      lens.position.set(hx, hy, hz + 0.024);
      lens.rotation.y = hYaw;
      bodyGroup.add(lens);
    } else {
      const bezel = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.145, 0.05)), darkTrimMat);
      bezel.position.set(hx, hy, hz);
      bezel.rotation.y = hYaw;
      addAnimeCreaseLines(bezel, 28, track, 0.95);
      bodyGroup.add(bezel);
      const lens = new THREE.Mesh(track(new THREE.PlaneGeometry(0.285, 0.12)), headMat);
      lens.position.set(hx, hy, hz + 0.028);
      lens.rotation.y = hYaw;
      bodyGroup.add(lens);
    }

    // Intense layered multi-ray anime starburst headlight flare!
    const baseMainScale = d.roundHeadlights ? 1.48 : 1.72;
    const baseGlintScale = d.roundHeadlights ? 1.02 : 1.18;

    const hFlare = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: sprites.headlight,
          color: 0xffffff,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    hFlare.scale.set(baseMainScale, baseMainScale * 0.72, 1);
    hFlare.position.set(hx, hy, hz + 0.14);
    hFlare.renderOrder = 6;
    bodyGroup.add(hFlare);
    headlightGlows.push(hFlare);

    const hGlint = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: sprites.headlightGlint,
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    hGlint.scale.set(baseGlintScale, baseGlintScale, 1);
    hGlint.position.set(hx, hy, hz + 0.16);
    hGlint.renderOrder = 7;
    bodyGroup.add(hGlint);
    headlightGlows.push(hGlint);

    headlightFlares.push({
      main: hFlare,
      glint: hGlint,
      baseMainScale,
      baseGlintScale,
      baseMainOpacity: 0.94,
      baseGlintOpacity: 0.68,
      phaseOffset: s > 0 ? 0.0 : 1.7,
    });

    // Translucent volumetric headlight beam cone onto dark Brazilian asphalt
    const beam = new THREE.Mesh(
      track(new THREE.ConeGeometry(1.05, 6.8, 14, 1, true).rotateX(-Math.PI / 2)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xeef6ff,
          transparent: true,
          opacity: 0.055,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    beam.position.set(hx, 0.4, d.noseZ + 3.4);
    bodyGroup.add(beam);

    // Flush Rear Taillight Housing with dark ink framing
    const tx = s * (d.width * 0.31);
    const ty = bp.taillightY;
    const tz = fasciaZAtX(tx, false, d, bp) - 0.018;
    const tYaw = Math.PI - s * 0.12;

    const tlBezel = new THREE.Mesh(
      track(new THREE.BoxGeometry(carId === 'opala' ? 0.38 : 0.34, 0.15, 0.05)),
      darkTrimMat,
    );
    tlBezel.position.set(tx, ty, tz);
    tlBezel.rotation.y = tYaw;
    addAnimeCreaseLines(tlBezel, 28, track, 0.95);
    bodyGroup.add(tlBezel);
    const tlLens = new THREE.Mesh(
      track(new THREE.PlaneGeometry(carId === 'opala' ? 0.345 : 0.305, 0.12)),
      tailMat,
    );
    tlLens.position.set(tx, ty, tz - 0.028);
    tlLens.rotation.y = tYaw;
    bodyGroup.add(tlLens);

    const tGlow = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: sprites.tail,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    tGlow.scale.set(0.88, 0.58, 1);
    tGlow.position.set(tx, ty, tz - 0.12);
    bodyGroup.add(tGlow);
  });

  // Gol GTI fog lamps inside lower bumper
  if (carId === 'gol') {
    [-0.44, 0.44].forEach((fx) => {
      const fog = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.19, 0.08, 0.035)),
        track(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
      );
      fog.position.set(fx, d.bumperY + 0.01, fasciaZAtX(fx, true, d, bp) + 0.095);
      bodyGroup.add(fog);
    });
  }

  // Chrysler fender antenna
  if (d.hasAntenna) {
    const ant = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.01, 0.86, 6)), chromeMat);
    ant.position.set(-d.width * 0.41, frontTopY + 0.42, d.noseZ - 0.44);
    ant.rotation.x = -0.14;
    bodyGroup.add(ant);
  }

  // 5. BEVELED WRAP-AROUND BUMPERS (ExtrudeGeometry!), CHIN SPLITTER, OIL COOLER & AERO
  const bumperBaseMat =
    carId === 'fusca' || carId === 'chrysler' || carId === 'opala'
      ? chromeMat
      : carId === 'uno'
      ? darkTrimMat
      : bodyPaintMat;

  const frontBumper = visual.frontBumper ?? 'stock';
  const fBump = new THREE.Mesh(
    track(buildSculptedBumperGeo(d, bp, true, bp.bumperH, 0.04, 0.09, 0.11)),
    bumperBaseMat,
  );
  fBump.castShadow = true;
  addAnimeHullOutline(fBump, 0.007, track);
  addAnimeCreaseLines(fBump, 26, track, 0.88);
  bodyGroup.add(fBump);

  if (carId === 'fusca') {
    [-0.44, 0.44].forEach((ox) => {
      const ov = new THREE.Mesh(track(new THREE.BoxGeometry(0.052, 0.2, 0.068)), chromeMat);
      ov.position.set(ox, d.bumperY + 0.05, fasciaZAtX(ox, true, d, bp) + 0.09);
      bodyGroup.add(ov);
    });
  }

  if (frontBumper === 'lip' || frontBumper === 'sport' || frontBumper === 'drift') {
    const lipGeo = track(buildSculptedBumperGeo(d, bp, true, 0.036, 0.06, 0.14, 0.14));
    const lip = new THREE.Mesh(lipGeo, frontBumper === 'lip' ? carbonMat : darkTrimMat);
    lip.position.y = d.sillY - d.bumperY - 0.015;
    addAnimeHullOutline(lip, 0.006, track);
    addAnimeCreaseLines(lip, 26, track, 0.9);
    bodyGroup.add(lip);

    // Hakosuka-style thin aluminum splitter strut rods
    [-0.36, 0.36].forEach((sx) => {
      const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 6)), chromeMat);
      rod.position.set(sx, d.sillY + 0.045, fasciaZAtX(sx, true, d, bp) + 0.095);
      rod.rotation.x = 0.2;
      bodyGroup.add(rod);
    });

    if (frontBumper === 'sport' || frontBumper === 'drift') {
      const icHousing = new THREE.Mesh(track(new THREE.BoxGeometry(d.width * 0.46, 0.14, 0.06)), darkTrimMat);
      icHousing.position.set(0, d.sillY + 0.06, fasciaZAtX(0, true, d, bp) + 0.045);
      bodyGroup.add(icHousing);
      const ic = new THREE.Mesh(track(new THREE.BoxGeometry(d.width * 0.41, 0.11, 0.05)), chromeMat);
      ic.position.set(0, d.sillY + 0.06, fasciaZAtX(0, true, d, bp) + 0.06);
      bodyGroup.add(ic);

      if (frontBumper === 'drift') {
        [-1, 1].forEach((side) => {
          const can = new THREE.Mesh(track(buildAirfoilBladeGeo(0.22, 0.15, 0.014)), carbonMat);
          can.position.set(side * (d.width * 0.48), d.bumperY + 0.04, fasciaZAtX(d.width * 0.46, true, d, bp) - 0.04);
          can.rotation.z = side * -0.28;
          can.rotation.y = side * 0.42;
          bodyGroup.add(can);
        });
      }
    }
  }

  const rearBumper = visual.rearBumper ?? 'stock';
  const rBump = new THREE.Mesh(
    track(buildSculptedBumperGeo(d, bp, false, bp.bumperH, 0.04, 0.09, 0.11)),
    bumperBaseMat,
  );
  rBump.castShadow = true;
  addAnimeHullOutline(rBump, 0.007, track);
  addAnimeCreaseLines(rBump, 26, track, 0.88);
  bodyGroup.add(rBump);

  if (rearBumper === 'diffuser' || rearBumper === 'sport') {
    const diff = new THREE.Mesh(
      track(buildSculptedBumperGeo(d, bp, false, 0.09, 0.015, 0.08, 0.1)),
      carbonMat,
    );
    diff.position.y = d.sillY - d.bumperY + 0.025;
    bodyGroup.add(diff);
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.12, 0.18)), darkTrimMat);
      fin.position.set(i * 0.22, d.sillY + 0.02, fasciaZAtX(i * 0.22, false, d, bp) - 0.06);
      bodyGroup.add(fin);
    }
  } else if (rearBumper === 'drag') {
    const chute = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.36, 0.22, 0.2)),
      track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.52 })),
    );
    chute.position.set(0, d.bumperY + 0.22, d.tailZ - 0.18);
    bodyGroup.add(chute);
    [-0.4, 0.4].forEach((ox) => {
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.04, 0.82)), chromeMat);
      bar.position.set(ox, 0.22, d.tailZ - 0.42);
      bar.rotation.x = 0.07;
      bodyGroup.add(bar);
      const mini = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 16).rotateZ(Math.PI / 2)),
        darkTrimMat,
      );
      mini.position.set(ox, 0.17, d.tailZ - 0.81);
      bodyGroup.add(mini);
    });
  }

  // Crisp Low-Profile Side Skirt Aero Blades
  const sideSkirt = visual.sideSkirt ?? 'none';
  if (sideSkirt !== 'none') {
    const skW = sideSkirt === 'wide' ? 0.1 : sideSkirt === 'sport' ? 0.07 : 0.045;
    const skH = sideSkirt === 'wide' ? 0.11 : 0.08;
    const skMat = sideSkirt === 'wide' ? carbonMat : darkTrimMat;
    [-1, 1].forEach((side) => {
      const hw = planHalfWAtZ(doorMidZ, d, bp) * sideCrossSectionFactor(0.05, bp.shoulderV);
      const sk = new THREE.Mesh(track(new THREE.BoxGeometry(skW, skH, doorSpanZ + 0.06)), skMat);
      sk.position.set(side * (hw + skW * 0.4), d.sillY + 0.035, doorMidZ);
      addAnimeHullOutline(sk, 0.0055, track);
      addAnimeCreaseLines(sk, 25, track, 0.9);
      bodyGroup.add(sk);
      const lip = new THREE.Mesh(track(new THREE.BoxGeometry(skW + 0.03, 0.022, doorSpanZ + 0.08)), darkTrimMat);
      lip.position.set(side * (hw + skW * 0.55), d.sillY - 0.015, doorMidZ);
      addAnimeCreaseLines(lip, 28, track, 0.92);
      bodyGroup.add(lip);
    });
  }

  // Flat-Flanged Beveled Riveted Overfender Flares (with crisp anime contour lines!)
  const showFlares = d.hasFlares || sideSkirt === 'wide' || sideSkirt === 'sport';
  if (showFlares && !bp.isBeetle) {
    const flareMat = carId === 'opala' || carId === 'gol' || sideSkirt === 'wide' ? matteFlareMat : darkTrimMat;
    [-1, 1].forEach((side) => {
      [d.frontWheelZ, d.rearWheelZ].forEach((wz) => {
        const fg = buildCrispOverfenderGroup(
          d,
          bp,
          side as 1 | -1,
          wz,
          flareMat,
          chromeMat,
          sideSkirt === 'wide',
          track,
        );
        fg.children.forEach((child) => {
          if (child instanceof THREE.Mesh && child.geometry.type === 'ExtrudeGeometry') {
            addAnimeHullOutline(child, 0.0055, track);
            addAnimeCreaseLines(child, 28, track, 0.88);
          }
        });
        bodyGroup.add(fg);
      });
    });
  }

  // Airfoil Rear Spoiler / Crisp Ducktail Lip
  const rearDeckY = bp.upperY(d.tailZ + 0.14) + bp.deckCrownY;
  if (visual.spoiler === 'lip') {
    const duck = new THREE.Mesh(
      track(buildDucktailGeo(d.width * 0.84)),
      carId === 'opala' ? matteFlareMat : bodyPaintMat,
    );
    duck.position.set(0, rearDeckY - 0.015, d.tailZ + 0.14);
    duck.castShadow = true;
    addAnimeHullOutline(duck, 0.0065, track);
    addAnimeCreaseLines(duck, 24, track, 0.9);
    bodyGroup.add(duck);
  } else if (visual.spoiler === 'gt' || visual.spoiler === 'drag') {
    const isDrag = visual.spoiler === 'drag';
    const wy = isDrag ? bp.cabin.yRoof + 0.08 : rearDeckY + 0.42;
    const wz = d.tailZ + 0.14;
    const ww = d.width + (isDrag ? 0.16 : 0.08);
    const blade = new THREE.Mesh(
      track(buildAirfoilBladeGeo(ww, isDrag ? 0.34 : 0.25, 0.03)),
      isDrag ? carbonMat : bodyPaintMat,
    );
    blade.position.set(0, wy, wz);
    blade.rotation.x = 0.1;
    blade.castShadow = true;
    addAnimeHullOutline(blade, 0.006, track);
    addAnimeCreaseLines(blade, 24, track, 0.9);
    bodyGroup.add(blade);
    [-1, 1].forEach((side) => {
      const end = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.022, isDrag ? 0.26 : 0.19, isDrag ? 0.4 : 0.3)),
        darkTrimMat,
      );
      end.position.set(side * (ww * 0.5), wy, wz - 0.01);
      addAnimeCreaseLines(end, 28, track, 0.95);
      bodyGroup.add(end);
      const stH = wy - (rearDeckY - 0.02);
      const strut = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, stH, 0.1)), darkTrimMat);
      strut.position.set(side * (d.width * 0.28), rearDeckY - 0.02 + stH * 0.5, wz + 0.06);
      strut.rotation.x = -0.22;
      addAnimeCreaseLines(strut, 28, track, 0.95);
      bodyGroup.add(strut);
    });
  }

  // Mercosul License Plates mounted flush with thin dark frames (cached texture — do not track)
  const plateTex = createPlateTexture(visual.plate || spec.plate);
  const plateMat = track(new THREE.MeshBasicMaterial({ map: plateTex }));
  const fp = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.145, 0.02)), plateMat);
  fp.position.set(0, d.bumperY + 0.015, fasciaZAtX(0, true, d, bp) + 0.11);
  bodyGroup.add(fp);
  const rp = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.145, 0.02)), plateMat);
  rp.position.set(0, bp.taillightY, fasciaZAtX(0, false, d, bp) - 0.032);
  rp.rotation.y = Math.PI;
  bodyGroup.add(rp);

  // Exhaust Pipes & Nitro / Backfire Flame Cones
  const flames: THREE.Mesh[] = [];
  const exXs = visual.exhaust === 'dual' ? [-d.width * 0.28, d.width * 0.28] : [d.width * 0.28];
  const exLen = visual.exhaust === 'straight' ? 0.5 : 0.3;
  const exR = visual.exhaust === 'straight' ? 0.066 : 0.048;
  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  exXs.forEach((ox) => {
    const zStart = fasciaZAtX(ox, false, d, bp);
    const pipe = new THREE.Mesh(
      track(new THREE.CylinderGeometry(exR, exR * 0.88, exLen, 16).rotateX(Math.PI / 2)),
      chromeMat,
    );
    pipe.position.set(ox, 0.24, zStart - exLen * 0.32);
    if (visual.exhaust === 'straight') pipe.rotation.x = -0.18;
    bodyGroup.add(pipe);

    const inner = new THREE.Mesh(
      track(new THREE.CircleGeometry(exR * 0.72, 12)),
      track(new THREE.MeshBasicMaterial({ color: 0x05060a })),
    );
    inner.position.set(ox, 0.24, zStart - exLen * 0.82 - 0.004);
    inner.rotation.y = Math.PI;
    bodyGroup.add(inner);

    const flame = new THREE.Mesh(
      track(new THREE.ConeGeometry(exR * 1.42, 0.9, 10).rotateX(-Math.PI / 2)),
      flameMat,
    );
    flame.position.set(ox, 0.25, zStart - exLen * 0.82 - 0.4);
    flame.visible = false;
    bodyGroup.add(flame);
    flames.push(flame);
  });

  // 6. 4 HIGH-DETAIL SPINNING 3D SPORTY WHEELS (front wheels mounted on steering pivots!)
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelOffsetX = d.width * 0.455 + (visual.sideSkirt === 'wide' ? 0.036 : 0);
  const wheelCoords: [number, number, boolean, boolean][] = [
    [-wheelOffsetX, d.frontWheelZ, false, true],
    [wheelOffsetX, d.frontWheelZ, true, true],
    [-wheelOffsetX, d.rearWheelZ, false, false],
    [wheelOffsetX, d.rearWheelZ, true, false],
  ];
  wheelCoords.forEach(([wx, wz, isLeft, isFront]) => {
    const wheel = buildDetailedWheel({
      carId,
      radius: d.wheelRadius,
      width: d.wheelWidth,
      style: visual.wheel,
      wheelColor: visual.wheelColor,
      tireTreadMap: texSet.tireTreadMap,
      tireSideMap: texSet.tireSideMap,
      rotorMap: texSet.rotorMap,
      isLeftSide: isLeft,
      track,
    });
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, d.wheelRadius, wz);
      pivot.add(wheel);
      group.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wx, d.wheelRadius, wz);
      group.add(wheel);
    }
    wheels.push(wheel);
  });

  // 7. UNDERGLOW NEON POOL & SOFT CONTACT SHADOW
  const neonHex = visual.neonColor || '';
  const hasNeon = Boolean(neonHex);
  const underglowMat = track(
    new THREE.MeshBasicMaterial({
      map: sprites.underglow,
      color: hasNeon ? new THREE.Color(neonHex) : new THREE.Color(0x000000),
      transparent: true,
      opacity: hasNeon ? 0.88 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const underglowMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(d.width + 1.55, d.noseZ - d.tailZ + 1.5)),
    underglowMat,
  );
  underglowMesh.rotation.x = -Math.PI / 2;
  underglowMesh.position.set(0, 0.028, (d.noseZ + d.tailZ) * 0.5);
  underglowMesh.visible = hasNeon;
  group.add(underglowMesh);

  let underglowLight: THREE.PointLight | null = null;
  if (withNeonPointLight) {
    // Keep the point light permanently attached so toggling neon never triggers shader recompilation
    underglowLight = new THREE.PointLight(
      hasNeon ? new THREE.Color(neonHex) : new THREE.Color(0x000000),
      hasNeon ? 2.8 : 0,
      5.5,
      1.5,
    );
    underglowLight.position.set(0, 0.25, 0);
    group.add(underglowLight);
  }

  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(d.width + 0.9, d.noseZ - d.tailZ + 0.9)),
    track(new THREE.MeshBasicMaterial({ map: sprites.shadow, transparent: true, opacity: 0.86, depthWrite: false })),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.018, (d.noseZ + d.tailZ) * 0.5);
  group.add(contactShadow);

  const applyPaintHex = (mat: THREE.MeshToonMaterial, hex: string) => {
    mat.color.set(hex);
    const uniform = mat.userData.animeBaseColor as { value: THREE.Color } | undefined;
    if (uniform?.value) {
      uniform.value.set(hex);
    }
  };

  return {
    group,
    bodyGroup,
    wheels,
    frontWheelPivots,
    flames,
    headlightGlows,
    headlightFlares,
    underglowMesh,
    underglowLight,
    setPaintColor: (hex: string) => {
      applyPaintHex(bodyPaintMat, hex || spec.defaultColor);
    },
    setStripeColor: (hex: string) => {
      applyPaintHex(stripeMat, hex || spec.defaultStripeColor);
    },
    setWindowTint: (tint: WindowTint) => {
      glassMat.opacity = tint === 'dark' ? 0.96 : tint === 'medium' ? 0.86 : 0.64;
      glassMat.color.setHex(tint === 'dark' ? 0xb8c8e8 : tint === 'medium' ? 0xdbeafe : 0xffffff);
    },
    setPlate: (plate: string) => {
      const nextTex = createPlateTexture(plate || spec.plate);
      if (plateMat.map !== nextTex) {
        plateMat.map = nextTex;
        plateMat.needsUpdate = true;
      }
    },
    setNeonColor: (hex: string) => {
      const active = Boolean(hex);
      underglowMesh.visible = active;
      underglowMat.opacity = active ? 0.88 : 0;
      if (active) {
        underglowMat.color.set(hex);
      }
      if (underglowLight) {
        underglowLight.intensity = active ? 2.8 : 0;
        if (active) {
          underglowLight.color.set(hex);
        }
      }
    },
    dispose: () => {
      disposables.forEach((item) => item.dispose());
    },
  };
}
