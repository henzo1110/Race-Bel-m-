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
  gearbox: number; // 1..5 (Diferencial LSD & câmbio)
  tires: number; // 1..5 (Pneus & kit de ângulo)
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
  optimalShiftMin: number;
  optimalShiftMax: number;
  gearRatios: number[];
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
  nitroPower: number; // extra torque multiplier when active
  nitroDuration: number; // seconds
  turboBoostBar: number;
  maxDriftAngleDeg: number; // steering/angle kit rating
  driftHandling: number; // 1..10 rating for garage display
}

export interface RivalPreset {
  tier: number;
  name: string;
  title: string;
  carId: CarId;
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
  driftSkill: number; // 0..1 scoring & line fidelity
  driftSpeed: number; // target cruise speed in m/s on curves
  reward2Laps: number;
  reward3Laps: number;
}

export type DriftLaps = 2 | 3;

export type ScreenMode = 'menu' | 'garage' | 'open_world' | 'racing' | 'results';

export type PlayCategory = 'open_world' | 'drift_race';

export type DriftOpponentType = 'bot' | 'online';

export type CameraMode = 'chase_near' | 'chase_far' | 'hood';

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
  | 'countdown'
  | 'green'
  | 'racing'
  | 'waiting_opponent'
  | 'finished';

export type DriftFeedbackKind =
  | 'none'
  | 'combo'
  | 'tandem'
  | 'clipping'
  | 'crash'
  | 'nitro'
  | 'lap'
  | 'go';

export interface DriftFeedback {
  kind: DriftFeedbackKind;
  label: string;
  sublabel?: string;
  seq: number;
}

export interface MinimapDot {
  id: string;
  x: number;
  y: number;
  isDrifting: boolean;
}

export interface NearbyChallengeTarget {
  id: string;
  nickname: string;
  distanceM: number;
}

export interface DriftHudSnapshot {
  mode: 'open_world' | 'circuit';
  isOnlineBattle: boolean;
  opponentName: string;
  phase: RacePhase;
  laps: DriftLaps;
  currentLap: number;
  countdownStep: number; // 0=none, 1=3, 2=2, 3=1, 4=DRIFT!
  elapsedTime: number;
  playerScore: number;
  rivalScore: number;
  pendingPoints: number;
  comboMult: number;
  comboTimerNorm: number; // 0..1 remaining time to keep combo alive
  driftAngleDeg: number; // current slip angle
  isDrifting: boolean;
  isTandem: boolean;
  tandemDistanceM: number;
  playerSpeedKmh: number;
  playerRpm: number;
  playerRedline: number;
  playerMaxRpm: number;
  playerGear: number;
  playerTotalGears: number;
  nitroCharge: number; // 0..1
  nitroActive: boolean;
  handbrakeActive: boolean;
  playerMapX: number; // 0..100 normalized minimap coords
  playerMapY: number;
  playerMapHeading: number;
  rivalMapX: number;
  rivalMapY: number;
  remoteMapDots: MinimapDot[];
  nearbyTarget: NearbyChallengeTarget | null;
  clippingHits: number;
  maxCombo: number;
  maxAngleDeg: number;
  feedback: DriftFeedback;
  winning: boolean;
}

export interface DriftResult {
  isOnline: boolean;
  won: boolean;
  laps: DriftLaps;
  opponentName: string;
  opponentTitle: string;
  rival?: RivalPreset;
  playerScore: number;
  rivalScore: number;
  maxCombo: number;
  maxAngleDeg: number;
  tandemSeconds: number;
  clippingHits: number;
  elapsedTime: number;
  baseReward: number;
  bonusTandem: number;
  bonusCombo: number;
  bonusRecord: number;
  totalReward: number;
  isNewRecord: boolean;
  previousRecord: number | null;
  unlockedNextTier: boolean;
  opponentDisconnected?: boolean;
}

export interface OwnedCarData {
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
  bestDriftScore: number | null;
}

export interface PlayerSave {
  nickname: string;
  money: number;
  selectedCarId: CarId;
  ownedCars: Partial<Record<CarId, OwnedCarData>>;
  selectedLaps: DriftLaps;
  selectedTier: number; // 0..4
  maxUnlockedTier: number; // 0..4
  wins: number;
  races: number;
  muted: boolean;
}
