import { SoundEngine } from './audio';
import { BelemBoat, createBelemBoats, drawBelemPanorama } from './belemScenery';
import { CAR_SPECS, RIVALS, computeCarStats, createDefaultUpgrades, createDefaultVisual } from './catalog';
import { drawBrazilianCar2D } from './drawCars2d';
import { drawNfsGarageStage } from './garageStage';
import {
  CameraMode,
  CarId,
  ComputedCarStats,
  MechanicalUpgrades,
  RaceDistance,
  RaceHudSnapshot,
  RacePhase,
  RaceResult,
  RivalPreset,
  ScreenMode,
  ShiftFeedback,
  VisualCustomization,
} from './types';

interface CarPhysics {
  carId: CarId;
  stats: ComputedCarStats;
  dist: number;
  speed: number;
  rpm: number;
  gear: number;
  shiftTimer: number;
  wheelspin: number;
  nitroCharge: number;
  nitroActive: boolean;
  backfireTimer: number;
  pitchAngle: number;
  pitchVel: number;
  topSpeedMs: number;
  finishTime: number | null;
  falseStartPenalty: number;
  wheelAngle: number;
}

interface BuildingDef {
  x: number;
  w: number;
  h: number;
  color: string;
  trim: string;
  windows: { rx: number; ry: number; color: string; lit: boolean }[];
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface ComicPop {
  text: string;
  x: number; // world screen offset relative to player car
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface SpeedLine {
  x: number;
  y: number; // 0..1 normalized screen height
  len: number;
  speedMult: number;
  alpha: number;
}

const WIN_COLORS = ['#fde047', '#38bdf8', '#f472b6', '#fb923c', '#a78bfa', '#fef08a'];

export class DragGameEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public sound: SoundEngine;

  private frameId = 0;
  private lastTime = 0;
  private totalTime = 0;
  private disposed = false;
  private dpr = 1;
  private width = 1280;
  private height = 720;

  // Background parallax assets
  private stars: { x: number; y: number; s: number; p: number }[] = [];
  private farBuildings: BuildingDef[] = [];
  private boats: BelemBoat[] = createBelemBoats();
  private speedLines: SpeedLine[] = [];
  private smoke: SmokePuff[] = [];
  private comicPops: ComicPop[] = [];
  private rings: ShockRing[] = [];
  private scrollMeters = 0;

  // Cars & config
  private playerCarId: CarId = 'fusca';
  private playerVisual: VisualCustomization = createDefaultVisual('fusca');
  private playerUpgrades: MechanicalUpgrades = createDefaultUpgrades();
  private rivalPreset: RivalPreset = RIVALS[0];

  // State
  private screenMode: ScreenMode = 'menu';
  private cameraMode: CameraMode = 'chase';
  private distance: RaceDistance = 201;
  private phase: RacePhase = 'idle';
  private treeStep = 0;
  private countdownTimer = 0;
  private raceTimer = 0;
  private greenTimeAt = 0;
  private reactionTime: number | null = null;
  private falseStart = false;
  private throttleHeld = false;
  private throttleLatched = false;
  private brakeHeld = false;

  // Physics
  private pPhys!: CarPhysics;
  private rPhys!: CarPhysics;
  private rivalLaunchDelay = 0;
  private rivalShiftTargetRpm = 0;
  private perfettoShifts = 0;
  private totalShifts = 0;
  private lastFeedback: ShiftFeedback = { kind: 'none', label: '', seq: 0 };
  private feedbackSeq = 0;
  private hudEmitAccum = 0;
  private resultDispatched = false;
  private shake = 0;
  private previewWheelAngle = 0;
  private turntableAngle = 0;
  private garageFlash = 0;
  private smokeAccum = 0;

  private onHud: (snap: RaceHudSnapshot) => void;
  private onFinish: (res: RaceResult) => void;

  constructor(
    container: HTMLElement,
    onHud: (snap: RaceHudSnapshot) => void,
    onFinish: (res: RaceResult) => void,
    onContextIssue: (lost: boolean) => void,
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onFinish = onFinish;
    onContextIssue(false);

    this.sound = new SoundEngine();

    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas not supported');
    this.ctx = ctx;
    container.appendChild(this.canvas);

    this.generateCity();
    this.handleResize();
    window.addEventListener('resize', this.handleResize);

    this.lastTime = performance.now();
    this.tick();
  }

  private generateCity(): void {
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Twinkling stars in indigo night sky
    this.stars = [];
    for (let i = 0; i < 60; i++) {
      this.stars.push({
        x: rand(),
        y: rand() * 0.45,
        s: rand() > 0.7 ? 2.5 : 1.5,
        p: rand() * Math.PI * 2,
      });
    }

    const buildLayer = (totalSpan: number, minW: number, maxW: number, minH: number, maxH: number, palette: string[]): BuildingDef[] => {
      const list: BuildingDef[] = [];
      let curX = 0;
      while (curX < totalSpan) {
        const w = minW + rand() * (maxW - minW);
        const h = minH + rand() * (maxH - minH);
        const color = palette[Math.floor(rand() * palette.length)];
        const trim = palette[Math.floor(rand() * palette.length)];
        const cols = Math.max(2, Math.floor((w - 18) / 24));
        const rows = Math.max(3, Math.floor((h - 24) / 26));
        const windows: BuildingDef['windows'] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const lit = rand() > 0.46;
            windows.push({
              rx: 12 + c * 24,
              ry: 18 + r * 26,
              color: WIN_COLORS[Math.floor(rand() * WIN_COLORS.length)],
              lit,
            });
          }
        }
        list.push({ x: curX, w, h, color, trim, windows });
        curX += w + 6 + rand() * 18;
      }
      return list;
    };

    this.farBuildings = buildLayer(1800, 68, 128, 110, 220, ['#1f1a3d', '#28204b', '#1c1836']);
    this.boats = createBelemBoats();

