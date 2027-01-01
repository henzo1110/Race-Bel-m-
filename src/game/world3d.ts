import * as THREE from 'three';
import {
  addInkOutline,
  createCheckeredTexture,
  createGlowTexture,
  createTurntableDeckTexture,
  getToonRamp3,
} from './animeTextures';
import {
  createBayWaterTexture,
  createBuildingFacadeTexture,
  createCurbTexture,
  createHighwaySignTexture,
  createRealisticAsphaltTextures,
  createRoadLightPoolTexture,
  createTwilightSkyTexture,
} from './worldTextures';

export interface HighwayWorldHandle {
  group: THREE.Group;
  setSideViewMask: (sideMode: boolean) => void;
  update: (
    dt: number,
    scrollMeters: number,
    speedMs: number,
    treeStep: number,
    distance: number,
    isRacing: boolean,
  ) => void;
  dispose: () => void;
}

export interface GarageWorldHandle {
  group: THREE.Group;
  turntable: THREE.Group;
  carMount: THREE.Group;
  setNeonColor: (hex: string) => void;
  triggerFlash: () => void;
  update: (dt: number, time: number, autoRotate?: boolean) => void;
  dispose: () => void;
}

function seededWorldRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Builds a detailed tropical Belém Royal Palm tree (curved trunk + arched fronds). */
function buildPalmTree(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const h = 7.2 * scale;
  const trunk = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16 * scale, 0.3 * scale, h, 8)),
    trunkMat,
  );
  trunk.position.y = h * 0.5;
  trunk.rotation.z = 0.04;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(-0.18 * scale, h - 0.1 * scale, 0);
  const frondGeo = track(new THREE.BoxGeometry(0.58 * scale, 0.08 * scale, 2.9 * scale));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const fPivot = new THREE.Group();
    fPivot.rotation.y = a;
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.position.set(0, 0.1 * scale, 1.35 * scale);
    frond.rotation.x = 0.42 + (i % 2) * 0.14;
    fPivot.add(frond);
    crown.add(fPivot);
  }
  g.add(crown);
  return g;
}

