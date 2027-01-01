import {
  CarId,
  CarSpec,
  ComputedCarStats,
  ExhaustStyle,
  FrontBumperStyle,
  HoodStyle,
  LiveryStyle,
  MechanicalUpgrades,
  PaintFinish,
  RearBumperStyle,
  RivalPreset,
  SideSkirtStyle,
  SpoilerStyle,
  StanceLevel,
  VisualCustomization,
  WheelStyle,
  WindowTint,
} from './types';

// Strictly escalating hierarchy matching the 5 user photos:
// 1. Fusca 1967 -> 2. Fiat Uno Mille Way -> 3. VW Gol GTI 1989 -> 4. Opala SS 4100 -> 5. Chrysler 300 1970
export const CAR_SPECS: Record<CarId, CarSpec> = {
  fusca: {
    id: 'fusca',
    name: 'VW Fusca 1967',
    shortName: 'Fusca 1967',
    year: 1967,
    subtitle: 'Clássico bege refrigerado a ar',
    engineLabel: 'Boxer 4 · 1.5L',
    engineType: 'boxer4',
    price: 0,
    plate: 'FUS6A67',
    baseHp: 82,
    baseWeight: 800,
    baseGrip: 0.76,
    baseShiftTime: 0.25,
    redlineRpm: 5400,
    maxRpm: 6100,
    idleRpm: 920,
    optimalShiftMin: 0.84,
    optimalShiftMax: 0.96,
    gearRatios: [3.45, 2.08, 1.38, 0.96],
    finalDrive: 4.12,
    dragCoeff: 0.43,
    wheelRadius: 0.31,
    defaultColor: '#c7be9b',
    defaultStripeColor: '#e2e8f0',
    defaultWheel: 'stock',
    defaultLivery: 'none',
    defaultSpoiler: 'none',
    defaultExhaust: 'single',
    defaultStance: 0,
    defaultTint: 'clear',
    length: 4.02,
    width: 1.62,
  },
  uno: {
    id: 'uno',
    name: 'Fiat Uno Mille Way',
    shortName: 'Uno Way',
    year: 2009,
    subtitle: 'Quadradinho azul valente',
    engineLabel: 'Fire 4 · 1.0L',
    engineType: 'fire4',
    price: 3200,
    plate: 'UN0W409',
    baseHp: 118,
    baseWeight: 840,
    baseGrip: 0.8,
    baseShiftTime: 0.22,
    redlineRpm: 6200,
    maxRpm: 6900,
    idleRpm: 900,
    optimalShiftMin: 0.84,
    optimalShiftMax: 0.96,
    gearRatios: [3.55, 2.12, 1.41, 1.02, 0.82],
    finalDrive: 4.05,
    dragCoeff: 0.39,
    wheelRadius: 0.29,
    defaultColor: '#1e2c63',
    defaultStripeColor: '#cbd5e1',
    defaultWheel: 'stock',
    defaultLivery: 'side',
    defaultSpoiler: 'none',
    defaultExhaust: 'single',
    defaultStance: 0,
    defaultTint: 'clear',
    length: 3.7,
    width: 1.56,
  },
  gol: {
    id: 'gol',
    name: 'VW Gol GTI 1989',
    shortName: 'Gol GTI',
    year: 1989,
    subtitle: 'Azul Mônaco · Saia e blusa',
    engineLabel: 'AP 4 · 2.0L',
    engineType: 'ap4',
    price: 6800,
    plate: 'G0LG789',
    baseHp: 156,
    baseWeight: 960,
    baseGrip: 0.83,
    baseShiftTime: 0.2,
    redlineRpm: 6500,
    maxRpm: 7200,
    idleRpm: 920,
    optimalShiftMin: 0.85,
    optimalShiftMax: 0.96,
    gearRatios: [3.42, 2.05, 1.39, 1.02, 0.81],
    finalDrive: 3.94,
    dragCoeff: 0.36,
    wheelRadius: 0.3,
    defaultColor: '#1d3c68',
    defaultStripeColor: '#b8c2ce',
    defaultWheel: 'stock',
    defaultLivery: 'side',
    defaultSpoiler: 'lip',
    defaultExhaust: 'single',
    defaultStance: 1,
    defaultTint: 'clear',
    length: 3.88,
    width: 1.65,
  },
  opala: {
    id: 'opala',
    name: 'GM Opala SS 4100',
    shortName: 'Opala SS',
    year: 1976,
    subtitle: 'Laranja Boreal · 6 cilindros',
    engineLabel: '6 Cil · 4.1L',
    engineType: 'inline6',
    price: 12500,
    plate: '0P4L4SS',
    baseHp: 228,
    baseWeight: 1180,
    baseGrip: 0.86,
    baseShiftTime: 0.19,
    redlineRpm: 5800,
    maxRpm: 6400,
    idleRpm: 780,
    optimalShiftMin: 0.83,
    optimalShiftMax: 0.95,
    gearRatios: [2.85, 1.92, 1.34, 0.96],
    finalDrive: 3.54,
    dragCoeff: 0.38,
    wheelRadius: 0.33,
    defaultColor: '#f97316',
    defaultStripeColor: '#111827',
    defaultWheel: 'stock',
    defaultLivery: 'side',
    defaultSpoiler: 'none',
    defaultExhaust: 'dual',
    defaultStance: 1,
    defaultTint: 'clear',
    length: 4.62,
    width: 1.76,
  },
  chrysler: {
    id: 'chrysler',
    name: 'Chrysler 300 1970',
    shortName: 'Chrysler 300',
    year: 1970,
    subtitle: 'Conversível verde · Rei V8',
    engineLabel: 'V8 440 · 7.2L',
    engineType: 'v8',
    price: 22000,
    plate: 'C300V87',
    baseHp: 335,
    baseWeight: 1620,
    baseGrip: 0.9,
    baseShiftTime: 0.18,
    redlineRpm: 6000,
    maxRpm: 6700,
    idleRpm: 700,
    optimalShiftMin: 0.84,
    optimalShiftMax: 0.96,
    gearRatios: [2.75, 1.84, 1.3, 0.92, 0.74],
    finalDrive: 3.35,
    dragCoeff: 0.35,
    wheelRadius: 0.34,
    defaultColor: '#315241',
    defaultStripeColor: '#edece6',
    defaultWheel: 'stock',
    defaultLivery: 'none',
    defaultSpoiler: 'none',
    defaultExhaust: 'dual',
    defaultStance: 0,
    defaultTint: 'clear',
    length: 5.5,
    width: 1.98,
  },
};

