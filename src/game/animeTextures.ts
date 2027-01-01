import * as THREE from 'three';

/**
 * Shared procedural textures and anime cel-shading helpers.
 * Zero external image/network fetches — 100% canvas & DataTexture generated.
 */

let cachedToonRamp3: THREE.DataTexture | null = null;
let cachedToonRamp4: THREE.DataTexture | null = null;
let cachedInkMaterial: THREE.MeshBasicMaterial | null = null;

/** 3-step sharp anime cel-shading ramp for hero body panels. */
export function getToonRamp3(): THREE.DataTexture {
  if (cachedToonRamp3) return cachedToonRamp3;
  // Deep shadow -> crisp midtone -> bright cel highlight
  const data = new Uint8Array([88, 178, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp3 = tex;
  return tex;
}

/** 4-step anime ramp for softer metallic & asphalt transitions. */
export function getToonRamp4(): THREE.DataTexture {
  if (cachedToonRamp4) return cachedToonRamp4;
  const data = new Uint8Array([64, 132, 206, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp4 = tex;
  return tex;
}

/** Shared anime ink outline material (inverted hull BackSide). */
export function getInkMaterial(color = 0x0b0d18): THREE.MeshBasicMaterial {
  if (color === 0x0b0d18 && cachedInkMaterial) return cachedInkMaterial;
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  if (color === 0x0b0d18) cachedInkMaterial = mat;
  return mat;
}

/**
 * Adds a crisp inverted-hull anime ink outline around a mesh.
 * Scale slightly outward so edges read sharply like hand-drawn animation.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.032,
  color = 0x0b0d18,
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getInkMaterial(color));
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

export type AnimePaintFinish = 'gloss' | 'metallic' | 'matte';

const cachedFinishRamps: Partial<Record<AnimePaintFinish, THREE.DataTexture>> = {};
let cachedCreaseInkMat: THREE.LineBasicMaterial | null = null;
let cachedAnimeGlassTex: THREE.CanvasTexture | null = null;
let cachedStarburstMain: THREE.CanvasTexture | null = null;
let cachedStarburstGlint: THREE.CanvasTexture | null = null;

/** Crisp stepped cel-shading gradient ramp calibrated per paint finish. */
export function getAnimeToonRamp(finish: AnimePaintFinish): THREE.DataTexture {
  const existing = cachedFinishRamps[finish];
  if (existing) return existing;

  // Values in [0..255] mapped cleanly across shadow -> mid -> lit -> bright band
  const data =
    finish === 'matte'
      ? new Uint8Array([108, 178, 240])
      : finish === 'metallic'
      ? new Uint8Array([78, 140, 208, 255])
      : new Uint8Array([92, 158, 222, 255]);

  const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedFinishRamps[finish] = tex;
  return tex;
}

/**
 * Shared thin dark cel-ink material for geometric panel creases (EdgesGeometry).
 * Deep cool graphite-indigo (#0d1019) reads crisply against sunset & asphalt.
 */
export function getAnimeCreaseLineMaterial(opacity = 0.88): THREE.LineBasicMaterial {
  if (opacity === 0.88 && cachedCreaseInkMat) return cachedCreaseInkMat;
  const mat = new THREE.LineBasicMaterial({
    color: 0x0d1019,
    transparent: opacity < 1,
    opacity,
    depthTest: true,
    depthWrite: false,
  });
  if (opacity === 0.88) cachedCreaseInkMat = mat;
  return mat;
}

/**
 * Computes averaged smooth normals across coincident vertices so normal-extruded
 * inverted-hull anime outlines stay watertight with zero cracks on beveled edges!
 */
export function buildSmoothNormalOutlineGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const posAttr = source.getAttribute('position');
  const normAttr = source.getAttribute('normal');
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', posAttr.clone());
  if (source.index) {
    out.setIndex(source.index.clone());
  }

  const count = posAttr.count;
  const accum = new Map<string, [number, number, number]>();

  const keyAt = (i: number) =>
    `${Math.round(posAttr.getX(i) * 1000)},${Math.round(posAttr.getY(i) * 1000)},${Math.round(posAttr.getZ(i) * 1000)}`;

  for (let i = 0; i < count; i++) {
    const key = keyAt(i);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    if (normAttr) {
      nx = normAttr.getX(i);
      ny = normAttr.getY(i);
      nz = normAttr.getZ(i);
    }
    const prev = accum.get(key);
    if (prev) {
      prev[0] += nx;
      prev[1] += ny;
      prev[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  const smoothNormals = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const avg = accum.get(keyAt(i));
    let nx = avg ? avg[0] : 0;
    let ny = avg ? avg[1] : 1;
    let nz = avg ? avg[2] : 0;
    const len = Math.hypot(nx, ny, nz) || 1;
    smoothNormals[i * 3] = nx / len;
    smoothNormals[i * 3 + 1] = ny / len;
    smoothNormals[i * 3 + 2] = nz / len;
  }

  out.setAttribute('normal', new THREE.BufferAttribute(smoothNormals, 3));
  return out;
}

const cachedOutlineMats = new Map<string, THREE.ShaderMaterial>();

/**
 * Watertight distance-stabilized normal-extruded anime ink outline shader.
 * Cached by (thickness, colorHex) so cars share GPU shader programs with zero stall!
 */
export function createAnimeOutlineMaterial(
  thickness = 0.0085,
  colorHex = 0x0e111a,
): THREE.ShaderMaterial {
  const key = `${thickness.toFixed(4)}_${colorHex}`;
  const existing = cachedOutlineMats.get(key);
  if (existing) return existing;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec4 mvCenter = modelViewMatrix * vec4(position, 1.0);
        float dist = length(mvCenter.xyz);
        float t = clamp(uThickness * (0.68 + dist * 0.085), uThickness * 0.65, uThickness * 1.95);
        vec3 extruded = position + normalize(normal) * t;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
    depthTest: true,
    fog: false,
  });
  cachedOutlineMats.set(key, mat);
  return mat;
}

/**
 * Adds a thin, crack-free normal-extruded inverted-hull anime outline to a car mesh.
 * Shares cached outline ShaderMaterials to eliminate WebGL program compilation stalls.
 */
export function addAnimeHullOutline(
  mesh: THREE.Mesh,
  thickness: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colorHex = 0x0e111a,
): THREE.Mesh {
  const geo = track(buildSmoothNormalOutlineGeometry(mesh.geometry));
  const mat = createAnimeOutlineMaterial(thickness, colorHex);
  const outline = new THREE.Mesh(geo, mat);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.renderOrder = 0;
  mesh.add(outline);
  return outline;
}

/**
 * Adds razor-thin dark ink panel & crease lines along geometric folds above thresholdDeg.
 */
export function addAnimeCreaseLines(
  mesh: THREE.Mesh,
  thresholdDeg: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
  opacity = 0.88,
): THREE.LineSegments {
  const edges = track(new THREE.EdgesGeometry(mesh.geometry, thresholdDeg));
  const lines = new THREE.LineSegments(edges, getAnimeCreaseLineMaterial(opacity));
  lines.renderOrder = 2;
  mesh.add(lines);
  return lines;
}

/**
 * Creates a clean 90s JDM anime cel-shaded car paint material using MeshToonMaterial
 * enhanced with a lightweight cool-indigo shadow tint, crisp anime specular sheen
 * ribbon (gloss = sharp single ribbon, metallic = double layered ribbon, matte = clean 2-tone),
 * and subtle bright Fresnel edge rim to sculpt classic bodywork curves.
 */
export function createAnimePaintMaterial(
  color: THREE.Color,
  finish: AnimePaintFinish,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.MeshToonMaterial {
  const isMetallic = finish === 'metallic';
  const isMatte = finish === 'matte';

  const mat = new THREE.MeshToonMaterial({
    color: color.clone(),
    gradientMap: getAnimeToonRamp(finish),
  });

  const baseColorUniform = { value: color.clone() };
  mat.userData.animeBaseColor = baseColorUniform;

  mat.customProgramCacheKey = () => `anime_car_paint_${finish}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFinishMode = { value: isMatte ? 0.0 : isMetallic ? 2.0 : 1.0 };
    shader.uniforms.uBaseColor = baseColorUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAnimeWorldNormal;
        varying vec3 vAnimeViewDir;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vAnimeWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vec4 aWp = modelMatrix * vec4(transformed, 1.0);
        vAnimeViewDir = normalize(cameraPosition - aWp.xyz);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uFinishMode;
        uniform vec3 uBaseColor;
        varying vec3 vAnimeWorldNormal;
        varying vec3 vAnimeViewDir;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Cool indigo-slate anime shadow shift (matches Initial D cel palettes)
        float aLuma = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        float aShadowMask = 1.0 - smoothstep(0.18, 0.44, aLuma);
        vec3 aCoolShadow = uBaseColor * vec3(0.32, 0.36, 0.56);
        outgoingLight = mix(outgoingLight, max(outgoingLight * 0.72, aCoolShadow), aShadowMask * 0.62);

        vec3 aN = normalize(vAnimeWorldNormal);
        vec3 aV = normalize(vAnimeViewDir);
        float aNdotV = max(0.0, dot(aN, aV));

        // Crisp anime stepped highlight ribbon along curved upper surfaces
        if (uFinishMode > 0.5) {
          vec3 aLightDir = normalize(vec3(0.55, 0.78, 0.35));
          vec3 aH = normalize(aLightDir + aV);
          float aSpec = max(0.0, dot(aN, aH));
          float aTopMask = smoothstep(-0.08, 0.55, aN.y);
          float aBand1 = smoothstep(0.84, 0.875, aSpec) * (0.28 + 0.24 * aTopMask);
          outgoingLight += mix(uBaseColor, vec3(1.0, 0.98, 0.95), 0.76) * aBand1;

          // Double stepped cel sheen ribbon for metallic finish
          if (uFinishMode > 1.5) {
            float aBand2 = smoothstep(0.62, 0.66, aSpec) * (1.0 - smoothstep(0.76, 0.79, aSpec)) * 0.22;
            outgoingLight += mix(uBaseColor, vec3(0.86, 0.93, 1.0), 0.68) * aBand2;
          }
        }

        // Thin crisp Fresnel rim kiss framing body curves against night asphalt
        float aRim = smoothstep(0.66, 0.76, 1.0 - aNdotV) * smoothstep(-0.15, 0.4, aN.y);
        vec3 aRimTint = mix(uBaseColor, vec3(0.88, 0.93, 1.0), 0.7);
        outgoingLight += aRimTint * aRim * (uFinishMode > 0.5 ? 0.34 : 0.14);

        #include <opaque_fragment>
        `,
      );
  };

  return track(mat);
}

/**
 * Smoked dark navy-indigo anime cabin glass texture with bold crisp diagonal
 * reflection slash and dark rubber border edge (matches Initial D windshield sheen!).
 */
export function getAnimeGlassTexture(): THREE.CanvasTexture {
  if (cachedAnimeGlassTex) return cachedAnimeGlassTex;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Vertical deep smoked gradient from dark header to slightly lighter lower reflection
  const bg = ctx.createLinearGradient(0, 0, 0, s);
  bg.addColorStop(0.0, '#0a0f1c');
  bg.addColorStop(0.45, '#131d30');
  bg.addColorStop(0.82, '#222d44');
  bg.addColorStop(1.0, '#141a28');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Crisp angled anime sky reflection bands
  ctx.save();
  ctx.fillStyle = 'rgba(202, 224, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(s * 0.08, s);
  ctx.lineTo(s * 0.34, 0);
  ctx.lineTo(s * 0.52, 0);
  ctx.lineTo(s * 0.26, s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(235, 244, 255, 0.42)';
  ctx.beginPath();
  ctx.moveTo(s * 0.58, s);
  ctx.lineTo(s * 0.84, 0);
  ctx.lineTo(s * 0.91, 0);
  ctx.lineTo(s * 0.65, s);
  ctx.closePath();
  ctx.fill();

  // Thin crisp needle highlight line
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.moveTo(s * 0.93, s);
  ctx.lineTo(s * 1.0, s * 0.62);
  ctx.lineTo(s * 1.0, s * 0.72);
  ctx.lineTo(s * 0.96, s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle dark rubber gasket framing border
  ctx.strokeStyle = 'rgba(6, 9, 16, 0.95)';
  ctx.lineWidth = 22;
  ctx.strokeRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedAnimeGlassTex = tex;
  return tex;
}

/**
 * Intense multi-ray anime starburst headlight flare texture (inspired directly by
 * Initial D headlights: blazing pure-white core, horizontal streak & 8 sharp radiating rays).
 */
export function getStarburstFlareTexture(): THREE.CanvasTexture {
  if (cachedStarburstMain) return cachedStarburstMain;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  ctx.clearRect(0, 0, s, s);

  // 1. Broad soft ice-white outer bloom halo
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, s * 0.44);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.14, 'rgba(240, 249, 255, 0.88)');
  halo.addColorStop(0.32, 'rgba(191, 219, 254, 0.36)');
  halo.addColorStop(0.62, 'rgba(147, 197, 253, 0.1)');
  halo.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);

  // Helper to draw sharp tapered starburst ray
  const drawRay = (angleRad: number, length: number, halfWidth: number, alpha: number, tint = '240, 249, 255') => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    const rg = ctx.createLinearGradient(0, 0, length, 0);
    rg.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
    rg.addColorStop(0.22, `rgba(${tint}, ${alpha * 0.78})`);
    rg.addColorStop(0.68, `rgba(186, 230, 253, ${alpha * 0.22})`);
    rg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -halfWidth);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, halfWidth);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // 2. Wide crisp horizontal anamorphic headlight streak
  drawRay(0, s * 0.495, 18, 0.96, '255, 252, 235');
  drawRay(Math.PI, s * 0.495, 18, 0.96, '255, 252, 235');
  drawRay(0, s * 0.44, 7, 1.0, '255, 255, 255');
  drawRay(Math.PI, s * 0.44, 7, 1.0, '255, 255, 255');

  // 3. Sharp vertical cross rays
  drawRay(Math.PI / 2, s * 0.34, 10, 0.78);
  drawRay(-Math.PI / 2, s * 0.34, 10, 0.78);

  // 4. Primary intense diagonal starburst rays (asymmetric organic lengths matching anime lenses!)
  const diagAngles = [
    [0.52, s * 0.42, 11, 0.88],
    [Math.PI - 0.52, s * 0.39, 10, 0.85],
    [Math.PI + 0.54, s * 0.41, 10, 0.86],
    [-0.54, s * 0.43, 11, 0.9],
    // Finer secondary needle spikes
    [1.06, s * 0.29, 6.5, 0.72],
    [Math.PI - 1.08, s * 0.27, 6, 0.68],
    [Math.PI + 1.06, s * 0.28, 6.5, 0.7],
    [-1.08, s * 0.3, 6.5, 0.74],
    [0.24, s * 0.31, 5.5, 0.62],
    [Math.PI - 0.24, s * 0.3, 5.5, 0.6],
    [Math.PI + 0.25, s * 0.29, 5.5, 0.58],
    [-0.25, s * 0.32, 5.5, 0.64],
  ] as const;
  for (const [ang, len, hw, a] of diagAngles) {
    drawRay(ang, len, hw, a);
  }

  // 5. Blazing white horizontal elliptical lens core
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.45, 0.82);
  const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 56);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.45, 'rgba(255, 255, 255, 0.96)');
  core.addColorStop(0.85, 'rgba(224, 242, 254, 0.45)');
  core.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedStarburstMain = tex;
  return tex;
}

