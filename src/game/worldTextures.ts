import * as THREE from 'three';

/**
 * High-resolution procedural textures for the cinematic twilight Belém do Pará
 * drag racing expressway: sunset sky dome, PBR wet asphalt (albedo + roughness + bump),
 * shimmering bay water, crisp lit building facades, highway gantries, and billboards.
 */

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Dramatic twilight sunset-to-cobalt sky dome with warm amber/coral horizon glow,
 * soft dusk cloud layers lit gold underneath, and crisp upper twilight stars.
 */
export function createTwilightSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(2027);

  // Rich twilight sky gradient (equirectangular sphere: y=0 zenith .. y=h/2 horizon .. y=h nadir)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  skyGrad.addColorStop(0.0, '#0d1530'); // deep cobalt zenith
  skyGrad.addColorStop(0.28, '#1a2752'); // royal twilight blue
  skyGrad.addColorStop(0.52, '#3a3464'); // dusty violet
  skyGrad.addColorStop(0.7, '#754168'); // twilight magenta
  skyGrad.addColorStop(0.84, '#c46458'); // warm coral dusk
  skyGrad.addColorStop(0.94, '#f29f58'); // radiant amber horizon
  skyGrad.addColorStop(1.0, '#ffd48a'); // bright golden horizon glow
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.56);

  // Subtle dark lower hemisphere (reflected water/ground fog)
  const lowGrad = ctx.createLinearGradient(0, h * 0.54, 0, h);
  lowGrad.addColorStop(0.0, '#3a2c42');
  lowGrad.addColorStop(0.25, '#1d1c2e');
  lowGrad.addColorStop(1.0, '#0c0f1b');
  ctx.fillStyle = lowGrad;
  ctx.fillRect(0, h * 0.54, w, h * 0.46);

  // Warm radiant sunset halo sitting ahead-left over the distant Baía do Guajará
  const sunX = w * 0.42;
  const sunY = h * 0.495;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 210);
  sunHalo.addColorStop(0.0, 'rgba(255, 245, 200, 0.92)');
  sunHalo.addColorStop(0.18, 'rgba(255, 198, 110, 0.65)');
  sunHalo.addColorStop(0.45, 'rgba(232, 112, 82, 0.28)');
  sunHalo.addColorStop(1.0, 'rgba(232, 112, 82, 0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(0, 0, w, h);

  // Crisp upper twilight stars
  for (let i = 0; i < 220; i++) {
    const sx = rand() * w;
    const sy = rand() * (h * 0.3);
    const alpha = (1 - sy / (h * 0.3)) * (0.35 + rand() * 0.65);
    const sz = rand() > 0.85 ? 2 : 1.2;
    ctx.fillStyle = `rgba(240, 246, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, sz, sz);
  }

  // Painted layered dusk clouds lit golden-peach along their lower edges!
  for (let i = 0; i < 42; i++) {
    const cx = rand() * w;
    const cy = h * (0.24 + rand() * 0.23);
    const cw = 80 + rand() * 190;
    const ch = 10 + rand() * 20;
    const warmth = Math.min(1, (cy - h * 0.22) / (h * 0.25));

    // Cloud underside warm rim glow
    const rimG = ctx.createRadialGradient(cx, cy + ch * 0.35, 2, cx, cy + ch * 0.2, cw * 0.52);
    rimG.addColorStop(0.0, `rgba(255, ${Math.round(180 + warmth * 40)}, ${Math.round(120 + warmth * 20)}, ${(0.35 + warmth * 0.3).toFixed(2)})`);
    rimG.addColorStop(1.0, 'rgba(255, 140, 90, 0)');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ch * 0.35, cw * 0.54, ch * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft cool violet cloud body
    const bodyG = ctx.createRadialGradient(cx, cy - ch * 0.1, 2, cx, cy, cw * 0.48);
    bodyG.addColorStop(0.0, `rgba(48, 36, 72, ${(0.34 + rand() * 0.24).toFixed(2)})`);
    bodyG.addColorStop(1.0, 'rgba(48, 36, 72, 0)');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw * 0.5, ch, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon atmospheric glow band unifying sky and city skyline
  const haze = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.56);
  haze.addColorStop(0.0, 'rgba(245, 158, 96, 0)');
  haze.addColorStop(0.55, 'rgba(255, 188, 120, 0.28)');
  haze.addColorStop(1.0, 'rgba(62, 46, 78, 0.65)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.44, w, h * 0.12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-resolution 1024x1024 realistic wet dusk asphalt PBR texture trio:
 * - Albedo map (rich coarse aggregate grain, cracks, tire tracks, double amber edge lines, crisp dashes)
 * - Roughness map (glossy mirror rain puddles vs damp textured stone aggregate)
 * - Bump map (crisp gravel stone relief under grazing golden light)
 */
export function createRealisticAsphaltTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 1024;
  const rand = seededRand(4021);

  const colC = document.createElement('canvas');
  colC.width = s;
  colC.height = s;
  const ctx = colC.getContext('2d')!;

  const rghC = document.createElement('canvas');
  rghC.width = s;
  rghC.height = s;
  const rctx = rghC.getContext('2d')!;

  const bmpC = document.createElement('canvas');
  bmpC.width = s;
  bmpC.height = s;
  const bctx = bmpC.getContext('2d')!;

  // Base tarmac tone (authentic deep jet-black Brazilian asphalt!)
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(0, 0, s, s);
  rctx.fillStyle = '#ececec'; // ~0.92 matte black tarmac (prevents white grazing Fresnel glare!)
  rctx.fillRect(0, 0, s, s);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, s, s);

  // Subtle dark paving seam bands
  for (let i = 0; i < 12; i++) {
    const px = rand() * s;
    const py = rand() * s;
    const pw = 90 + rand() * 220;
    const ph = 180 + rand() * 340;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(20, 22, 27, 0.25)' : 'rgba(4, 5, 7, 0.4)';
    ctx.fillRect(px, py, pw, ph);
  }

  // Fine dark mineral aggregate grain (tactile real black asphalt, NOT dusty white!)
  for (let i = 0; i < 22000; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const bright = rand();
    const sz = bright > 0.88 ? 2.2 : 1.4;
    const v = 8 + Math.floor(bright * 24);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 2},0.48)`;
    ctx.fillRect(x, y, sz, sz);

    const bv = 92 + Math.floor(bright * 84);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Subtle darker tar-sealed hairline cracks
  ctx.strokeStyle = 'rgba(2, 3, 5, 0.72)';
  ctx.lineWidth = 1.8;
  for (let cIdx = 0; cIdx < 6; cIdx++) {
    let cx = rand() * s;
    let cy = rand() * s;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let st = 0; st < 10; st++) {
      cx += (rand() - 0.5) * 26;
      cy += 26 + rand() * 40;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Dual subtle darker rubber tire wear tracks (only slightly lower roughness, NEVER mirror white!)
  const laneCenters = [s * 0.29, s * 0.71];
  laneCenters.forEach((lx) => {
    [-58, 58].forEach((wheelOff) => {
      const wx = lx + wheelOff;
      const g = ctx.createLinearGradient(wx - 36, 0, wx + 36, 0);
      g.addColorStop(0.0, 'rgba(3, 4, 6, 0)');
      g.addColorStop(0.5, 'rgba(3, 4, 6, 0.58)');
      g.addColorStop(1.0, 'rgba(3, 4, 6, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(wx - 36, 0, 72, s);

      const rg = rctx.createLinearGradient(wx - 38, 0, wx + 38, 0);
      rg.addColorStop(0.0, 'rgba(220,220,220,0)');
      rg.addColorStop(0.5, 'rgba(195,195,195,0.55)'); // ~0.76 satin rubber track
      rg.addColorStop(1.0, 'rgba(220,220,220,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(wx - 38, 0, 76, s);
    });
  });

  // Subtle damp patches (kept strictly dark & 0.72-0.88 roughness so road stays JET BLACK!)
  for (let i = 0; i < 16; i++) {
    const px = rand() * s;
    const py = rand() * s;
    const rx = 28 + rand() * 80;
    const ry = 46 + rand() * 130;

    const pg = ctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pg.addColorStop(0.0, 'rgba(2, 3, 5, 0.55)');
    pg.addColorStop(0.75, 'rgba(2, 3, 5, 0.22)');
    pg.addColorStop(1.0, 'rgba(2, 3, 5, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const rg = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    rg.addColorStop(0.0, 'rgba(176,176,176,0.75)');
    rg.addColorStop(1.0, 'rgba(236,236,236,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Classic Brazilian highway continuous crisp white outer edge lines
  const drawEdgeLine = (x: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, 14, s);
    ctx.fillStyle = 'rgba(12,13,17,0.16)';
    for (let y = 0; y < s; y += 44) {
      if (rand() > 0.62) ctx.fillRect(x, y, 14, 6 + rand() * 10);
    }
  };
  drawEdgeLine(34, 'rgba(238, 242, 247, 0.92)');
  drawEdgeLine(s - 48, 'rgba(238, 242, 247, 0.92)');

  // Classic Brazilian highway golden-yellow dashed center divider line!
  ctx.fillStyle = '#f5be14';
  ctx.fillRect(s / 2 - 12, 44, 24, 232);
  ctx.fillRect(s / 2 - 12, 556, 24, 232);

  // Subtle tire wear speckling on center yellow dashes
  ctx.fillStyle = 'rgba(12, 13, 17, 0.2)';
  for (let i = 0; i < 110; i++) {
    ctx.fillRect(s / 2 - 13 + rand() * 26, rand() * s, 3, 4 + rand() * 10);
  }

  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 20);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrap(colC, true),
    roughnessMap: wrap(rghC, false),
    bumpMap: wrap(bmpC, false),
  };
}

/** Realistic red & white painted racing/expressway curb texture. */
export function createCurbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const blockH = 64;
  for (let y = 0; y < 512; y += blockH) {
    const isRed = (y / blockH) % 2 === 0;
    ctx.fillStyle = isRed ? '#b91c1c' : '#e2e8f0';
    ctx.fillRect(0, y, 128, blockH);
    // Concrete grime & wear
    ctx.fillStyle = 'rgba(15, 18, 26, 0.22)';
    ctx.fillRect(0, y + blockH - 6, 128, 6);
    ctx.fillRect(0, y, 18, blockH);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 48);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp architectural building facade texture with warm/cool lit apartment & office windows. */
export function createBuildingFacadeTexture(
  variant: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(800 + variant * 131);

  const wallPalettes = ['#1f2536', '#282c3f', '#242336', '#202b3d', '#2b2435'];
  ctx.fillStyle = wallPalettes[variant % wallPalettes.length];
  ctx.fillRect(0, 0, w, h);

  // Concrete horizontal floor spandrel bands
  const cols = variant % 2 === 0 ? 5 : 4;
  const rows = 14 + (variant % 3) * 3;
  const cw = w / cols;
  const rh = h / rows;

  // Vertical architectural mullions/shading
  const sideAO = ctx.createLinearGradient(0, 0, w, 0);
  sideAO.addColorStop(0.0, 'rgba(0,0,0,0.28)');
  sideAO.addColorStop(0.15, 'rgba(0,0,0,0)');
  sideAO.addColorStop(0.85, 'rgba(0,0,0,0)');
  sideAO.addColorStop(1.0, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = sideAO;
  ctx.fillRect(0, 0, w, h);

  // Warm illuminated floor-by-floor windows (realistic mix of amber, cream, teal, and dark!)
  for (let r = 1; r < rows - 1; r++) {
    const wy = r * rh + rh * 0.24;
    const wh = rh * 0.56;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, r * rh, w, 3);
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + cw * 0.14;
      const ww = cw * 0.72;
      const litRoll = rand();
      if (litRoll > 0.34) {
        if (litRoll > 0.88) ctx.fillStyle = '#bae6fd'; // cool office fluorescent
        else if (litRoll > 0.62) ctx.fillStyle = '#fde68a'; // warm living room
        else ctx.fillStyle = '#f59e0b'; // rich amber night lamp
        ctx.globalAlpha = 0.58 + rand() * 0.38;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.globalAlpha = 1;
        // Subtle curtain / interior silhouette bar
        ctx.fillStyle = 'rgba(18, 22, 34, 0.38)';
        ctx.fillRect(wx, wy, ww * 0.18, wh);
      } else {
        // Dark reflective glass reflecting twilight sky
        ctx.fillStyle = rand() > 0.5 ? '#263452' : '#151c2e';
        ctx.fillRect(wx, wy, ww, wh);
      }
      // Subtle frame line
      ctx.strokeStyle = 'rgba(8, 10, 16, 0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  // Brighter street-level retail/lobby arcade at bottom
  ctx.fillStyle = '#181c28';
  ctx.fillRect(0, h - rh * 1.4, w, rh * 1.4);
  for (let col = 0; col < cols; col++) {
    const wx = col * cw + 6;
    const ww = cw - 12;
    const shopGrad = ctx.createLinearGradient(0, h - rh * 1.2, 0, h);
    shopGrad.addColorStop(0, variant % 2 === 0 ? '#fbbf24' : '#38bdf8');
    shopGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = shopGrad;
    ctx.globalAlpha = 0.68;
    ctx.fillRect(wx, h - rh * 1.15, ww, rh * 0.95);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Dramatic overhead expressway sign texture (Belém do Pará authentic flavor!). */
export function createHighwaySignTexture(
  title: string,
  subtitle: string,
  accentColor = '#10b981',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = accentColor === '#f59e0b' ? '#1e293b' : '#065f46';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 62);

  ctx.fillStyle = accentColor === '#f59e0b' ? '#fde047' : '#d1fae5';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(subtitle, 256, 100);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Subtle shimmering dusk water texture reflecting amber sky ripples over Baía do Guajará. */
export function createBayWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(909);

  const bg = ctx.createLinearGradient(0, 0, s, 0);
  bg.addColorStop(0.0, '#1e2542');
  bg.addColorStop(0.35, '#2b2847');
  bg.addColorStop(0.7, '#4c3454');
  bg.addColorStop(1.0, '#272943');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 420; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const rw = 16 + rand() * 58;
    const rh = 2 + rand() * 4;
    ctx.fillStyle =
      rand() > 0.55
        ? `rgba(255, 196, 128, ${0.06 + rand() * 0.14})`
        : `rgba(125, 170, 240, ${0.06 + rand() * 0.12})`;
    ctx.fillRect(x, y, rw, rh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 14);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft warm golden streetlamp light pool projected onto wet asphalt. */
export function createRoadLightPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255, 224, 150, 0.55)');
  g.addColorStop(0.45, 'rgba(255, 188, 96, 0.24)');
  g.addColorStop(1.0, 'rgba(255, 160, 64, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
