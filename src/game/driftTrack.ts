import * as THREE from 'three';
import { createCheckeredTexture, createGlowTexture } from './animeTextures';
import { createCurbTexture, createRoadLightPoolTexture, createTwilightSkyTexture } from './worldTextures';

export interface TrackSample {
  x: number;
  z: number;
  tx: number; // unit forward tangent X
  tz: number; // unit forward tangent Z
  nx: number; // unit side normal X (right side = T x Up = (-tz, tx))
  nz: number; // unit side normal Z
  s: number; // cumulative distance along loop (meters)
  curvature: number; // signed turn curvature (rad/m)
}

export interface ClippingZone {
  id: number;
  label: string;
  startS: number;
  endS: number;
  side: 1 | -1; // +1 = nx side, -1 = -nx side
  minLat: number; // signed distance range from center
  maxLat: number;
  centerX: number;
  centerZ: number;
}

export interface TrackSampleResult {
  index: number;
  s: number;
  lat: number; // signed lateral offset along sample's normal (nx, nz)
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  curvature: number;
  distSq: number;
}

export interface DriftTrackData {
  samples: TrackSample[];
  length: number;
  halfWidth: number;
  wallOffset: number;
  clippingZones: ClippingZone[];
  minimapPath: string;
  mapToMinimap: (x: number, z: number) => { mx: number; my: number };
  sampleNearest: (x: number, z: number, hintIndex?: number) => TrackSampleResult;
  getPoseAtS: (s: number, latOffset?: number) => { x: number; z: number; heading: number; curvature: number };
}