export const CAR_ORDER: CarId[] = ['fusca', 'uno', 'gol', 'opala', 'chrysler'];

export const PAINT_COLORS = [
  { label: 'Bege Areia', value: '#c7be9b' },
  { label: 'Azul Uno', value: '#1e2c63' },
  { label: 'Azul Mônaco', value: '#1d3c68' },
  { label: 'Laranja Boreal', value: '#f97316' },
  { label: 'Verde Musgo', value: '#315241' },
  { label: 'Vermelho Rally', value: '#e03e2f' },
  { label: 'Amarelo Ipê', value: '#f5b700' },
  { label: 'Branco Pérola', value: '#f1f5f9' },
  { label: 'Cinza Chumbo', value: '#475569' },
  { label: 'Preto Ônix', value: '#18181b' },
];

export const STRIPE_COLORS = [
  { label: 'Preto', value: '#111827' },
  { label: 'Prata', value: '#b8c2ce' },
  { label: 'Branco', value: '#f8fafc' },
  { label: 'Dourado', value: '#eab308' },
  { label: 'Vermelho', value: '#dc2626' },
];

export const WHEEL_OPTIONS: { id: WheelStyle; label: string; desc: string }[] = [
  { id: 'stock', label: 'Original', desc: 'De fábrica' },
  { id: 'te37', label: 'GT-7 Sports', desc: '5 raios · Aro verm.' },
  { id: 'bbs_lm', label: 'R.S. Diamond', desc: 'Preta diamantada' },
  { id: 'work_meister', label: 'KR Center-Lock', desc: 'Porca central · 10R' },
  { id: 'enkei_rpf1', label: 'Split-V Sport', desc: 'Raio V diamantado' },
  { id: 'rotiform', label: 'VOXR 15 Raios', desc: 'Multirraio grafite' },
];

