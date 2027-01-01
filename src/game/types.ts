export type CarId = 'fusca' | 'uno' | 'gol' | 'opala' | 'chrysler';

export type EngineType = 'boxer4' | 'fire4' | 'ap4' | 'inline6' | 'v8';

export type PaintFinish = 'gloss' | 'metallic' | 'matte';

export type WheelStyle = 'stock' | 'te37' | 'bbs_lm' | 'work_meister' | 'enkei_rpf1' | 'rotiform';

export type LiveryStyle = 'none' | 'double' | 'side' | 'hood';

export type SpoilerStyle = 'none' | 'lip' | 'gt' | 'drag';

export type ExhaustStyle = 'single' | 'dual' | 'straight';

export type StanceLevel = 0 | 1 | 2; // 0 = Original, 1 = Rebaixado, 2 = Fixa

export type WindowTint = 'clear' | 'medium' | 'dark';

export type HoodStyle = 'stock' | 'carbon' | 'scoop' | 'vented';

export type FrontBumperStyle = 'stock' | 'lip' | 'sport' | 'drift';

export type RearBumperStyle = 'stock' | 'diffuser' | 'sport' | 'drag';

export type SideSkirtStyle = 'none' | 'street' | 'sport' | 'wide';

export interface VisualCustomization {
  color: string;
  finish: PaintFinish;
  stripeColor: string;
  wheel: WheelStyle;
  wheelColor: string;
  livery: LiveryStyle;
  spoiler: SpoilerStyle;
  exhaust: ExhaustStyle;
  stance: StanceLevel;
  tint: WindowTint;
  plate: string;
  hoodStyle?: HoodStyle;
  frontBumper?: FrontBumperStyle;
  rearBumper?: RearBumperStyle;
  sideSkirt?: SideSkirtStyle;
  neonColor?: string;
}

export interface MechanicalUpgrades {
  engine: number; // 1..5
  turbo: number; // 0..5 (0 = aspirado)
  gearbox: number; // 1..5
  tires: number; // 1..5
  nitro: number; // 0..5 (0 = sem nitro)
}

export interface CarSpec {
  id: CarId;
  name: string;
  shortName: string;
  year: number;
  subtitle: string;
  engineLabel: string;
  engineType: EngineType;
  price: number;
  plate: string;
  baseHp: number;
  baseWeight: number; // kg
  baseGrip: number; // 0.65 .. 1.0
  baseShiftTime: number; // seconds
  redlineRpm: number;
  maxRpm: number;
  idleRpm: number;
  optimalShiftMin: number; // fraction of redline (e.g. 0.85)
  optimalShiftMax: number; // fraction of redline (e.g. 0.96)
  gearRatios: number[]; // length 4 or 5
  finalDrive: number;
  dragCoeff: number;
  wheelRadius: number;
  defaultColor: string;
  defaultStripeColor: string;
  defaultWheel: WheelStyle;
  defaultLivery: LiveryStyle;
  defaultSpoiler: SpoilerStyle;
  defaultExhaust: ExhaustStyle;
  defaultStance: StanceLevel;
  defaultTint: WindowTint;
  // Relative 3D proportions for collision / camera / tree alignment
  length: number;
  width: number;
}

export interface ComputedCarStats {
  hp: number;
  weight: number;
  grip: number;
  shiftTime: number;
  gearRatios: number[];
  finalDrive: number;
  powerToWeight: number; // hp / ton
  nitroPower: number; // extra hp multiplier when active
  nitroDuration: number; // seconds
  turboBoostBar: number;
}

export interface RivalPreset {
  tier: number;
  name: string;
  title: string;
  carId: CarId;
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
  reactionTime: number; // target reaction time in seconds
  shiftSkill: number; // 0..1 accuracy
  reward201: number;
  reward402: number;
}

export type RaceDistance = 201 | 402;

export type ScreenMode = 'menu' | 'garage' | 'racing' | 'results';

export type CameraMode = 'chase' | 'side' | 'hood';

export type GarageCategory =
  | 'cars'
  | 'paint'
  | 'wheels'
  | 'hood'
  | 'frontBumper'
  | 'rearBumper'
  | 'skirts'
  | 'spoiler'
  | 'exhaust'
  | 'livery'
  | 'neon'
  | 'details'
  | 'tuning';

export type RacePhase =
  | 'idle'
  | 'staging'
  | 'countdown'
  | 'green'
  | 'racing'
  | 'false_start'
  | 'finished';

export type ShiftFeedbackKind = 'none' | 'perfect' | 'good' | 'early' | 'late' | 'launch_perfect' | 'launch_good' | 'launch_slow' | 'false_start' | 'nitro';

export interface ShiftFeedback {
  kind: ShiftFeedbackKind;
  label: string;
  sublabel?: string;
  seq: number;
}

export interface RaceHudSnapshot {
  phase: RacePhase;
  distance: RaceDistance;
  treeStep: number; // 0=pre, 1=amber1, 2=amber2, 3=amber3, 4=green, -1=red(false start)
  raceTime: number;
  reactionTime: number | null;
  playerDist: number;
  rivalDist: number;
  playerSpeedKmh: number;
  playerRpm: number;
  playerRedline: number;
  playerMaxRpm: number;
  playerGear: number; // 0 = N, 1..N
  playerTotalGears: number;
  position: 1 | 2;
  gapMeters: number; // positive = ahead
  nitroCharge: number; // 0..1
  nitroActive: boolean;
  shifting: boolean;
  wheelspin: number; // 0..1
  optimalShiftMin: number;
  optimalShiftMax: number;
  feedback: ShiftFeedback;
  throttleEngaged: boolean;
  perfectShifts: number;
  totalShifts: number;
}

export interface RaceResult {
  won: boolean;
  distance: RaceDistance;
  rival: RivalPreset;
  playerTime: number;
  rivalTime: number;
  reactionTime: number | null;
  falseStart: boolean;
  topSpeedKmh: number;
  perfectShifts: number;
  totalShifts: number;
  baseReward: number;
  bonusLaunch: number;
  bonusShifts: number;
  bonusRecord: number;
  totalReward: number;
  isNewRecord: boolean;
  previousRecord: number | null;
  unlockedNextTier: boolean;
}

export interface OwnedCarData {
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
  best201: number | null;
  best402: number | null;
}

export interface PlayerSave {
  money: number;
  selectedCarId: CarId;
  ownedCars: Partial<Record<CarId, OwnedCarData>>;
  selectedDistance: RaceDistance;
  selectedTier: number; // 0..4
  maxUnlockedTier: number; // 0..4
  bestReactionMs: number | null;
  wins: number;
  races: number;
  muted: boolean;
}