export interface DriftWorldHandle {
  group: THREE.Group;
  track: DriftTrackData;
  update: (dt: number, countdownStep: number, activeClipId: number) => void;
  dispose: () => void;
}

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Builds a crisp dark circuit asphalt texture with rubber groove, edge lines, and tandem center dashes. */
function createCircuitAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(9091);

  // Rich charcoal circuit tarmac
  ctx.fillStyle = '#181c26';
  ctx.fillRect(0, 0, w, h);

  // Subtle dark rubberized drift groove
  const groove = ctx.createLinearGradient(0, 0, w, 0);
  groove.addColorStop(0.0, 'rgba(10,12,18,0.55)');
  groove.addColorStop(0.18, 'rgba(22,26,35,0.0)');
  groove.addColorStop(0.5, 'rgba(6,8,12,0.45)');
  groove.addColorStop(0.82, 'rgba(22,26,35,0.0)');
  groove.addColorStop(1.0, 'rgba(10,12,18,0.55)');
  ctx.fillStyle = groove;
  ctx.fillRect(0, 0, w, h);

  // Mineral asphalt aggregate speckles
  for (let i = 0; i < 12000; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const v = 18 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Sweeping rubber streaks hinting at racing line
  ctx.strokeStyle = 'rgba(5, 7, 10, 0.35)';
  ctx.lineWidth = 10;
  for (let k = 0; k < 6; k++) {
    const bx = 90 + k * 66 + (rand() - 0.5) * 18;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + (rand() - 0.5) * 12, h);
    ctx.stroke();
  }

  // Crisp painted white track edge lines
  ctx.fillStyle = '#e5e9f0';
  ctx.fillRect(18, 0, 12, h);
  ctx.fillRect(w - 30, 0, 12, h);

  // Subtle amber dashed center tandem reference line
  ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
  for (let y = 16; y < h; y += 96) {
    ctx.fillRect(w / 2 - 4, y, 8, 48);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a bright diagonal hazard strip texture for clipping zone pavement markings. */
function createClippingStripTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#f59e0b';
  for (let y = -64; y < 320; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 26);
    ctx.lineTo(128, y + 50);
    ctx.lineTo(0, y + 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 0, 122, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a wide, smooth, zero-self-intersection closed-loop drift circuit layout. */
export function createDriftTrackData(): DriftTrackData {
  const halfWidth = 8.4; // 16.8m total drivable tarmac — super wide for tandem battles!
  const wallOffset = halfWidth + 2.8;

  // Carefully sculpted circuit: long start straight -> fast sweeping T1 -> wide drift arc T2 -> S-transition T3 -> big hairpin T4 -> fast return T5
  const controlPoints = [
    new THREE.Vector3(0, 0, -48),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 52),
    new THREE.Vector3(16, 0, 92),
    new THREE.Vector3(58, 0, 106),
    new THREE.Vector3(102, 0, 86),
    new THREE.Vector3(114, 0, 38),
    new THREE.Vector3(82, 0, 8),
    new THREE.Vector3(98, 0, -42),
    new THREE.Vector3(84, 0, -90),
    new THREE.Vector3(34, 0, -106),
    new THREE.Vector3(-12, 0, -88),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const length = curve.getLength();
  const sampleCount = 320;

  const rawPts: THREE.Vector3[] = [];
  for (let i = 0; i < sampleCount; i++) {
    rawPts.push(curve.getPointAt(i / sampleCount));
  }

  const samples: TrackSample[] = [];
  let accumS = 0;
  for (let i = 0; i < sampleCount; i++) {
    const prev = rawPts[(i - 1 + sampleCount) % sampleCount];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % sampleCount];

    if (i > 0) {
      accumS += curr.distanceTo(prev);
    }

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const tx = dx / dLen;
    const tz = dz / dLen;
    // Right normal: T x Up = (-tz, tx)
    const nx = -tz;
    const nz = tx;

    // Signed curvature via angle difference between prev->curr and curr->next
    const a1 = Math.atan2(curr.x - prev.x, curr.z - prev.z);
    const a2 = Math.atan2(next.x - curr.x, next.z - curr.z);
    let dA = a2 - a1;
    while (dA > Math.PI) dA -= Math.PI * 2;
    while (dA < -Math.PI) dA += Math.PI * 2;
    const segLen = Math.max(0.5, (curr.distanceTo(prev) + next.distanceTo(curr)) * 0.5);
    const curvature = dA / segLen;

    samples.push({ x: curr.x, z: curr.z, tx, tz, nx, nz, s: accumS, curvature });
  }

  const exactLength = accumS + rawPts[0].distanceTo(rawPts[sampleCount - 1]);

  // Compute minimap bounding box normalized to 8..92 in a 100x100 SVG viewBox
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const pt of samples) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = 80 / Math.max(spanX, spanZ);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const mapToMinimap = (x: number, z: number) => ({
    // Flip X so looking down +Z matches screen orientation cleanly
    mx: 50 - (x - cx) * scale,
    my: 50 - (z - cz) * scale,
  });

  const minimapPath =
    samples
      .filter((_, i) => i % 2 === 0)
      .map((pt, i) => {
        const { mx, my } = mapToMinimap(pt.x, pt.z);
        return `${i === 0 ? 'M' : 'L'}${mx.toFixed(1)},${my.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  // Pick 4 outer clipping zones sitting in the hearts of the 4 biggest corners
  const zoneDefs: { frac: number; span: number; side: 1 | -1; label: string }[] = [
    { frac: 0.21, span: 36, side: 1, label: 'CLIP 1' },
    { frac: 0.37, span: 34, side: 1, label: 'CLIP 2' },
    { frac: 0.58, span: 34, side: -1, label: 'CLIP 3' },
    { frac: 0.78, span: 40, side: 1, label: 'CLIP 4' },
  ];

  const clippingZones: ClippingZone[] = zoneDefs.map((zd, idx) => {
    const midS = zd.frac * exactLength;
    const sIdx = Math.floor(zd.frac * sampleCount) % sampleCount;
    const sp = samples[sIdx];
    const outerSide = sp.curvature >= 0 ? 1 : -1;
    const side: 1 | -1 = outerSide === 1 ? 1 : -1;
    return {
      id: idx + 1,
      label: zd.label,
      startS: (midS - zd.span * 0.5 + exactLength) % exactLength,
      endS: (midS + zd.span * 0.5) % exactLength,
      side,
      minLat: side > 0 ? halfWidth * 0.15 : -halfWidth - 0.5,
      maxLat: side > 0 ? halfWidth + 0.5 : -halfWidth * 0.15,
      centerX: sp.x + sp.nx * side * (halfWidth * 0.55),
      centerZ: sp.z + sp.nz * side * (halfWidth * 0.55),
    };
  });

  const sampleNearest = (x: number, z: number, hintIndex?: number): TrackSampleResult => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < sampleCount) {
      const window = 26;
      for (let off = -window; off <= window; off++) {
        const idx = (hintIndex + off + sampleCount) % sampleCount;
        const sp = samples[idx];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      if (bestDistSq > 45 * 45) {
        for (let idx = 0; idx < sampleCount; idx++) {
          const sp = samples[idx];
          const dx = x - sp.x;
          const dz = z - sp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
    } else {
      for (let idx = 0; idx < sampleCount; idx++) {
        const sp = samples[idx];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    const sp = samples[bestIdx];
    const lat = (x - sp.x) * sp.nx + (z - sp.z) * sp.nz;
    const along = (x - sp.x) * sp.tx + (z - sp.z) * sp.tz;
    const s = (sp.s + along + exactLength) % exactLength;
    return {
      index: bestIdx,
      s,
      lat,
      tx: sp.tx,
      tz: sp.tz,
      nx: sp.nx,
      nz: sp.nz,
      curvature: sp.curvature,
      distSq: bestDistSq,
    };
  };

  const getPoseAtS = (rawS: number, latOffset = 0) => {
    const s = ((rawS % exactLength) + exactLength) % exactLength;
    const fIdx = (s / exactLength) * sampleCount;
    const i0 = Math.floor(fIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const t = fIdx - Math.floor(fIdx);
    const a = samples[i0];
    const b = samples[i1];
    const x = THREE.MathUtils.lerp(a.x, b.x, t);
    const z = THREE.MathUtils.lerp(a.z, b.z, t);
    const tx = THREE.MathUtils.lerp(a.tx, b.tx, t);
    const tz = THREE.MathUtils.lerp(a.tz, b.tz, t);
    const nx = THREE.MathUtils.lerp(a.nx, b.nx, t);
    const nz = THREE.MathUtils.lerp(a.nz, b.nz, t);
    const curvature = THREE.MathUtils.lerp(a.curvature, b.curvature, t);
    return {
      x: x + nx * latOffset,
      z: z + nz * latOffset,
      heading: Math.atan2(tx, tz),
      curvature,
    };
  };

  return {
    samples,
    length: exactLength,
    halfWidth,
    wallOffset,
    clippingZones,
    minimapPath,
    mapToMinimap,
    sampleNearest,
    getPoseAtS,
  };
}

/** Builds a flat horizontal ribbon mesh along the closed track loop with upward (+Y) normals. */
function buildLoopRibbonGeometry(
  samples: TrackSample[],
  trackLength: number,
  latInner: number,
  latOuter: number,
  y: number,
  uvRepeatLength: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const sp = samples[i % n];
    const sCoord = i === n ? trackLength : sp.s;
    const v = sCoord / uvRepeatLength;

    positions.push(sp.x + sp.nx * latInner, y, sp.z + sp.nz * latInner);
    uvs.push(0, v);

    positions.push(sp.x + sp.nx * latOuter, y, sp.z + sp.nz * latOuter);
    uvs.push(1, v);

    if (i < n) {
      const i0 = i * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i2, i2, i1, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a vertical barrier wall ribbon following the track edge cleanly. */
function buildWallRibbonGeometry(
  samples: TrackSample[],
  lat: number,
  height: number,
  thickness: number,
  yBase: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const indices: number[] = [];

  const innerLat = lat - (lat > 0 ? thickness * 0.5 : -thickness * 0.5);
  const outerLat = lat + (lat > 0 ? thickness * 0.5 : -thickness * 0.5);

  for (let i = 0; i <= n; i++) {
    const sp = samples[i % n];
    // 4 vertices per ring: inner-bot, inner-top, outer-top, outer-bot
    positions.push(sp.x + sp.nx * innerLat, yBase, sp.z + sp.nz * innerLat);
    positions.push(sp.x + sp.nx * innerLat, yBase + height, sp.z + sp.nz * innerLat);
    positions.push(sp.x + sp.nx * outerLat, yBase + height, sp.z + sp.nz * outerLat);
    positions.push(sp.x + sp.nx * outerLat, yBase, sp.z + sp.nz * outerLat);

    if (i < n) {
      const b = i * 4;
      const nb = (i + 1) * 4;
      // inner face
      indices.push(b + 0, nb + 0, b + 1, b + 1, nb + 0, nb + 1);
      // top face
      indices.push(b + 1, nb + 1, b + 2, b + 2, nb + 1, nb + 2);
      // outer face
      indices.push(b + 2, nb + 2, b + 3, b + 3, nb + 2, nb + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a partial ribbon along a track segment (used for glowing Clipping Zones). */
function buildSegmentRibbonGeometry(
  samples: TrackSample[],
  trackLength: number,
  startS: number,
  endS: number,
  latInner: number,
  latOuter: number,
  y: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const pts: TrackSample[] = [];
  const inRange = (s: number) =>
    startS <= endS ? s >= startS && s <= endS : s >= startS || s <= endS;

  for (let i = 0; i < n; i++) {
    if (inRange(samples[i].s)) pts.push(samples[i]);
  }
  if (pts.length < 2) return new THREE.BufferGeometry();

  // Sort smoothly if wrapping past 0
  if (startS > endS) {
    pts.sort((a, b) => {
      const sa = a.s < startS ? a.s + trackLength : a.s;
      const sb = b.s < startS ? b.s + trackLength : b.s;
      return sa - sb;
    });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const sp = pts[i];
    const v = i / (pts.length - 1);
    positions.push(sp.x + sp.nx * latInner, y, sp.z + sp.nz * latInner);
    uvs.push(0, v);
    positions.push(sp.x + sp.nx * latOuter, y, sp.z + sp.nz * latOuter);
    uvs.push(1, v);
    if (i < pts.length - 1) {
      const i0 = i * 2;
      indices.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the complete wide illuminated 3D Drift Circuit Autódromo! */
export function buildDriftCircuitWorld(maxAnisotropy: number): DriftWorldHandle {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const trackRes = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rand = seededRand(2028);

  const track = createDriftTrackData();
  const { samples, length, halfWidth, wallOffset } = track;

  // 1. TWILIGHT SKY DOME & HORIZON ATMOSPHERE
  const skyTex = trackRes(createTwilightSkyTexture());
  const skyDome = new THREE.Mesh(
    trackRes(new THREE.SphereGeometry(420, 32, 20)),
    trackRes(
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  skyDome.rotation.y = Math.PI * 0.35;
  group.add(skyDome);

  // Broad grass/turf terrain spanning past the horizon (zero void edges!)
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x16241d,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const ground = new THREE.Mesh(trackRes(new THREE.CircleGeometry(410, 48)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(46, -0.06, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // Gravel/concrete runoff apron outside both curbs
  const runoffMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x2b3140,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const runoffGeo = trackRes(
    buildLoopRibbonGeometry(samples, length, -wallOffset - 1.2, wallOffset + 1.2, -0.02, 18),
  );
  const runoffMesh = new THREE.Mesh(runoffGeo, runoffMat);
  runoffMesh.receiveShadow = true;
  group.add(runoffMesh);

  // 2. WIDE 16.8m CIRCUIT ASPHALT RIBBON
  const roadTex = trackRes(createCircuitAsphaltTexture(maxAnisotropy));
  const roadMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.78,
      metalness: 0.05,
      envMapIntensity: 0.14,
    }),
  );
  const roadGeo = trackRes(
    buildLoopRibbonGeometry(samples, length, -halfWidth, halfWidth, 0.0, 14),
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 3. RAISED RED & WHITE RACING CURBS (Zebras)
  const curbTex = trackRes(createCurbTexture(maxAnisotropy));
  const curbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );
  const curbLeftGeo = trackRes(
    buildLoopRibbonGeometry(samples, length, -halfWidth - 0.85, -halfWidth + 0.02, 0.022, 4.5),
  );
  const curbRightGeo = trackRes(
    buildLoopRibbonGeometry(samples, length, halfWidth - 0.02, halfWidth + 0.85, 0.022, 4.5),
  );
  group.add(new THREE.Mesh(curbLeftGeo, curbMat));
  group.add(new THREE.Mesh(curbRightGeo, curbMat));

  // 4. CONCRETE JERSEY SAFETY WALLS + AMBER/WHITE REFLECTOR STRIPS
  const wallMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0x566075,
      roughness: 0.78,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  const wallLeftGeo = trackRes(buildWallRibbonGeometry(samples, -wallOffset, 1.05, 0.55, 0));
  const wallRightGeo = trackRes(buildWallRibbonGeometry(samples, wallOffset, 1.05, 0.55, 0));
  group.add(new THREE.Mesh(wallLeftGeo, wallMat));
  group.add(new THREE.Mesh(wallRightGeo, wallMat));

  // Top guardrail glow bands along outer walls (makes every corner super readable at night!)
  const bandMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const bandInnerMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
  const bandGeoR = trackRes(buildWallRibbonGeometry(samples, wallOffset - 0.18, 0.16, 0.16, 0.92));
  const bandGeoL = trackRes(buildWallRibbonGeometry(samples, -wallOffset + 0.18, 0.14, 0.14, 0.92));
  group.add(new THREE.Mesh(bandGeoR, bandMat));
  group.add(new THREE.Mesh(bandGeoL, bandInnerMat));

  // 5. GLOWING CLIPPING ZONES + FOAM APEX CONES
  const clipTex = trackRes(createClippingStripTexture());
  const clipMaterials: THREE.MeshBasicMaterial[] = [];
  const coneGeo = trackRes(new THREE.ConeGeometry(0.28, 0.72, 8));
  const coneMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  const coneGlowMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

  track.clippingZones.forEach((zone) => {
    const mat = trackRes(
      new THREE.MeshBasicMaterial({
        map: clipTex,
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    clipMaterials.push(mat);
    const latA = zone.side > 0 ? halfWidth - 2.3 : -halfWidth + 0.25;
    const latB = zone.side > 0 ? halfWidth - 0.25 : -halfWidth + 2.3;
    const zGeo = trackRes(
      buildSegmentRibbonGeometry(samples, length, zone.startS, zone.endS, latA, latB, 0.032),
    );
    group.add(new THREE.Mesh(zGeo, mat));

    // 4 illuminated clipping cones marking entry/apex/exit of each zone
    for (let k = 0; k < 4; k++) {
      const f = k / 3;
      const dist =
        zone.startS <= zone.endS
          ? THREE.MathUtils.lerp(zone.startS, zone.endS, f)
          : zone.startS + f * (length - zone.startS + zone.endS);
      const pose = track.getPoseAtS(dist, zone.side * (halfWidth + 0.6));
      const cone = new THREE.Mesh(coneGeo, k === 1 || k === 2 ? coneGlowMat : coneMat);
      cone.position.set(pose.x, 0.36, pose.z);
      group.add(cone);
    }
  });

  // 6. START / FINISH CHECKERED LINE & OVERHEAD GANTRY + LIVE COUNTDOWN LIGHTS
  const startPose = track.getPoseAtS(0);
  const startGroup = new THREE.Group();
  startGroup.position.set(startPose.x, 0, startPose.z);
  startGroup.rotation.y = startPose.heading;

  const checkTex = trackRes(createCheckeredTexture());
  const finishStrip = new THREE.Mesh(
    trackRes(new THREE.PlaneGeometry(halfWidth * 2, 2.2)),
    trackRes(new THREE.MeshBasicMaterial({ map: checkTex })),
  );
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.position.y = 0.024;
  startGroup.add(finishStrip);

  const gantryMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.32 }),
  );
  [-wallOffset + 0.3, wallOffset - 0.3].forEach((gx) => {
    const leg = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.65, 8.2, 0.85)), gantryMat);
    leg.position.set(gx, 4.1, 0);
    startGroup.add(leg);
  });
  const truss = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(wallOffset * 2 + 1.2, 1.5, 1.1)),
    gantryMat,
  );
  truss.position.set(0, 8.1, 0);
  startGroup.add(truss);

  const banner = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(halfWidth * 1.85, 1.15, 1.22)),
    trackRes(new THREE.MeshBasicMaterial({ map: checkTex })),
  );
  banner.position.set(0, 8.1, 0);
  startGroup.add(banner);

  // Overhead countdown light pods (visible from behind start grid!)
  const treeBulbs: { mesh: THREE.Mesh; idx: number; onHex: number }[] = [];
  const bulbSpecs = [
    { x: -2.4, idx: 1, onHex: 0xef4444 },
    { x: -0.8, idx: 2, onHex: 0xfbbf24 },
    { x: 0.8, idx: 3, onHex: 0xfbbf24 },
    { x: 2.4, idx: 4, onHex: 0x34d399 },
  ];
  bulbSpecs.forEach((bs) => {
    const b = new THREE.Mesh(
      trackRes(new THREE.SphereGeometry(0.32, 10, 10)),
      trackRes(new THREE.MeshBasicMaterial({ color: 0x1e293b })),
    );
    b.position.set(bs.x, 7.15, -0.62);
    startGroup.add(b);
    treeBulbs.push({ mesh: b, idx: bs.idx, onHex: bs.onHex });
  });
  group.add(startGroup);

  // 7. STADIUM FLOODLIGHT TOWERS (16 towers evenly illuminating the circuit!)
  const poleMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.72, roughness: 0.36 }),
  );
  const bulbMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const haloTex = trackRes(createGlowTexture('rgba(255,245,205,0.92)', 'rgba(251,146,60,0.4)'));
  const poolTex = trackRes(createRoadLightPoolTexture());
  const poolMat = trackRes(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xffd089,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const towerCount = 16;
  const poleGeo = trackRes(new THREE.CylinderGeometry(0.18, 0.32, 14.5, 7));
  const headGeo = trackRes(new THREE.BoxGeometry(2.8, 0.65, 0.55));
  const bulbGeo = trackRes(new THREE.BoxGeometry(2.5, 0.42, 0.22));
  const poolGeo = trackRes(new THREE.PlaneGeometry(14, 14));

  for (let i = 0; i < towerCount; i++) {
    const frac = i / towerCount;
    const sp = samples[Math.floor(frac * samples.length) % samples.length];
    const side = i % 2 === 0 ? 1 : -1;
    const px = sp.x + sp.nx * side * (wallOffset + 2.4);
    const pz = sp.z + sp.nz * side * (wallOffset + 2.4);

    const tg = new THREE.Group();
    tg.position.set(px, 0, pz);
    // Point head back toward track center
    tg.rotation.y = Math.atan2(sp.x - px, sp.z - pz);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 7.25;
    tg.add(pole);

    const head = new THREE.Mesh(headGeo, poleMat);
    head.position.set(0, 14.5, 0.5);
    head.rotation.x = 0.45;
    tg.add(head);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 14.4, 0.72);
    bulb.rotation.x = 0.45;
    tg.add(bulb);

    const halo = new THREE.Sprite(
      trackRes(
        new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    halo.scale.set(9.5, 9.5, 1);
    halo.position.set(0, 14.3, 1.0);
    tg.add(halo);
    group.add(tg);

    // Soft golden light pool painted onto asphalt
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(sp.x + sp.nx * side * 3.0, 0.015, sp.z + sp.nz * side * 3.0);
    group.add(pool);
  }

  // 8. GRANDSTANDS & PIT GARAGES ALONG THE MAIN STRAIGHT
  const standMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x1e2638, roughness: 0.76, metalness: 0.25 }),
  );
  const roofMat = trackRes(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 }),
  );
  const accentAmber = trackRes(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const accentCyan = trackRes(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  // East Grandstand flanking start straight
  const stand = new THREE.Group();
  for (let tier = 0; tier < 4; tier++) {
    const step = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(2.4, 1.15, 76)),
      tier % 2 === 0 ? standMat : roofMat,
    );
    step.position.set(tier * 2.1, 0.58 + tier * 1.1, 0);
    stand.add(step);
  }
  const awning = new THREE.Mesh(trackRes(new THREE.BoxGeometry(10.5, 0.45, 78)), roofMat);
  awning.position.set(3.2, 8.6, 0);
  awning.rotation.z = -0.14;
  stand.add(awning);
  const fascia = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.3, 0.42, 78)), accentAmber);
  fascia.position.set(-1.9, 9.25, 0);
  stand.add(fascia);
  stand.position.set(-22, 0, 2);
  group.add(stand);

  // West Pit Garages & Race Control Tower
  const pit = new THREE.Group();
  const pitBody = new THREE.Mesh(trackRes(new THREE.BoxGeometry(11, 5.2, 62)), standMat);
  pitBody.position.y = 2.6;
  pit.add(pitBody);
  const pitStripe = new THREE.Mesh(trackRes(new THREE.BoxGeometry(11.3, 0.45, 62)), accentCyan);
  pitStripe.position.y = 4.9;
  pit.add(pitStripe);
  const tower = new THREE.Mesh(trackRes(new THREE.BoxGeometry(8, 12.5, 11)), roofMat);
  tower.position.set(0, 6.25, -14);
  pit.add(tower);
  const towerGlass = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(8.3, 2.2, 10)),
    trackRes(new THREE.MeshBasicMaterial({ color: 0xfde68a })),
  );
  towerGlass.position.set(0, 9.8, -14);
  pit.add(towerGlass);
  pit.position.set(22, 0, 0);
  group.add(pit);

  // Scattered Tire Stacks inside infield corners for authentic drift track feel
  const stackGeo = trackRes(new THREE.CylinderGeometry(0.85, 0.85, 1.15, 10));
  const stackMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.9 }));
  const stackCount = 26;
  const tireStacks = new THREE.InstancedMesh(stackGeo, stackMat, stackCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stackCount; i++) {
    const idx = Math.floor((i / stackCount) * samples.length) % samples.length;
    const sp = samples[idx];
    const side = i % 2 === 0 ? 1 : -1;
    dummy.position.set(
      sp.x + sp.nx * side * (wallOffset + 1.05),
      0.58,
      sp.z + sp.nz * side * (wallOffset + 1.05),
    );
    dummy.scale.setScalar(0.9 + (i % 3) * 0.14);
    dummy.updateMatrix();
    tireStacks.setMatrixAt(i, dummy.matrix);
  }
  tireStacks.computeBoundingSphere();
  group.add(tireStacks);

  // Distant lit skyline ring around the circuit (zero dark void!)
  const silMat = trackRes(new THREE.MeshBasicMaterial({ color: 0x1b1e30, fog: true }));
  const winAmber = trackRes(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const winBlue = trackRes(new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const rad = 240 + rand() * 55;
    const bw = 16 + rand() * 18;
    const bh = 18 + rand() * 52;
    const bx = 46 + Math.sin(a) * rad;
    const bz = Math.cos(a) * rad;
    const b = new THREE.Mesh(trackRes(new THREE.BoxGeometry(bw, bh, bw)), silMat);
    b.position.set(bx, bh * 0.5 - 1, bz);
    group.add(b);

    if (i % 2 === 0) {
      const strip = new THREE.Mesh(
        trackRes(new THREE.BoxGeometry(bw * 0.65, 1.4, 0.8)),
        i % 4 === 0 ? winAmber : winBlue,
      );
      strip.position.set(bx, bh * 0.68, bz);
      strip.lookAt(46, bh * 0.68, 0);
      group.add(strip);
    }
  }

  // Stylized dark pine/tree mounds around infield & outfield via InstancedMesh
  const treeGeo = trackRes(new THREE.ConeGeometry(2.6, 8.5, 7));
  const treeMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1b3a2e, roughness: 0.88 }));
  const treePositions: [number, number, number][] = [];
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2;
    const r = 132 + rand() * 88;
    const tx = 46 + Math.sin(a) * r;
    const tz = Math.cos(a) * r;
    if (Math.sqrt(track.sampleNearest(tx, tz).distSq) > wallOffset + 12) {
      treePositions.push([tx, tz, 0.8 + rand() * 0.65]);
    }
  }
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, Math.max(1, treePositions.length));
  treePositions.forEach(([tx, tz, sc], idx) => {
    dummy.position.set(tx, 4.0 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trees.setMatrixAt(idx, dummy.matrix);
  });
  trees.computeBoundingSphere();
  group.add(trees);

  let animTime = 0;

  return {
    group,
    track,
    update: (dt, countdownStep, activeClipId) => {
      animTime += dt;

      // Update countdown gantry lights
      treeBulbs.forEach((b) => {
        const mat = b.mesh.material as THREE.MeshBasicMaterial;
        const on =
          b.idx === 4 ? countdownStep === 4 : countdownStep >= b.idx && countdownStep <= 3;
        mat.color.setHex(on ? b.onHex : 0x1e293b);
      });

      // Pulse clipping zone glow brightly when player slides through one!
      clipMaterials.forEach((mat, i) => {
        const isHit = i + 1 === activeClipId;
        mat.color.setHex(isHit ? 0x34d399 : 0xfbbf24);
        mat.opacity = isHit ? 0.96 : 0.6 + Math.sin(animTime * 4 + i) * 0.14;
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