export const WHEEL_COLORS = [
  { label: 'Prata', value: '#d1d5db' },
  { label: 'Branco', value: '#f8fafc' },
  { label: 'Dourado', value: '#d9a441' },
  { label: 'Bronze', value: '#92400e' },
  { label: 'Grafite', value: '#475569' },
  { label: 'Preto', value: '#18181b' },
  { label: 'Vermelho', value: '#dc2626' },
];

export const FINISH_OPTIONS: { id: PaintFinish; label: string }[] = [
  { id: 'gloss', label: 'Brilhante' },
  { id: 'metallic', label: 'Metálico' },
  { id: 'matte', label: 'Fosco' },
];

export const LIVERY_OPTIONS: { id: LiveryStyle; label: string }[] = [
  { id: 'none', label: 'Lisa' },
  { id: 'double', label: 'Faixa Dupla' },
  { id: 'side', label: 'Lateral SS/GTI' },
  { id: 'hood', label: 'Capô Preto' },
];

export const SPOILER_OPTIONS: { id: SpoilerStyle; label: string }[] = [
  { id: 'none', label: 'Nenhum' },
  { id: 'lip', label: 'Lip' },
  { id: 'gt', label: 'GT' },
  { id: 'drag', label: 'Asa Drag' },
];

export const EXHAUST_OPTIONS: { id: ExhaustStyle; label: string }[] = [
  { id: 'single', label: 'Simples' },
  { id: 'dual', label: 'Duplo' },
  { id: 'straight', label: 'Diretão' },
];

export const STANCE_OPTIONS: { id: StanceLevel; label: string }[] = [
  { id: 0, label: 'Original' },
  { id: 1, label: 'Rebaixado' },
  { id: 2, label: 'Fixa' },
];

export const TINT_OPTIONS: { id: WindowTint; label: string }[] = [
  { id: 'clear', label: 'Claro' },
  { id: 'medium', label: 'G20' },
  { id: 'dark', label: 'G5' },
];

export const HOOD_OPTIONS: { id: HoodStyle; label: string; desc: string }[] = [
  { id: 'stock', label: 'Original', desc: 'De fábrica' },
  { id: 'carbon', label: 'Carbono', desc: 'Fibra escura' },
  { id: 'scoop', label: 'Scoop', desc: 'Entrada de ar' },
  { id: 'vented', label: 'Aliviado', desc: 'Dutos duplos' },
];

export const FRONT_BUMPER_OPTIONS: { id: FrontBumperStyle; label: string; desc: string }[] = [
  { id: 'stock', label: 'Original', desc: 'De fábrica' },
  { id: 'lip', label: 'Lip Front', desc: 'Splitter baixo' },
  { id: 'sport', label: 'Esportivo', desc: 'Entradas aero' },
  { id: 'drift', label: 'Drift', desc: 'Canards + grade' },
];

export const REAR_BUMPER_OPTIONS: { id: RearBumperStyle; label: string; desc: string }[] = [
  { id: 'stock', label: 'Original', desc: 'De fábrica' },
  { id: 'diffuser', label: 'Difusor', desc: 'Aletas aero' },
  { id: 'sport', label: 'Esportivo', desc: 'Saia traseira' },
  { id: 'drag', label: 'Drag', desc: 'Paraquedas pro' },
];

export const SIDE_SKIRT_OPTIONS: { id: SideSkirtStyle; label: string; desc: string }[] = [
  { id: 'none', label: 'Original', desc: 'Limpa' },
  { id: 'street', label: 'Rua', desc: 'Perfil baixo' },
  { id: 'sport', label: 'Esportiva', desc: 'Degrau aero' },
  { id: 'wide', label: 'Bodykit', desc: 'Larga + vinco' },
];