/** Crisp subtle secondary 4-point diamond flare glint to layer above headlights. */
export function getStarburstGlintTexture(): THREE.CanvasTexture {
  if (cachedStarburstGlint) return cachedStarburstGlint;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  ctx.clearRect(0, 0, s, s);

  const angles = [0.785, 2.356, 3.927, 5.498];
  for (const ang of angles) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const rg = ctx.createLinearGradient(0, 0, s * 0.48, 0);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.9)');
    rg.addColorStop(0.32, 'rgba(224,242,254,0.45)');
    rg.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(s * 0.48, 0);
    ctx.lineTo(0, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedStarburstGlint = tex;
  return tex;
}

/** Soft radial glow sprite texture (used for underglow neon, headlights, tail bloom). */
export function createGlowTexture(
  innerHex: string,
  midHex: string,
  aspect = 1,
): THREE.CanvasTexture {
  const w = 256;
  const h = Math.max(64, Math.round(256 / aspect));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  grad.addColorStop(0.0, innerHex);
  grad.addColorStop(0.32, midHex);
  grad.addColorStop(0.72, midHex.replace(/[\d.]+\)$/, '0.16)'));
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Dedicated crisp rectangular neon underglow pool matching the anime screenshot. */
export function createUnderglowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 512);
  // Broad soft wet-asphalt reflection halo
  const grad = ctx.createRadialGradient(128, 256, 18, 128, 256, 220);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Crisp bright neon tube bar streaks under side skirts
  const drawStrip = (x: number) => {
    const sg = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x - 16, 78, 32, 356);
  };
  drawStrip(44);
  drawStrip(212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Wet night anime highway asphalt texture (dashed white lanes, subtle sheen streaks, grain). */
export function createWetAsphaltTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  // Cool dark wet slate asphalt base
  ctx.fillStyle = '#202636';
  ctx.fillRect(0, 0, w, h);

  // Wet longitudinal streaks matching anime rain-slick highway look
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 620; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 18 + rand() * 88;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(110, 130, 175, ${0.04 + rand() * 0.08})`
      : `rgba(12, 16, 26, ${0.12 + rand() * 0.16})`;
    ctx.fillRect(x, y, 1.5 + rand() * 3.5, len);
  }

  // Subtle fine aggregate noise
  for (let i = 0; i < 1800; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 25 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${v},${v + 6},${v + 18},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Tire wear tracks (slightly darker + shinier in the 2 lanes)
  const lanes = [w * 0.28, w * 0.72];
  lanes.forEach((lx) => {
    const tr = ctx.createLinearGradient(lx - 72, 0, lx + 72, 0);
    tr.addColorStop(0, 'rgba(10,12,22,0)');
    tr.addColorStop(0.25, 'rgba(8,10,18,0.28)');
    tr.addColorStop(0.5, 'rgba(70,84,120,0.08)');
    tr.addColorStop(0.75, 'rgba(8,10,18,0.28)');
    tr.addColorStop(1, 'rgba(10,12,22,0)');
    ctx.fillStyle = tr;
    ctx.fillRect(lx - 72, 0, 144, h);
  });

  // Solid edge shoulder lines
  ctx.fillStyle = 'rgba(235, 244, 255, 0.85)';
  ctx.fillRect(24, 0, 8, h);
  ctx.fillRect(w - 32, 0, 8, h);

  // Crisp anime dashed center divider line
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.fillRect(w / 2 - 6, 36, 12, 184);
  ctx.fillRect(w / 2 - 6, 292, 12, 184);

  // Roughness map (darker = smoother wet puddles reflecting streetlights & neon!)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const rx = 18 + rand() * 44;
    const ry = 28 + rand() * 80;
    const g = rctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(22,22,22,0.75)');
    g.addColorStop(1, 'rgba(92,92,92,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 22);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 22);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

/** Speed-blurred anime night building facade with warm golden windows matching the user photo. */
export function createSpeedBlurCityTexture(seedInit = 42): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Horizontal brushed blocks simulating dramatic anime motion-blur panning
  const bColors = ['#181c2c', '#20263a', '#161a29', '#252c40', '#1d2133'];
  let x = 0;
  while (x < w) {
    const bw = 64 + Math.floor(rand() * 120);
    const bh = 95 + Math.floor(rand() * 145);
    const by = h - bh;
    const base = bColors[Math.floor(rand() * bColors.length)];
    ctx.fillStyle = base;
    ctx.fillRect(x, by, bw + 6, bh);

    // Subtle cornice shadow bands
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, by, bw + 6, 4);
    ctx.fillStyle = 'rgba(130, 145, 190, 0.14)';
    ctx.fillRect(x, by + 4, bw + 6, 3);

    // Horizontal motion-streaked glowing warm amber/cream/cyan windows!
    const rows = Math.floor((bh - 18) / 24);
    for (let r = 0; r < rows; r++) {
      const wy = by + 14 + r * 24;
      if (rand() < 0.25) continue;
      const winColor =
        rand() > 0.85
          ? 'rgba(125, 211, 252,'
          : rand() > 0.45
          ? 'rgba(253, 224, 128,'
          : 'rgba(251, 191, 86,';
      const stretch = 28 + rand() * 88;
      const wx = x + rand() * Math.max(10, bw - 20);
      const wg = ctx.createLinearGradient(wx - 24, 0, wx + stretch + 24, 0);
      wg.addColorStop(0, `${winColor}0)`);
      wg.addColorStop(0.2, `${winColor}0.82)`);
      wg.addColorStop(0.8, `${winColor}0.85)`);
      wg.addColorStop(1, `${winColor}0)`);
      ctx.fillStyle = wg;
      ctx.fillRect(wx - 24, wy, stretch + 48, 8 + rand() * 5);

      // Soft bloom halo around lit window band
      const bg = ctx.createLinearGradient(wx - 36, 0, wx + stretch + 36, 0);
      bg.addColorStop(0, `${winColor}0)`);
      bg.addColorStop(0.5, `${winColor}0.24)`);
      bg.addColorStop(1, `${winColor}0)`);
      ctx.fillStyle = bg;
      ctx.fillRect(wx - 36, wy - 7, stretch + 72, 24);
    }

    x += bw + Math.floor(rand() * 14);
  }

  // Dark street-level wall base with faint horizontal speed streaks
  const baseGrad = ctx.createLinearGradient(0, h - 42, 0, h);
  baseGrad.addColorStop(0, 'rgba(12, 16, 26, 0)');
  baseGrad.addColorStop(1, 'rgba(10, 13, 22, 0.92)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, h - 42, w, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural diagonal carbon-fiber weave texture for Carbon Hood & aero parts. */
export function createCarbonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141722';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#232938' : '#10131c';
      ctx.fillRect(x, y, 6, 4);
      ctx.fillStyle = alt ? '#30394d' : '#1a1f2c';
      ctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

const cachedPlateTextures = new Map<string, THREE.CanvasTexture>();

/** Procedural Mercosul-style classic Brazilian license plate texture (cached!). */
export function createPlateTexture(plate: string): THREE.CanvasTexture {
  const text = (plate || 'RETABR').slice(0, 7).toUpperCase();
  const existing = cachedPlateTextures.get(text);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 88;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 88);
  ctx.strokeStyle = '#090c14';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 80);

  // Top blue Mercosul band
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(8, 8, 240, 20);
  ctx.fillStyle = '#090c14';
  ctx.fillRect(8, 27, 240, 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BRASIL · PA', 128, 21);

  // Plate text with crisp ink weight
  ctx.fillStyle = '#0b0e17';
  ctx.font = '900 42px monospace';
  ctx.fillText(text, 128, 70);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  if (cachedPlateTextures.size > 24) {
    const firstKey = cachedPlateTextures.keys().next().value;
    if (firstKey !== undefined) {
      cachedPlateTextures.get(firstKey)?.dispose();
      cachedPlateTextures.delete(firstKey);
    }
  }
  cachedPlateTextures.set(text, tex);
  return tex;
}

/** Rotating circular NFS Underground turntable deck surface texture. */
export function createTurntableDeckTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  // Dark brushed steel base
  const rg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 256);
  rg.addColorStop(0.0, '#1e2538');
  rg.addColorStop(0.55, '#151a2a');
  rg.addColorStop(0.88, '#0f1320');
  rg.addColorStop(1.0, '#0a0d17');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, s, s);

  // Concentric technical rings
  [85, 148, 206, 238, 248].forEach((rad, i) => {
    ctx.strokeStyle = i === 3 ? 'rgba(245, 158, 11, 0.72)' : 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = i === 3 ? 4 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Radial panel seams & hazard arrows rotating visibly!
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(85, 0);
    ctx.lineTo(246, 0);
    ctx.stroke();

    // Glowing chevron tick on outer edge
    ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.85)' : 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(218, -5, 16, 10);
    ctx.restore();
  }

  // Center brushed medallion
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Checkered finish strip texture for 201m / 402m drag finish line. */
export function createCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const sz = 32;
  for (let y = 0; y < 64; y += sz) {
    for (let x = 0; x < 512; x += sz) {
      ctx.fillStyle = ((x / sz) + (y / sz)) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sz, sz);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
