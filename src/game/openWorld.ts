import * as THREE from 'three';
import { createGlowTexture } from './animeTextures';
import { createBuildingFacadeTexture, createRoadLightPoolTexture, createTwilightSkyTexture } from './worldTextures';

export interface CityBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CityCircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface OpenWorldHandle {
  group: THREE.Group;
  boundsHalf: number;
  boxColliders: CityBoxCollider[];
  circleColliders: CityCircleCollider[];
  mapToMinimap: (x: number, z: number) => { mx: number; my: number };
  update: (dt: number) => void;
  dispose: () => void;
}

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Creates a tiled dark urban asphalt texture with subtle grit and lane markings. */
function createCityAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(4411);

  ctx.fillStyle = '#151923';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 9500; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const v = 16 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire rubber sweep texture
  ctx.strokeStyle = 'rgba(6, 8, 13, 0.35)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, 120);
  ctx.bezierCurveTo(180, 160, 320, 340, 512, 380);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Creates the painted parking lot surface texture with numbered stalls and drift figure-8 lines. */
function createParkingLotTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(8123);

  ctx.fillStyle = '#191e2b';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 14000; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const v = 22 + Math.floor(rand() * 32);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer perimeter safety border
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 12;
  ctx.strokeRect(20, 20, s - 40, s - 40);

  // Parking bay stalls along outer edges
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.lineWidth = 5;
  for (let x = 140; x <= s - 140; x += 68) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, 120);
    ctx.moveTo(x, s - 26);
    ctx.lineTo(x, s - 120);
    ctx.stroke();
  }
  for (let y = 140; y <= s - 140; y += 68) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(120, y);
    ctx.moveTo(s - 26, y);
    ctx.lineTo(s - 120, y);
    ctx.stroke();
  }

  // Drift figure-8 / donut circles painted in the middle of the parking pad!
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.arc(s * 0.34, s * 0.5, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.66, s * 0.5, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Tire skid rings from earlier sessions
  ctx.strokeStyle = 'rgba(4, 6, 10, 0.48)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(s * 0.34, s * 0.5, s * 0.19, 0.2, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.66, s * 0.5, s * 0.19, 0.8, Math.PI * 2.4);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Builds the compact Illuminated Night City Open-World Map (~360m x 360m). */
export function buildOpenWorldCity(maxAnisotropy: number): OpenWorldHandle {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const trackRes = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rand = seededRand(2029);

  const boundsHalf = 172;
  const boxColliders: CityBoxCollider[] = [];
  const circleColliders: CityCircleCollider[] = [];

  // 1. TWILIGHT SKY DOME & CITY FLOOR
  const skyTex = trackRes(createTwilightSkyTexture());
  const skyDome = new THREE.Mesh(
    trackRes(new THREE.SphereGeometry(480, 32, 20)),
    trackRes(
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  skyDome.rotation.y = Math.PI * 0.48;
  group.add(skyDome);

  const cityGroundTex = trackRes(createCityAsphaltTexture(maxAnisotropy));
  const cityGroundMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: cityGroundTex,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.18,
    }),
  );
  const ground = new THREE.Mesh(trackRes(new THREE.PlaneGeometry(boundsHalf * 2 + 16, boundsHalf * 2 + 16)), cityGroundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Outer urban horizon backdrop ground
  const outerGround = new THREE.Mesh(
    trackRes(new THREE.RingGeometry(boundsHalf * 1.41, 480, 48)),
    trackRes(new THREE.MeshBasicMaterial({ color: 0x0d111e })),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.15;
  group.add(outerGround);

  // 2. WIDE ILLUMINATED AVENUES (Cross avenues + Outer Perimeter Boulevard!)
  const avenueMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e2432, roughness: 0.72, metalness: 0.06 }),
  );
  const lineYellowMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const lineWhiteMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));

  const addAvenueStrip = (x: number, z: number, w: number, l: number) => {
    const road = new THREE.Mesh(trackRes(new THREE.PlaneGeometry(w, l)), avenueMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.015, z);
    road.receiveShadow = true;
    group.add(road);

    const horizontal = w > l;
    const len = horizontal ? w : l;
    const span = horizontal ? l : w;
    // Edge white lines
    [-span * 0.46, span * 0.46].forEach((off) => {
      const edge = new THREE.Mesh(
        trackRes(new THREE.PlaneGeometry(horizontal ? len : 0.24, horizontal ? 0.24 : len)),
        lineWhiteMat,
      );
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(horizontal ? x : x + off, 0.024, horizontal ? z + off : z);
      group.add(edge);
    });
    // Center amber divider dashes
    for (let d = -len * 0.46; d < len * 0.46; d += 12) {
      const dash = new THREE.Mesh(
        trackRes(new THREE.PlaneGeometry(horizontal ? 5.2 : 0.28, horizontal ? 0.28 : 5.2)),
        lineYellowMat,
      );
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(horizontal ? x + d : x, 0.026, horizontal ? z : z + d);
      group.add(dash);
    }
  };

  // Grand Cross Avenues (22m wide)
  addAvenueStrip(0, 0, 22, boundsHalf * 2 - 12);
  addAvenueStrip(0, 0, boundsHalf * 2 - 12, 22);
  // Outer Ring Avenues (18m wide around x = ±128, z = ±128)
  addAvenueStrip(0, 128, 276, 18);
  addAvenueStrip(0, -128, 276, 18);
  addAvenueStrip(128, 0, 18, 276);
  addAvenueStrip(-128, 0, 18, 276);

  // 3. CENTRAL ROUNDABOUT DRIFT PLAZA (0, 0)
  const roundaboutOuter = new THREE.Mesh(
    trackRes(new THREE.CircleGeometry(30, 48)),
    trackRes(new THREE.MeshStandardMaterial({ color: 0x1a202d, roughness: 0.74 })),
  );
  roundaboutOuter.rotation.x = -Math.PI / 2;
  roundaboutOuter.position.y = 0.02;
  group.add(roundaboutOuter);

  const roundaboutRing = new THREE.Mesh(
    trackRes(new THREE.RingGeometry(24.5, 25.2, 48)),
    lineYellowMat,
  );
  roundaboutRing.rotation.x = -Math.PI / 2;
  roundaboutRing.position.y = 0.03;
  group.add(roundaboutRing);

  // Center raised roundabout monument island (radius 9m -> collider!)
  const islandRadius = 9.0;
  const island = new THREE.Mesh(
    trackRes(new THREE.CylinderGeometry(islandRadius, islandRadius + 0.5, 0.65, 32)),
    trackRes(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })),
  );
  island.position.y = 0.32;
  group.add(island);
  const islandNeon = new THREE.Mesh(
    trackRes(new THREE.TorusGeometry(islandRadius + 0.05, 0.12, 8, 40)),
    trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b })),
  );
  islandNeon.rotation.x = Math.PI / 2;
  islandNeon.position.y = 0.66;
  group.add(islandNeon);

  const spire = new THREE.Mesh(
    trackRes(new THREE.CylinderGeometry(0.55, 1.4, 15, 8)),
    trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })),
  );
  spire.position.y = 7.8;
  group.add(spire);
  const spireRing = new THREE.Mesh(
    trackRes(new THREE.TorusGeometry(2.2, 0.18, 8, 28)),
    trackRes(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
  );
  spireRing.rotation.x = Math.PI / 2;
  spireRing.position.y = 13.5;
  group.add(spireRing);
  circleColliders.push({ x: 0, z: 0, r: islandRadius + 0.3 });

  // 4. ILLUMINATED DRIFT PARKING LOT (North-East Quadrant: x ∈ [26, 110], z ∈ [26, 110])
  const lotTex = trackRes(createParkingLotTexture(maxAnisotropy));
  const lotMesh = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(84, 84)),
    trackRes(new THREE.MeshStandardMaterial({ map: lotTex, roughness: 0.76, metalness: 0.06 })),
  );
  lotMesh.rotation.x = -Math.PI / 2;
  lotMesh.position.set(68, 0.028, 68);
  lotMesh.receiveShadow = true;
  group.add(lotMesh);

  // Parking lot 4 structural lighting pillars (spaced wide for drift transitions!)
  const pillarMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 }),
  );
  const pillarGlowMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  [
    [52, 52],
    [84, 52],
    [52, 84],
    [84, 84],
  ].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(trackRes(new THREE.BoxGeometry(2.2, 6.2, 2.2)), pillarMat);
    pil.position.set(px, 3.1, pz);
    group.add(pil);
    const band = new THREE.Mesh(trackRes(new THREE.BoxGeometry(2.34, 0.35, 2.34)), pillarGlowMat);
    band.position.set(px, 1.4, pz);
    group.add(band);
    boxColliders.push({ minX: px - 1.15, maxX: px + 1.15, minZ: pz - 1.15, maxZ: pz + 1.15 });
  });

  // Drift clipping cones around the parking lot drift arcs
  const coneGeo = trackRes(new THREE.ConeGeometry(0.32, 0.78, 8));
  const coneMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(68 + Math.cos(a) * 29, 0.39, 68 + Math.sin(a) * 29);
    group.add(cone);
  }

  // 5. SOUTH-WEST URBAN GYMKHANA PLAZA (x ∈ [-110, -26], z ∈ [-110, -26])
  const plazaPad = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(84, 84)),
    trackRes(new THREE.MeshStandardMaterial({ color: 0x181f2c, roughness: 0.78 })),
  );
  plazaPad.rotation.x = -Math.PI / 2;
  plazaPad.position.set(-68, 0.025, -68);
  group.add(plazaPad);

  const plazaRing = new THREE.Mesh(
    trackRes(new THREE.RingGeometry(21, 22, 40)),
    trackRes(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(-68, 0.035, -68);
  group.add(plazaRing);

  // Two warehouse shipping-container blocks inside the SW plaza creating wide figure-8 lanes
  const containerMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.68, metalness: 0.28 }),
  );
  const containerTrim = trackRes(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  [
    [-86, -68, 12, 18],
    [-50, -68, 12, 18],
  ].forEach(([cx, cz, cw, cd]) => {
    const box = new THREE.Mesh(trackRes(new THREE.BoxGeometry(cw, 4.4, cd)), containerMat);
    box.position.set(cx, 2.2, cz);
    group.add(box);
    const stripe = new THREE.Mesh(trackRes(new THREE.BoxGeometry(cw + 0.2, 0.3, cd + 0.2)), containerTrim);
    stripe.position.set(cx, 4.2, cz);
    group.add(stripe);
    boxColliders.push({
      minX: cx - cw * 0.5,
      maxX: cx + cw * 0.5,
      minZ: cz - cd * 0.5,
      maxZ: cz + cd * 0.5,
    });
  });

  // 6. ILLUMINATED CITY BUILDING BLOCKS (NW & SE Inner Quadrants + Perimeter Skyline)
  const facadeMats = [0, 1, 2, 3, 4].map((v) => {
    const tex = trackRes(createBuildingFacadeTexture(v, maxAnisotropy));
    return trackRes(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.62,
        metalness: 0.24,
        emissive: new THREE.Color(0x2a2238),
        emissiveMap: tex,
        emissiveIntensity: 0.78,
      }),
    );
  });
  const roofMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1b2132, roughness: 0.85 }));
  const sidewalkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x2d3548, roughness: 0.88 }));
  const neonStrips = [0xf59e0b, 0x38bdf8, 0xf43f5e, 0x34d399];

  const spawnBuilding = (x: number, z: number, w: number, h: number, d: number, withCollider: boolean) => {
    const bg = new THREE.Group();
    const sidewalk = new THREE.Mesh(trackRes(new THREE.BoxGeometry(w + 4, 0.22, d + 4)), sidewalkMat);
    sidewalk.position.y = 0.11;
    bg.add(sidewalk);

    const mat = facadeMats[Math.floor(rand() * facadeMats.length)];
    const body = new THREE.Mesh(trackRes(new THREE.BoxGeometry(w, h, d)), mat);
    body.position.y = h * 0.5 + 0.2;
    bg.add(body);

    const roof = new THREE.Mesh(trackRes(new THREE.BoxGeometry(w * 0.72, 1.8, d * 0.72)), roofMat);
    roof.position.y = h + 1.0;
    bg.add(roof);

    const neonHex = neonStrips[Math.floor(rand() * neonStrips.length)];
    const neon = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(w + 0.25, 0.35, d + 0.25)),
      trackRes(new THREE.MeshBasicMaterial({ color: neonHex })),
    );
    neon.position.y = 3.8;
    bg.add(neon);

    bg.position.set(x, 0, z);
    group.add(bg);

    if (withCollider) {
      boxColliders.push({
        minX: x - (w * 0.5 + 1.8),
        maxX: x + (w * 0.5 + 1.8),
        minZ: z - (d * 0.5 + 1.8),
        maxZ: z + (d * 0.5 + 1.8),
      });
    }
  };

  // North-West quadrant city towers (with wide alleyways between blocks!)
  spawnBuilding(-68, 52, 32, 28, 22, true);
  spawnBuilding(-68, 92, 32, 36, 22, true);
  spawnBuilding(-100, 72, 16, 24, 52, true);

  // South-East quadrant city towers
  spawnBuilding(68, -52, 32, 32, 22, true);
  spawnBuilding(68, -92, 32, 24, 22, true);
  spawnBuilding(100, -72, 16, 38, 52, true);

  // Outer perimeter city skyline towers right outside the boundary walls
  for (let i = -160; i <= 160; i += 40) {
    spawnBuilding(i, boundsHalf + 24, 28, 22 + rand() * 34, 24, false);
    spawnBuilding(i, -boundsHalf - 24, 28, 22 + rand() * 34, 24, false);
    spawnBuilding(boundsHalf + 24, i, 24, 22 + rand() * 34, 28, false);
    spawnBuilding(-boundsHalf - 24, i, 24, 22 + rand() * 34, 28, false);
  }

  // 7. PERIMETER CONCRETE BARRIERS + AMBER GUARDRAIL STRIPS
  const wallMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.12 }),
  );
  const wallLen = boundsHalf * 2 + 2;
  [
    [0, boundsHalf, wallLen, 1.4],
    [0, -boundsHalf, wallLen, 1.4],
    [boundsHalf, 0, 1.4, wallLen],
    [-boundsHalf, 0, 1.4, wallLen],
  ].forEach(([wx, wz, ww, wd]) => {
    const wall = new THREE.Mesh(trackRes(new THREE.BoxGeometry(ww, 1.4, wd)), wallMat);
    wall.position.set(wx, 0.7, wz);
    group.add(wall);
    const strip = new THREE.Mesh(trackRes(new THREE.BoxGeometry(ww + 0.1, 0.2, wd + 0.1)), lineYellowMat);
    strip.position.set(wx, 1.25, wz);
    group.add(strip);
  });

  // 8. STREETLAMP FLOODLIGHTS & WARM POOLS ALONG AVENUES & PARKING LOT
  const poleMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }));
  const bulbMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const haloTex = trackRes(createGlowTexture('rgba(255,244,198,0.92)', 'rgba(251,146,60,0.4)'));
  const poolTex = trackRes(createRoadLightPoolTexture());
  const poolMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xffd089,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const lampCoords: [number, number][] = [
    [-13, -55], [13, -55], [-13, -105], [13, -105],
    [-13, 55], [13, 55], [-13, 105], [13, 105],
    [-55, -13], [-55, 13], [-105, -13], [-105, 13],
    [55, -13], [55, 13], [105, -13], [105, 13],
    [30, 30], [106, 30], [30, 106], [106, 106],
  ];
  const poleGeo = trackRes(new THREE.CylinderGeometry(0.14, 0.22, 9.2, 6));
  const headGeo = trackRes(new THREE.BoxGeometry(1.6, 0.35, 0.45));
  const poolGeo = trackRes(new THREE.PlaneGeometry(14, 14));

  lampCoords.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(lx, 4.6, lz);
    group.add(pole);

    const head = new THREE.Mesh(headGeo, bulbMat);
    head.position.set(lx, 9.2, lz);
    group.add(head);

    const halo = new THREE.Sprite(
      trackRes(
        new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    halo.scale.set(6.5, 6.5, 1);
    halo.position.set(lx, 9.0, lz);
    group.add(halo);

    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.02, lz);
    group.add(pool);
  });

  const mapToMinimap = (x: number, z: number) => ({
    mx: THREE.MathUtils.clamp(50 - (x / boundsHalf) * 44, 4, 96),
    my: THREE.MathUtils.clamp(50 - (z / boundsHalf) * 44, 4, 96),
  });

  let animTime = 0;

  return {
    group,
    boundsHalf,
    boxColliders,
    circleColliders,
    mapToMinimap,
    update: (dt) => {
      animTime += dt;
      spireRing.rotation.z = Math.sin(animTime * 1.4) * 0.14;
      spireRing.position.y = 13.5 + Math.sin(animTime * 2) * 0.35;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