export const NEON_COLORS: { label: string; value: string }[] = [
  { label: 'Desligado', value: '' },
  { label: 'Ciano', value: '#22d3ee' },
  { label: 'Roxo', value: '#a855f7' },
  { label: 'Verde', value: '#22c55e' },
  { label: 'Vermelho', value: '#ef4444' },
  { label: 'Âmbar', value: '#f59e0b' },
  { label: 'Branco', value: '#f8fafc' },
];

export interface UpgradeCategoryMeta {
  key: keyof MechanicalUpgrades;
  label: string;
  desc: string;
  minLevel: number;
  maxLevel: number;
  costs: number[];
}

export const UPGRADE_CATEGORIES: UpgradeCategoryMeta[] = [
  {
    key: 'engine',
    label: 'Motor',
    desc: 'Mais torque traseiro para manter o drift em marchas altas.',
    minLevel: 1,
    maxLevel: 5,
    costs: [0, 0, 750, 1500, 2900, 5200],
  },
  {
    key: 'turbo',
    label: 'Turbo',
    desc: 'Resposta rápida ao pisar fundo com som TU-TU-TU.',
    minLevel: 0,
    maxLevel: 5,
    costs: [0, 900, 1750, 3100, 5000, 7600],
  },
  {
    key: 'gearbox',
    label: 'Diferencial',
    desc: 'LSD e câmbio curto para transições rápidas de lado.',
    minLevel: 1,
    maxLevel: 5,
    costs: [0, 0, 650, 1300, 2400, 4200],
  },
  {
    key: 'tires',
    label: 'Ângulo',
    desc: 'Kit de esterço e pneus de drift para maior ângulo e controle.',
    minLevel: 1,
    maxLevel: 5,
    costs: [0, 0, 600, 1200, 2200, 3900],
  },
  {
    key: 'nitro',
    label: 'Nitro',
    desc: 'Impulso extra com chama azul para emendar curvas longas.',
    minLevel: 0,
    maxLevel: 5,
    costs: [0, 1100, 2100, 3500, 5400, 8000],
  },
];

export function createDefaultVisual(carId: CarId): VisualCustomization {
  const s = CAR_SPECS[carId];
  return {
    color: s.defaultColor,
    finish: carId === 'chrysler' || carId === 'gol' ? 'metallic' : 'gloss',
    stripeColor: s.defaultStripeColor,
    wheel: s.defaultWheel,
    wheelColor: '#d1d5db',
    livery: s.defaultLivery,
    spoiler: s.defaultSpoiler,
    exhaust: s.defaultExhaust,
    stance: s.defaultStance,
    tint: s.defaultTint,
    plate: s.plate,
    hoodStyle: 'stock',
    frontBumper: 'stock',
    rearBumper: 'stock',
    sideSkirt: 'none',
    neonColor: '',
  };
}

export function createDefaultUpgrades(): MechanicalUpgrades {
  return {
    engine: 1,
    turbo: 0,
    gearbox: 1,
    tires: 1,
    nitro: 0,
  };
}