/** Creates the cinematic twilight Belém do Pará wet expressway with 3D cityscape, bay & bridge. */
export function buildHighwayWorld(maxAnisotropy: number): HighwayWorldHandle {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rand = seededWorldRand(1967);
  const rightMaskParts: THREE.Object3D[] = [];

  // 1. 360° CINEMATIC TWILIGHT SKY DOME (Sunset Amber Horizon -> Violet -> Deep Cobalt!)
  const skyTex = track(createTwilightSkyTexture());
  const skyDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(280, 32, 20)),
    track(
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  skyDome.rotation.y = Math.PI * 0.62; // Place glowing golden dusk sun ahead-left over the bay!
  group.add(skyDome);

  // Warm sunset horizon glow sprite piercing above the distant bay skyline
  const sunGlowTex = track(createGlowTexture('rgba(255,244,204,0.95)', 'rgba(251,146,60,0.48)'));
  const sunDisc = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: sunGlowTex,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  sunDisc.scale.set(95, 65, 1);
  sunDisc.position.set(-44, 18, 235);
  group.add(sunDisc);

  // 2. REALISTIC WET DUSK PBR ASPHALT HIGHWAY (Albedo + Roughness Puddles + Aggregate Bump!)
  const { map: roadMap, roughnessMap: roadRough, bumpMap: roadBump } =
    createRealisticAsphaltTextures(maxAnisotropy);
  track(roadMap);
  track(roadRough);
  track(roadBump);

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadMap,
      roughnessMap: roadRough,
      bumpMap: roadBump,
      bumpScale: 0.022,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.04,
    }),
  );
  const road = new THREE.Mesh(track(new THREE.PlaneGeometry(11.8, 300)), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, 96);
  road.receiveShadow = true;
  group.add(road);

  // Paved concrete outer shoulders & sidewalks (zero void edge!)
  const shoulderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x363b4b,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  [-7.6, 7.6].forEach((sx) => {
    const sh = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.14, 300)), shoulderMat);
    sh.position.set(sx, -0.05, 96);
    sh.receiveShadow = true;
    group.add(sh);
    if (sx > 0) rightMaskParts.push(sh);
  });

  // Painted red-and-white racing curbs hugging both road edges
  const curbTex = track(createCurbTexture(maxAnisotropy));
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.68,
      metalness: 0.1,
    }),
  );
  [-5.92, 5.92].forEach((cx) => {
    const curb = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.12, 300)), curbMat);
    curb.position.set(cx, 0.03, 96);
    curb.receiveShadow = true;
    group.add(curb);
    if (cx > 0) rightMaskParts.push(curb);
  });

  // Glowing reflective amber/white cat's-eye road studs (tachões) scrolling fast!
  const studCount = 44;
  const studSpacing = 6.2;
  const studGeo = track(new THREE.BoxGeometry(0.14, 0.045, 0.24));
  const studWhiteMat = track(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  const studAmberMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const studs: THREE.Group[] = [];
  for (let i = 0; i < studCount; i++) {
    const sg = new THREE.Group();
    const sMid = new THREE.Mesh(studGeo, studWhiteMat);
    sMid.position.set(0, 0.022, 0);
    sg.add(sMid);
    const sL = new THREE.Mesh(studGeo, studAmberMat);
    sL.position.set(-5.38, 0.022, 0);
    sg.add(sL);
    const sR = new THREE.Mesh(studGeo, studAmberMat);
    sR.position.set(5.38, 0.022, 0);
    sg.add(sR);
    sg.position.z = -24 + i * studSpacing;
    group.add(sg);
    studs.push(sg);
  }

  // Broad terrain & waterfront esplanade planes (zero dark limbo gaps!)
  const landMat = track(new THREE.MeshStandardMaterial({ color: 0x202331, roughness: 0.92 }));
  const rightGround = new THREE.Mesh(track(new THREE.PlaneGeometry(180, 340)), landMat);
  rightGround.rotation.x = -Math.PI / 2;
  rightGround.position.set(96, -0.08, 96);
  group.add(rightGround);
  rightMaskParts.push(rightGround);

  // Shimmering Baía do Guajará dusk water stretching to far horizon (LEFT side)
  const waterTex = track(createBayWaterTexture(maxAnisotropy));
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      map: waterTex,
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.68,
      envMapIntensity: 1.55,
    }),
  );
  const water = new THREE.Mesh(track(new THREE.PlaneGeometry(185, 360)), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(-101, -0.22, 102);
  group.add(water);

  // Concrete Jersey safety barriers + steel top guardrails
  const jerseyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x646b7d, roughness: 0.78, metalness: 0.12 }),
  );
  const steelRailMat = track(
    new THREE.MeshStandardMaterial({ color: 0xaab4c4, metalness: 0.78, roughness: 0.28 }),
  );
  [-6.45, 6.45].forEach((bx) => {
    const barrier = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.78, 300)), jerseyMat);
    barrier.position.set(bx, 0.39, 96);
    barrier.receiveShadow = true;
    group.add(barrier);

    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.18, 300)), steelRailMat);
    rail.position.set(bx, 0.96, 96);
    group.add(rail);

    if (bx > 0) rightMaskParts.push(barrier, rail);
  });

  // Reflective hazard posts scrolling along both barriers
  const refGeo = track(new THREE.BoxGeometry(0.12, 0.42, 0.14));
  const refPostMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
  const refGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xfb923c }));
  const barrierPosts: THREE.Mesh[] = [];
  const bpCount = 34;
  const bpSpacing = 8;
  for (let i = 0; i < bpCount; i++) {
    [-6.35, 6.35].forEach((px) => {
      const pm = new THREE.Mesh(refGeo, refPostMat);
      pm.position.set(px, 0.92, -24 + i * bpSpacing);
      const tab = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.12, 0.08)), refGlowMat);
      tab.position.y = 0.08;
      pm.add(tab);
      group.add(pm);
      barrierPosts.push(pm);
      if (px > 0) rightMaskParts.push(pm);
    });
  }

  // 3. DOUBLE-ARM HIGHWAY STREETLAMPS + WARM GOLDEN POOLS ON WET ASPHALT!
  const lampPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x343d50, metalness: 0.72, roughness: 0.34 }));
  const lampBulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffe8a3 }));
  const lampHaloTex = track(createGlowTexture('rgba(255,232,165,0.95)', 'rgba(251,146,60,0.45)'));
  const poolTex = track(createRoadLightPoolTexture());
  const poolMat = track(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xffb347,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const lamps: THREE.Group[] = [];
  const lampSpacing = 24;
  const lampCount = 11;
  for (let i = 0; i < lampCount; i++) {
    const lg = new THREE.Group();
    [-6.85, 6.85].forEach((lx) => {
      const sideHolder = new THREE.Group();
      const pole = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.11, 0.16, 7.8, 8)),
        lampPoleMat,
      );
      pole.position.set(lx, 3.9, 0);
      sideHolder.add(pole);

      const dir = lx > 0 ? -1 : 1;
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.14, 0.14)), lampPoleMat);
      arm.position.set(lx + dir * 1.1, 7.62, 0);
      arm.rotation.z = dir * 0.12;
      sideHolder.add(arm);

      const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.15, 0.32)), lampPoleMat);
      head.position.set(lx + dir * 2.15, 7.45, 0);
      sideHolder.add(head);

      const bulb = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.08, 0.24)), lampBulbMat);
      bulb.position.set(lx + dir * 2.15, 7.36, 0);
      sideHolder.add(bulb);

      const halo = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: lampHaloTex,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      halo.scale.set(5.4, 5.4, 1);
      halo.position.set(lx + dir * 2.15, 7.15, 0);
      sideHolder.add(halo);

      // Subtle warm amber light pool kissing the outer edge near each lamp (keeps asphalt jet-black!)
      const pool = new THREE.Mesh(track(new THREE.PlaneGeometry(3.8, 4.8)), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx + dir * 2.15, 0.015, 0);
      sideHolder.add(pool);

      lg.add(sideHolder);
      if (lx > 0) rightMaskParts.push(sideHolder);
    });
    lg.position.z = -18 + i * lampSpacing;
    group.add(lg);
    lamps.push(lg);
  }

  // 4. REAL 3D ILLUMINATED CITY BUILDINGS (Scrolling skyscrapers & residential blocks!)
  const facadeMats = [0, 1, 2, 3, 4].map((v) => {
    const tex = track(createBuildingFacadeTexture(v, maxAnisotropy));
    return track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.62,
        metalness: 0.24,
        emissive: new THREE.Color(0x2d2438),
        emissiveMap: tex,
        emissiveIntensity: 0.72,
      }),
    );
  });
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x1b2030, roughness: 0.85 }));
  const redBeaconMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

  const cityBlocks: { mesh: THREE.Group; baseZ: number; factor: number; span: number }[] = [];
  const spawnTower = (x: number, z: number, w: number, h: number, d: number, factor: number, span: number, isRight: boolean) => {
    const tg = new THREE.Group();
    const mat = facadeMats[Math.floor(rand() * facadeMats.length)];
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    body.position.y = h * 0.5;
    tg.add(body);

    // Rooftop penthouse setback & blinking aviation antenna
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.66, 2.2, d * 0.66)), roofMat);
    cap.position.y = h + 1.1;
    tg.add(cap);
    if (h > 28) {
      const ant = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.14, 5.5, 5)), roofMat);
      ant.position.y = h + 4.8;
      tg.add(ant);
      const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 6, 6)), redBeaconMat);
      beacon.position.y = h + 7.6;
      tg.add(beacon);
    }

    tg.position.set(x, -0.1, z);
    group.add(tg);
    cityBlocks.push({ mesh: tg, baseZ: z, factor, span });
    if (isRight) rightMaskParts.push(tg);
  };

  // Dense urban boulevard lining RIGHT side (pulled back so highway breathes!)
  for (let i = 0; i < 16; i++) {
    const z = -22 + i * 16;
    const h = 16 + rand() * 34;
    const w = 10 + rand() * 8;
    const d = 10 + rand() * 7;
    spawnTower(18 + rand() * 9, z, w, h, d, 0.65, 256, true);
    if (i % 2 === 0) {
      spawnTower(34 + rand() * 14, z + 6, 12 + rand() * 10, 26 + rand() * 44, 12 + rand() * 8, 0.42, 256, true);
    }
  }

  // Dramatic distant skyline towers rising across the shimmering Baía do Guajará (LEFT side)
  for (let i = 0; i < 18; i++) {
    const z = -20 + i * 15;
    const h = 18 + rand() * 46;
    spawnTower(-52 - rand() * 24, z, 11 + rand() * 11, h, 11 + rand() * 9, 0.28, 270, false);
  }

  // 5. TROPICAL BELÉM PALM TREES LINING THE BOULEVARD & WATERFRONT ESPLANADE
  const palmTrunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.92 }));
  const palmFrondMat = track(new THREE.MeshStandardMaterial({ color: 0x26593a, roughness: 0.72 }));
  const palms: { mesh: THREE.Group; baseZ: number; span: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const pz = -18 + i * 14;
    const pLeft = buildPalmTree(palmTrunkMat, palmFrondMat, track, 0.9 + rand() * 0.35);
    pLeft.position.set(-8.6, 0, pz);
    group.add(pLeft);
    palms.push({ mesh: pLeft, baseZ: pz, span: 252 });

    const pRight = buildPalmTree(palmTrunkMat, palmFrondMat, track, 0.9 + rand() * 0.35);
    pRight.position.set(8.6, 0, pz + 7);
    group.add(pRight);
    palms.push({ mesh: pRight, baseZ: pz + 7, span: 252 });
    rightMaskParts.push(pRight);
  }

  // 6. ICONIC 3D BELÉM DO PARÁ WATERFRONT LANDMARKS (LEFT SIDE!)
  const lmSteelMat = track(new THREE.MeshStandardMaterial({ color: 0x24344d, roughness: 0.55, metalness: 0.48 }));
  const lmWarmWall = track(new THREE.MeshStandardMaterial({ color: 0x7c533c, roughness: 0.8 }));
  const accentAmber = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const accentCyan = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  // Ver-o-Peso market pavilion + twin iron turrets
  const verOPeso = new THREE.Group();
  const vpMain = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 5.8, 19)), lmSteelMat);
  vpMain.position.y = 2.9;
  verOPeso.add(vpMain);
  const vpRoof = new THREE.Mesh(track(new THREE.ConeGeometry(6.8, 3.2, 4).rotateY(Math.PI / 4)), lmSteelMat);
  vpRoof.scale.set(0.75, 1, 2.0);
  vpRoof.position.y = 7.4;
  verOPeso.add(vpRoof);
  [-8.6, 8.6].forEach((tz) => {
    const turret = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.5, 10.5, 10)), lmSteelMat);
    turret.position.set(0, 5.25, tz);
    verOPeso.add(turret);
    const spire = new THREE.Mesh(track(new THREE.ConeGeometry(1.3, 4.0, 10)), accentCyan);
    spire.position.set(0, 12.2, tz);
    verOPeso.add(spire);
  });
  const vpGlow = new THREE.Mesh(track(new THREE.BoxGeometry(7.4, 0.75, 18)), accentAmber);
  vpGlow.position.y = 2.1;
  verOPeso.add(vpGlow);
  verOPeso.position.set(-18, -0.1, 32);
  group.add(verOPeso);

  // Estação das Docas brick warehouse & twin yellow port cranes
  const estacao = new THREE.Group();
  const warehouse = new THREE.Mesh(track(new THREE.BoxGeometry(7.5, 5.2, 22)), lmWarmWall);
  warehouse.position.y = 2.6;
  estacao.add(warehouse);
  const whLights = new THREE.Mesh(track(new THREE.BoxGeometry(7.7, 0.9, 20.5)), accentAmber);
  whLights.position.y = 1.8;
  estacao.add(whLights);
  [-8, 8].forEach((cz) => {
    const cBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 9.2, 2.6)), accentAmber);
    cBase.position.set(2.5, 4.6, cz);
    estacao.add(cBase);
    const cArm = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.85, 0.85)), accentAmber);
    cArm.position.set(6, 9.8, cz);
    cArm.rotation.z = 0.24;
    estacao.add(cArm);
  });
  estacao.position.set(-17, -0.1, 118);
  group.add(estacao);

  // Farol do Mangal das Garças + sweeping golden beacon
  const farol = new THREE.Group();
  const fTower = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.65, 1.15, 16.5, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 })),
  );
  fTower.position.y = 8.25;
  farol.add(fTower);
  const fBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.88, 1.0, 2.2, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.6 })),
  );
  fBand.position.y = 9.0;
  farol.add(fBand);
  const fCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.75, 1.6, 10)), accentAmber);
  fCap.position.y = 17.2;
  farol.add(fCap);
  const beaconCone = new THREE.Mesh(
    track(new THREE.ConeGeometry(3.2, 34, 12, 1, true).rotateZ(-Math.PI / 2)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  beaconCone.position.set(17, 17.2, 0);
  const beaconPivot = new THREE.Group();
  beaconPivot.add(beaconCone);
  farol.add(beaconPivot);
  farol.position.set(-19, -0.1, 76);
  group.add(farol);

  // 7. DISTANT HORIZON SKYLINE + ILLUMINATED CABLE-STAYED BRIDGE (ELIMINATES LIMBO 100%!)
  const horizonGroup = new THREE.Group();
  const silMat = track(
    new THREE.MeshBasicMaterial({ color: 0x221e33, fog: true }),
  );
  for (let i = 0; i < 38; i++) {
    const a = (i / 38) * Math.PI * 2;
    const rad = 195 + (i % 3) * 14;
    const bw = 12 + rand() * 14;
    const bh = 16 + rand() * 42;
    const b = new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, bw)), silMat);
    b.position.set(Math.sin(a) * rad, bh * 0.5 - 2, Math.cos(a) * rad + 45);
    horizonGroup.add(b);

    // Subtle warm horizon window pinpricks
    if (i % 2 === 0) {
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(bw * 0.6, 1.2, bw * 0.08)),
        track(new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xfbbf24 : 0x7dd3fc })),
      );
      strip.position.set(Math.sin(a) * (rad - bw * 0.52), bh * 0.62, Math.cos(a) * (rad - bw * 0.52) + 45);
      strip.lookAt(0, bh * 0.62, 45);
      horizonGroup.add(strip);
    }
  }

  // Grand illuminated cable-stayed bridge arching across the forward dusk skyline!
  const bridge = new THREE.Group();
  const bridgeDeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(175, 1.6, 4.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x2f3447, roughness: 0.6 })),
  );
  bridgeDeck.position.set(0, 14, 0);
  bridge.add(bridgeDeck);
  const deckLights = new THREE.Mesh(track(new THREE.BoxGeometry(174, 0.5, 4.9)), accentAmber);
  deckLights.position.set(0, 14.9, 0);
  bridge.add(deckLights);

  [-38, 38].forEach((tx) => {
    const pylonL = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 46, 2.2)), lmSteelMat);
    pylonL.position.set(tx - 4.5, 22, 0);
    pylonL.rotation.z = -0.14;
    bridge.add(pylonL);
    const pylonR = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 46, 2.2)), lmSteelMat);
    pylonR.position.set(tx + 4.5, 22, 0);
    pylonR.rotation.z = 0.14;
    bridge.add(pylonR);
    const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(11, 2, 2.4)), lmSteelMat);
    topBar.position.set(tx, 34, 0);
    bridge.add(topBar);
    const topGlow = new THREE.Mesh(track(new THREE.SphereGeometry(0.9, 8, 8)), accentAmber);
    topGlow.position.set(tx, 45, 0);
    bridge.add(topGlow);

    // Sleek glowing suspension cables radiating down to bridge deck
    const cableMat = track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55 }));
    for (let k = 1; k <= 5; k++) {
      [-1, 1].forEach((dir) => {
        const dx = dir * k * 6.8;
        const dy = 26;
        const len = Math.hypot(dx, dy);
        const cable = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, len, 0.16)), cableMat);
        cable.position.set(tx + dx * 0.5, 14.8 + dy * 0.5, 0);
        cable.rotation.z = Math.atan2(dx, dy);
        bridge.add(cable);
      });
    }
  });
  bridge.position.set(-14, 0, 178);
  horizonGroup.add(bridge);
  group.add(horizonGroup);

  // 8. OVERHEAD HIGHWAY SIGN GANTRIES (dramatic speed rush passing right overhead!)
  const gantrySpecs = [
    { z: 42, title: 'BELÉM · RETA 402m', sub: 'AV. ALMIRANTE BARROSO', col: '#10b981' },
    { z: 122, title: 'VER-O-PESO  ←', sub: 'ESTAÇÃO DAS DOCAS · 800m', col: '#f59e0b' },
  ];
  const gantries: { mesh: THREE.Group; baseZ: number }[] = [];
  gantrySpecs.forEach((gs) => {
    const gg = new THREE.Group();
    [-7.1, 7.1].forEach((gx) => {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 7.8, 0.45)), steelRailMat);
      leg.position.set(gx, 3.9, 0);
      gg.add(leg);
    });
    const truss = new THREE.Mesh(track(new THREE.BoxGeometry(15.2, 0.62, 0.62)), steelRailMat);
    truss.position.set(0, 7.6, 0);
    gg.add(truss);

    const signTex = track(createHighwaySignTexture(gs.title, gs.sub, gs.col));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.6, 1.85, 0.24)),
      track(new THREE.MeshBasicMaterial({ map: signTex })),
    );
    sign.position.set(0, 7.6, -0.4);
    gg.add(sign);

    gg.position.z = gs.z;
    group.add(gg);
    gantries.push({ mesh: gg, baseZ: gs.z });
    rightMaskParts.push(gg);
  });

  // 9. Start Line + Prepped Drag Burnout Box + Live 3D Pinheirinho Countdown Tree
  const startGroup = new THREE.Group();
  const startLine = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11.4, 0.52)),
    track(new THREE.MeshBasicMaterial({ color: 0xf8fafc })),
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.025, 1.8);
  startGroup.add(startLine);

  const treeBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.62, 2.5, 0.38)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 })),
  );
  treeBox.position.set(0, 2.5, 2.6);
  startGroup.add(treeBox);

  const treePole = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.6, 0.18)), lampPoleMat);
  treePole.position.set(0, 0.8, 2.6);
  startGroup.add(treePole);

  const treeBulbs: { mesh: THREE.Mesh; step: 'a1' | 'a2' | 'a3' | 'g' | 'r'; onColor: number }[] = [];
  const bulbDefs: { y: number; step: 'a1' | 'a2' | 'a3' | 'g' | 'r'; onColor: number }[] = [
    { y: 3.3, step: 'a1', onColor: 0xfbbf24 },
    { y: 2.9, step: 'a2', onColor: 0xfbbf24 },
    { y: 2.5, step: 'a3', onColor: 0xfbbf24 },
    { y: 2.1, step: 'g', onColor: 0x34d399 },
    { y: 1.7, step: 'r', onColor: 0xef4444 },
  ];
  bulbDefs.forEach((bd) => {
    const bm = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.16, 12, 12)),
      track(new THREE.MeshBasicMaterial({ color: 0x1e293b })),
    );
    bm.position.set(0, bd.y, 2.38);
    startGroup.add(bm);
    treeBulbs.push({ mesh: bm, step: bd.step, onColor: bd.onColor });
  });
  group.add(startGroup);

  // 10. Checkered Finish Line Arch
  const finishGroup = new THREE.Group();
  const checkTex = track(createCheckeredTexture());
  const finishStrip = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11.4, 1.55)),
    track(new THREE.MeshBasicMaterial({ map: checkTex })),
  );
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.position.y = 0.026;
  finishGroup.add(finishStrip);

  [-6.6, 6.6].forEach((fx) => {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 6.8, 0.46)), steelRailMat);
    pillar.position.set(fx, 3.4, 0);
    finishGroup.add(pillar);
  });
  const banner = new THREE.Mesh(
    track(new THREE.BoxGeometry(13.8, 1.35, 0.56)),
    track(new THREE.MeshBasicMaterial({ map: checkTex })),
  );
  banner.position.set(0, 6.6, 0);
  finishGroup.add(banner);
  finishGroup.visible = false;
  group.add(finishGroup);

  // 11. Subtle Speed Streak Lines rushing past camera
  const streakCount = 22;
  const streakGeo = track(new THREE.BoxGeometry(0.032, 0.032, 5.8));
  const streakMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const streaks: { mesh: THREE.Mesh; speedMult: number }[] = [];
  for (let i = 0; i < streakCount; i++) {
    const sm = new THREE.Mesh(streakGeo, streakMat);
    sm.position.set(
      (rand() > 0.5 ? 1 : -1) * (3.8 + rand() * 5.8),
      0.6 + rand() * 4.2,
      rand() * 75 - 12,
    );
    group.add(sm);
    streaks.push({ mesh: sm, speedMult: 0.85 + rand() * 0.7 });
  }

  let animTime = 0;

  return {
    group,
    setSideViewMask: (sideMode: boolean) => {
      for (const obj of rightMaskParts) {
        obj.visible = !sideMode;
      }
    },
    update: (dt, scrollMeters, speedMs, treeStep, distance, isRacing) => {
      animTime += dt;

      // Scroll realistic wet asphalt & curbs synchronously toward camera (-Z) with road studs
      const roadOff = -((scrollMeters * 0.0666667) % 1);
      roadMap.offset.y = roadOff;
      roadRough.offset.y = roadOff;
      roadBump.offset.y = roadOff;
      curbTex.offset.y = -((scrollMeters * 0.16) % 1);
      waterTex.offset.y = -((scrollMeters * 0.008 + animTime * 0.01) % 1);

      // Rotate Belém Farol beacon
      beaconPivot.rotation.y = animTime * 1.1;

      // Scroll cat's-eye road studs
      const sTotal = studCount * studSpacing;
      const sOff = scrollMeters % studSpacing;
      for (let i = 0; i < studCount; i++) {
        let sz = -24 + i * studSpacing - sOff;
        if (sz < -24) sz += sTotal;
        studs[i].position.z = sz;
      }

      // Scroll barrier posts
      const bpTotal = bpCount * bpSpacing;
      const bpOff = scrollMeters % bpSpacing;
      for (let i = 0; i < bpCount; i++) {
        let pz = -24 + i * bpSpacing - bpOff;
        if (pz < -24) pz += bpTotal;
        barrierPosts[i * 2].position.z = pz;
        barrierPosts[i * 2 + 1].position.z = pz;
      }

      // Scroll overhead streetlamps & wet asphalt golden light pools
      const lTotal = lampCount * lampSpacing;
      const lOff = scrollMeters % lampSpacing;
      for (let i = 0; i < lampCount; i++) {
        let lz = -18 + i * lampSpacing - lOff;
        if (lz < -24) lz += lTotal;
        lamps[i].position.z = lz;
      }

      // Parallax scrolling 3D city blocks
      for (let i = 0; i < cityBlocks.length; i++) {
        const cb = cityBlocks[i];
        let cz = cb.baseZ - ((scrollMeters * cb.factor) % cb.span);
        if (cz < -38) cz += cb.span;
        cb.mesh.position.z = cz;
      }

      // Scroll tropical palm trees
      for (let i = 0; i < palms.length; i++) {
        const pm = palms[i];
        let pz = pm.baseZ - (scrollMeters % pm.span);
        if (pz < -28) pz += pm.span;
        pm.mesh.position.z = pz;
      }

      // Scroll overhead highway sign gantries
      gantries.forEach((g) => {
        let gz = g.baseZ - (scrollMeters % 180);
        if (gz < -28) gz += 180;
        g.mesh.position.z = gz;
      });

      // Slowly wrap Belém waterfront landmarks
      const wrapLandmark = (obj: THREE.Object3D, baseZ: number, factor: number, span: number) => {
        let lz = baseZ - ((scrollMeters * factor) % span);
        if (lz < -32) lz += span;
        obj.position.z = lz;
      };
      wrapLandmark(verOPeso, 38, 0.22, 165);
      wrapLandmark(farol, 88, 0.22, 165);
      wrapLandmark(estacao, 136, 0.22, 165);

      // Pinheirinho live lights & finish arch
      startGroup.visible = isRacing;
      if (isRacing) {
        startGroup.position.z = -scrollMeters;
        treeBulbs.forEach((b) => {
          const mat = b.mesh.material as THREE.MeshBasicMaterial;
          let on = false;
          if (b.step === 'a1') on = treeStep >= 1 && treeStep <= 3;
          else if (b.step === 'a2') on = treeStep >= 2 && treeStep <= 3;
          else if (b.step === 'a3') on = treeStep === 3;
          else if (b.step === 'g') on = treeStep === 4;
          else if (b.step === 'r') on = treeStep === -1;
          mat.color.setHex(on ? b.onColor : 0x1e293b);
        });

        const finZ = distance - scrollMeters + 1.8;
        finishGroup.visible = finZ > -30 && finZ < 195;
        finishGroup.position.z = finZ;
      } else {
        finishGroup.visible = false;
      }

      // Animate speed streaks
      const streakVis = isRacing ? Math.min(1, speedMs / 34) : 0.42;
      streakMat.opacity = streakVis * 0.36;
      const streakVel = 18 + speedMs * 1.9;
      streaks.forEach((s) => {
        s.mesh.position.z -= streakVel * s.speedMult * dt;
        if (s.mesh.position.z < -16) {
          s.mesh.position.z = 72 + Math.random() * 18;
        }
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Creates the NFS Underground style 3D rotating circular turntable garage bay! */
export function buildGarageShowroom(): GarageWorldHandle {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const toon = getToonRamp3();

  // Dark wet concrete workshop floor
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e121f,
      roughness: 0.24,
      metalness: 0.48,
      envMapIntensity: 1.2,
    }),
  );
  const floor = new THREE.Mesh(track(new THREE.CircleGeometry(28, 48)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.22;
  floor.receiveShadow = true;
  group.add(floor);

  // Curved cylindrical ribbed steel garage walls wrapping around turntable
  const wallMat = track(
    new THREE.MeshToonMaterial({ color: 0x151b2e, gradientMap: toon, side: THREE.BackSide }),
  );
  const wall = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 16, 12, 32, 1, true)), wallMat);
  wall.position.y = 5.7;
  group.add(wall);

  // Workshop vertical steel pillars + glowing vertical LED accent bars
  const pillarMat = track(new THREE.MeshToonMaterial({ color: 0x0d111e, gradientMap: toon }));
  const ledMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const pillarCount = 8;
  for (let i = 0; i < pillarCount; i++) {
    const a = (i / pillarCount) * Math.PI * 2;
    const px = Math.cos(a) * 14.4;
    const pz = Math.sin(a) * 14.4;
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 12, 0.95)), pillarMat);
    pillar.position.set(px, 5.7, pz);
    pillar.rotation.y = -a;
    group.add(pillar);

    const led = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 7.6, 0.14)), ledMat);
    led.position.set(Math.cos(a) * 13.85, 4.3, Math.sin(a) * 13.85);
    group.add(led);
  }

  // Overhead circular steel truss light ring
  const truss = new THREE.Mesh(
    track(new THREE.TorusGeometry(6.8, 0.16, 8, 40)),
    track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.35 })),
  );
  truss.rotation.x = Math.PI / 2;
  truss.position.y = 6.2;
  group.add(truss);

  const overheadGlow = new THREE.Mesh(
    track(new THREE.TorusGeometry(6.5, 0.08, 8, 40)),
    track(new THREE.MeshBasicMaterial({ color: 0xe0f2fe })),
  );
  overheadGlow.rotation.x = Math.PI / 2;
  overheadGlow.position.y = 6.08;
  group.add(overheadGlow);

  // Subtle volumetric spotlight cone raining down over turntable
  const coneMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const cone = new THREE.Mesh(track(new THREE.ConeGeometry(5.6, 8.2, 24, 1, true)), coneMat);
  cone.position.y = 3.8;
  group.add(cone);

  // Stationary outer beveled steel base collar around the spinning platform
  const outerCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.15, 4.45, 0.24, 48)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e2538, metalness: 0.62, roughness: 0.42 })),
  );
  outerCollar.position.y = -0.14;
  outerCollar.receiveShadow = true;
  addInkOutline(outerCollar, 1.015);
  group.add(outerCollar);

  // Glowing neon rim ring around the circular turntable!
  const rimNeonMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const rimNeon = new THREE.Mesh(track(new THREE.TorusGeometry(4.06, 0.065, 10, 64)), rimNeonMat);
  rimNeon.rotation.x = Math.PI / 2;
  rimNeon.position.y = -0.02;
  group.add(rimNeon);

  // Equip flash expansion ring on part change
  const flashRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flashRing = new THREE.Mesh(track(new THREE.RingGeometry(3.85, 4.25, 48)), flashRingMat);
  flashRing.rotation.x = -Math.PI / 2;
  flashRing.position.y = 0.03;
  group.add(flashRing);

  // SPINNING CIRCULAR TURNTABLE DECK (`turntable`)
  const turntable = new THREE.Group();
  const deckTex = track(createTurntableDeckTexture());
  const deckMat = track(
    new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.3,
      metalness: 0.56,
      envMapIntensity: 1.35,
    }),
  );
  const deck = new THREE.Mesh(track(new THREE.CylinderGeometry(3.82, 3.88, 0.22, 48)), deckMat);
  deck.position.y = -0.11;
  deck.receiveShadow = true;
  turntable.add(deck);

  // Bolted glowing chevron notches along the spinning edge so rotation reads effortlessly!
  const chevronMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mark = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.08, 0.36)), chevronMat);
    mark.position.set(Math.sin(a) * 3.72, 0.01, Math.cos(a) * 3.72);
    mark.rotation.y = a;
    turntable.add(mark);
  }

  // Car mounts right on top of the circular turntable surface (y = 0)!
  const carMount = new THREE.Group();
  carMount.position.y = 0;
  turntable.add(carMount);
  group.add(turntable);

  let flashAlpha = 0;

  return {
    group,
    turntable,
    carMount,
    setNeonColor: (hex: string) => {
      const c = hex ? new THREE.Color(hex) : new THREE.Color('#f59e0b');
      rimNeonMat.color.copy(c);
      flashRingMat.color.copy(c);
      ledMat.color.copy(c);
    },
    triggerFlash: () => {
      flashAlpha = 1.0;
    },
    update: (dt, _time, autoRotate = true) => {
      // Smooth continuous NFS turntable rotation (paused when zoomed in on a specific part!)
      if (autoRotate) {
        turntable.rotation.y += dt * 0.42;
      }

      if (flashAlpha > 0) {
        flashAlpha = Math.max(0, flashAlpha - dt * 2.4);
        flashRingMat.opacity = flashAlpha * 0.85;
        const s = 1 + (1 - flashAlpha) * 0.38;
        flashRing.scale.set(s, s, 1);
      } else {
        flashRingMat.opacity = 0;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