    this.speedLines = [];
    for (let i = 0; i < 16; i++) {
      this.speedLines.push({
        x: rand() * 1600,
        y: 0.12 + rand() * 0.72,
        len: 42 + rand() * 95,
        speedMult: 0.8 + rand() * 0.8,
        alpha: 0.35 + rand() * 0.45,
      });
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(this.container.clientWidth, 1);
    this.height = Math.max(this.container.clientHeight, 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    if (mode === 'garage' || mode === 'menu') {
      this.phase = 'idle';
      this.throttleHeld = false;
      this.throttleLatched = false;
      this.brakeHeld = false;
      this.sound.updateEngine(false, 900, 6000, 0, 0, false);
      if (mode === 'garage') {
        // Trigger a fun TU-TU demo burst when opening the garage!
        this.spawnTurboBurst();
      }
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setDistance(dist: RaceDistance): void {
    this.distance = dist;
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setPlayerCar(
    carId: CarId,
    visual: VisualCustomization,
    upgrades: MechanicalUpgrades,
  ): void {
    const prevTurbo = this.playerUpgrades?.turbo ?? 0;
    this.playerCarId = carId;
    this.playerVisual = { ...visual };
    this.playerUpgrades = { ...upgrades };
    this.sound.setEngineType(CAR_SPECS[carId].engineType);
    if (this.screenMode === 'garage') {
      this.garageFlash = 1.0;
      if (upgrades.turbo > prevTurbo) {
        this.spawnTurboBurst();
      }
    }
  }

  public setRival(rival: RivalPreset): void {
    this.rivalPreset = rival;
  }

  private spawnTurboBurst(customText?: string): void {
    const txt = customText ?? (this.playerUpgrades?.turbo > 0 ? 'TU TU!' : 'VRUUM!');
    this.comicPops.push({
      text: txt,
      x: 56,
      y: -112,
      vy: -28,
      color: '#fde047',
      life: 0,
      maxLife: 0.78,
      scale: 1.0,
    });
    if (this.playerUpgrades?.turbo > 0 || customText === 'TU TU!') {
      this.comicPops.push({
        text: 'TU!',
        x: 112,
        y: -130,
        vy: -36,
        color: '#ffffff',
        life: -0.08,
        maxLife: 0.65,
        scale: 0.85,
      });
    }
    this.rings.push({
      x: 84,
      y: -48,
      r: 18,
      maxR: 96,
      color: '#e0f2fe',
      life: 0,
      maxLife: 0.55,
    });
    this.rings.push({
      x: 84,
      y: -48,
      r: 10,
      maxR: 62,
      color: '#ffffff',
      life: -0.06,
      maxLife: 0.45,
    });
  }

  private initCarPhysics(carId: CarId, upgrades: MechanicalUpgrades): CarPhysics {
    const spec = CAR_SPECS[carId];
    return {
      carId,
      stats: computeCarStats(carId, upgrades),
      dist: 0,
      speed: 0,
      rpm: spec.idleRpm,
      gear: 0,
      shiftTimer: 0,
      wheelspin: 0,
      nitroCharge: upgrades.nitro > 0 ? 1.0 : 0,
      nitroActive: false,
      backfireTimer: 0,
      pitchAngle: 0,
      pitchVel: 0,
      topSpeedMs: 0,
      finishTime: null,
      falseStartPenalty: 0,
      wheelAngle: 0,
    };
  }

  public startRace(distance: RaceDistance, rival: RivalPreset): void {
    this.sound.unlock();
    this.distance = distance;
    this.rivalPreset = rival;
    this.screenMode = 'racing';

    this.pPhys = this.initCarPhysics(this.playerCarId, this.playerUpgrades);
    this.rPhys = this.initCarPhysics(rival.carId, rival.upgrades);
    this.smoke = [];
    this.comicPops = [];
    this.rings = [];
    this.scrollMeters = 0;

    this.rivalLaunchDelay = Math.max(0.08, rival.reactionTime + (Math.random() - 0.5) * 0.08);
    this.rivalShiftTargetRpm = this.pickRivalShiftRpm(rival);

    this.phase = 'countdown';
    this.treeStep = 0;
    this.countdownTimer = 0;
    this.raceTimer = 0;
    this.greenTimeAt = 0;
    this.reactionTime = null;
    this.falseStart = false;
    this.throttleHeld = false;
    this.throttleLatched = false;
    this.brakeHeld = false;
    this.perfettoShifts = 0;
    this.totalShifts = 0;
    this.resultDispatched = false;
    this.lastFeedback = { kind: 'none', label: '', seq: ++this.feedbackSeq };
    this.emitHud();
  }

  private pickRivalShiftRpm(rival: RivalPreset): number {
    const spec = CAR_SPECS[rival.carId];
    const optCenter = (spec.optimalShiftMin + spec.optimalShiftMax) * 0.5;
    const spread = (1 - rival.shiftSkill) * 0.2;
    return spec.redlineRpm * (optCenter - spread * 0.5 + Math.random() * spread);
  }

  private pushFeedback(kind: ShiftFeedback['kind'], label: string, sublabel?: string): void {
    this.lastFeedback = { kind, label, sublabel, seq: ++this.feedbackSeq };
  }

  public setThrottleDown(): void {
    this.sound.unlock();
    this.throttleHeld = true;
    if (this.phase === 'countdown' && this.treeStep >= 1 && this.treeStep <= 3) {
      this.triggerFalseStart();
      return;
    }
    if (this.phase === 'green') {
      this.triggerPlayerLaunch();
      return;
    }
    if (this.phase === 'racing') {
      this.throttleLatched = true;
    }
  }

  public setThrottleUp(): void {
    this.throttleHeld = false;
  }

  public setBrake(held: boolean): void {
    this.brakeHeld = held;
  }

  public revOrLaunchAction(): void {
    this.sound.unlock();
    if (this.phase === 'countdown') {
      if (this.treeStep >= 1 && this.treeStep <= 3) {
        this.triggerFalseStart();
      }
      return;
    }
    if (this.phase === 'green') {
      this.triggerPlayerLaunch();
      return;
    }
    if (this.phase === 'racing') {
      this.shiftUp();
    }
  }

  private triggerFalseStart(): void {
    this.falseStart = true;
    this.phase = 'false_start';
    this.pPhys.falseStartPenalty = 1.05;
    this.sound.playFalseStart();
    this.pushFeedback('false_start', 'QUEIMOU A LARGADA!', 'Penalidade +1,0s');
    this.throttleLatched = true;
  }

  private triggerPlayerLaunch(): void {
    const rt = Math.max(0.005, this.raceTimer - this.greenTimeAt);
    this.reactionTime = rt;
    this.phase = 'racing';
    this.throttleLatched = true;
    this.pPhys.gear = 1;
    this.pPhys.pitchVel = -2.4;
    this.shake = 10;

    if (rt <= 0.14) {
      this.pPhys.speed = 3.6;
      this.pPhys.wheelspin = 0.35;
      this.pushFeedback('launch_perfect', 'LARGADA PERFEITA!', `Reação ${Math.round(rt * 1000)} ms`);
      this.spawnTurboBurst('LARGOU!');
      this.sound.playShift(this.playerUpgrades.turbo, true);
    } else if (rt <= 0.28) {
      this.pPhys.speed = 2.2;
      this.pPhys.wheelspin = 0.45;
      this.pushFeedback('launch_good', 'BOA LARGADA', `Reação ${Math.round(rt * 1000)} ms`);
      this.sound.playShift(0, false);
    } else {
      this.pPhys.speed = 1.2;
      this.pPhys.wheelspin = 0.6;
      this.pushFeedback('launch_slow', 'LARGADA LENTA', `Reação ${Math.round(rt * 1000)} ms`);
      this.sound.playShift(0, false);
    }

    for (let i = 0; i < 10; i++) {
      this.smoke.push({
        x: -75 + (Math.random() - 0.5) * 26,
        y: -12 - Math.random() * 14,
        vx: -90 - Math.random() * 90,
        vy: -20 - Math.random() * 35,
        r: 12 + Math.random() * 14,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  public shiftUp(): void {
    if (this.phase === 'green') {
      this.triggerPlayerLaunch();
      return;
    }
    if (this.phase !== 'racing' && this.phase !== 'false_start') return;
    if (this.pPhys.gear === 0) {
      this.pPhys.gear = 1;
      return;
    }
    const totalGears = this.pPhys.stats.gearRatios.length;
    if (this.pPhys.gear >= totalGears || this.pPhys.shiftTimer > 0) return;

    const spec = CAR_SPECS[this.pPhys.carId];
    const ratio = this.pPhys.rpm / spec.redlineRpm;
    this.totalShifts += 1;

    let isPerfect = false;
    if (ratio >= spec.optimalShiftMin && ratio <= spec.optimalShiftMax) {
      isPerfect = true;
      this.perfettoShifts += 1;
      this.pPhys.speed += 1.75;
      this.pPhys.backfireTimer = 0.24;
      this.pPhys.shiftTimer = this.pPhys.stats.shiftTime * 0.72;
      this.shake = 8;
      this.pushFeedback('perfect', 'TROCA PERFEITA!', `${this.pPhys.gear + 1}ª marcha`);
      this.spawnTurboBurst(this.playerUpgrades.turbo > 0 ? 'TU TU!' : 'PERFEITA!');
    } else if (ratio > spec.optimalShiftMax) {
      this.pPhys.shiftTimer = this.pPhys.stats.shiftTime * 1.18;
      this.pushFeedback('late', 'NO CORTE!', 'Suba antes do vermelho');
      if (this.playerUpgrades.turbo > 0) this.spawnTurboBurst('PA-POW!');
    } else if (ratio >= 0.72) {
      this.pPhys.shiftTimer = this.pPhys.stats.shiftTime;
      this.pushFeedback('good', 'BOA TROCA', `${this.pPhys.gear + 1}ª marcha`);
      if (this.playerUpgrades.turbo > 0) this.spawnTurboBurst('TU TU!');
    } else {
      this.pPhys.shiftTimer = this.pPhys.stats.shiftTime * 1.25;
      this.pushFeedback('early', 'MUITO CEDO', 'Estique mais o giro');
    }

    const oldR = this.pPhys.stats.gearRatios[this.pPhys.gear - 1];
    const newR = this.pPhys.stats.gearRatios[this.pPhys.gear];
    this.pPhys.gear += 1;
    this.pPhys.rpm = Math.max(spec.idleRpm + 800, this.pPhys.rpm * (newR / oldR));
    this.pPhys.pitchVel = -1.8;
    this.sound.playShift(this.playerUpgrades.turbo, isPerfect);
  }

  public shiftDown(): void {
    if (this.phase !== 'racing') return;
    if (this.pPhys.gear <= 1 || this.pPhys.shiftTimer > 0) return;
    const spec = CAR_SPECS[this.pPhys.carId];
    const oldR = this.pPhys.stats.gearRatios[this.pPhys.gear - 1];
    const newR = this.pPhys.stats.gearRatios[this.pPhys.gear - 2];
    this.pPhys.gear -= 1;
    this.pPhys.rpm = Math.min(spec.maxRpm, this.pPhys.rpm * (newR / oldR));
    this.pPhys.shiftTimer = this.pPhys.stats.shiftTime * 0.9;
    this.sound.playShift(0, false);
  }

  public triggerNitro(): void {
    if (this.phase !== 'racing') return;
    if (this.playerUpgrades.nitro <= 0 || this.pPhys.nitroCharge <= 0.1 || this.pPhys.nitroActive) return;
    this.pPhys.nitroActive = true;
    this.pPhys.pitchVel = -2.6;
    this.shake = 12;
    this.sound.playNitro();
    this.pushFeedback('nitro', 'NITRO ATIVADO!', 'Força máxima!');
    this.spawnTurboBurst('NITRO!');
  }

  private getTorqueMultiplier(rpm: number, redline: number): number {
    const x = rpm / redline;
    if (x < 0.22) return 0.52;
    if (x < 0.65) return 0.52 + ((x - 0.22) / 0.43) * 0.48;
    if (x <= 0.96) return 1.0 - ((x - 0.65) / 0.31) * 0.08;
    return Math.max(0.18, 0.92 - ((x - 0.96) / 0.16) * 0.74);
  }

  private stepCarPhysics(p: CarPhysics, dt: number, throttle: number, isRival: boolean): void {
    const spec = CAR_SPECS[p.carId];
    if (p.falseStartPenalty > 0) {
      p.falseStartPenalty -= dt;
      if (p.falseStartPenalty <= 0 && !isRival && this.phase === 'false_start') {
        this.phase = 'racing';
        p.gear = 1;
      }
      p.rpm = p.rpm + (spec.idleRpm + 2600 - p.rpm) * Math.min(1, dt * 4);
      return;
    }

    if (p.backfireTimer > 0) p.backfireTimer -= dt;
    if (p.nitroActive) {
      p.nitroCharge -= dt / Math.max(0.5, p.stats.nitroDuration);
      if (p.nitroCharge <= 0) {
        p.nitroCharge = 0;
        p.nitroActive = false;
      }
    }

    if (p.gear === 0) {
      const targetRpm = throttle > 0.1 ? spec.redlineRpm * 0.88 : spec.idleRpm;
      p.rpm += (targetRpm - p.rpm) * Math.min(1, dt * 7);
      return;
    }

    // Spring-damper nose squat
    const k = 40;
    const damp = 8.2;
    p.pitchVel += (-p.pitchAngle * k - p.pitchVel * damp) * dt;
    p.pitchAngle += p.pitchVel * dt;

    const gearRatio = p.stats.gearRatios[p.gear - 1];
    const totalRatio = gearRatio * p.stats.finalDrive;

    if (p.shiftTimer > 0) {
      p.shiftTimer -= dt;
      const aeroLoss = 0.5 * 1.225 * spec.dragCoeff * 2.1 * p.speed * p.speed;
      p.speed = Math.max(0, p.speed - (aeroLoss / p.stats.weight) * dt);
      p.dist += p.speed * dt;
      p.wheelAngle += (p.speed * dt) / spec.wheelRadius;
      return;
    }

    const wheelCircum = 2 * Math.PI * spec.wheelRadius;
    const coupledRpm = (p.speed / wheelCircum) * 60 * totalRatio;
    p.rpm = Math.max(spec.idleRpm, Math.min(spec.maxRpm, Math.max(p.rpm - dt * 1400, coupledRpm)));

    const hpWatts = p.stats.hp * 745.7 * (p.nitroActive ? p.stats.nitroPower : 1);
    const torqueMult = this.getTorqueMultiplier(p.rpm, spec.redlineRpm);
    const effectivePower = hpWatts * torqueMult * Math.max(0.08, throttle);

    const driveSpeed = Math.max(7.2, p.speed);
    let driveForce = (effectivePower * (totalRatio / 8.6)) / driveSpeed;

    if (p.rpm >= spec.redlineRpm * 1.035) {
      driveForce *= 0.2;
      p.rpm = spec.redlineRpm * 1.02 + Math.sin(this.raceTimer * 65) * 90;
    }

    const maxTireForce = p.stats.weight * 9.81 * p.stats.grip * (p.gear === 1 ? 1.08 : 1.3);
    if (driveForce > maxTireForce && throttle > 0.3) {
      const excess = (driveForce - maxTireForce) / maxTireForce;
      p.wheelspin = Math.min(1, Math.max(0, 0.25 + excess * 0.75));
      driveForce = maxTireForce * (0.94 + Math.min(0.1, excess * 0.1));
    } else {
      p.wheelspin += (0 - p.wheelspin) * Math.min(1, dt * 7);
    }

    const aeroDrag = 0.5 * 1.225 * spec.dragCoeff * 2.15 * p.speed * p.speed;
    const rollRes = p.stats.weight * 0.15;
    const brakeForce = !isRival && this.brakeHeld ? p.stats.weight * 11 : 0;

    const accel = (driveForce - aeroDrag - rollRes - brakeForce) / p.stats.weight;
    p.speed = Math.max(0, p.speed + accel * dt);
    p.topSpeedMs = Math.max(p.topSpeedMs, p.speed);
    p.dist += p.speed * dt;
    p.wheelAngle += (p.speed * dt) / spec.wheelRadius;

    // Subtle squat proportional to acceleration
    const targetPitch = -Math.max(-0.02, Math.min(0.055, accel * 0.006));
    p.pitchAngle += (targetPitch - p.pitchAngle) * Math.min(1, dt * 6);

    const nextCoupled = (p.speed / wheelCircum) * 60 * totalRatio;
    p.rpm = Math.max(spec.idleRpm, Math.min(spec.maxRpm, nextCoupled + p.wheelspin * 780));
  }

  private stepRivalAI(): void {
    const r = this.rPhys;
    if (r.gear === 0 || r.shiftTimer > 0) return;
    const total = r.stats.gearRatios.length;
    if (r.gear < total && r.rpm >= this.rivalShiftTargetRpm) {
      const oldR = r.stats.gearRatios[r.gear - 1];
      const newR = r.stats.gearRatios[r.gear];
      r.gear += 1;
      r.rpm = r.rpm * (newR / oldR);
      r.shiftTimer = r.stats.shiftTime * (1.28 - this.rivalPreset.shiftSkill * 0.38);
      r.pitchVel = -1.4;
      this.rivalShiftTargetRpm = this.pickRivalShiftRpm(this.rivalPreset);
    }
    if (this.rivalPreset.upgrades.nitro > 0 && r.gear >= 2 && r.dist > 45 && r.nitroCharge > 0.1 && !r.nitroActive) {
      r.nitroActive = true;
    }
  }

  private updateRace(dt: number): void {
    this.raceTimer += dt;

    if (this.phase === 'countdown') {
      this.countdownTimer += dt;
      let newStep = 0;
      if (this.countdownTimer >= 2.55) newStep = 4;
      else if (this.countdownTimer >= 1.95) newStep = 3;
      else if (this.countdownTimer >= 1.3) newStep = 2;
      else if (this.countdownTimer >= 0.65) newStep = 1;

      if (newStep !== this.treeStep) {
        this.treeStep = newStep;
        if (newStep >= 1 && newStep <= 3) {
          this.sound.playTreeBeep(false);
        } else if (newStep === 4) {
          this.sound.playTreeBeep(true);
          this.phase = 'green';
          this.greenTimeAt = this.raceTimer;
        }
      }
      this.stepCarPhysics(this.pPhys, dt, this.throttleHeld ? 1 : 0, false);
      this.stepCarPhysics(this.rPhys, dt, 0.55, true);
    } else if (this.phase === 'green') {
      const sinceGreen = this.raceTimer - this.greenTimeAt;
      if (sinceGreen >= this.rivalLaunchDelay && this.rPhys.gear === 0) {
        this.rPhys.gear = 1;
        this.rPhys.speed = 1.6;
      }
      this.stepCarPhysics(this.pPhys, dt, this.throttleHeld ? 1 : 0, false);
      this.stepCarPhysics(this.rPhys, dt, this.rPhys.gear > 0 ? 1 : 0.65, true);
      this.stepRivalAI();
    } else if (this.phase === 'racing' || this.phase === 'false_start') {
      const sinceGreen = this.raceTimer - this.greenTimeAt;
      if (sinceGreen >= this.rivalLaunchDelay && this.rPhys.gear === 0) {
        this.rPhys.gear = 1;
        this.rPhys.speed = 1.8;
      }
      const pThrottle = this.brakeHeld ? 0 : (this.throttleHeld || this.throttleLatched ? 1 : 0);
      this.stepCarPhysics(this.pPhys, dt, pThrottle, false);
      this.stepCarPhysics(this.rPhys, dt, this.rPhys.gear > 0 ? 1 : 0, true);
      this.stepRivalAI();

      if (this.pPhys.finishTime === null && this.pPhys.dist >= this.distance) {
        this.pPhys.finishTime = this.raceTimer - this.greenTimeAt + (this.falseStart ? 1.0 : 0);
      }
      if (this.rPhys.finishTime === null && this.rPhys.dist >= this.distance) {
        this.rPhys.finishTime = this.raceTimer - this.greenTimeAt;
      }

      if (this.pPhys.finishTime !== null && !this.resultDispatched) {
        this.phase = 'finished';
        this.resultDispatched = true;
        const remaining = Math.max(0, this.distance - this.rPhys.dist);
        const rivalEst = this.rPhys.finishTime ?? (this.raceTimer - this.greenTimeAt + remaining / Math.max(12, this.rPhys.speed));
        const won = this.pPhys.finishTime < rivalEst;
        this.sound.playFinish(won);
        this.throttleLatched = false;
        this.throttleHeld = false;
        this.pPhys.nitroActive = false;

        this.onFinish({
          won,
          distance: this.distance,
          rival: this.rivalPreset,
          playerTime: this.pPhys.finishTime,
          rivalTime: rivalEst,
          reactionTime: this.reactionTime,
          falseStart: this.falseStart,
          topSpeedKmh: Math.round(this.pPhys.topSpeedMs * 3.6),
          perfectShifts: this.perfettoShifts,
          totalShifts: this.totalShifts,
          baseReward: 0,
          bonusLaunch: 0,
          bonusShifts: 0,
          bonusRecord: 0,
          totalReward: 0,
          isNewRecord: false,
          previousRecord: null,
          unlockedNextTier: false,
        });
      }
    } else if (this.phase === 'finished') {
      this.pPhys.speed = Math.max(0, this.pPhys.speed - dt * 11);
      this.pPhys.dist += this.pPhys.speed * dt;
      this.pPhys.wheelAngle += (this.pPhys.speed * dt) / CAR_SPECS[this.pPhys.carId].wheelRadius;
      this.rPhys.speed = Math.max(0, this.rPhys.speed - dt * 11);
      this.rPhys.dist += this.rPhys.speed * dt;
      this.rPhys.wheelAngle += (this.rPhys.speed * dt) / CAR_SPECS[this.rPhys.carId].wheelRadius;
    }

    this.scrollMeters = this.pPhys.dist;

    // Wheelspin tire smoke
    this.smokeAccum += dt;
    if (this.smokeAccum >= 0.045) {
      this.smokeAccum = 0;
      if (this.pPhys.wheelspin > 0.25) {
        this.smoke.push({
          x: -74 + (Math.random() - 0.5) * 14,
          y: -10,
          vx: -110 - this.pPhys.speed * 3,
          vy: -16 - Math.random() * 24,
          r: 10 + Math.random() * 10,
          life: 0,
          maxLife: 0.42,
        });
      }
    }

    const spec = CAR_SPECS[this.pPhys.carId];
    const engineLoad = this.phase === 'finished' ? 0 : (this.throttleHeld || this.throttleLatched ? 1 : 0);
    this.sound.updateEngine(true, this.pPhys.rpm, spec.redlineRpm, engineLoad, this.pPhys.wheelspin, this.pPhys.nitroActive);
  }

  private renderScene(dt: number): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    const isRacing = this.screenMode === 'racing' && Boolean(this.pPhys);
    const isGarage = this.screenMode === 'garage';

    this.shake = Math.max(0, this.shake - dt * 28);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake * 0.6;

    ctx.save();
    ctx.translate(sx, sy);

    // DEDICATED NFS UNDERGROUND TURNTABLE SHOWROOM IN GARAGE MODE!
    if (isGarage) {
      this.turntableAngle += dt * 0.55;
      this.garageFlash = Math.max(0, this.garageFlash - dt * 2.2);
      const platformX = W * 0.5;
      const platformY = H * 0.625;
      const carScale = Math.min(1.56, Math.max(0.84, (H / 440) * 1.18));

      drawNfsGarageStage(ctx, {
        W,
        H,
        platformCenterX: platformX,
        platformCenterY: platformY,
        time: this.totalTime,
        neonColor: this.playerVisual?.neonColor ?? '',
        carColor: this.playerVisual?.color ?? '#c7be9b',
        turntableAngle: this.turntableAngle,
        flashPulse: this.garageFlash,
      });

      // Idle engine bounce slightly on the stationary turntable
      const idleBob = Math.sin(this.totalTime * 14) * 0.55;
      if (this.playerVisual && this.playerUpgrades) {
        drawBrazilianCar2D(ctx, {
          carId: this.playerCarId,
          visual: this.playerVisual,
          upgrades: this.playerUpgrades,
          x: platformX,
          groundY: platformY + idleBob,
          scale: carScale,
          wheelAngle: 0, // planted firmly on rotating platform!
          pitchRad: 0,
          nitroActive: false,
          backfire: false,
          time: this.totalTime,
        });
      }

      // Draw turbo/install popups & shock rings right over the turntable car
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.life += dt;
        if (rg.life < 0) continue;
        if (rg.life >= rg.maxLife) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = rg.life / rg.maxLife;
        const curR = rg.r + (rg.maxR - rg.r) * t;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(2, 6 * (1 - t));
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(platformX + rg.x * carScale, platformY + rg.y * carScale, curR * carScale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = this.comicPops.length - 1; i >= 0; i--) {
        const cp = this.comicPops[i];
        cp.life += dt;
        if (cp.life < 0) continue;
        if (cp.life >= cp.maxLife) {
          this.comicPops.splice(i, 1);
          continue;
        }
        cp.y += cp.vy * dt;
        const t = cp.life / cp.maxLife;
        const popScale = t < 0.16 ? 0.65 + (t / 0.16) * 0.55 : 1.15 - (t - 0.16) * 0.15;
        ctx.save();
        ctx.translate(platformX + cp.x * carScale, platformY + cp.y * carScale);
        ctx.scale(popScale * cp.scale, popScale * cp.scale);
        ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
        ctx.font = '700 32px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#090b14';
        ctx.strokeText(cp.text, 0, 0);
        ctx.fillStyle = cp.color;
        ctx.fillText(cp.text, 0, 0);
        ctx.restore();
      }

      ctx.restore();
      return;
    }

    const activeSpeedMs = isRacing ? this.pPhys.speed : 24;
    const cruiseBoost = isRacing ? 1 : 0.72;
    this.scrollMeters += isRacing ? 0 : dt * activeSpeedMs * 0.42;

    // 1. Tropical Belém Twilight Night Sky Gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    sky.addColorStop(0.0, '#100e29');
    sky.addColorStop(0.38, '#231b4a');
    sky.addColorStop(0.72, '#442c68');
    sky.addColorStop(1.0, '#6c3e68');
    ctx.fillStyle = sky;
    ctx.fillRect(-16, -16, W + 32, H + 32);

    // Twinkling pixel stars
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(this.totalTime * 1.8 + st.p));
      ctx.fillStyle = `rgba(226, 232, 255, ${twinkle * 0.72})`;
      ctx.fillRect(st.x * W, st.y * H, st.s, st.s);
    }

    // Crisp glowing crescent moon over the Amazon sky
    const moonX = W * 0.82;
    const moonY = H * 0.16;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 68);
    moonGlow.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
    moonGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181437';
    ctx.beginPath();
    ctx.arc(moonX + 8, moonY - 5, 17, 0, Math.PI * 2);
    ctx.fill();

    // Highway geometry metrics scaled cleanly to ANY landscape height!
    const isMenu = this.screenMode === 'menu';
    const roadTopY = isMenu ? H * 0.58 : H * 0.64;
    const roadBottomY = isMenu ? H * 0.83 : H * 0.9;
    const backLaneY = isMenu ? H * 0.66 : H * 0.715;
    const frontLaneY = isMenu ? H * 0.745 : H * 0.795;
    const pxPerMeter = 28; // crisp sense of speed!

    // 2. Distant city silhouette haze behind Belém riverfront
    this.drawSkylineLayer(ctx, this.farBuildings, roadTopY - 22, this.scrollMeters * 1.4, 1800, 0.38);
    const haze = ctx.createLinearGradient(0, roadTopY - 125, 0, roadTopY + 10);
    haze.addColorStop(0, 'rgba(68, 44, 104, 0)');
    haze.addColorStop(1, 'rgba(116, 70, 120, 0.42)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, roadTopY - 125, W, 135);

    // 3. Iconic Belém do Pará Waterfront Panorama (Ver-o-Peso, Estação das Docas, Theatro da Paz, Basílica, Forte, Farol, Baía do Guajará!)
    drawBelemPanorama(ctx, W, roadTopY, this.scrollMeters * 7.5, this.totalTime, this.boats);

    // 4. Elevated Highway Asphalt Deck
    const roadGrad = ctx.createLinearGradient(0, roadTopY, 0, H);
    roadGrad.addColorStop(0.0, '#384061');
    roadGrad.addColorStop(0.5, '#465075');
    roadGrad.addColorStop(0.78, '#2d3552');
    roadGrad.addColorStop(1.0, '#1c2238');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadTopY, W, H - roadTopY + 20);

    // Background steel guardrail
    this.drawGuardrail(ctx, W, roadTopY + 4, this.scrollMeters * pxPerMeter, 0.72);

    // Overhead highway light poles sweeping past
    const poleSpan = 340;
    const poleOffset = (this.scrollMeters * pxPerMeter) % poleSpan;
    for (let px = -poleOffset + poleSpan; px < W + poleSpan; px += poleSpan) {
      ctx.fillStyle = '#1f2540';
      ctx.fillRect(px, roadTopY - 118, 6, 122);
      ctx.fillRect(px, roadTopY - 118, 30, 5);
      // Warm streetlamp glow cone
      const lg = ctx.createRadialGradient(px + 26, roadTopY - 110, 2, px + 26, roadTopY - 70, 95);
      lg.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(px + 26, roadTopY - 70, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dashed white highway center lane stripes
    const dashSpan = 120;
    const dashOff = (this.scrollMeters * pxPerMeter) % dashSpan;
    ctx.fillStyle = 'rgba(235, 242, 255, 0.8)';
    for (let dx = -dashOff; dx < W + dashSpan; dx += dashSpan) {
      ctx.fillRect(dx, (backLaneY + frontLaneY) * 0.5 - 2, 54, 4);
    }

    // Screen anchor for Player Car
    const zoomScale = this.cameraMode === 'hood' ? 1.18 : this.cameraMode === 'side' ? 0.94 : 1.05;
    const carScale = Math.min(1.52, Math.max(0.76, (H / 480) * zoomScale));
    const playerBaseX = isMenu ? W * 0.46 : W * 0.34;

    // 5. Start & Finish Checkered Lines + Pinheirinho Light Gantry on Track!
    if (isRacing) {
      const startX = playerBaseX - this.pPhys.dist * pxPerMeter + 125 * carScale;
      if (startX > -120 && startX < W + 160) {
        // Painted white start line across asphalt
        ctx.fillStyle = 'rgba(255,255,255,0.86)';
        ctx.fillRect(startX - 5, roadTopY + 12, 10, roadBottomY - roadTopY - 30);

        // Trackside Pinheirinho light pole
        ctx.fillStyle = '#111626';
        ctx.fillRect(startX + 44, roadTopY - 82, 16, 86);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.strokeRect(startX + 44, roadTopY - 82, 16, 86);
        const bulbs = [
          { y: -72, on: this.treeStep >= 1 && this.treeStep <= 3, c: '#fbbf24' },
          { y: -56, on: this.treeStep >= 2 && this.treeStep <= 3, c: '#fbbf24' },
          { y: -40, on: this.treeStep === 3, c: '#fbbf24' },
          { y: -24, on: this.treeStep === 4, c: '#34d399' },
          { y: -9, on: this.treeStep === -1, c: '#f87171' },
        ];
        bulbs.forEach((b) => {
          ctx.beginPath();
          ctx.arc(startX + 52, roadTopY + b.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = b.on ? b.c : '#1f2937';
          ctx.fill();
        });
      }

      const finishX = playerBaseX + (this.distance - this.pPhys.dist) * pxPerMeter + 120 * carScale;
      if (finishX > -140 && finishX < W + 220) {
        // Checkered finish strip
        const sq = 12;
        for (let fy = roadTopY + 10; fy < roadBottomY - 22; fy += sq) {
          for (let col = 0; col < 2; col++) {
            const even = (Math.floor((fy - roadTopY) / sq) + col) % 2 === 0;
            ctx.fillStyle = even ? '#f8fafc' : '#0f172a';
            ctx.fillRect(finishX + col * sq, fy, sq, sq);
          }
        }
        // Finish overhead truss banner
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(finishX - 4, roadTopY - 148, 8, 152);
        ctx.fillStyle = '#101628';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.fillRect(finishX - 62, roadTopY - 178, 124, 34);
        ctx.strokeRect(finishX - 62, roadTopY - 178, 124, 34);
        ctx.fillStyle = '#facc15';
        ctx.font = '700 18px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CHEGADA', finishX, roadTopY - 155);
      }
    }

    // 6. Draw Rival Car (background lane)
    if (this.rivalPreset && this.screenMode !== 'garage') {
      const rivalRelMeters = isRacing ? this.rPhys.dist - this.pPhys.dist : 2.1;
      const rivalX = playerBaseX + rivalRelMeters * pxPerMeter * 0.52;
      if (rivalX > -280 && rivalX < W + 280) {
        drawBrazilianCar2D(ctx, {
          carId: this.rivalPreset.carId,
          visual: this.rivalPreset.visual,
          upgrades: this.rivalPreset.upgrades,
          x: rivalX,
          groundY: backLaneY,
          scale: carScale * 0.86,
          wheelAngle: isRacing ? this.rPhys.wheelAngle : this.previewWheelAngle,
          pitchRad: isRacing ? this.rPhys.pitchAngle : 0,
          nitroActive: isRacing ? this.rPhys.nitroActive : false,
          backfire: isRacing ? this.rPhys.backfireTimer > 0 : false,
          time: this.totalTime,
          isRival: true,
          dimmed: true,
        });
      }
    }

    // 7. Tire smoke puffs behind player car
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const sm = this.smoke[i];
      sm.life += dt;
      if (sm.life >= sm.maxLife) {
        this.smoke.splice(i, 1);
        continue;
      }
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      const t = sm.life / sm.maxLife;
      ctx.fillStyle = `rgba(226, 232, 240, ${(1 - t) * 0.65})`;
      ctx.strokeStyle = `rgba(15, 23, 42, ${(1 - t) * 0.35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(playerBaseX + sm.x * carScale, frontLaneY + sm.y * carScale, (sm.r + t * 22) * carScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 8. Draw Player Car (foreground lane, bold hero!)
    if (!isRacing) {
      this.previewWheelAngle += dt * 11 * cruiseBoost;
    }
    const carBob = Math.sin(this.totalTime * (isRacing ? 26 : 12)) * (isRacing && this.pPhys.speed > 5 ? 1.5 : 0.7);
    if (this.playerVisual && this.playerUpgrades) {
      drawBrazilianCar2D(ctx, {
        carId: this.playerCarId,
        visual: this.playerVisual,
        upgrades: this.playerUpgrades,
        x: playerBaseX,
        groundY: frontLaneY + carBob,
        scale: carScale,
        wheelAngle: isRacing ? this.pPhys.wheelAngle : this.previewWheelAngle,
        pitchRad: isRacing ? this.pPhys.pitchAngle : 0,
        nitroActive: isRacing ? this.pPhys.nitroActive : false,
        backfire: isRacing ? this.pPhys.backfireTimer > 0 : false,
        time: this.totalTime,
      });
    }

    // 9. Signature Comic Shockwave Rings (dotted pixel ring right over turbo/hood like screenshot!)
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life += dt;
      if (rg.life < 0) continue;
      if (rg.life >= rg.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = rg.life / rg.maxLife;
      const curR = rg.r + (rg.maxR - rg.r) * t;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = Math.max(2, 6 * (1 - t));
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(playerBaseX + rg.x * carScale, frontLaneY + rg.y * carScale, curR * carScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 10. Signature Comic Onomatopoeia Popups ("TU TU!", "PERFEITA!", "LARGOU!", "NITRO!")
    for (let i = this.comicPops.length - 1; i >= 0; i--) {
      const cp = this.comicPops[i];
      cp.life += dt;
      if (cp.life < 0) continue;
      if (cp.life >= cp.maxLife) {
        this.comicPops.splice(i, 1);
        continue;
      }
      cp.y += cp.vy * dt;
      const t = cp.life / cp.maxLife;
      const popScale = t < 0.16 ? 0.65 + (t / 0.16) * 0.55 : 1.15 - (t - 0.16) * 0.15;
      ctx.save();
      ctx.translate(playerBaseX + cp.x * carScale, frontLaneY + cp.y * carScale);
      ctx.scale(popScale * cp.scale, popScale * cp.scale);
      ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
      ctx.font = '700 32px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#090b14';
      ctx.strokeText(cp.text, 0, 0);
      ctx.fillStyle = cp.color;
      ctx.fillText(cp.text, 0, 0);
      ctx.restore();
    }

    // 11. Foreground steel guardrail & posts (matching screenshot framing!)
    this.drawGuardrail(ctx, W, roadBottomY - 22, this.scrollMeters * pxPerMeter * 1.15, 1.0);

    // 12. Crisp horizontal white speed lines streaking across screen!
    const lineIntensity = isRacing ? Math.min(1, this.pPhys.speed / 45) : 0.35;
    if (lineIntensity > 0.08) {
      ctx.strokeStyle = '#ffffff';
      for (let i = 0; i < this.speedLines.length; i++) {
        const sl = this.speedLines[i];
        sl.x -= (480 + activeSpeedMs * 16) * sl.speedMult * dt;
        if (sl.x < -sl.len - 20) {
          sl.x = W + Math.random() * 140;
          sl.y = 0.12 + Math.random() * 0.75;
        }
        ctx.globalAlpha = sl.alpha * lineIntensity * 0.55;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sl.x, sl.y * H);
        ctx.lineTo(sl.x + sl.len * (0.6 + lineIntensity * 0.8), sl.y * H);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawSkylineLayer(
    ctx: CanvasRenderingContext2D,
    buildings: BuildingDef[],
    baseY: number,
    scrollPx: number,
    totalSpan: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    const offset = scrollPx % totalSpan;
    for (let copy = -1; copy <= 2; copy++) {
      const baseShift = copy * totalSpan - offset;
      if (baseShift > this.width + 60 || baseShift + totalSpan < -60) continue;
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const bx = baseShift + b.x;
        if (bx + b.w < -20 || bx > this.width + 20) continue;
        const by = baseY - b.h;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, by, b.w, b.h + 10);
        // Subtle 3D rooftop rim & side shadow edge
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(bx, by, b.w, 4);
        ctx.fillStyle = 'rgba(10,8,24,0.38)';
        ctx.fillRect(bx + b.w - 10, by, 10, b.h + 10);
        // Crisp glowing neon pixel windows!
        for (let wi = 0; wi < b.windows.length; wi++) {
          const w = b.windows[wi];
          const wx = bx + w.rx;
          const wy = by + w.ry;
          if (w.lit) {
            // Soft outer neon bloom box
            ctx.globalAlpha = alpha * 0.24;
            ctx.fillStyle = w.color;
            ctx.fillRect(wx - 4, wy - 4, 20, 22);
            // Crisp bright inner window square
            ctx.globalAlpha = alpha * 0.96;
            ctx.fillRect(wx, wy, 12, 14);
          } else {
            ctx.globalAlpha = alpha * 0.26;
            ctx.fillStyle = '#181433';
            ctx.fillRect(wx, wy, 12, 14);
          }
        }
        ctx.globalAlpha = alpha;
      }
    }
    ctx.restore();
  }

  private drawGuardrail(ctx: CanvasRenderingContext2D, W: number, y: number, scrollPx: number, scale: number): void {
    const railH = 14 * scale;
    const postSpacing = 128 * scale;
    const off = scrollPx % postSpacing;

    // Steel posts behind/under beam
    for (let px = -off; px < W + postSpacing; px += postSpacing) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(px, y + railH * 0.6, 10 * scale, 34 * scale);
      ctx.strokeStyle = '#090b14';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, y + railH * 0.6, 10 * scale, 34 * scale);
    }

    // Main horizontal metallic blue-grey W-beam rail
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, y, W, railH);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, y, W, 3.5 * scale);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y + railH - 4 * scale, W, 4 * scale);
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.moveTo(0, y + railH);
    ctx.lineTo(W, y + railH);
    ctx.stroke();
  }

  private emitHud(): void {
    const spec = CAR_SPECS[this.pPhys.carId];
    const gap = this.pPhys.dist - this.rPhys.dist;
    const position: 1 | 2 = gap >= -0.05 ? 1 : 2;
    this.onHud({
      phase: this.phase,
      distance: this.distance,
      treeStep: this.treeStep,
      raceTime: this.phase === 'countdown' ? 0 : Math.max(0, this.raceTimer - this.greenTimeAt + (this.falseStart ? 1.0 : 0)),
      reactionTime: this.reactionTime,
      playerDist: this.pPhys.dist,
      rivalDist: this.rPhys.dist,
      playerSpeedKmh: Math.round(this.pPhys.speed * 3.6),
      playerRpm: this.pPhys.rpm,
      playerRedline: spec.redlineRpm,
      playerMaxRpm: spec.maxRpm,
      playerGear: this.pPhys.gear,
      playerTotalGears: this.pPhys.stats.gearRatios.length,
      position,
      gapMeters: gap,
      nitroCharge: this.pPhys.nitroCharge,
      nitroActive: this.pPhys.nitroActive,
      shifting: this.pPhys.shiftTimer > 0,
      wheelspin: this.pPhys.wheelspin,
      optimalShiftMin: spec.optimalShiftMin,
      optimalShiftMax: spec.optimalShiftMax,
      feedback: this.lastFeedback,
      throttleEngaged: this.throttleHeld || this.throttleLatched,
      perfectShifts: this.perfettoShifts,
      totalShifts: this.totalShifts,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.totalTime += dt;

    if (this.screenMode === 'racing' && this.pPhys && this.rPhys) {
      this.updateRace(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.04) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    this.renderScene(dt);
    this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.sound.dispose();
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
