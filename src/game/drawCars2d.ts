import { CarId, MechanicalUpgrades, VisualCustomization, WheelStyle } from './types';

export interface CarDrawOptions {
  carId: CarId;
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
  x: number; // center X on canvas
  groundY: number; // road contact Y
  scale: number; // visual scale (1.0 = player foreground, 0.86 = rival background)
  wheelAngle: number;
  pitchRad: number; // negative = nose up squat!
  nitroActive: boolean;
  backfire: boolean;
  time: number;
  isRival?: boolean;
  dimmed?: boolean;
}

let cachedHalftone: CanvasPattern | null = null;

function getHalftonePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedHalftone) return cachedHalftone;
  const p = document.createElement('canvas');
  p.width = 6;
  p.height = 6;
  const pc = p.getContext('2d');
  if (!pc) return null;
  pc.fillStyle = 'rgba(18, 12, 34, 0.22)';
  pc.fillRect(0, 0, 2, 2);
  pc.fillRect(3, 3, 2, 2);
  cachedHalftone = ctx.createPattern(p, 'repeat');
  return cachedHalftone;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawWheel2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  style: WheelStyle,
  rimColor: string,
  angle: number,
  opts?: { whitewall?: boolean; ssStyle?: boolean; pingoStyle?: boolean },
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer rubber tire with bold comic ink outline
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#181c2b';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#090b14';
  ctx.stroke();

  // Iconic Chrysler 300 whitewall ring!
  if (opts?.whitewall) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.81, 0, Math.PI * 2);
    ctx.strokeStyle = '#f1f0e8';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  } else {
    // Tire sidewall highlight arc
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3.5, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(160, 178, 220, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Rotating rim
  ctx.rotate(angle);
  const rimR = radius * 0.65;
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.fillStyle = '#101320';
  ctx.fill();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  if (style === 'orbital') {
    // Closed-face VW Orbital / Pingo d'Água dish (Gol GTI 1989)
    ctx.beginPath();
    ctx.arc(0, 0, rimR - 1, 0, Math.PI * 2);
    ctx.fillStyle = rimColor;
    ctx.fill();
    if (opts?.pingoStyle) {
      // Smooth concave Pingo d'Água turbine rings
      ctx.beginPath();
      ctx.arc(0, 0, rimR * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, rimR * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = shadeHex(rimColor, 0.88);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1a2033';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(rimR * 0.42, -2.2, rimR * 0.34, 4.4);
        ctx.restore();
      }
    }
  } else if (style === 'weld') {
    // Classic drag star deep dish
    ctx.beginPath();
    ctx.arc(0, 0, rimR - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = rimColor;
    ctx.fill();
    ctx.fillStyle = '#111626';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rimR * 0.48, Math.sin(a) * rimR * 0.48, rimR * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'bbs') {
    // Cross-mesh multi-spoke
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -rimR, Math.sin(a) * -rimR);
      ctx.lineTo(Math.cos(a) * rimR, Math.sin(a) * rimR);
      ctx.stroke();
    }
  } else if (style === 'spoke') {
    if (opts?.ssStyle) {
      // Authentic Opala SS 5-spoke silver/black wheel
      ctx.beginPath();
      ctx.arc(0, 0, rimR - 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = rimColor;
        ctx.beginPath();
        ctx.moveTo(-2.6, -2);
        ctx.lineTo(2.6, -2);
        ctx.lineTo(4.1, -rimR + 1.5);
        ctx.lineTo(-4.1, -rimR + 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Multi-spoke alloy (Uno Way Economy)
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = rimColor;
        ctx.fillRect(-3.0, -rimR, 6.0, rimR * 0.94);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-1.1, -rimR * 0.65, 2.2, 3.2);
        ctx.restore();
      }
    }
  } else {
    // Classic steel wheel with shiny chrome hubcap (Fusca 1967 & Chrysler 300)
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = shadeHex(rimColor, 0.72);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = '#e5e7eb';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Chrome dome specular gleam
    ctx.beginPath();
    ctx.arc(-2, -2, rimR * 0.34, Math.PI * 0.95, Math.PI * 1.85);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Center lug cap
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 1.7, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();

  ctx.restore();
}

interface CarShapeDef {
  body: [number, number][];
  window: [number, number][];
  seamX: number[]; // door vertical panel lines
  rearWheelX: number;
  frontWheelX: number;
  wheelR: number;
  spoilerAnchor: [number, number];
  headlight: [number, number, number, number]; // x, y, w, h
  taillight: [number, number, number, number];
  exhaustY: number;
  exhaustX: number;
  hoodRange: [number, number, number]; // x1, x2, y
  blowerPos: [number, number];
  intercoolerPos: [number, number];
  roofY: number;
  driverPos: [number, number];
  sideStripeY: number;
  isChromeBumper: boolean;
  doorHandlePos: [number, number];
}

const CAR_SHAPES: Record<CarId, CarShapeDef> = {
  // 1. VW Fusca 1967 — iconic rounded beige classic with arched fenders & chrome running boards
  fusca: {
    body: [
      [-112, -24],
      [-108, -50],
      [-80, -68],
      [-52, -104],
      [-6, -112],
      [34, -102],
      [56, -68],
      [96, -58],
      [113, -40],
      [113, -20],
      [94, -18],
      [48, -18],
      [-46, -18],
      [-108, -18],
    ],
    window: [
      [-45, -70],
      [-28, -97],
      [4, -102],
      [29, -91],
      [44, -68],
    ],
    seamX: [-16, 36],
    rearWheelX: -68,
    frontWheelX: 68,
    wheelR: 22,
    spoilerAnchor: [-98, -56],
    headlight: [98, -50, 12, 13],
    taillight: [-110, -45, 9, 12],
    exhaustX: -116,
    exhaustY: -22,
    hoodRange: [56, 102, -59],
    blowerPos: [-84, -66],
    intercoolerPos: [104, -27],
    roofY: -110,
    driverPos: [6, -78],
    sideStripeY: -36,
    isChromeBumper: true,
    doorHandlePos: [-12, -58],
  },
  // 2. Fiat Uno Mille Way Economy 2009 — tall boxy 4-door navy hatchback with grey plastic cladding
  uno: {
    body: [
      [-108, -22],
      [-108, -62],
      [-98, -104],
      [16, -104],
      [46, -66],
      [104, -58],
      [112, -44],
      [112, -18],
      [-106, -18],
    ],
    window: [
      [-90, -65],
      [-82, -96],
      [10, -96],
      [34, -65],
    ],
    seamX: [-52, -4, 34],
    rearWheelX: -68,
    frontWheelX: 68,
    wheelR: 21,
    spoilerAnchor: [-100, -100],
    headlight: [98, -50, 13, 11],
    taillight: [-109, -58, 9, 18],
    exhaustX: -114,
    exhaustY: -21,
    hoodRange: [46, 104, -60],
    blowerPos: [74, -62],
    intercoolerPos: [102, -26],
    roofY: -104,
    driverPos: [2, -74],
    sideStripeY: -38,
    isChromeBumper: false,
    doorHandlePos: [-16, -54],
  },
  // 3. VW Gol GTI 1989 — Monaco blue boxy 2-door hatch with silver-grey lower cladding ("saia e blusa")
  gol: {
    body: [
      [-118, -24],
      [-116, -60],
      [-92, -98],
      [20, -98],
      [50, -64],
      [112, -56],
      [120, -42],
      [118, -18],
      [-116, -18],
    ],
    window: [
      [-88, -64],
      [-70, -90],
      [14, -90],
      [38, -64],
    ],
    seamX: [-24, 34],
    rearWheelX: -72,
    frontWheelX: 74,
    wheelR: 21,
    spoilerAnchor: [-104, -94],
    headlight: [107, -49, 13, 10],
    taillight: [-117, -53, 11, 13],
    exhaustX: -122,
    exhaustY: -22,
    hoodRange: [50, 112, -59],
    blowerPos: [78, -62],
    intercoolerPos: [110, -28],
    roofY: -98,
    driverPos: [-6, -72],
    sideStripeY: -39,
    isChromeBumper: false,
    doorHandlePos: [-18, -54],
  },
  // 4. GM Opala SS 4100 1976 — Boreal orange fastback coupe with black SS side band & hood stripes
  opala: {
    body: [
      [-132, -24],
      [-128, -56],
      [-88, -62],
      [-56, -94],
      [20, -94],
      [48, -64],
      [128, -56],
      [134, -36],
      [128, -18],
      [-130, -18],
    ],
    window: [
      [-60, -64],
      [-38, -86],
      [14, -86],
      [38, -64],
    ],
    seamX: [-26, 36],
    rearWheelX: -82,
    frontWheelX: 84,
    wheelR: 23,
    spoilerAnchor: [-122, -58],
    headlight: [120, -47, 13, 12],
    taillight: [-130, -48, 11, 13],
    exhaustX: -136,
    exhaustY: -22,
    hoodRange: [48, 128, -60],
    blowerPos: [86, -63],
    intercoolerPos: [122, -28],
    roofY: -94,
    driverPos: [-4, -71],
    sideStripeY: -41,
    isChromeBumper: true,
    doorHandlePos: [-18, -54],
  },
  // 5. Chrysler 300 Convertible 1970 — ultra-long metallic green fuselage, white soft top & whitewalls
  chrysler: {
    body: [
      [-152, -22],
      [-148, -52],
      [-144, -60],
      [-94, -60],
      [-64, -92],
      [26, -92],
      [54, -62],
      [142, -54],
      [152, -38],
      [148, -18],
      [-148, -18],
    ],
    window: [
      [-60, -63],
      [-46, -84],
      [20, -84],
      [44, -63],
    ],
    seamX: [-22, 42],
    rearWheelX: -94,
    frontWheelX: 98,
    wheelR: 23,
    spoilerAnchor: [-140, -60],
    headlight: [137, -45, 14, 10],
    taillight: [-149, -46, 10, 14],
    exhaustX: -156,
    exhaustY: -21,
    hoodRange: [54, 142, -58],
    blowerPos: [98, -60],
    intercoolerPos: [138, -26],
    roofY: -92,
    driverPos: [2, -70],
    sideStripeY: -42,
    isChromeBumper: true,
    doorHandlePos: [-12, -54],
  },
};

function tracePoly(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

export function drawBrazilianCar2D(ctx: CanvasRenderingContext2D, opts: CarDrawOptions) {
  const {
    carId,
    visual,
    upgrades,
    x,
    groundY,
    scale,
    wheelAngle,
    pitchRad,
    nitroActive,
    backfire,
    time,
    dimmed,
  } = opts;

  const def = CAR_SHAPES[carId];
  if (!def || !visual || !upgrades) return;

  const stanceDrop = visual.stance === 2 ? 9 : visual.stance === 1 ? 4.5 : 0;

  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  if (dimmed) {
    ctx.globalAlpha = 0.92;
  }

  // Optional Underglow Neon splashing onto road or garage turntable!
  if (visual.neonColor) {
    const nSpan = Math.abs(def.rearWheelX) + 64;
    const nGrad = ctx.createRadialGradient(0, -2, 8, 0, -2, nSpan);
    nGrad.addColorStop(0, `${visual.neonColor}dd`);
    nGrad.addColorStop(0.55, `${visual.neonColor}66`);
    nGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nGrad;
    ctx.beginPath();
    ctx.ellipse(0, 1, nSpan, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp bright neon tube line under rocker panel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(def.rearWheelX + 20, -4 + stanceDrop * 0.4, def.frontWheelX - def.rearWheelX - 40, 2.5);
  }

  // Contact shadow flush on asphalt / turntable
  ctx.fillStyle = 'rgba(7, 9, 20, 0.58)';
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.abs(def.rearWheelX) + 58, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headlight night cone beam casting forward onto the highway
  const beamGrad = ctx.createLinearGradient(def.headlight[0], def.headlight[1], def.headlight[0] + 245, def.headlight[1] + 26);
  beamGrad.addColorStop(0, 'rgba(255, 250, 196, 0.44)');
  beamGrad.addColorStop(0.55, 'rgba(255, 244, 170, 0.14)');
  beamGrad.addColorStop(1, 'rgba(255, 244, 170, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(def.headlight[0] + 6, def.headlight[1] - 2);
  ctx.lineTo(def.headlight[0] + 255, def.headlight[1] - 22);
  ctx.lineTo(def.headlight[0] + 255, def.headlight[1] + 44);
  ctx.lineTo(def.headlight[0] + 6, def.headlight[1] + 14);
  ctx.closePath();
  ctx.fill();

  // Body group (squats & pitches on launch/shifts)
  ctx.save();
  ctx.translate(0, stanceDrop);
  ctx.rotate(pitchRad);

  // Exhaust pipes & flames (behind body)
  const pipeCount = visual.exhaust === 'dual' ? 2 : 1;
  for (let p = 0; p < pipeCount; p++) {
    const py = def.exhaustY - p * 4;
    const pw = visual.exhaust === 'straight' ? 16 : 11;
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.fillRect(def.exhaustX - pw + 8, py, pw, 6);
    ctx.strokeRect(def.exhaustX - pw + 8, py, pw, 6);

    if (nitroActive || backfire) {
      const flicker = 0.8 + Math.sin(time * 55 + p * 3) * 0.28;
      const flameLen = (nitroActive ? 68 : 38) * flicker;
      const outerCol = nitroActive ? '#38bdf8' : '#f97316';
      const innerCol = nitroActive ? '#e0f2fe' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(def.exhaustX - pw + 8, py - 2);
      ctx.lineTo(def.exhaustX - pw + 8 - flameLen, py + 3);
      ctx.lineTo(def.exhaustX - pw + 8, py + 8);
      ctx.closePath();
      ctx.fillStyle = outerCol;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(def.exhaustX - pw + 8, py);
      ctx.lineTo(def.exhaustX - pw + 8 - flameLen * 0.55, py + 3);
      ctx.lineTo(def.exhaustX - pw + 8, py + 6);
      ctx.closePath();
      ctx.fillStyle = innerCol;
      ctx.fill();
    }
  }

  // Spoiler (drawn behind roof contour for crisp comic layering)
  if (visual.spoiler !== 'none') {
    const [sx, sy] = def.spoilerAnchor;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    if (visual.spoiler === 'lip') {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(sx + 10, sy + 2);
      ctx.lineTo(sx - 8, sy - 6);
      ctx.lineTo(sx + 4, sy - 8);
      ctx.lineTo(sx + 16, sy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (visual.spoiler === 'gt') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx - 2, sy - 20, 8, 22);
      ctx.strokeRect(sx - 2, sy - 20, 8, 22);
      ctx.fillStyle = visual.color;
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy - 26);
      ctx.lineTo(sx + 16, sy - 22);
      ctx.lineTo(sx + 18, sy - 14);
      ctx.lineTo(sx - 16, sy - 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (visual.spoiler === 'drag') {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(sx + 2, sy);
      ctx.lineTo(sx - 14, sy - 34);
      ctx.lineTo(sx - 6, sy - 34);
      ctx.lineTo(sx + 10, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(sx - 26, sy - 42);
      ctx.lineTo(sx + 12, sy - 30);
      ctx.lineTo(sx + 14, sy - 22);
      ctx.lineTo(sx - 24, sy - 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Tall thin radio antenna on Chrysler 300 front fender, angled antenna on Uno / Gol
  if (carId === 'chrysler') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(104, -56);
    ctx.lineTo(103, -112);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(103, -112, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (carId === 'uno') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(14, -104);
    ctx.lineTo(0, -124);
    ctx.stroke();
  } else if (carId === 'gol') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-66, -98);
    ctx.lineTo(-82, -118);
    ctx.stroke();
  }

  // Main painted body silhouette + clip for cel-shading & halftone dots
  tracePoly(ctx, def.body);
  ctx.fillStyle = visual.color;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Upper bright cel highlight band (gloss/metallic)
  if (visual.finish !== 'matte') {
    ctx.fillStyle = visual.finish === 'metallic' ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.2)';
    ctx.fillRect(-165, def.roofY, 330, 12);
    ctx.fillRect(-165, -62, 330, 6);
  }

  // Lower shadow band + iconic HALFTONE DOT PATTERN
  ctx.fillStyle = shadeHex(visual.color, 0.72);
  ctx.fillRect(-165, -34, 330, 22);
  const halftone = getHalftonePattern(ctx);
  if (halftone) {
    ctx.fillStyle = halftone;
    ctx.fillRect(-165, -48, 330, 38);
  }

  // SIGNATURE CAR-SPECIFIC BODY PAINTWORK (faithful to the 5 user photos!)
  if (carId === 'chrysler') {
    // Iconic WHITE convertible soft top (#edece6)!
    ctx.fillStyle = '#edece6';
    ctx.beginPath();
    ctx.moveTo(-98, -60);
    ctx.quadraticCurveTo(-82, -96, -54, -96);
    ctx.lineTo(28, -96);
    ctx.lineTo(48, -62);
    ctx.closePath();
    ctx.fill();
    // Subtle fold crease on soft top fabric
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-48, -62);
    ctx.lineTo(-42, -92);
    ctx.moveTo(-12, -62);
    ctx.lineTo(-10, -92);
    ctx.stroke();
    // Crisp chrome beltline trim rail along the entire slab side
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-150, -61, 300, 3.2);
    // Subtle lower chrome rocker molding
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-146, -24, 294, 3.5);
  }

  if (carId === 'gol' && visual.livery === 'side') {
    // Iconic Gol GTI 1989 "saia e blusa" — silver-grey lower body cladding!
    ctx.fillStyle = visual.stripeColor;
    ctx.fillRect(-130, -39, 260, 26);
    // Crisp dividing dark-blue trim strip on upper edge of cladding
    ctx.fillStyle = shadeHex(visual.color, 0.55);
    ctx.fillRect(-130, -39, 260, 2.5);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-130, -35.5, 260, 2);
  } else if (carId === 'opala' && visual.livery === 'side') {
    // Iconic Opala SS 4100 thick black side band + crisp "SS" badge!
    ctx.fillStyle = visual.stripeColor;
    ctx.beginPath();
    ctx.moveTo(-136, -50);
    ctx.lineTo(138, -32);
    ctx.lineTo(138, -22);
    ctx.lineTo(-136, -38);
    ctx.closePath();
    ctx.fill();
    // Bold orange "SS" lettering inside the stripe near the front wheel arch
    ctx.font = 'italic 900 12px "Barlow Condensed", sans-serif';
    ctx.fillStyle = visual.color;
    ctx.fillText('SS', 48, -28);
    // Classic twin black hood stripes
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(52, -64);
    ctx.lineTo(126, -56);
    ctx.lineTo(126, -52);
    ctx.lineTo(50, -59);
    ctx.closePath();
    ctx.fill();
  } else if (carId === 'uno' && visual.livery === 'side') {
    // Iconic Uno Mille Way silver side decal stripe + "WAY" text!
    ctx.fillStyle = visual.stripeColor;
    ctx.beginPath();
    ctx.moveTo(-58, -34);
    ctx.lineTo(44, -30);
    ctx.lineTo(44, -27);
    ctx.lineTo(-58, -30);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'italic 800 9.5px "Barlow Condensed", sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('WAY', -46, -34);
  } else if (visual.livery === 'side') {
    ctx.fillStyle = visual.stripeColor;
    ctx.fillRect(-160, def.sideStripeY, 320, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-160, def.sideStripeY + 8, 320, 2);
  } else if (visual.livery === 'double') {
    ctx.fillStyle = visual.stripeColor;
    ctx.fillRect(-160, -68, 320, 5);
    ctx.fillRect(-160, def.roofY, 200, 6);
  } else if (visual.livery === 'hood') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(def.hoodRange[0], def.hoodRange[2] - 12, def.hoodRange[1] - def.hoodRange[0] + 24, 18);
  }

  ctx.restore();

  // Bold outer comic ink outline around body
  tracePoly(ctx, def.body);
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#090b14';
  ctx.stroke();

  // Iconic Fusca 1967 bulbous fender curves + chrome running board + amber fender signal
  if (carId === 'fusca') {
    // Classic chrome running board connecting the fenders
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-46, -24, 92, 6);
    ctx.strokeRect(-46, -24, 92, 6);

    // Curved rear & front fender bulge lines
    ctx.strokeStyle = 'rgba(9, 11, 20, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(def.rearWheelX, -22, 33, Math.PI * 1.02, Math.PI * 1.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(def.frontWheelX, -22, 33, Math.PI * 1.06, Math.PI * 1.96);
    ctx.stroke();

    // Amber turn signal pod sitting atop front fender
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.5;
    ctx.fillRect(76, -59, 9, 5);
    ctx.strokeRect(76, -59, 9, 5);

    // Chrome waist trim line along the door
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-54, -64, 108, 2.5);
  }

  // Iconic Uno Mille Way matte grey side molding strip
  if (carId === 'uno') {
    ctx.fillStyle = '#3f4756';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-44, -44, 92, 5);
    ctx.strokeRect(-44, -44, 92, 5);
  }

  // Door panel seam ink lines
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(9, 11, 20, 0.72)';
  def.seamX.forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, -62);
    ctx.lineTo(sx - 2, -22);
    ctx.stroke();
  });

  // Door handle (chrome on classics, dark on hatches)
  ctx.fillStyle = def.isChromeBumper ? '#e2e8f0' : '#0f172a';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 1;
  ctx.fillRect(def.doorHandlePos[0], def.doorHandlePos[1], 11, 3.8);
  ctx.strokeRect(def.doorHandlePos[0], def.doorHandlePos[1], 11, 3.8);

  // Side window glass + interior driver character
  tracePoly(ctx, def.window);
  ctx.fillStyle = visual.tint === 'dark' ? '#0f172a' : visual.tint === 'medium' ? '#1f2e47' : '#334e70';
  ctx.fill();

  ctx.save();
  ctx.clip();
  const [dx, dy] = def.driverPos;
  if (visual.tint !== 'dark') {
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(dx, dy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(dx - 8, dy - 10, 17, 5.5);
    ctx.fillRect(dx + 4, dy - 6, 9, 3);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(dx - 10, dy + 8, 21, 18);
  }
  // Diagonal comic glass glare stripe
  ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
  ctx.beginPath();
  ctx.moveTo(dx - 18, -110);
  ctx.lineTo(dx - 2, -110);
  ctx.lineTo(dx - 28, -58);
  ctx.lineTo(dx - 44, -58);
  ctx.closePath();
  ctx.fill();

  // Window pillar dividers
  ctx.fillStyle = '#090b14';
  if (carId === 'uno') {
    ctx.fillRect(-52, -100, 5, 42);
    ctx.fillRect(-6, -100, 5, 42);
  } else if (carId === 'fusca') {
    ctx.fillRect(-4, -104, 4.5, 40);
  } else if (carId === 'gol' || carId === 'opala' || carId === 'chrysler') {
    ctx.fillRect(-26, -98, 4.5, 38);
  }
  ctx.restore();

  tracePoly(ctx, def.window);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#090b14';
  ctx.stroke();

  // Chrysler 300 white soft-top outline arc for bold comic clarity
  if (carId === 'chrysler') {
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-98, -60);
    ctx.quadraticCurveTo(-82, -96, -54, -96);
    ctx.lineTo(28, -96);
    ctx.lineTo(48, -62);
    ctx.stroke();
  }

  // Customizable Hood Style (Capô: original / carbono / scoop / aliviado)
  const hoodStyle = visual.hoodStyle ?? 'stock';
  if (hoodStyle !== 'stock') {
    const [hx1, hx2, hyBase] = def.hoodRange;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    if (hoodStyle === 'carbon') {
      // Carbon fiber dark woven hood panel
      ctx.fillStyle = '#181c24';
      ctx.beginPath();
      ctx.moveTo(hx1 - 2, hyBase - 5);
      ctx.lineTo(hx2 + 4, hyBase + 5);
      ctx.lineTo(hx2 + 4, hyBase + 10);
      ctx.lineTo(hx1 - 2, hyBase + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Subtle diagonal carbon weave highlight ticks
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.2;
      for (let cx = hx1 + 4; cx < hx2; cx += 9) {
        ctx.beginPath();
        ctx.moveTo(cx, hyBase - 3 + ((cx - hx1) / (hx2 - hx1)) * 9);
        ctx.lineTo(cx + 4, hyBase + 1 + ((cx - hx1) / (hx2 - hx1)) * 9);
        ctx.stroke();
      }
    } else if (hoodStyle === 'scoop') {
      // Classic raised muscle hood scoop with dark front intake!
      ctx.fillStyle = visual.color;
      ctx.beginPath();
      ctx.moveTo(hx1 + 8, hyBase);
      ctx.lineTo(hx2 - 14, hyBase + 3);
      ctx.lineTo(hx2 - 12, hyBase - 8);
      ctx.lineTo(hx1 + 14, hyBase - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#090b14';
      ctx.fillRect(hx2 - 16, hyBase - 7, 5, 9);
    } else if (hoodStyle === 'vented') {
      // Aggressive twin-vented drag / tuner hood
      ctx.fillStyle = '#1e2433';
      ctx.beginPath();
      ctx.moveTo(hx1 + 4, hyBase - 2);
      ctx.lineTo(hx2 - 6, hyBase + 4);
      ctx.lineTo(hx2 - 4, hyBase - 5);
      ctx.lineTo(hx1 + 12, hyBase - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bright twin cooling vents
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(hx1 + 18, hyBase - 6, 10, 4);
      ctx.fillRect(hx1 + 34, hyBase - 4, 10, 4);
    }
  }

  // Turbo Level 4+ Chrome Hood Blower Scoop
  if (upgrades.turbo >= 4) {
    const [bx, by] = def.blowerPos;
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.fillRect(bx - 16, by - 16, 32, 15);
    ctx.strokeRect(bx - 16, by - 16, 32, 15);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(bx + 12, by - 14, 6, 11);
  }

  // Turbo Level 2+ Intercooler peeking in front bumper
  if (upgrades.turbo >= 2) {
    const [ix, iy] = def.intercoolerPos;
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.6;
    ctx.fillRect(ix - 8, iy, 12, 9);
    ctx.strokeRect(ix - 8, iy, 12, 9);
  }

  // Customizable Side Skirts (Saias laterais between both wheel arches)
  const sideSkirt = visual.sideSkirt ?? 'none';
  if (sideSkirt !== 'none') {
    const skX = def.rearWheelX + def.wheelR + 2;
    const skW = def.frontWheelX - def.wheelR - skX - 2;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.8;
    if (sideSkirt === 'street') {
      ctx.fillStyle = shadeHex(visual.color, 0.85);
      ctx.fillRect(skX, -19, skW, 6);
      ctx.strokeRect(skX, -19, skW, 6);
    } else if (sideSkirt === 'sport') {
      ctx.fillStyle = visual.color;
      ctx.fillRect(skX - 1, -21, skW + 2, 9);
      ctx.strokeRect(skX - 1, -21, skW + 2, 9);
      ctx.fillStyle = '#111827';
      ctx.fillRect(skX + 2, -16, skW - 4, 3);
    } else if (sideSkirt === 'wide') {
      ctx.fillStyle = shadeHex(visual.color, 0.92);
      ctx.beginPath();
      ctx.moveTo(skX - 3, -24);
      ctx.lineTo(skX + skW + 3, -24);
      ctx.lineTo(skX + skW + 5, -11);
      ctx.lineTo(skX - 5, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Aggressive rear brake duct intake
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(skX + 6, -21, 14, 7);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(skX + 6, -13, skW - 12, 2);
    }
  }

  // Front & rear bumpers (iconic stock styling + customizable NFS bodykits!)
  if (carId === 'uno') {
    ctx.fillStyle = '#484f5c';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.fillRect(def.headlight[0] - 8, -32, 23, 15);
    ctx.strokeRect(def.headlight[0] - 8, -32, 23, 15);
    ctx.fillRect(def.taillight[0] - 5, -32, 20, 15);
    ctx.strokeRect(def.taillight[0] - 5, -32, 20, 15);
  } else if (carId === 'gol') {
    ctx.fillStyle = '#b8c2ce';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.fillRect(def.headlight[0] - 6, -32, 21, 14);
    ctx.strokeRect(def.headlight[0] - 6, -32, 21, 14);
    ctx.fillRect(def.taillight[0] - 5, -32, 18, 14);
    ctx.strokeRect(def.taillight[0] - 5, -32, 18, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(def.headlight[0] + 6, -26, 7, 4.5);
  } else if (carId === 'fusca') {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.9;
    ctx.fillRect(def.headlight[0] + 2, -26, 15, 7);
    ctx.strokeRect(def.headlight[0] + 2, -26, 15, 7);
    ctx.fillRect(def.headlight[0] + 10, -32, 4, 15);
    ctx.strokeRect(def.headlight[0] + 10, -32, 4, 15);
    ctx.fillRect(def.taillight[0] - 6, -26, 15, 7);
    ctx.strokeRect(def.taillight[0] - 6, -26, 15, 7);
    ctx.fillRect(def.taillight[0] - 4, -32, 4, 15);
    ctx.strokeRect(def.taillight[0] - 4, -32, 4, 15);
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    const bw = carId === 'chrysler' ? 22 : 17;
    ctx.fillRect(def.headlight[0] - 4, -27, bw, 10);
    ctx.strokeRect(def.headlight[0] - 4, -27, bw, 10);
    ctx.fillRect(def.taillight[0] - 6, -27, bw - 2, 10);
    ctx.strokeRect(def.taillight[0] - 6, -27, bw - 2, 10);
  }

  // Customizable Front Bumper Add-ons (Para-choque dianteiro)
  const frontBumper = visual.frontBumper ?? 'stock';
  const fbx = def.headlight[0];
  if (frontBumper === 'lip') {
    // Low extended front chin splitter
    ctx.fillStyle = '#181c24';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fbx - 8, -18);
    ctx.lineTo(fbx + 22, -18);
    ctx.lineTo(fbx + 24, -12);
    ctx.lineTo(fbx - 8, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(fbx - 6, -15, 27, 2);
  } else if (frontBumper === 'sport') {
    // Deep painted sport aero bumper with black intake grille
    ctx.fillStyle = visual.color;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fbx - 10, -34);
    ctx.lineTo(fbx + 22, -32);
    ctx.lineTo(fbx + 24, -12);
    ctx.lineTo(fbx - 10, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(fbx + 2, -26, 17, 9);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(fbx + 5, -24, 11, 5);
  } else if (frontBumper === 'drift') {
    // Aggressive drift bumper + angled side canards + extended splitter
    ctx.fillStyle = shadeHex(visual.color, 0.88);
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fbx - 12, -36);
    ctx.lineTo(fbx + 24, -34);
    ctx.lineTo(fbx + 28, -11);
    ctx.lineTo(fbx - 12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#090b14';
    ctx.fillRect(fbx + 2, -28, 19, 12);
    // Bright drift canard fin
    ctx.fillStyle = '#f97316';
    ctx.fillRect(fbx - 10, -28, 11, 4);
    ctx.fillRect(fbx + 8, -13, 22, 3);
  }

  // Customizable Rear Bumper Add-ons (Para-choque traseiro)
  const rearBumper = visual.rearBumper ?? 'stock';
  const rbx = def.taillight[0];
  if (rearBumper === 'diffuser') {
    ctx.fillStyle = '#181c24';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.fillRect(rbx - 10, -21, 24, 10);
    ctx.strokeRect(rbx - 10, -21, 24, 10);
    // Vertical diffuser fins
    ctx.fillStyle = '#64748b';
    ctx.fillRect(rbx - 6, -19, 2.5, 8);
    ctx.fillRect(rbx + 1, -19, 2.5, 8);
    ctx.fillRect(rbx + 8, -19, 2.5, 8);
  } else if (rearBumper === 'sport') {
    ctx.fillStyle = visual.color;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rbx - 10, -32);
    ctx.lineTo(rbx + 18, -32);
    ctx.lineTo(rbx + 18, -12);
    ctx.lineTo(rbx - 11, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rbx - 8, -20, 22, 5);
  } else if (rearBumper === 'drag') {
    // Drag parachute pack & extended wheelie-bar trim!
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2;
    ctx.fillRect(rbx - 20, -40, 16, 14);
    ctx.strokeRect(rbx - 20, -40, 16, 14);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(rbx - 18, -38, 12, 4);
    // Wheelie bar extending behind rear bumper
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rbx - 2, -16);
    ctx.lineTo(rbx - 32, -9);
    ctx.stroke();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(rbx - 32, -9, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Amber side marker lamp on Chrysler 300 & Opala SS
  if (carId === 'chrysler' || carId === 'opala') {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.2;
    ctx.fillRect(def.frontWheelX + 28, -42, 8, 4.5);
    ctx.strokeRect(def.frontWheelX + 28, -42, 8, 4.5);
  }

  // Glowing headlight lens + star flare
  const [hx, hy, hw, hh] = def.headlight;
  ctx.fillStyle = '#fef9c3';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 1.8;
  ctx.fillRect(hx, hy, hw, hh);
  ctx.strokeRect(hx, hy, hw, hh);

  // Gol GTI auxiliary round rally fog lamp right next to main headlight
  if (carId === 'gol') {
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(hx + hw + 1, hy + hh * 0.55, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const flare = ctx.createRadialGradient(hx + hw, hy + hh * 0.5, 2, hx + hw, hy + hh * 0.5, 28);
  flare.addColorStop(0, 'rgba(255, 255, 240, 0.95)');
  flare.addColorStop(0.4, 'rgba(253, 224, 71, 0.45)');
  flare.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.arc(hx + hw, hy + hh * 0.5, 28, 0, Math.PI * 2);
  ctx.fill();

  // Rear taillight (bright red glow)
  const [tx, ty, tw, th] = def.taillight;
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(tx, ty, tw, th);
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(tx, ty, tw, th);
  if (carId === 'gol' || carId === 'uno') {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(tx, ty, tw, th * 0.36);
  }
  const tGlow = ctx.createRadialGradient(tx, ty + th * 0.5, 1, tx, ty + th * 0.5, 18);
  tGlow.addColorStop(0, 'rgba(239, 68, 68, 0.65)');
  tGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = tGlow;
  ctx.beginPath();
  ctx.arc(tx, ty + th * 0.5, 18, 0, Math.PI * 2);
  ctx.fill();

  // Uno Mille Way chunky matte grey fender arch flares
  if (carId === 'uno') {
    ctx.strokeStyle = '#484f5c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(def.rearWheelX, -def.wheelR + 2 - stanceDrop * 0.6, def.wheelR + 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(def.frontWheelX, -def.wheelR + 2 - stanceDrop * 0.6, def.wheelR + 5.5, Math.PI, 0);
    ctx.stroke();
  }

  // Dark wheel arch wells so wheels sit crisp and tucked
  ctx.fillStyle = '#090b14';
  ctx.beginPath();
  ctx.arc(def.rearWheelX, -def.wheelR + 2 - stanceDrop * 0.6, def.wheelR + 3.5, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(def.frontWheelX, -def.wheelR + 2 - stanceDrop * 0.6, def.wheelR + 3.5, Math.PI, 0);
  ctx.fill();

  ctx.restore(); // end bodyGroup

  // Spinning wheels planted solidly on groundY
  const wheelOpts = {
    whitewall: carId === 'chrysler',
    ssStyle: carId === 'opala' && visual.wheel === 'spoke',
    pingoStyle: carId === 'gol' && visual.wheel === 'orbital',
  };
  drawWheel2D(ctx, def.rearWheelX, -def.wheelR, def.wheelR, visual.wheel, visual.wheelColor, wheelAngle, wheelOpts);
  drawWheel2D(ctx, def.frontWheelX, -def.wheelR, def.wheelR, visual.wheel, visual.wheelColor, wheelAngle, wheelOpts);

  ctx.restore();
}