export function computeCarStats(
  carId: CarId,
  upgrades: MechanicalUpgrades,
): ComputedCarStats {
  const s = CAR_SPECS[carId];
  const engineMult = 1 + (upgrades.engine - 1) * 0.14;
  const turboAdd = upgrades.turbo > 0 ? s.baseHp * (0.14 + upgrades.turbo * 0.11) : 0;
  const hp = Math.round(s.baseHp * engineMult + turboAdd);

  const weight = Math.round(
    s.baseWeight - (upgrades.engine - 1) * 12 - (upgrades.gearbox - 1) * 8,
  );

  const grip = Math.min(1.42, s.baseGrip + (upgrades.tires - 1) * 0.11);
  const shiftTime = Math.max(0.06, s.baseShiftTime - (upgrades.gearbox - 1) * 0.036);

  let gearRatios = [...s.gearRatios];
  if (gearRatios.length === 4 && upgrades.gearbox >= 3) {
    gearRatios = [gearRatios[0], gearRatios[1], gearRatios[2], gearRatios[3], 0.78];
  }
  const finalDrive = s.finalDrive * (1 + (upgrades.gearbox - 1) * 0.025);

  const nitroPower = upgrades.nitro > 0 ? 1.26 + upgrades.nitro * 0.06 : 1;
  const nitroDuration = upgrades.nitro > 0 ? 1.8 + upgrades.nitro * 0.45 : 0;
  const turboBoostBar = upgrades.turbo > 0 ? 0.5 + upgrades.turbo * 0.32 : 0;
  const maxDriftAngleDeg = Math.round(52 + (upgrades.tires - 1) * 4.5 + (upgrades.gearbox - 1) * 1.5);
  const driftHandling = Math.min(
    10,
    Math.round((4.5 + upgrades.tires * 0.75 + upgrades.gearbox * 0.35 + (s.baseGrip - 0.75) * 4) * 10) / 10,
  );

  return {
    hp,
    weight,
    grip,
    shiftTime,
    gearRatios,
    finalDrive,
    powerToWeight: Math.round((hp / (weight / 1000)) * 10) / 10,
    nitroPower,
    nitroDuration,
    turboBoostBar,
    maxDriftAngleDeg,
    driftHandling,
  };
}

export const RIVALS: RivalPreset[] = [
  {
    tier: 0,
    name: 'Zé do Bairro',
    title: 'Iniciante · Fusca 1967',
    carId: 'fusca',
    visual: createDefaultVisual('fusca'),
    upgrades: { engine: 1, turbo: 0, gearbox: 1, tires: 1, nitro: 0 },
    driftSkill: 0.44,
    driftSpeed: 19.5,
    reward2Laps: 850,
    reward3Laps: 1250,
  },
  {
    tier: 1,
    name: 'Rafa do Uno',
    title: 'Rei do Freio de Mão · Uno Way',
    carId: 'uno',
    visual: createDefaultVisual('uno'),
    upgrades: { engine: 2, turbo: 1, gearbox: 2, tires: 2, nitro: 0 },
    driftSkill: 0.58,
    driftSpeed: 21.8,
    reward2Laps: 1450,
    reward3Laps: 2100,
  },
  {
    tier: 2,
    name: 'Thiago GTI',
    title: 'Linha Limpa · Gol GTI',
    carId: 'gol',
    visual: createDefaultVisual('gol'),
    upgrades: { engine: 3, turbo: 2, gearbox: 2, tires: 3, nitro: 1 },
    driftSkill: 0.7,
    driftSpeed: 23.6,
    reward2Laps: 2300,
    reward3Laps: 3300,
  },
  {
    tier: 3,
    name: 'Carlão 4100',
    title: 'Mestre da Fumaça · Opala SS',
    carId: 'opala',
    visual: createDefaultVisual('opala'),
    upgrades: { engine: 4, turbo: 2, gearbox: 3, tires: 3, nitro: 2 },
    driftSkill: 0.82,
    driftSpeed: 25.4,
    reward2Laps: 3600,
    reward3Laps: 5100,
  },
  {
    tier: 4,
    name: 'Barão V8',
    title: 'Rei do Tandem · Chrysler 300',
    carId: 'chrysler',
    visual: createDefaultVisual('chrysler'),
    upgrades: { engine: 5, turbo: 3, gearbox: 4, tires: 4, nitro: 3 },
    driftSkill: 0.92,
    driftSpeed: 27.2,
    reward2Laps: 5800,
    reward3Laps: 8200,
  },
];

export function formatMoney(amount: number): string {
  return `R$ ${Math.round(amount).toLocaleString('pt-BR')}`;
}

export function formatScore(score: number): string {
  return Math.round(score).toLocaleString('pt-BR');
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped - Math.floor(clamped)) * 100);
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
  }
  return `${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
