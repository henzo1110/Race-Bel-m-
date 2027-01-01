import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { CAR_DIMS, Car3DHandle, buildBrazilianCar3D } from './cars3d';
import { CAR_SPECS, RIVALS, computeCarStats, createDefaultUpgrades, createDefaultVisual } from './catalog';
import {
  CameraMode,
  CarId,
  ComputedCarStats,
  GarageCategory,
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
import { GarageWorldHandle, HighwayWorldHandle, buildGarageShowroom, buildHighwayWorld } from './world3d';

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

interface ComicPop {
  text: string;
  rx: number; // normalized 0..1
  ry: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _carForward = new THREE.Vector3();
const _toCamera = new THREE.Vector3();
const _carWorldPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class DragGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fxCanvas: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private isSoftwareGl: boolean;
  public sound: SoundEngine;

  // Lighting
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private garageKey: THREE.DirectionalLight;

  // 3D Worlds & Car Handles
  private highwayWorld: HighwayWorldHandle;
  private garageWorld: GarageWorldHandle;
  private playerHighwayCar: Car3DHandle | null = null;
  private rivalHighwayCar: Car3DHandle | null = null;
  private garageCar: Car3DHandle | null = null;
  private highwayCarDirty = false;
  private highwayCarSig = '';
  private garageCarSig = '';
  private smokeParticles: SmokeParticle[] = [];
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private smokeAccum = 0;

  // Loop & Sizing
  private frameId = 0;
  private lastTime = 0;
  private totalTime = 0;
  private disposed = false;
  private width = 1280;
  private height = 720;

  // Config & State
  private playerCarId: CarId = 'fusca';
  private playerVisual: VisualCustomization = createDefaultVisual('fusca');
  private playerUpgrades: MechanicalUpgrades = createDefaultUpgrades();
  private rivalPreset: RivalPreset = RIVALS[0];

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
  private perfectShifts = 0;
  private totalShifts = 0;
  private lastFeedback: ShiftFeedback = { kind: 'none', label: '', seq: 0 };
  private feedbackSeq = 0;
  private hudEmitAccum = 0;
  private resultDispatched = false;
  private scrollMeters = 0;
  private previewWheelAngle = 0;
  private shake = 0;

  // Garage drag-to-orbit & part focus zoom state
  private garageFocus: GarageCategory = 'cars';
  private garageDragActive = false;
  private garageLastPointerX = 0;
  private garageOrbitOffset = 0;
  private garageOrbitVel = 0;
  private garageFocusSpin = 0;

  // Anime comic callout pops
  private comicPops: ComicPop[] = [];

  private onHud: (snap: RaceHudSnapshot) => void;
  private onFinish: (res: RaceResult) => void;
  private onContextIssue: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    onHud: (snap: RaceHudSnapshot) => void,
    onFinish: (res: RaceResult) => void,
    onContextIssue: (lost: boolean) => void,
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onFinish = onFinish;
    this.onContextIssue = onContextIssue;
    this.sound = new SoundEngine();

    this.isSoftwareGl = detectSoftwareGl();

    // 1. Modern WebGLRenderer (anime color crispness!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Lightweight 2D overlay canvas for crisp anime onomatopoeia ("TU TU!", "PERFEITA!")
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.style.position = 'absolute';
    this.fxCanvas.style.inset = '0';
    this.fxCanvas.style.width = '100%';
    this.fxCanvas.style.height = '100%';
    this.fxCanvas.style.pointerEvents = 'none';
    const fxCtx = this.fxCanvas.getContext('2d')!;
    this.fxCtx = fxCtx;
    container.appendChild(this.fxCanvas);

    // Context lost/restored safety handlers
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Pointer drag handlers for rotating the car on the garage turntable
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);

    // 2. Scene, Sky & Atmospheric Fog (warm twilight dusk horizon haze!)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2b2540');
    this.scene.fog = new THREE.FogExp2('#352842', 0.0046);

    this.camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.25, 420);

    // Procedural RoomEnvironment studio reflections (mandatory for crisp chrome & wet road!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Balanced Warm Dusk / Cool Twilight Street-Racer 3-Point Lighting Rig
    this.renderer.toneMappingExposure = 1.3;

    this.hemiLight = new THREE.HemisphereLight(0x9cb4ff, 0x3a2d44, 1.32);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd096, 2.35);
    this.keyLight.position.set(14, 10.5, -6);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.camera.left = -14;
    this.keyLight.shadow.camera.right = 14;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -12;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9bd6ff, 1.55);
    this.rimLight.position.set(-16, 8, 18);
    this.scene.add(this.rimLight);

    // Garage side-3/4 warm studio key light to sculpt curved flanks & chrome trim
    this.garageKey = new THREE.DirectionalLight(0xfff1d6, 2.15);
    this.garageKey.position.set(11, 5.8, 6.5);
    this.garageKey.visible = false;
    this.scene.add(this.garageKey);

    // 4. Shared smoke particle assets
    this.smokeGeo = new THREE.SphereGeometry(0.32, 8, 8);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // 5. Build Worlds
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.highwayWorld = buildHighwayWorld(maxAniso);
    this.scene.add(this.highwayWorld.group);

    this.garageWorld = buildGarageShowroom();
    this.garageWorld.group.visible = false;
    this.scene.add(this.garageWorld.group);

    // Initial player & rival cars
    this.rebuildPlayerCars();
    this.rebuildRivalCar();

    this.handleResize();
    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextIssue(true);
  };

  private handleContextRestored = () => {
    this.onContextIssue(false);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.screenMode !== 'garage') return;
    this.garageDragActive = true;
    this.garageLastPointerX = e.clientX;
    this.garageOrbitVel = 0;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.garageDragActive || this.screenMode !== 'garage') return;
    const dx = e.clientX - this.garageLastPointerX;
    this.garageLastPointerX = e.clientX;
    this.garageOrbitOffset -= dx * 0.0085;
    this.garageOrbitVel = -dx * 0.0085;
  };

  private onPointerUp = () => {
    this.garageDragActive = false;
  };

  private handleResize = () => {
    if (this.disposed) return;
    this.width = Math.max(this.container.clientWidth, 1);
    this.height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);

    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.fxCanvas.width = Math.round(this.width * dpr);
    this.fxCanvas.height = Math.round(this.height * dpr);
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private getCarBuildSignature(
    carId: CarId,
    visual: VisualCustomization,
    upgrades: MechanicalUpgrades,
  ): string {
    return [
      carId,
      visual.finish,
      visual.wheel,
      visual.wheelColor,
      visual.livery,
      visual.livery === 'side' ? visual.stripeColor || '' : '',
      visual.spoiler,
      visual.exhaust,
      visual.hoodStyle ?? 'stock',
      visual.frontBumper ?? 'stock',
      visual.rearBumper ?? 'stock',
      visual.sideSkirt ?? 'none',
      upgrades.turbo >= 3 ? 'blower' : 'noblower',
    ].join('|');
  }

  private applyFastVisualPatch(car: Car3DHandle, carId: CarId, visual: VisualCustomization): void {
    const spec = CAR_SPECS[carId];
    car.setPaintColor(visual.color || spec.defaultColor);
    car.setStripeColor(visual.stripeColor || spec.defaultStripeColor);
    car.setWindowTint(visual.tint);
    car.setPlate(visual.plate || spec.plate);
    car.setNeonColor(visual.neonColor ?? '');
  }

  private rebuildHighwayPlayerCar(): void {
    if (this.playerHighwayCar) {
      this.highwayWorld.group.remove(this.playerHighwayCar.group);
      this.playerHighwayCar.dispose();
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.playerHighwayCar = buildBrazilianCar3D(
      this.playerCarId,
      this.playerVisual,
      this.playerUpgrades,
      !this.isSoftwareGl,
      maxAniso,
    );
    this.playerHighwayCar.group.position.set(2.05, 0, 0);
    this.highwayWorld.group.add(this.playerHighwayCar.group);
    this.highwayCarSig = this.getCarBuildSignature(this.playerCarId, this.playerVisual, this.playerUpgrades);
    this.highwayCarDirty = false;
  }

  private rebuildGarageCar(): void {
    if (this.garageCar) {
      this.garageWorld.carMount.remove(this.garageCar.group);
      this.garageCar.dispose();
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.garageCar = buildBrazilianCar3D(
      this.playerCarId,
      this.playerVisual,
      this.playerUpgrades,
      !this.isSoftwareGl,
      maxAniso,
    );
    this.garageWorld.carMount.add(this.garageCar.group);
    this.garageWorld.setNeonColor(this.playerVisual.neonColor ?? '');
    this.garageCarSig = this.getCarBuildSignature(this.playerCarId, this.playerVisual, this.playerUpgrades);
  }

  private rebuildPlayerCars(): void {
    this.rebuildHighwayPlayerCar();
    this.rebuildGarageCar();
  }

  private rebuildRivalCar(): void {
    if (this.rivalHighwayCar) {
      this.highwayWorld.group.remove(this.rivalHighwayCar.group);
      this.rivalHighwayCar.dispose();
    }
    if (!this.rivalPreset) return;
    // Give rival a subtle vivid neon accent if none so menu/race looks straight out of the anime screenshot!
    const rivalVis = { ...this.rivalPreset.visual };
    if (!rivalVis.neonColor && this.rivalPreset.tier >= 1) {
      rivalVis.neonColor = ['#38bdf8', '#a855f7', '#22d3ee', '#f59e0b', '#ec4899'][this.rivalPreset.tier % 5];
    }
    this.rivalHighwayCar = buildBrazilianCar3D(
      this.rivalPreset.carId,
      rivalVis,
      this.rivalPreset.upgrades,
      false,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.rivalHighwayCar.group.position.set(-2.1, 0, 2.2);
    this.highwayWorld.group.add(this.rivalHighwayCar.group);
  }

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    const isGarage = mode === 'garage';

    this.highwayWorld.group.visible = !isGarage;
    this.garageWorld.group.visible = isGarage;
    this.garageKey.visible = isGarage;

    if (isGarage) {
      this.scene.background = new THREE.Color('#090c17');
      this.scene.fog = new THREE.FogExp2('#090c17', 0.032);
      this.renderer.toneMappingExposure = 1.24;
      this.hemiLight.color.setHex(0xa8c7ff);
      this.hemiLight.groundColor.setHex(0x26293a);
      this.hemiLight.intensity = 1.12;
      this.keyLight.color.setHex(0xffe6b8);
      this.keyLight.intensity = 2.25;
      this.rimLight.intensity = 1.65;
      this.garageOrbitOffset = 0;
      this.garageOrbitVel = 0;
      this.garageFocusSpin = 0;
      this.camera.userData.lookAtCurr = undefined;
      this.garageWorld.turntable.rotation.y = 0.68; // hero 3/4 view!
      this.phase = 'idle';
      this.throttleHeld = false;
      this.throttleLatched = false;
      this.brakeHeld = false;
      this.sound.updateEngine(false, 900, 6000, 0, 0, false);
      this.spawnTurboBurst();
    } else {
      if (this.highwayCarDirty) {
        this.rebuildHighwayPlayerCar();
      }
      this.scene.background = new THREE.Color('#2b2540');
      this.scene.fog = new THREE.FogExp2('#352842', 0.0046);
      this.renderer.toneMappingExposure = 1.3;
      this.hemiLight.color.setHex(0x9cb4ff);
      this.hemiLight.groundColor.setHex(0x3a2d44);
      this.hemiLight.intensity = 1.32;
      this.keyLight.color.setHex(0xffd096);
      this.keyLight.intensity = 2.35;
      this.rimLight.intensity = 1.55;
      if (mode === 'menu') {
        this.phase = 'idle';
        this.throttleHeld = false;
        this.throttleLatched = false;
        this.brakeHeld = false;
        this.sound.updateEngine(false, 900, 6000, 0, 0, false);
      }
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setGarageFocus(tab: GarageCategory): void {
    this.garageFocus = tab;
    this.garageOrbitVel = 0;
    this.garageOrbitOffset = 0;
    this.garageFocusSpin = 0;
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

    const nextSig = this.getCarBuildSignature(carId, this.playerVisual, this.playerUpgrades);

    if (this.screenMode === 'garage') {
      if (this.garageCar && nextSig === this.garageCarSig) {
        this.applyFastVisualPatch(this.garageCar, carId, this.playerVisual);
      } else {
        this.rebuildGarageCar();
      }
      this.garageWorld.setNeonColor(this.playerVisual.neonColor ?? '');

      if (this.playerHighwayCar && nextSig === this.highwayCarSig) {
        this.applyFastVisualPatch(this.playerHighwayCar, carId, this.playerVisual);
        this.highwayCarDirty = false;
      } else {
        this.highwayCarDirty = true;
      }

      this.garageWorld.triggerFlash();
      if (upgrades.turbo > prevTurbo) {
        this.spawnTurboBurst();
      }
    } else {
      if (this.playerHighwayCar && nextSig === this.highwayCarSig) {
        this.applyFastVisualPatch(this.playerHighwayCar, carId, this.playerVisual);
        this.highwayCarDirty = false;
      } else {
        this.rebuildHighwayPlayerCar();
      }
      if (this.garageCar && nextSig === this.garageCarSig) {
        this.applyFastVisualPatch(this.garageCar, carId, this.playerVisual);
      } else {
        this.garageCarSig = '';
      }
    }
  }

  public setRival(rival: RivalPreset): void {
    this.rivalPreset = rival;
    this.rebuildRivalCar();
  }

  private spawnTurboBurst(customText?: string): void {
    const txt = customText ?? (this.playerUpgrades?.turbo > 0 ? 'TU TU!' : 'VRUUM!');
    this.comicPops.push({
      text: txt,
      rx: 0.56 + (Math.random() - 0.5) * 0.06,
      ry: 0.34,
      vy: -0.09,
      color: '#fde047',
      life: 0,
      maxLife: 0.78,
      scale: 1.0,
    });
    if (this.playerUpgrades?.turbo > 0 || customText === 'TU TU!') {
      this.comicPops.push({
        text: 'TU!',
        rx: 0.65,
        ry: 0.27,
        vy: -0.11,
        color: '#ffffff',
        life: -0.08,
        maxLife: 0.62,
        scale: 0.8,
      });
    }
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
    this.rebuildRivalCar();
    if (this.highwayCarDirty) {
      this.rebuildHighwayPlayerCar();
    }
    this.setScreenMode('racing');

    this.pPhys = this.initCarPhysics(this.playerCarId, this.playerUpgrades);
    this.rPhys = this.initCarPhysics(rival.carId, rival.upgrades);
    this.comicPops = [];
    this.clearSmoke();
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
    this.perfectShifts = 0;
    this.totalShifts = 0;
    this.resultDispatched = false;
    this.lastFeedback = { kind: 'none', label: '', seq: ++this.feedbackSeq };
    this.emitHud();
  }

  private clearSmoke(): void {
    for (const s of this.smokeParticles) {
      this.highwayWorld.group.remove(s.mesh);
    }
    this.smokeParticles = [];
  }

  private spawnSmokePuff(x: number, z: number): void {
    if (this.smokeParticles.length > 26) return;
    const mesh = new THREE.Mesh(this.smokeGeo, this.smokeMat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.4, 0.25, z);
    this.highwayWorld.group.add(mesh);
    this.smokeParticles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0.9 + Math.random() * 1.2,
      vz: -5.5 - Math.random() * 4.5,
      life: 0,
      maxLife: 0.52 + Math.random() * 0.25,
    });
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
    this.pPhys.pitchVel = -2.2;
    this.shake = 0.22;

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

    for (let i = 0; i < 6; i++) {
      this.spawnSmokePuff(2.05 + (i % 2 === 0 ? -0.68 : 0.68), -1.6);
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
      this.perfectShifts += 1;
      this.pPhys.speed += 1.75;
      this.pPhys.backfireTimer = 0.26;
      this.pPhys.shiftTimer = this.pPhys.stats.shiftTime * 0.72;
      this.shake = 0.18;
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
    this.pPhys.pitchVel = -1.6;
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
    this.pPhys.pitchVel = -2.4;
    this.shake = 0.25;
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
      p.rpm += (spec.idleRpm + 2600 - p.rpm) * Math.min(1, dt * 4);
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

    // Spring-damper chassis squat
    const k = 38;
    const damp = 8.0;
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

    const targetPitch = -Math.max(-0.015, Math.min(0.048, accel * 0.005));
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
      r.pitchVel = -1.2;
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
          perfectShifts: this.perfectShifts,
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

    // Tire smoke particles on wheelspin
    this.smokeAccum += dt;
    if (this.smokeAccum >= 0.055 && this.pPhys.wheelspin > 0.25) {
      this.smokeAccum = 0;
      this.spawnSmokePuff(2.05 - 0.68, -1.6);
      this.spawnSmokePuff(2.05 + 0.68, -1.6);
    }

    const spec = CAR_SPECS[this.pPhys.carId];
    const engineLoad = this.phase === 'finished' ? 0 : (this.throttleHeld || this.throttleLatched ? 1 : 0);
    this.sound.updateEngine(true, this.pPhys.rpm, spec.redlineRpm, engineLoad, this.pPhys.wheelspin, this.pPhys.nitroActive);
  }

  private renderScene(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 1.4);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake * 0.6;

    if (this.screenMode === 'garage') {
      const shouldSpin =
        this.garageFocus === 'cars' ||
        this.garageFocus === 'paint' ||
        this.garageFocus === 'tuning';

      // Smooth inertia for user drag-orbit
      if (!this.garageDragActive) {
        this.garageOrbitOffset += this.garageOrbitVel;
        this.garageOrbitVel *= Math.exp(-dt * 6);
      }
      if (shouldSpin) {
        this.garageWorld.turntable.rotation.y += this.garageOrbitOffset * 0.14;
      } else {
        // Keep the car rock-solid stopped while user orbits cleanly around the focused part!
        this.garageFocusSpin = THREE.MathUtils.clamp(
          this.garageFocusSpin - this.garageOrbitOffset * 0.14,
          -1.15,
          1.15,
        );
      }
      this.garageOrbitOffset *= Math.exp(-dt * 8);

      // Only spin the turntable automatically on Cars, Paint & Tuning!
      this.garageWorld.update(dt, this.totalTime, shouldSpin && !this.garageDragActive);

      const d = CAR_DIMS[this.playerCarId];
      const dropY = this.playerVisual.stance === 2 ? -0.115 : this.playerVisual.stance === 1 ? -0.06 : 0;
      const midZ = (d.frontWheelZ + d.rearWheelZ) * 0.5;
      const hoodCenterZ = (d.hoodZStart + d.noseZ - 0.22) * 0.5;
      const wheelX = d.width * 0.455 + d.wheelWidth * 0.36;

      let targetFov = 38;
      if (shouldSpin) {
        // World-space hero 3/4 view keeping full spinning car above bottom dock!
        _camTargetPos.set(5.85, 2.05, 5.25);
        _camLookAt.set(0, 0.35, 0);
        targetFov = 38;
      } else {
        // Local-space close-up framing transformed by turntable.rotation.y so camera stays locked on the exact part!
        switch (this.garageFocus) {
          case 'wheels':
            _camLookAt.set(wheelX, d.wheelRadius - 0.06, d.frontWheelZ);
            _camTargetPos.set(wheelX + 1.38, d.wheelRadius + 0.16, d.frontWheelZ + 0.56);
            targetFov = 33;
            break;
          case 'hood':
            _camLookAt.set(0, d.hoodY + dropY - 0.04, hoodCenterZ);
            _camTargetPos.set(1.55, d.hoodY + dropY + 1.22, d.noseZ + 1.48);
            targetFov = 35;
            break;
          case 'frontBumper':
            _camLookAt.set(0, d.bumperY + dropY + 0.08, d.noseZ - 0.04);
            _camTargetPos.set(1.78, d.bumperY + dropY + 0.46, d.noseZ + 2.05);
            targetFov = 35;
            break;
          case 'rearBumper':
            _camLookAt.set(0, d.bumperY + dropY + 0.08, d.tailZ + 0.06);
            _camTargetPos.set(1.88, d.bumperY + dropY + 0.58, d.tailZ - 2.25);
            targetFov = 35;
            break;
          case 'spoiler':
            _camLookAt.set(0, d.trunkY + dropY + 0.18, d.tailZ + 0.12);
            _camTargetPos.set(2.05, d.roofY + dropY + 0.55, d.tailZ - 2.15);
            targetFov = 35;
            break;
          case 'exhaust':
            _camLookAt.set(d.width * 0.28, 0.2 + dropY, d.tailZ - 0.18);
            _camTargetPos.set(d.width * 0.28 + 1.05, 0.52 + dropY, d.tailZ - 1.75);
            targetFov = 33;
            break;
          case 'skirts':
            _camLookAt.set(d.width * 0.44, d.sillY + dropY + 0.08, midZ);
            _camTargetPos.set(d.width * 0.5 + 3.25, d.sillY + dropY + 0.52, midZ + 0.42);
            targetFov = 35;
            break;
          case 'livery':
            _camLookAt.set(0.15, d.beltY * 0.6 + dropY, midZ + 0.18);
            _camTargetPos.set(3.95, 1.38, 2.05);
            targetFov = 37;
            break;
          case 'neon':
            _camLookAt.set(0, 0.1, 0);
            _camTargetPos.set(4.35, 0.68, 2.85);
            targetFov = 40;
            break;
          case 'details':
          default:
            _camLookAt.set(0, 0.62, -0.3);
            _camTargetPos.set(4.15, 1.28, -2.45);
            targetFov = 37;
            break;
        }
        // Apply user drag orbit cleanly around the focused part itself, then transform into world space
        if (Math.abs(this.garageFocusSpin) > 0.0001) {
          _camTargetPos.sub(_camLookAt).applyAxisAngle(_upAxis, this.garageFocusSpin).add(_camLookAt);
        }
        const turnY = this.garageWorld.turntable.rotation.y;
        _camTargetPos.applyAxisAngle(_upAxis, turnY);
        _camLookAt.applyAxisAngle(_upAxis, turnY);
      }

      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }

      const camSmooth = 1 - Math.exp(-dt * 6.5);
      this.camera.position.lerp(_camTargetPos, camSmooth);
      if (!this.camera.userData.lookAtCurr) {
        this.camera.userData.lookAtCurr = _camLookAt.clone();
      }
      (this.camera.userData.lookAtCurr as THREE.Vector3).lerp(_camLookAt, camSmooth);
      this.camera.lookAt(this.camera.userData.lookAtCurr as THREE.Vector3);

      if (this.garageCar) {
        this.garageCar.bodyGroup.position.y =
          dropY + Math.sin(this.totalTime * 11) * 0.008;
        const focusBoost =
          this.garageFocus === 'frontBumper'
            ? 1.18
            : this.garageFocus === 'hood'
            ? 1.06
            : 1.0;
        this.updateStarburstFlares(this.garageCar, focusBoost, 1.0);
      }
    } else {
      const isRacing = this.screenMode === 'racing' && Boolean(this.pPhys);
      const speedMs = isRacing ? this.pPhys.speed : 26;
      if (!isRacing) {
        this.scrollMeters += dt * speedMs * 0.85;
        this.previewWheelAngle += dt * 14;
      }

      // Update wet highway, city blur, streetlamps, Belém landmarks & live Pinheirinho
      this.highwayWorld.update(dt, this.scrollMeters, speedMs, this.treeStep, this.distance, isRacing);

      // Update Player car transforms & effects
      if (this.playerHighwayCar) {
        const dropY = this.playerVisual.stance === 2 ? -0.14 : this.playerVisual.stance === 1 ? -0.075 : 0;
        const revVib = Math.sin(this.totalTime * (isRacing ? 28 : 14)) * (isRacing ? 0.012 : 0.006);
        this.playerHighwayCar.bodyGroup.position.y = dropY + revVib;
        this.playerHighwayCar.bodyGroup.rotation.x = isRacing ? this.pPhys.pitchAngle : 0;

        const wAngle = isRacing ? this.pPhys.wheelAngle : this.previewWheelAngle;
        for (const w of this.playerHighwayCar.wheels) {
          w.rotation.x = wAngle;
        }
        const showFlame = isRacing && (this.pPhys.nitroActive || this.pPhys.backfireTimer > 0);
        for (const fl of this.playerHighwayCar.flames) {
          fl.visible = showFlame;
          if (showFlame) {
            const flick = 0.75 + Math.random() * 0.75;
            fl.scale.set(1, flick * (this.pPhys.nitroActive ? 1.4 : 0.9), 1);
            (fl.material as THREE.MeshBasicMaterial).color.setHex(
              this.pPhys.nitroActive ? 0x38bdf8 : 0xfb923c,
            );
          }
        }
        const playerBoost = isRacing
          ? this.pPhys.nitroActive
            ? 1.42
            : this.phase === 'green' || this.pPhys.backfireTimer > 0
            ? 1.24
            : 1.08
          : 1.08;
        this.updateStarburstFlares(this.playerHighwayCar, playerBoost, this.cameraMode === 'hood' ? 0.0 : 1.0);
      }

      // Update Rival car position relative to player
      if (this.rivalHighwayCar) {
        const rivalRelZ = isRacing ? this.rPhys.dist - this.pPhys.dist : 2.9 + Math.sin(this.totalTime * 0.9) * 0.65;
        this.rivalHighwayCar.group.position.z = rivalRelZ;
        this.rivalHighwayCar.bodyGroup.rotation.x = isRacing ? this.rPhys.pitchAngle : 0;
        const rwAngle = isRacing ? this.rPhys.wheelAngle : this.previewWheelAngle;
        for (const w of this.rivalHighwayCar.wheels) {
          w.rotation.x = rwAngle;
        }
        const rFlame = isRacing && this.rPhys.nitroActive;
        for (const fl of this.rivalHighwayCar.flames) {
          fl.visible = rFlame;
        }
        const rivalBoost = isRacing && this.rPhys.nitroActive ? 1.38 : 1.08;
        this.updateStarburstFlares(this.rivalHighwayCar, rivalBoost, 1.0);
      }

      // Update 3D smoke puffs
      for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
        const sp = this.smokeParticles[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          this.highwayWorld.group.remove(sp.mesh);
          this.smokeParticles.splice(i, 1);
          continue;
        }
        const t = sp.life / sp.maxLife;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        const sc = 0.8 + t * 2.2;
        sp.mesh.scale.setScalar(sc);
      }

      // Camera choreography for Menu & all 3 racing views ('chase', 'side', 'hood')
      const isMenu = this.screenMode === 'menu';
      const isSideView = !isMenu && this.cameraMode === 'side';
      const isHoodView = !isMenu && this.cameraMode === 'hood';
      this.highwayWorld.setSideViewMask(isSideView);

      const speedRatio = Math.min(1, speedMs / 68);
      const targetFov = isMenu
        ? 50
        : isSideView
        ? 46 + speedRatio * 6
        : isHoodView
        ? 60 + speedRatio * 12 + (isRacing && this.pPhys.nitroActive ? 4 : 0)
        : 52 + speedRatio * 14 + (isRacing && this.pPhys.nitroActive ? 4 : 0);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }

      if (isMenu) {
        // Sweeping rolling shot matching the user's anime street race photo!
        const sway = Math.sin(this.totalTime * 0.45) * 0.45;
        _camTargetPos.set(5.1 + sway, 1.55, -5.6);
        _camLookAt.set(-0.3, 0.9, 5.2);
      } else if (isSideView) {
        // Unobstructed crisp side-profile drag view showing both cars door-to-door against Belém!
        _camTargetPos.set(10.8 + sx * 0.6, 1.58 + sy * 0.4, 0.35);
        _camLookAt.set(-0.1, 0.85, 0.65);
      } else if (isHoodView) {
        // Thrilling hood perspective looking forward past hood/scoop/blower down the wet highway
        const dropY = this.playerVisual.stance === 2 ? -0.11 : this.playerVisual.stance === 1 ? -0.055 : 0;
        _camTargetPos.set(2.05 + sx * 0.35, 1.24 + dropY + sy * 0.3, 0.52);
        _camLookAt.set(1.2, 1.0, 26);
      } else {
        // Low aggressive rear-3/4 highway chase cam showing player & rival clearly
        const lagZ = -6.6 - speedRatio * 1.1;
        _camTargetPos.set(3.55 + sx, 1.85 + sy, lagZ);
        _camLookAt.set(0.1, 0.95, 7.5);
      }
      const lerpAlpha = isHoodView ? 1 - Math.exp(-dt * 18) : 1 - Math.exp(-dt * 8);
      this.camera.position.lerp(_camTargetPos, lerpAlpha);
      this.camera.lookAt(_camLookAt);
    }

    this.renderer.render(this.scene, this.camera);
    this.renderComicOverlay(dt);
  }

  /**
   * Animates intense multi-ray anime starburst headlight flares with subtle breathing,
   * front-facing camera angle falloff (so flares never bleed through rear trunk),
   * and dramatic surge on launch / nitro.
   */
  private updateStarburstFlares(car: Car3DHandle, boost: number, visMult: number): void {
    if (!car.headlightFlares || car.headlightFlares.length === 0) return;

    car.group.getWorldPosition(_carWorldPos);
    _carForward.set(0, 0, 1).transformDirection(car.group.matrixWorld).normalize();
    _toCamera.subVectors(this.camera.position, _carWorldPos).normalize();

    const frontDot = _carForward.dot(_toCamera);
    // Bright full starburst in front/3-4 angles, gracefully tucked away when viewed strictly from behind
    const angleFactor = THREE.MathUtils.clamp((frontDot + 0.25) / 0.85, 0, 1);
    const angleGain = angleFactor * angleFactor * (3 - 2 * angleFactor);

    for (const f of car.headlightFlares) {
      const pulse = 0.94 + Math.sin(this.totalTime * 6.5 + f.phaseOffset) * 0.06;
      const scaleMul = pulse * (0.65 + 0.35 * angleGain) * (0.85 + 0.22 * boost);
      const opMul = angleGain * visMult * Math.min(1.05, pulse * boost);

      const visible = opMul > 0.02;
      f.main.visible = visible;
      f.glint.visible = visible;
      if (!visible) continue;

      f.main.scale.set(
        f.baseMainScale * scaleMul,
        f.baseMainScale * 0.72 * scaleMul,
        1,
      );
      f.main.material.opacity = Math.min(1.0, f.baseMainOpacity * opMul);

      const glintScale = f.baseGlintScale * scaleMul * (1 + Math.sin(this.totalTime * 9.0 + f.phaseOffset) * 0.08);
      f.glint.scale.set(glintScale, glintScale, 1);
      f.glint.material.opacity = Math.min(0.95, f.baseGlintOpacity * opMul);
    }
  }

  private renderComicOverlay(dt: number): void {
    const ctx = this.fxCtx;
    const W = this.width;
    const H = this.height;
    ctx.clearRect(0, 0, W, H);

    for (let i = this.comicPops.length - 1; i >= 0; i--) {
      const cp = this.comicPops[i];
      cp.life += dt;
      if (cp.life < 0) continue;
      if (cp.life >= cp.maxLife) {
        this.comicPops.splice(i, 1);
        continue;
      }
      cp.ry += cp.vy * dt;
      const t = cp.life / cp.maxLife;
      const popScale = t < 0.16 ? 0.65 + (t / 0.16) * 0.52 : 1.12 - (t - 0.16) * 0.14;
      ctx.save();
      ctx.translate(cp.rx * W, cp.ry * H);
      ctx.scale(popScale * cp.scale, popScale * cp.scale);
      ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
      ctx.font = '700 32px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#070912';
      ctx.strokeText(cp.text, 0, 0);
      ctx.fillStyle = cp.color;
      ctx.fillText(cp.text, 0, 0);
      ctx.restore();
    }
  }

  private emitHud(): void {
    const spec = CAR_SPECS[this.pPhys.carId];
    const gap = this.pPhys.dist - this.rPhys.dist;
    const position: 1 | 2 = gap >= -0.05 ? 1 : 2;
    this.onHud({
      phase: this.phase,
      distance: this.distance,
      treeStep: this.treeStep,
      raceTime:
        this.phase === 'countdown'
          ? 0
          : Math.max(0, this.raceTimer - this.greenTimeAt + (this.falseStart ? 1.0 : 0)),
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
      perfectShifts: this.perfectShifts,
      totalShifts: this.totalShifts,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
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

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);

    this.playerHighwayCar?.dispose();
    this.rivalHighwayCar?.dispose();
    this.garageCar?.dispose();
    this.highwayWorld.dispose();
    this.garageWorld.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.sound.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (this.fxCanvas.parentNode === this.container) {
      this.container.removeChild(this.fxCanvas);
    }
  }
}
