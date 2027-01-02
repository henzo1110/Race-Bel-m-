import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { CAR_DIMS, Car3DHandle, buildBrazilianCar3D } from './cars3d';
import { CAR_SPECS, RIVALS, computeCarStats, createDefaultUpgrades, createDefaultVisual } from './catalog';
import { DriftTrackData, DriftWorldHandle, buildDriftCircuitWorld } from './driftTrack';
import { RemoteCarMotion, RemotePlayerSnapshot } from './multiplayerTypes';
import { OpenWorldHandle, buildOpenWorldCity } from './openWorld';
import {
  CameraMode,
  CarId,
  ComputedCarStats,
  DriftFeedback,
  DriftFeedbackKind,
  DriftHudSnapshot,
  DriftLaps,
  DriftResult,
  GarageCategory,
  MechanicalUpgrades,
  MinimapDot,
  NearbyChallengeTarget,
  RacePhase,
  RivalPreset,
  ScreenMode,
  VisualCustomization,
} from './types';
import { GarageWorldHandle, buildGarageShowroom } from './world3d';

interface RemoteCarEntry {
  id: string;
  nickname: string;
  carId: CarId;
  profileSig: string;
  handle: Car3DHandle;
  nameplate: THREE.Sprite;
  nameplateTex: THREE.CanvasTexture;
  nameplateMat: THREE.SpriteMaterial;
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  slipAngle: number;
  steerAngle: number;
  rpm: number;
  wheelAngle: number;
  rollAngle: number;
  pitchAngle: number;
  nitroActive: boolean;
  handbrake: boolean;
  isDrifting: boolean;
  score: number;
  pendingPoints: number;
  comboMult: number;
  lap: number;
  targetX: number;
  targetZ: number;
  targetHeading: number;
  targetVx: number;
  targetVz: number;
  targetSlipAngle: number;
  targetSteerAngle: number;
  hasPrevSkid: boolean;
  lastRearLeftX: number;
  lastRearLeftZ: number;
  lastRearRightX: number;
  lastRearRightZ: number;
}

export interface OnlineBattleFinishPayload {
  score: number;
  maxCombo: number;
  maxAngleDeg: number;
  tandemSeconds: number;
  clippingHits: number;
  elapsedTime: number;
}

export interface DriftInputState {
  steer: number; // -1 (right) .. +1 (left)
  throttle: boolean;
  brake: boolean;
  handbrake: boolean;
  nitro: boolean;
}

interface DriftCarState {
  carId: CarId;
  stats: ComputedCarStats;
  x: number;
  z: number;
  heading: number; // rad, 0 => +Z
  vx: number;
  vz: number;
  yawRate: number;
  slipAngle: number; // rad
  steerAngle: number; // visual front wheel angle
  rpm: number;
  gear: number;
  wheelAngle: number;
  rollAngle: number;
  pitchAngle: number;
  nitroCharge: number; // 0..1
  nitroActive: boolean;
  backfireTimer: number;
  trackIndex: number;
  trackS: number;
  lap: number; // 1..laps
  prevProgress: number; // 0..1 wrapped
  score: number;
  pendingPoints: number;
  comboMult: number;
  comboTimer: number; // seconds left to keep combo alive
  driftStreakSec: number;
  maxCombo: number;
  maxAngleDeg: number;
  tandemSeconds: number;
  clippingHits: number;
  lastClipIdHit: number;
  lastClipLap: number;
  lastRearLeftX: number;
  lastRearLeftZ: number;
  lastRearRightX: number;
  lastRearRightZ: number;
  hasPrevSkid: boolean;
  targetLatOffset: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
}

interface SparkPuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const MAX_SKID_MARKS = 420;
const COMBO_DECAY_SEC = 2.6;
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _dummyMatrix = new THREE.Matrix4();
const _skidPos = new THREE.Vector3();
const _skidQuat = new THREE.Quaternion();
const _skidScale = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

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

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export class DriftGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  public sound: SoundEngine;

  // Lighting
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private garageKey: THREE.DirectionalLight;

  // 3D Worlds & Car Handles
  private driftWorld: DriftWorldHandle;
  private openWorld: OpenWorldHandle;
  private track: DriftTrackData;
  private garageWorld: GarageWorldHandle;
  private playerTrackCar: Car3DHandle | null = null;
  private rivalTrackCar: Car3DHandle | null = null;
  private rivalNameplate: { sprite: THREE.Sprite; tex: THREE.CanvasTexture; mat: THREE.SpriteMaterial } | null = null;
  private garageCar: Car3DHandle | null = null;
  private trackCarDirty = false;
  private trackCarSig = '';
  private garageCarSig = '';

  // Multiplayer & Open World State
  private localPlayerId: string | null = null;
  private remoteCars = new Map<string, RemoteCarEntry>();
  private isOnlineBattle = false;
  private onlineOpponentId: string | null = null;
  private onlineOpponentName = 'RIVAL';
  private onlineOpponentTarget: RemoteCarMotion | null = null;
  private onlineBattleFinishCb: ((payload: OnlineBattleFinishPayload) => void) | null = null;

  // Pooled FX: tire smoke, sparks & persistent rubber skid marks!
  private smokePool: SmokePuff[] = [];
  private sparkPool: SparkPuff[] = [];
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private smokeAccum = 0;
  private skidMesh: THREE.InstancedMesh;
  private skidCursor = 0;
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;

  // Loop & Sizing
  private frameId = 0;
  private lastTime = 0;
  private totalTime = 0;
  private disposed = false;
  private width = 1280;
  private height = 720;
  private resizeObserver: ResizeObserver;

  // Mode & Camera
  private screenMode: ScreenMode = 'menu';
  private cameraMode: CameraMode = 'chase_near';
  private garageOrbitYaw = 0.62;
  private garageOrbitPitch = 0.24;
  private garageZoom = 6.2;
  private garageTargetYaw = 0.62;
  private garageTargetPitch = 0.24;
  private garageTargetZoom = 6.2;
  private garageTargetFov = 44;
  private garageAutoRotate = true;
  private garageAlignCar = false;
  private garageDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private garageLookTarget = new THREE.Vector3(0, 0.72, 0);
  private garageTargetLook = new THREE.Vector3(0, 0.72, 0);
  private camSmoothedPos = new THREE.Vector3(0, 5.2, -12);
  private camSmoothedLook = new THREE.Vector3(0, 1.0, 10);
  private screenShake = 0;

  // Config & Current Cars
  private playerCarId: CarId = 'fusca';
  private playerVisual: VisualCustomization = createDefaultVisual('fusca');
  private playerUpgrades: MechanicalUpgrades = createDefaultUpgrades();
  private rivalPreset: RivalPreset = RIVALS[0];
  private laps: DriftLaps = 2;

  // Battle Simulation State
  private phase: RacePhase = 'idle';
  private countdownTimer = 0;
  private countdownStep = 0;
  private elapsedTime = 0;
  private activeClipId = 0;
  private isTandem = false;
  private tandemDistM = 99;
  private tandemPingCooldown = 0;
  private wallSoundCooldown = 0;
  private feedback: DriftFeedback = { kind: 'none', label: '', seq: 0 };
  private feedbackSeq = 0;
  private feedbackTimer = 0;
  private hudEmitAccum = 0;

  private input: DriftInputState = {
    steer: 0,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  };

  private player: DriftCarState;
  private rival: DriftCarState;

  // Callbacks
  private onHudUpdate: (snap: DriftHudSnapshot) => void;
  private onFinish: (result: DriftResult) => void;
  private onContextLost: (lost: boolean) => void;
  private onBoundContextLost: (e: Event) => void;
  private onBoundContextRestored: (e: Event) => void;
  private onBoundPointerDown: (e: PointerEvent) => void;
  private onBoundPointerMove: (e: PointerEvent) => void;
  private onBoundPointerUp: () => void;
  private onBoundWheel: (e: WheelEvent) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: DriftHudSnapshot) => void,
    onFinish: (result: DriftResult) => void,
    onContextLost: (lost: boolean) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onFinish = onFinish;
    this.onContextLost = onContextLost;
    this.sound = new SoundEngine();
    this.isSoftwareGl = detectSoftwareGl();

    this.width = Math.max(320, container.clientWidth || window.innerWidth);
    this.height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161b30);
    this.scene.fog = new THREE.FogExp2(0x181c30, 0.0042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, this.width / this.height, 0.25, 620);
    this.camera.position.set(0, 5.2, -12);

    // Three-point twilight illumination + warm key / cool sky fill
    this.hemiLight = new THREE.HemisphereLight(0x9fb8f5, 0x262030, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfb0, 2.25);
    this.keyLight.position.set(-48, 62, 34);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.03;
    const sd = 48;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 180;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    this.rimLight.position.set(42, 22, -48);
    this.scene.add(this.rimLight);

    this.garageKey = new THREE.DirectionalLight(0xfff4d8, 2.5);
    this.garageKey.position.set(6, 9, 8);
    this.garageKey.visible = false;
    this.scene.add(this.garageKey);

    // Build Drift Circuit World, Open World Night City + Garage Showroom
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.driftWorld = buildDriftCircuitWorld(maxAniso);
    this.track = this.driftWorld.track;
    this.scene.add(this.driftWorld.group);

    this.openWorld = buildOpenWorldCity(maxAniso);
    this.openWorld.group.visible = false;
    this.scene.add(this.openWorld.group);

    this.garageWorld = buildGarageShowroom();
    this.garageWorld.group.visible = false;
    this.scene.add(this.garageWorld.group);

    // Pooled FX: tire smoke puffs (attached to scene so both Circuit & Open World share them!)
    this.smokeGeo = new THREE.SphereGeometry(0.42, 7, 6);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xeff6ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(this.smokeGeo, this.smokeMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.smokePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, startScale: 1 });
    }

    // Pooled FX: wall hit sparks
    this.sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.34);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.95,
    });
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparkPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35 });
    }

    // Pooled persistent rubber skid marks along the asphalt
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.0);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x05070c,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.skidMesh = new THREE.InstancedMesh(this.skidGeo, this.skidMat, MAX_SKID_MARKS);
    this.skidMesh.frustumCulled = false;
    _dummyMatrix.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SKID_MARKS; i++) {
      this.skidMesh.setMatrixAt(i, _dummyMatrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skidMesh);

    // Initialize simulation states
    this.player = this.createCarState('fusca', createDefaultUpgrades(), 0, -2.6);
    this.rival = this.createCarState(RIVALS[0].carId, RIVALS[0].upgrades, 0, 2.6);

    // WebGL context listeners
    this.onBoundContextLost = (e: Event) => {
      e.preventDefault();
      this.onContextLost(true);
    };
    this.onBoundContextRestored = () => {
      this.onContextLost(false);
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onBoundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onBoundContextRestored);

    // Garage orbit drag listeners
    this.onBoundPointerDown = (e: PointerEvent) => {
      if (this.screenMode !== 'garage') return;
      this.garageDragging = true;
      this.garageAutoRotate = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };
    this.onBoundPointerMove = (e: PointerEvent) => {
      if (!this.garageDragging || this.screenMode !== 'garage') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.garageTargetYaw -= dx * 0.0085;
      this.garageTargetPitch = THREE.MathUtils.clamp(this.garageTargetPitch + dy * 0.0055, 0.08, 0.62);
    };
    this.onBoundPointerUp = () => {
      this.garageDragging = false;
    };
    this.onBoundWheel = (e: WheelEvent) => {
      if (this.screenMode !== 'garage') return;
      this.garageTargetZoom = THREE.MathUtils.clamp(this.garageTargetZoom + e.deltaY * 0.004, 1.8, 9.2);
    };
    this.renderer.domElement.addEventListener('pointerdown', this.onBoundPointerDown);
    window.addEventListener('pointermove', this.onBoundPointerMove);
    window.addEventListener('pointerup', this.onBoundPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onBoundWheel, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.tick();
  }

  public getTrackMinimapPath(): string {
    return this.track.minimapPath;
  }

  public setLocalPlayerId(id: string | null): void {
    this.localPlayerId = id;
  }

  public setOnlineBattleFinishCallback(cb: ((payload: OnlineBattleFinishPayload) => void) | null): void {
    this.onlineBattleFinishCb = cb;
  }

  public getLocalMotionPayload() {
    const p = this.player;
    const speed = Math.hypot(p.vx, p.vz);
    const absAngleDeg = Math.abs(THREE.MathUtils.radToDeg(p.slipAngle));
    return {
      x: Math.round(p.x * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      heading: Math.round(p.heading * 1000) / 1000,
      vx: Math.round(p.vx * 100) / 100,
      vz: Math.round(p.vz * 100) / 100,
      slipAngle: Math.round(p.slipAngle * 1000) / 1000,
      steerAngle: Math.round(p.steerAngle * 1000) / 1000,
      rpm: Math.round(p.rpm),
      nitroActive: p.nitroActive,
      handbrake: this.input.handbrake,
      score: Math.round(p.score),
      pendingPoints: Math.round(p.pendingPoints),
      comboMult: p.comboMult,
      isDrifting: absAngleDeg >= 12 && speed >= 6.5,
      lap: p.lap,
    };
  }

  private createCarState(
    carId: CarId,
    upgrades: MechanicalUpgrades,
    startS: number,
    latOffset: number,
  ): DriftCarState {
    const pose = this.track.getPoseAtS(startS, latOffset);
    const nearest = this.track.sampleNearest(pose.x, pose.z);
    return {
      carId,
      stats: computeCarStats(carId, upgrades),
      x: pose.x,
      z: pose.z,
      heading: pose.heading,
      vx: 0,
      vz: 0,
      yawRate: 0,
      slipAngle: 0,
      steerAngle: 0,
      rpm: CAR_SPECS[carId].idleRpm,
      gear: 1,
      wheelAngle: 0,
      rollAngle: 0,
      pitchAngle: 0,
      nitroCharge: upgrades.nitro > 0 ? 1 : 0,
      nitroActive: false,
      backfireTimer: 0,
      trackIndex: nearest.index,
      trackS: nearest.s,
      lap: 1,
      prevProgress: nearest.s / this.track.length,
      score: 0,
      pendingPoints: 0,
      comboMult: 1,
      comboTimer: 0,
      driftStreakSec: 0,
      maxCombo: 1,
      maxAngleDeg: 0,
      tandemSeconds: 0,
      clippingHits: 0,
      lastClipIdHit: -1,
      lastClipLap: -1,
      lastRearLeftX: pose.x,
      lastRearLeftZ: pose.z,
      lastRearRightX: pose.x,
      lastRearRightZ: pose.z,
      hasPrevSkid: false,
      targetLatOffset: latOffset,
    };
  }

  private handleResize(): void {
    if (this.disposed) return;
    this.width = Math.max(320, this.container.clientWidth || window.innerWidth);
    this.height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setLaps(laps: DriftLaps): void {
    this.laps = laps;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setInput(partial: Partial<DriftInputState>): void {
    Object.assign(this.input, partial);
  }

  public resetInputs(): void {
    this.input.steer = 0;
    this.input.throttle = false;
    this.input.brake = false;
    this.input.handbrake = false;
    this.input.nitro = false;
  }

  public setGarageFocus(tab: GarageCategory): void {
    const spinTabs =
      tab === 'cars' ||
      tab === 'paint' ||
      tab === 'livery' ||
      tab === 'neon' ||
      tab === 'tuning';

    this.garageAutoRotate = spinTabs;
    this.garageAlignCar = !spinTabs;

    const d = CAR_DIMS[this.playerCarId];
    // Slight negative Y bias lifts the focused part nicely above the bottom customization drawer
    if (tab === 'wheels') {
      this.garageTargetYaw = 1.54;
      this.garageTargetPitch = 0.08;
      this.garageTargetZoom = 2.05;
      this.garageTargetFov = 38;
      this.garageTargetLook.set(d.width * 0.46, d.wheelRadius - 0.08, d.frontWheelZ);
    } else if (tab === 'frontBumper') {
      this.garageTargetYaw = 0.34;
      this.garageTargetPitch = 0.14;
      this.garageTargetZoom = 2.9;
      this.garageTargetFov = 40;
      this.garageTargetLook.set(0, d.bumperY + 0.02, d.noseZ - 0.14);
    } else if (tab === 'hood') {
      this.garageTargetYaw = 0.28;
      this.garageTargetPitch = 0.58;
      this.garageTargetZoom = 2.95;
      this.garageTargetFov = 40;
      this.garageTargetLook.set(0, d.hoodY - 0.12, (d.hoodZStart + d.noseZ) * 0.5);
    } else if (tab === 'skirts') {
      this.garageTargetYaw = Math.PI * 0.5;
      this.garageTargetPitch = 0.06;
      this.garageTargetZoom = 3.2;
      this.garageTargetFov = 40;
      this.garageTargetLook.set(d.width * 0.46, d.sillY - 0.06, (d.frontWheelZ + d.rearWheelZ) * 0.5);
    } else if (tab === 'rearBumper') {
      this.garageTargetYaw = Math.PI - 0.34;
      this.garageTargetPitch = 0.14;
      this.garageTargetZoom = 2.85;
      this.garageTargetFov = 40;
      this.garageTargetLook.set(0, d.bumperY + 0.04, d.tailZ + 0.14);
    } else if (tab === 'spoiler') {
      this.garageTargetYaw = Math.PI - 0.46;
      this.garageTargetPitch = 0.28;
      this.garageTargetZoom = 2.75;
      this.garageTargetFov = 40;
      this.garageTargetLook.set(0, d.trunkY + 0.14, d.tailZ + 0.28);
    } else if (tab === 'exhaust') {
      this.garageTargetYaw = Math.PI + 0.36;
      this.garageTargetPitch = 0.04;
      this.garageTargetZoom = 2.35;
      this.garageTargetFov = 38;
      this.garageTargetLook.set(d.width * 0.2, d.bumperY - 0.14, d.tailZ + 0.06);
    } else if (tab === 'details') {
      this.garageTargetYaw = 0.62;
      this.garageTargetPitch = 0.2;
      this.garageTargetZoom = 5.1;
      this.garageTargetFov = 42;
      this.garageTargetLook.set(0, 0.58, 0);
    } else {
      this.garageTargetYaw = 0.62;
      this.garageTargetPitch = 0.24;
      this.garageTargetZoom = 6.2;
      this.garageTargetFov = 44;
      this.garageTargetLook.set(0, 0.72, 0);
    }
  }

  private getVisualSig(id: CarId, v: VisualCustomization, u: MechanicalUpgrades): string {
    return `${id}|${v.finish}|${v.wheel}|${v.wheelColor}|${v.livery}|${v.spoiler}|${v.exhaust}|${v.stance}|${v.hoodStyle ?? 'stock'}|${v.frontBumper ?? 'stock'}|${v.rearBumper ?? 'stock'}|${v.sideSkirt ?? 'none'}|${u.turbo}|${u.engine}`;
  }

  public setPlayerCar(
    carId: CarId,
    visual: VisualCustomization,
    upgrades: MechanicalUpgrades,
    triggerFlash = false,
  ): void {
    const prevId = this.playerCarId;
    this.playerCarId = carId;
    this.playerVisual = { ...visual };
    this.playerUpgrades = { ...upgrades };
    this.player.carId = carId;
    this.player.stats = computeCarStats(carId, upgrades);
    this.sound.setEngineType(CAR_SPECS[carId].engineType);

    const sig = this.getVisualSig(carId, visual, upgrades);
    if (this.garageCar && sig === this.garageCarSig) {
      this.garageCar.setPaintColor(visual.color);
      this.garageCar.setStripeColor(visual.stripeColor);
      this.garageCar.setWindowTint(visual.tint);
      this.garageCar.setPlate(visual.plate);
      this.garageCar.setNeonColor(visual.neonColor || '');
    } else {
      if (this.garageCar) {
        this.garageWorld.carMount.remove(this.garageCar.group);
        this.garageCar.dispose();
      }
      this.garageCar = buildBrazilianCar3D(carId, visual, upgrades, !this.isSoftwareGl);
      this.garageWorld.carMount.add(this.garageCar.group);
      this.garageCarSig = sig;
    }
    this.garageWorld.setNeonColor(visual.neonColor || '');
    if (triggerFlash && prevId === carId) {
      this.garageWorld.triggerFlash();
    }

    // Track car rebuild is lazy when entering garage so customization clicks stay instant!
    if (this.screenMode === 'garage') {
      this.trackCarDirty = true;
    } else {
      this.rebuildPlayerTrackCarIfNeeded();
    }
  }

  private createNameplate(
    nickname: string,
    accentHex = '#38bdf8',
  ): { sprite: THREE.Sprite; tex: THREE.CanvasTexture; mat: THREE.SpriteMaterial } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);

    ctx.fillStyle = 'rgba(9, 12, 26, 0.86)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 10, 240, 44, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nickname.slice(0, 14), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.9, 0.72, 1);
    sprite.position.set(0, 2.08, 0);
    return { sprite, tex, mat };
  }

  private rebuildPlayerTrackCarIfNeeded(): void {
    const sig = this.getVisualSig(this.playerCarId, this.playerVisual, this.playerUpgrades);
    if (this.playerTrackCar && !this.trackCarDirty && sig === this.trackCarSig) {
      this.playerTrackCar.setPaintColor(this.playerVisual.color);
      this.playerTrackCar.setStripeColor(this.playerVisual.stripeColor);
      this.playerTrackCar.setWindowTint(this.playerVisual.tint);
      this.playerTrackCar.setPlate(this.playerVisual.plate);
      this.playerTrackCar.setNeonColor(this.playerVisual.neonColor || '');
      return;
    }
    if (this.playerTrackCar) {
      this.scene.remove(this.playerTrackCar.group);
      this.playerTrackCar.dispose();
    }
    this.playerTrackCar = buildBrazilianCar3D(
      this.playerCarId,
      this.playerVisual,
      this.playerUpgrades,
      !this.isSoftwareGl,
    );
    this.playerTrackCar.group.visible = this.screenMode !== 'garage';
    this.scene.add(this.playerTrackCar.group);
    this.trackCarSig = sig;
    this.trackCarDirty = false;
  }

  public setRival(rival: RivalPreset): void {
    this.rivalPreset = rival;
    this.onlineOpponentId = null;
    this.onlineOpponentName = rival.name;
    this.clearRivalNameplate();
    if (this.rivalTrackCar) {
      this.driftWorld.group.remove(this.rivalTrackCar.group);
      this.rivalTrackCar.dispose();
    }
    this.rivalTrackCar = buildBrazilianCar3D(
      rival.carId,
      rival.visual,
      rival.upgrades,
      !this.isSoftwareGl,
    );
    this.driftWorld.group.add(this.rivalTrackCar.group);
  }

  private clearRivalNameplate(): void {
    if (this.rivalNameplate) {
      this.rivalNameplate.sprite.parent?.remove(this.rivalNameplate.sprite);
      this.rivalNameplate.mat.dispose();
      this.rivalNameplate.tex.dispose();
      this.rivalNameplate = null;
    }
  }

  public setOnlineOpponent(opponent: RemotePlayerSnapshot): void {
    this.onlineOpponentId = opponent.id;
    this.onlineOpponentName = opponent.nickname;
    this.clearRivalNameplate();
    if (this.rivalTrackCar) {
      this.driftWorld.group.remove(this.rivalTrackCar.group);
      this.rivalTrackCar.dispose();
    }
    this.rivalTrackCar = buildBrazilianCar3D(
      opponent.carId,
      opponent.visual,
      opponent.upgrades,
      !this.isSoftwareGl,
    );
    const np = this.createNameplate(opponent.nickname, '#38bdf8');
    this.rivalTrackCar.group.add(np.sprite);
    this.rivalNameplate = np;
    this.driftWorld.group.add(this.rivalTrackCar.group);
  }

  public syncOpenWorldPlayers(players: RemotePlayerSnapshot[]): void {
    const keepIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.localPlayerId) continue;
      keepIds.add(p.id);
      this.upsertRemotePlayer(p);
    }
    for (const id of Array.from(this.remoteCars.keys())) {
      if (!keepIds.has(id)) {
        this.removeRemotePlayer(id);
      }
    }
  }

  public upsertRemotePlayer(p: RemotePlayerSnapshot): void {
    if (p.id === this.localPlayerId) return;
    const sig = `${p.nickname}|${this.getVisualSig(p.carId, p.visual, p.upgrades)}|${p.visual.color}|${p.visual.stripeColor}|${p.visual.tint}|${p.visual.plate}|${p.visual.neonColor ?? ''}`;
    const existing = this.remoteCars.get(p.id);
    if (existing) {
      if (existing.profileSig !== sig) {
        this.openWorld.group.remove(existing.handle.group);
        existing.handle.dispose();
        existing.nameplateMat.dispose();
        existing.nameplateTex.dispose();

        const handle = buildBrazilianCar3D(p.carId, p.visual, p.upgrades, !this.isSoftwareGl);
        const np = this.createNameplate(p.nickname, '#38bdf8');
        handle.group.add(np.sprite);
        handle.group.position.set(existing.x, 0, existing.z);
        handle.group.rotation.y = existing.heading;
        this.openWorld.group.add(handle.group);

        existing.nickname = p.nickname;
        existing.carId = p.carId;
        existing.profileSig = sig;
        existing.handle = handle;
        existing.nameplate = np.sprite;
        existing.nameplateTex = np.tex;
        existing.nameplateMat = np.mat;
      }
      existing.targetX = p.x;
      existing.targetZ = p.z;
      existing.targetHeading = p.heading;
      existing.targetVx = p.vx;
      existing.targetVz = p.vz;
      existing.targetSlipAngle = p.slipAngle;
      existing.targetSteerAngle = p.steerAngle;
      existing.rpm = p.rpm;
      existing.nitroActive = p.nitroActive;
      existing.handbrake = p.handbrake;
      existing.isDrifting = p.isDrifting;
      existing.score = p.score;
      existing.pendingPoints = p.pendingPoints;
      existing.comboMult = p.comboMult;
      existing.lap = p.lap;
      return;
    }

    const handle = buildBrazilianCar3D(p.carId, p.visual, p.upgrades, !this.isSoftwareGl);
    const np = this.createNameplate(p.nickname, '#38bdf8');
    handle.group.add(np.sprite);
    handle.group.position.set(p.x, 0, p.z);
    handle.group.rotation.y = p.heading;
    this.openWorld.group.add(handle.group);

    this.remoteCars.set(p.id, {
      id: p.id,
      nickname: p.nickname,
      carId: p.carId,
      profileSig: sig,
      handle,
      nameplate: np.sprite,
      nameplateTex: np.tex,
      nameplateMat: np.mat,
      x: p.x,
      z: p.z,
      heading: p.heading,
      vx: p.vx,
      vz: p.vz,
      slipAngle: p.slipAngle,
      steerAngle: p.steerAngle,
      rpm: p.rpm,
      wheelAngle: 0,
      rollAngle: 0,
      pitchAngle: 0,
      nitroActive: p.nitroActive,
      handbrake: p.handbrake,
      isDrifting: p.isDrifting,
      score: p.score,
      pendingPoints: p.pendingPoints,
      comboMult: p.comboMult,
      lap: p.lap,
      targetX: p.x,
      targetZ: p.z,
      targetHeading: p.heading,
      targetVx: p.vx,
      targetVz: p.vz,
      targetSlipAngle: p.slipAngle,
      targetSteerAngle: p.steerAngle,
      hasPrevSkid: false,
      lastRearLeftX: p.x,
      lastRearLeftZ: p.z,
      lastRearRightX: p.x,
      lastRearRightZ: p.z,
    });
  }

  public removeRemotePlayer(playerId: string): void {
    const entry = this.remoteCars.get(playerId);
    if (!entry) return;
    this.openWorld.group.remove(entry.handle.group);
    entry.handle.dispose();
    entry.nameplateMat.dispose();
    entry.nameplateTex.dispose();
    this.remoteCars.delete(playerId);
  }

  public clearRemotePlayers(): void {
    for (const id of Array.from(this.remoteCars.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  public applyRoomMotionStates(states: RemoteCarMotion[]): void {
    if (this.screenMode === 'open_world') {
      for (const st of states) {
        if (st.id === this.localPlayerId) continue;
        const entry = this.remoteCars.get(st.id);
        if (!entry) continue;
        if (Math.hypot(entry.x - st.x, entry.z - st.z) > 28) {
          entry.x = st.x;
          entry.z = st.z;
          entry.heading = st.heading;
          entry.hasPrevSkid = false;
        }
        entry.targetX = st.x;
        entry.targetZ = st.z;
        entry.targetHeading = st.heading;
        entry.targetVx = st.vx;
        entry.targetVz = st.vz;
        entry.targetSlipAngle = st.slipAngle;
        entry.targetSteerAngle = st.steerAngle;
        entry.rpm = st.rpm;
        entry.nitroActive = st.nitroActive;
        entry.handbrake = st.handbrake;
        entry.isDrifting = st.isDrifting;
        entry.score = st.score;
        entry.pendingPoints = st.pendingPoints;
        entry.comboMult = st.comboMult;
        entry.lap = st.lap;
      }
    } else if (this.screenMode === 'racing' && this.isOnlineBattle) {
      const opp =
        states.find((s) => s.id === this.onlineOpponentId) ??
        states.find((s) => s.id !== this.localPlayerId);
      if (opp) {
        this.onlineOpponentTarget = opp;
      }
    }
  }

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    this.sound.setMusicAllowed(mode === 'menu' || mode === 'garage', true);
    const isGarage = mode === 'garage';
    const isOpen = mode === 'open_world';
    this.garageWorld.group.visible = isGarage;
    this.openWorld.group.visible = isOpen;
    this.driftWorld.group.visible = !isGarage && !isOpen;
    this.skidMesh.visible = !isGarage;
    if (this.playerTrackCar) {
      this.playerTrackCar.group.visible = !isGarage;
    }

    this.garageKey.visible = isGarage;
    this.keyLight.visible = !isGarage;
    this.rimLight.visible = !isGarage;
    this.scene.fog = isGarage ? null : new THREE.FogExp2(0x181c30, isOpen ? 0.0034 : 0.0042);

    if (isGarage) {
      this.sound.updateEngine(false, 900, 6000, 0, 0, false);
      this.resetInputs();
    } else {
      this.rebuildPlayerTrackCarIfNeeded();
      if (mode === 'menu') {
        this.isOnlineBattle = false;
        this.onlineOpponentTarget = null;
        this.phase = 'idle';
        this.resetInputs();
        this.clearSkidMarks();
        // Put cars side-by-side in motion for live menu showcase
        this.player = this.createCarState(this.playerCarId, this.playerUpgrades, 40, -2.8);
        this.rival = this.createCarState(this.rivalPreset.carId, this.rivalPreset.upgrades, 46, 2.8);
      }
    }
  }

  public enterOpenWorld(): void {
    this.isOnlineBattle = false;
    this.onlineOpponentTarget = null;
    this.setScreenMode('open_world');
    this.sound.unlock();
    this.clearSkidMarks();
    this.resetInputs();

    this.player = this.createCarState(this.playerCarId, this.playerUpgrades, 0, 0);
    this.player.x = 0;
    this.player.z = -24;
    this.player.heading = 0;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.score = 0;
    this.player.pendingPoints = 0;
    this.player.comboMult = 1;
    this.player.comboTimer = 0;
    this.player.driftStreakSec = 0;
    this.player.maxCombo = 1;
    this.player.maxAngleDeg = 0;
    this.player.hasPrevSkid = false;

    this.phase = 'racing';
    this.elapsedTime = 0;
    this.isTandem = false;
    this.tandemDistM = 99;
    this.setFeedback('go', 'CIDADE NOTURNA', 'Explore avenidas, estacionamento e desafie 1v1');

    this.camSmoothedPos.set(0, 4.2, -33.5);
    this.camSmoothedLook.set(0, 1.0, -14);
    this.emitHud();
  }

  public startBattle(): void {
    this.isOnlineBattle = false;
    this.onlineOpponentTarget = null;
    this.onlineOpponentId = null;
    this.onlineOpponentName = this.rivalPreset.name;
    this.clearRivalNameplate();
    this.setScreenMode('racing');
    this.sound.unlock();
    this.clearSkidMarks();
    this.resetInputs();

    // Place player & rival side-by-side cleanly just behind the start/finish gantry
    this.player = this.createCarState(this.playerCarId, this.playerUpgrades, 8, -3.2);
    this.rival = this.createCarState(this.rivalPreset.carId, this.rivalPreset.upgrades, 8, 3.2);
    this.player.lap = 1;
    this.rival.lap = 1;

    this.phase = 'countdown';
    this.countdownTimer = 0;
    this.countdownStep = 1;
    this.elapsedTime = 0;
    this.activeClipId = 0;
    this.isTandem = false;
    this.tandemDistM = 6.4;
    this.setFeedback('none', '');
    this.sound.playTreeBeep(false);

    // Snap camera behind start grid cleanly
    const pose = this.track.getPoseAtS(8, 0);
    const fx = Math.sin(pose.heading);
    const fz = Math.cos(pose.heading);
    this.camSmoothedPos.set(pose.x - fx * 10.5, 4.4, pose.z - fz * 10.5);
    this.camSmoothedLook.set(pose.x + fx * 10, 1.0, pose.z + fz * 10);

    this.emitHud();
  }

  public startOnlineBattle(slot: 0 | 1, laps: DriftLaps, opponent: RemotePlayerSnapshot): void {
    this.laps = laps;
    this.isOnlineBattle = true;
    this.onlineOpponentTarget = null;
    this.setOnlineOpponent(opponent);
    this.setScreenMode('racing');
    this.sound.unlock();
    this.clearSkidMarks();
    this.resetInputs();

    const pLat = slot === 0 ? -3.2 : 3.2;
    const rLat = slot === 0 ? 3.2 : -3.2;
    this.player = this.createCarState(this.playerCarId, this.playerUpgrades, 8, pLat);
    this.rival = this.createCarState(opponent.carId, opponent.upgrades, 8, rLat);
    this.player.lap = 1;
    this.rival.lap = 1;

    this.phase = 'countdown';
    this.countdownTimer = 0;
    this.countdownStep = 1;
    this.elapsedTime = 0;
    this.activeClipId = 0;
    this.isTandem = false;
    this.tandemDistM = 6.4;
    this.setFeedback('none', '');
    this.sound.playTreeBeep(false);

    const pose = this.track.getPoseAtS(8, pLat);
    const fx = Math.sin(pose.heading);
    const fz = Math.cos(pose.heading);
    this.camSmoothedPos.set(pose.x - fx * 10.5, 4.4, pose.z - fz * 10.5);
    this.camSmoothedLook.set(pose.x + fx * 10, 1.0, pose.z + fz * 10);

    this.emitHud();
  }

  public markOnlineBattleFinished(): void {
    this.phase = 'finished';
    this.resetInputs();
  }

  private clearSkidMarks(): void {
    this.skidCursor = 0;
    _dummyMatrix.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SKID_MARKS; i++) {
      this.skidMesh.setMatrixAt(i, _dummyMatrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    for (const s of this.smokePool) s.mesh.visible = false;
    for (const sp of this.sparkPool) sp.mesh.visible = false;
  }

  private setFeedback(kind: DriftFeedbackKind, label: string, sublabel?: string): void {
    this.feedbackSeq += 1;
    this.feedback = { kind, label, sublabel, seq: this.feedbackSeq };
    this.feedbackTimer = label ? 1.45 : 0;
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.totalTime += dt;

    if (this.screenMode === 'garage') {
      this.updateGarage(dt);
    } else if (this.screenMode === 'open_world') {
      this.updateOpenWorld(dt);
    } else {
      this.updateDriftWorld(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.scheduleSoftwareFrame();
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private scheduleSoftwareFrame(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(this.tick, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateGarage(dt: number): void {
    const damp = 1 - Math.exp(-8.5 * dt);
    // Smooth shortest-angle arc so switching front <-> rear feels effortless!
    this.garageOrbitYaw += normalizeAngle(this.garageTargetYaw - this.garageOrbitYaw) * damp;
    this.garageOrbitPitch += (this.garageTargetPitch - this.garageOrbitPitch) * damp;
    this.garageZoom += (this.garageTargetZoom - this.garageZoom) * damp;
    this.garageLookTarget.lerp(this.garageTargetLook, damp);

    // Smoothly stop and align the turntable to 0 deg when inspecting a specific part
    if (this.garageAlignCar) {
      const rotErr = normalizeAngle(-this.garageWorld.turntable.rotation.y);
      this.garageWorld.turntable.rotation.y += rotErr * (1 - Math.exp(-10 * dt));
      if (Math.abs(rotErr) < 0.002) {
        this.garageWorld.turntable.rotation.y = 0;
      }
    }

    const cx =
      this.garageLookTarget.x +
      Math.sin(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * this.garageZoom;
    const cy = this.garageLookTarget.y + Math.sin(this.garageOrbitPitch) * this.garageZoom;
    const cz =
      this.garageLookTarget.z +
      Math.cos(this.garageOrbitYaw) * Math.cos(this.garageOrbitPitch) * this.garageZoom;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.garageLookTarget);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.garageTargetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    this.garageWorld.update(dt, this.totalTime, this.garageAutoRotate && !this.garageDragging);
    if (this.garageCar) {
      this.animateHeadlightFlares(this.garageCar, false);
    }
  }

  private updateOpenWorld(dt: number): void {
    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0 && this.feedback.label) {
        this.feedback = { kind: 'none', label: '', seq: this.feedbackSeq };
      }
    }
    this.tandemPingCooldown = Math.max(0, this.tandemPingCooldown - dt);
    this.wallSoundCooldown = Math.max(0, this.wallSoundCooldown - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);
    this.elapsedTime += dt;

    // Step local player car in open world city
    this.stepPlayerCar(dt, false);
    this.constrainToOpenWorld(this.player);

    // Step & smooth all remote online players
    for (const entry of this.remoteCars.values()) {
      this.stepRemoteCarEntry(entry, dt);
      this.resolvePlayerRemoteSeparation(entry);
    }

    // Continuous free drift & open-world tandem scoring
    this.updateOpenWorldScoring(dt);

    if (this.playerTrackCar) {
      this.syncCarVisuals(this.playerTrackCar, this.player, dt, true);
    }

    // Engine & tire screech audio
    const spec = CAR_SPECS[this.player.carId];
    const slipMag = Math.min(1, Math.max(0, (Math.abs(this.player.slipAngle) - 0.14) / 0.65));
    const hbScreech = this.input.handbrake && Math.hypot(this.player.vx, this.player.vz) > 4 ? 0.65 : 0;
    const load = this.input.throttle ? 0.95 : 0.2;
    this.sound.updateEngine(
      true,
      this.player.rpm,
      spec.redlineRpm,
      load,
      Math.max(slipMag, hbScreech),
      this.player.nitroActive,
    );

    this.updateFxPools(dt);
    this.openWorld.update(dt);
    this.updateCamera(dt);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateDriftWorld(dt: number): void {
    if (this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0 && this.feedback.label) {
        this.feedback = { kind: 'none', label: '', seq: this.feedbackSeq };
      }
    }
    this.tandemPingCooldown = Math.max(0, this.tandemPingCooldown - dt);
    this.wallSoundCooldown = Math.max(0, this.wallSoundCooldown - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);

    // Countdown / Race phase progression
    if (this.screenMode === 'racing') {
      if (this.phase === 'countdown') {
        this.countdownTimer += dt;
        const nextStep =
          this.countdownTimer >= 2.4 ? 4 : this.countdownTimer >= 1.6 ? 3 : this.countdownTimer >= 0.8 ? 2 : 1;
        if (nextStep !== this.countdownStep) {
          this.countdownStep = nextStep;
          if (nextStep === 4) {
            this.phase = 'racing';
            this.sound.playTreeBeep(true);
            this.setFeedback('go', 'DRIFT!', 'Acelere e puxe o freio de mão nas curvas');
          } else {
            this.sound.playTreeBeep(false);
          }
        }
      } else if (this.phase === 'racing') {
        this.elapsedTime += dt;
      }
    }

    // Step player & rival physics
    if (this.screenMode === 'menu') {
      // Live showcase: both cars gracefully drift around the circuit!
      this.stepAiCar(this.player, dt, 22, -2.5, 0.78);
      this.stepAiCar(this.rival, dt, 22.4, 2.5, 0.82);
    } else if (this.phase === 'countdown') {
      // Engine revving on start grid
      const revTarget = this.input.throttle
        ? CAR_SPECS[this.player.carId].redlineRpm * 0.88
        : CAR_SPECS[this.player.carId].idleRpm;
      this.player.rpm = THREE.MathUtils.damp(this.player.rpm, revTarget, 8, dt);
      this.rival.rpm = THREE.MathUtils.damp(
        this.rival.rpm,
        CAR_SPECS[this.rival.carId].redlineRpm * 0.65 + Math.sin(this.totalTime * 11) * 400,
        8,
        dt,
      );
    } else if (this.phase === 'racing') {
      this.stepPlayerCar(dt, true);
      if (this.isOnlineBattle) {
        this.stepOnlineBattleOpponent(dt);
      } else {
        this.stepAiCar(
          this.rival,
          dt,
          this.rivalPreset.driftSpeed,
          2.6 + Math.sin(this.elapsedTime * 0.4) * 1.4,
          this.rivalPreset.driftSkill,
        );
      }
      this.resolveCarToCarSeparation();
      this.updateTandemAndScoring(dt);
    } else if (this.phase === 'waiting_opponent') {
      this.stepAiCar(this.player, dt, 10, -2.4, 0.25);
      if (this.isOnlineBattle) {
        this.stepOnlineBattleOpponent(dt);
      }
    } else if (this.phase === 'finished') {
      this.stepAiCar(this.player, dt, 10, -2.4, 0.25);
      if (!this.isOnlineBattle) {
        this.stepAiCar(this.rival, dt, 10, 2.4, 0.25);
      }
    }

    // Visual sync to 3D car handles
    if (this.playerTrackCar) {
      this.syncCarVisuals(this.playerTrackCar, this.player, dt, this.phase === 'racing');
    }
    if (this.rivalTrackCar) {
      this.syncCarVisuals(this.rivalTrackCar, this.rival, dt, false);
    }

    // Audio updates during battle
    if (this.screenMode === 'racing' && (this.phase === 'racing' || this.phase === 'countdown')) {
      const spec = CAR_SPECS[this.player.carId];
      const slipMag = Math.min(1, Math.max(0, (Math.abs(this.player.slipAngle) - 0.14) / 0.65));
      const hbScreech = this.input.handbrake && Math.hypot(this.player.vx, this.player.vz) > 4 ? 0.65 : 0;
      const load = this.input.throttle ? 0.95 : 0.2;
      this.sound.updateEngine(
        true,
        this.player.rpm,
        spec.redlineRpm,
        load,
        Math.max(slipMag, hbScreech),
        this.player.nitroActive,
      );
    } else {
      this.sound.updateEngine(false, 900, 6000, 0, 0, false);
    }

    // Particles & World animation
    this.updateFxPools(dt);
    this.driftWorld.update(dt, this.phase === 'countdown' ? this.countdownStep : this.phase === 'racing' ? 4 : 0, this.activeClipId);

    // Camera choreography
    this.updateCamera(dt);

    // Throttled HUD updates (~20 Hz)
    this.hudEmitAccum += dt;
    if (this.screenMode === 'racing' && this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepPlayerCar(dt: number, constrainTrack = true): void {
    const c = this.player;
    const spec = CAR_SPECS[c.carId];

    // Forward & Right vectors in world XZ
    const fwdX = Math.sin(c.heading);
    const fwdZ = Math.cos(c.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let vLong = c.vx * fwdX + c.vz * fwdZ;
    let vLat = c.vx * rightX + c.vz * rightZ;

    // Nitro handling
    if (this.input.nitro && c.stats.nitroDuration > 0 && c.nitroCharge > 0.05 && this.input.throttle) {
      if (!c.nitroActive) {
        c.nitroActive = true;
        this.sound.playNitro();
        this.setFeedback('nitro', 'NITRO!', 'Segura o ângulo!');
      }
      c.nitroCharge = Math.max(0, c.nitroCharge - dt / c.stats.nitroDuration);
    } else {
      c.nitroActive = false;
      if (c.stats.nitroDuration > 0 && Math.abs(c.slipAngle) > 0.24 && Math.abs(vLong) > 8) {
        // Drifting slowly recharges nitro!
        c.nitroCharge = Math.min(1, c.nitroCharge + dt * 0.09);
      }
    }

    // Acceleration & Braking torque scaled by car stats
    const powerFactor = Math.sqrt(c.stats.hp / (c.stats.weight / 1000) / 105);
    const baseAccel = 12.2 * Math.min(1.65, Math.max(0.85, powerFactor));
    const maxSpeed = 30.5 + powerFactor * 6.5 + (c.nitroActive ? 8.5 : 0);

    if (this.input.throttle) {
      vLong += baseAccel * (c.nitroActive ? c.stats.nitroPower : 1.0) * dt;
    }
    if (this.input.brake) {
      if (vLong > 1.5) {
        vLong -= 20.0 * dt;
      } else {
        vLong -= 9.2 * dt; // Reverse
      }
    }
    if (this.input.handbrake) {
      vLong *= Math.exp(-1.15 * dt); // Bleed speed gently while throwing tail out!
    }

    // Natural drag & rolling resistance
    const drag = 0.0115 * Math.abs(vLong) + 0.14;
    vLong *= Math.exp(-drag * dt);
    vLong = THREE.MathUtils.clamp(vLong, -10, maxSpeed);

    // Steering & drift angular dynamics (responsive on both keyboard & touch!)
    const speedMag = Math.hypot(vLong, vLat);
    const speedFactor = THREE.MathUtils.clamp(speedMag / 7.5, 0, 1);
    const isSliding = this.input.handbrake || Math.abs(vLat) > 2.6;
    const steerTarget = this.input.steer;

    // Higher steering rate on handbrake or high angle upgrade
    const maxAngleRad = THREE.MathUtils.degToRad(c.stats.maxDriftAngleDeg);
    const steerRate =
      (this.input.handbrake ? 3.55 : isSliding ? 2.85 : 2.35) *
      (0.92 + (c.stats.maxDriftAngleDeg - 52) * 0.012);

    const desiredYaw = steerTarget * steerRate * speedFactor * (vLong >= -0.5 ? 1 : -1);
    c.yawRate = THREE.MathUtils.damp(c.yawRate, desiredYaw, this.input.handbrake ? 9.5 : 6.8, dt);

    // Gentle auto-stabilization against unfair spin-outs past maxDriftAngle
    const currentSlip = Math.atan2(vLat, Math.max(2.0, Math.abs(vLong)));
    if (Math.abs(currentSlip) > maxAngleRad && Math.sign(c.yawRate) === -Math.sign(currentSlip)) {
      c.yawRate *= 0.35;
    }

    c.heading = normalizeAngle(c.heading + c.yawRate * dt);

    // Recompute basis after yaw rotation so velocity slides realistically laterally!
    const nFwdX = Math.sin(c.heading);
    const nFwdZ = Math.cos(c.heading);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;

    // Kick the rear end out cleanly when pulling handbrake or turning sharply under throttle
    const oldVx = vLong * fwdX + vLat * rightX;
    const oldVz = vLong * fwdZ + vLat * rightZ;
    vLong = oldVx * nFwdX + oldVz * nFwdZ;
    vLat = oldVx * nRightX + oldVz * nRightZ;

    // Lateral tire grip: loose when drifting/handbraking, firm when straightening out!
    const latGrip = this.input.handbrake
      ? 1.15
      : this.input.throttle && Math.abs(steerTarget) > 0.2 && speedMag > 10
        ? 1.95
        : isSliding
          ? 2.45
          : 6.2;
    vLat *= Math.exp(-latGrip * dt);

    // Keep momentum alive while sliding so long sweeping drifts feel effortless!
    if (isSliding && this.input.throttle && speedMag > 10) {
      vLong += 2.6 * dt;
    }

    c.vx = vLong * nFwdX + vLat * nRightX;
    c.vz = vLong * nFwdZ + vLat * nRightZ;
    c.x += c.vx * dt;
    c.z += c.vz * dt;

    // Compute slip angle (degrees readable) & visual wheel steering (with counter-steer!)
    c.slipAngle = speedMag > 3.2 ? Math.atan2(vLat, Math.max(1.5, vLong)) : 0;
    const visualCounter =
      Math.abs(c.slipAngle) > 0.14
        ? THREE.MathUtils.clamp(-c.slipAngle * 0.72 + steerTarget * 0.22, -0.68, 0.68)
        : steerTarget * 0.45;
    c.steerAngle = THREE.MathUtils.damp(c.steerAngle, visualCounter, 12, dt);

    // Dynamic automatic gear & RPM sound/tach
    const speedKmh = speedMag * 3.6;
    const totalGears = c.stats.gearRatios.length;
    const speedPerGear = Math.max(26, (maxSpeed * 3.6) / totalGears);
    const targetGear = THREE.MathUtils.clamp(Math.floor(speedKmh / speedPerGear) + 1, 1, totalGears);
    if (targetGear !== c.gear) {
      if (targetGear > c.gear && c.rpm > spec.redlineRpm * 0.7) {
        this.sound.playShift(this.playerUpgrades.turbo, true);
      }
      c.gear = targetGear;
    }
    const gearMin = (c.gear - 1) * speedPerGear;
    const fracInGear = THREE.MathUtils.clamp((speedKmh - gearMin) / speedPerGear, 0.08, 1.05);
    const slipRevBoost = Math.abs(c.slipAngle) > 0.2 ? 0.18 : 0;
    const targetRpm = spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * Math.min(1.06, fracInGear * 0.85 + (this.input.throttle ? 0.18 : 0) + slipRevBoost);
    c.rpm = THREE.MathUtils.damp(c.rpm, targetRpm, 9, dt);

    // Suspension roll & pitch juice
    c.rollAngle = THREE.MathUtils.damp(c.rollAngle, THREE.MathUtils.clamp(-vLat * 0.011, -0.1, 0.1), 8, dt);
    const targetPitch = this.input.throttle ? -0.025 : this.input.brake ? 0.032 : 0;
    c.pitchAngle = THREE.MathUtils.damp(c.pitchAngle, targetPitch, 9, dt);
    c.wheelAngle += (vLong / Math.max(0.25, spec.wheelRadius)) * dt;

    if (constrainTrack) {
      this.constrainToTrack(c, true);
    }
  }

  private stepOnlineBattleOpponent(dt: number): void {
    const t = this.onlineOpponentTarget;
    if (!t) return;
    const r = this.rival;
    const spec = CAR_SPECS[r.carId];

    if (Math.hypot(r.x - t.x, r.z - t.z) > 25) {
      r.x = t.x;
      r.z = t.z;
      r.heading = t.heading;
      r.hasPrevSkid = false;
    }

    const dampPos = 1 - Math.exp(-15 * dt);
    const predX = t.x + t.vx * 0.025;
    const predZ = t.z + t.vz * 0.025;
    r.x += (predX - r.x) * dampPos;
    r.z += (predZ - r.z) * dampPos;
    r.heading = normalizeAngle(r.heading + normalizeAngle(t.heading - r.heading) * (1 - Math.exp(-15 * dt)));
    r.vx = THREE.MathUtils.damp(r.vx, t.vx, 12, dt);
    r.vz = THREE.MathUtils.damp(r.vz, t.vz, 12, dt);
    r.slipAngle = THREE.MathUtils.damp(r.slipAngle, t.slipAngle, 12, dt);
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, t.steerAngle, 12, dt);
    r.rpm = THREE.MathUtils.damp(r.rpm, t.rpm, 10, dt);
    r.nitroActive = t.nitroActive;
    r.score = t.score + t.pendingPoints * t.comboMult;
    r.lap = t.lap;

    const spd = Math.hypot(r.vx, r.vz);
    r.wheelAngle += (spd / Math.max(0.25, spec.wheelRadius)) * dt;
    r.rollAngle = THREE.MathUtils.damp(r.rollAngle, THREE.MathUtils.clamp(r.slipAngle * 0.1, -0.1, 0.1), 8, dt);
  }

  private stepRemoteCarEntry(e: RemoteCarEntry, dt: number): void {
    const spec = CAR_SPECS[e.carId];
    const dampPos = 1 - Math.exp(-13 * dt);
    const predX = e.targetX + e.targetVx * 0.028;
    const predZ = e.targetZ + e.targetVz * 0.028;
    e.x += (predX - e.x) * dampPos;
    e.z += (predZ - e.z) * dampPos;
    e.heading = normalizeAngle(
      e.heading + normalizeAngle(e.targetHeading - e.heading) * (1 - Math.exp(-14 * dt)),
    );
    e.vx = THREE.MathUtils.damp(e.vx, e.targetVx, 10, dt);
    e.vz = THREE.MathUtils.damp(e.vz, e.targetVz, 10, dt);
    e.slipAngle = THREE.MathUtils.damp(e.slipAngle, e.targetSlipAngle, 10, dt);
    e.steerAngle = THREE.MathUtils.damp(e.steerAngle, e.targetSteerAngle, 10, dt);

    const spd = Math.hypot(e.vx, e.vz);
    e.wheelAngle += (spd / Math.max(0.25, spec.wheelRadius)) * dt;
    e.rollAngle = THREE.MathUtils.damp(e.rollAngle, THREE.MathUtils.clamp(e.slipAngle * 0.1, -0.1, 0.1), 8, dt);

    e.handle.group.position.set(e.x, 0, e.z);
    e.handle.group.rotation.y = e.heading;
    e.handle.bodyGroup.rotation.z = e.rollAngle;
    for (const w of e.handle.wheels) w.rotation.x = e.wheelAngle;
    for (const fp of e.handle.frontWheelPivots) fp.rotation.y = e.steerAngle;
    for (const fl of e.handle.flames) {
      fl.visible = e.nitroActive;
      if (e.nitroActive) {
        fl.scale.set(1, 1, (0.9 + Math.random() * 0.6) * 1.45);
      }
    }
    this.animateHeadlightFlares(e.handle, true);

    const absSlip = Math.abs(e.slipAngle);
    if (spd > 6.5 && (absSlip > 0.14 || e.handbrake)) {
      const fwdX = Math.sin(e.heading);
      const fwdZ = Math.cos(e.heading);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const d = CAR_DIMS[e.carId];
      const lx = e.x + fwdX * d.rearWheelZ - rightX * (d.width * 0.44);
      const lz = e.z + fwdZ * d.rearWheelZ - rightZ * (d.width * 0.44);
      const rx = e.x + fwdX * d.rearWheelZ + rightX * (d.width * 0.44);
      const rz = e.z + fwdZ * d.rearWheelZ + rightZ * (d.width * 0.44);

      if (e.hasPrevSkid) {
        this.addSkidSegment(e.lastRearLeftX, e.lastRearLeftZ, lx, lz);
        this.addSkidSegment(e.lastRearRightX, e.lastRearRightZ, rx, rz);
      }
      e.lastRearLeftX = lx;
      e.lastRearLeftZ = lz;
      e.lastRearRightX = rx;
      e.lastRearRightZ = rz;
      e.hasPrevSkid = true;

      if (Math.random() < dt * 16) {
        const size = 0.72 + Math.min(0.85, absSlip * 1.15);
        this.spawnSmoke(lx, 0.25, lz, size);
        this.spawnSmoke(rx, 0.25, rz, size);
      }
    } else {
      e.hasPrevSkid = false;
    }
  }

  private resolvePlayerRemoteSeparation(e: RemoteCarEntry): void {
    const dx = this.player.x - e.x;
    const dz = this.player.z - e.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 2.9;
    if (dist > 0.01 && dist < minDist) {
      const nx = dx / dist;
      const nz = dz / dist;
      const push = (minDist - dist) * 0.65;
      this.player.x += nx * push;
      this.player.z += nz * push;
    }
  }

  private handleCollisionBounce(c: DriftCarState, nx: number, nz: number, overlap: number): void {
    c.x += nx * overlap;
    c.z += nz * overlap;
    const vn = -(c.vx * nx + c.vz * nz);
    if (vn > 0) {
      c.vx += nx * vn * 1.32;
      c.vz += nz * vn * 1.32;
      c.vx *= 0.84;
      c.vz *= 0.84;

      if (vn > 3.8) {
        this.screenShake = Math.min(0.45, vn * 0.04);
        this.spawnSparks(c.x - nx * 0.9, 0.5, c.z - nz * 0.9, 8);
        if (this.wallSoundCooldown <= 0) {
          this.sound.playWallHit(vn / 12);
          this.wallSoundCooldown = 0.28;
        }
        if (vn > 6.2 && c.pendingPoints > 60) {
          c.pendingPoints = 0;
          c.comboMult = 1;
          c.comboTimer = 0;
          c.driftStreakSec = 0;
          this.setFeedback('crash', 'BATIDA!', 'Combo perdido — retome o drift');
        }
      }
    }
  }

  private constrainToOpenWorld(c: DriftCarState): void {
    const carR = 1.35;
    const limit = this.openWorld.boundsHalf - carR;
    if (c.x > limit) this.handleCollisionBounce(c, -1, 0, c.x - limit);
    else if (c.x < -limit) this.handleCollisionBounce(c, 1, 0, -limit - c.x);
    if (c.z > limit) this.handleCollisionBounce(c, 0, -1, c.z - limit);
    else if (c.z < -limit) this.handleCollisionBounce(c, 0, 1, -limit - c.z);

    for (const cc of this.openWorld.circleColliders) {
      const dx = c.x - cc.x;
      const dz = c.z - cc.z;
      const dist = Math.hypot(dx, dz);
      const minR = cc.r + carR;
      if (dist > 0.001 && dist < minR) {
        this.handleCollisionBounce(c, dx / dist, dz / dist, minR - dist);
      }
    }

    for (const bc of this.openWorld.boxColliders) {
      const x0 = bc.minX - carR;
      const x1 = bc.maxX + carR;
      const z0 = bc.minZ - carR;
      const z1 = bc.maxZ + carR;
      if (c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1) {
        const dLeft = c.x - x0;
        const dRight = x1 - c.x;
        const dTop = c.z - z0;
        const dBottom = z1 - c.z;
        const minPen = Math.min(dLeft, dRight, dTop, dBottom);
        if (minPen === dLeft) this.handleCollisionBounce(c, -1, 0, dLeft);
        else if (minPen === dRight) this.handleCollisionBounce(c, 1, 0, dRight);
        else if (minPen === dTop) this.handleCollisionBounce(c, 0, -1, dTop);
        else this.handleCollisionBounce(c, 0, 1, dBottom);
      }
    }
  }

  private getNearestRemotePlayer(): NearbyChallengeTarget | null {
    let best: NearbyChallengeTarget | null = null;
    for (const e of this.remoteCars.values()) {
      const d = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      if (d <= 18 && (!best || d < best.distanceM)) {
        best = { id: e.id, nickname: e.nickname, distanceM: Math.round(d * 10) / 10 };
      }
    }
    return best;
  }

  private updateOpenWorldScoring(dt: number): void {
    const p = this.player;
    const speed = Math.hypot(p.vx, p.vz);
    const absAngleDeg = Math.abs(THREE.MathUtils.radToDeg(p.slipAngle));
    const isDrifting = absAngleDeg >= 12 && speed >= 6.5;

    let minDist = 99;
    for (const e of this.remoteCars.values()) {
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (d < minDist) minDist = d;
    }
    this.tandemDistM = minDist;
    const wasTandem = this.isTandem;
    this.isTandem = isDrifting && minDist <= 12.5;
    if (this.isTandem) {
      p.tandemSeconds += dt;
      if (!wasTandem && this.tandemPingCooldown <= 0) {
        this.sound.playTandemPing();
        this.setFeedback('tandem', 'TANDEM NA CIDADE!', 'Drift próximo ×2');
        this.tandemPingCooldown = 3.2;
      }
    }

    if (isDrifting) {
      if (absAngleDeg > p.maxAngleDeg) p.maxAngleDeg = Math.round(absAngleDeg);
      p.comboTimer = COMBO_DECAY_SEC;
      p.driftStreakSec += dt;
      const newMult = Math.min(8, 1 + Math.floor(p.driftStreakSec / 2.2));
      if (newMult > p.comboMult) {
        p.comboMult = newMult;
        if (p.comboMult > p.maxCombo) p.maxCombo = p.comboMult;
      }
      const tandemBonus = this.isTandem ? 2.0 : 1.0;
      p.pendingPoints += absAngleDeg * (speed / 9.5) * 4.2 * tandemBonus * dt;
    } else if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        this.bankPendingCombo(p);
      }
    }
  }

  private stepAiCar(
    c: DriftCarState,
    dt: number,
    baseSpeed: number,
    latBias: number,
    skill: number,
  ): void {
    const spec = CAR_SPECS[c.carId];
    const nearest = this.track.sampleNearest(c.x, c.z, c.trackIndex);
    c.trackIndex = nearest.index;
    const lookAheadS = (nearest.s + 14) % this.track.length;
    const targetPose = this.track.getPoseAtS(lookAheadS, latBias);
    const dx = targetPose.x - c.x;
    const dz = targetPose.z - c.z;
    const desiredCourse = Math.atan2(dx, dz);

    // Slide sideways dramatically proportional to local curvature!
    const curvAhead = targetPose.curvature;
    const driftTargetSlip = THREE.MathUtils.clamp(curvAhead * 18.0 * (0.65 + skill * 0.55), -0.68, 0.68);
    const targetHeading = desiredCourse + driftTargetSlip;
    const headingErr = normalizeAngle(targetHeading - c.heading);
    c.heading = normalizeAngle(c.heading + headingErr * Math.min(1, dt * 6.5));

    // Speed eases slightly into tighter turns
    const targetSpeed = baseSpeed * (1 - Math.min(0.28, Math.abs(curvAhead) * 9));
    const curSpd = Math.hypot(c.vx, c.vz);
    const spd = THREE.MathUtils.damp(curSpd, targetSpeed, 2.8, dt);

    c.vx = Math.sin(desiredCourse) * spd;
    c.vz = Math.cos(desiredCourse) * spd;
    c.x += c.vx * dt;
    c.z += c.vz * dt;

    c.slipAngle = spd > 6 ? driftTargetSlip : 0;
    c.steerAngle = THREE.MathUtils.damp(c.steerAngle, -c.slipAngle * 0.7, 8, dt);
    c.rollAngle = THREE.MathUtils.damp(c.rollAngle, c.slipAngle * 0.1, 6, dt);
    c.wheelAngle += (spd / Math.max(0.25, spec.wheelRadius)) * dt;
    c.gear = THREE.MathUtils.clamp(Math.floor((spd * 3.6) / 36) + 1, 1, c.stats.gearRatios.length);
    c.rpm = spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * THREE.MathUtils.clamp(0.45 + Math.abs(c.slipAngle) * 0.5 + (spd / 32) * 0.3, 0.3, 0.98);

    // Simulate rival drift score during battle
    if (this.phase === 'racing' && c === this.rival && Math.abs(c.slipAngle) > 0.18) {
      const rate = (Math.abs(c.slipAngle) * 57.3) * (spd / 10) * (1.5 + skill * 1.45);
      c.score += rate * dt;
    }

    this.constrainToTrack(c, false);
  }

  private constrainToTrack(c: DriftCarState, isPlayer: boolean): void {
    const res = this.track.sampleNearest(c.x, c.z, c.trackIndex);
    c.trackIndex = res.index;
    c.trackS = res.s;

    // Lap progression tracking (crossing s = 0 forward)
    const progress = res.s / this.track.length;
    if (c.prevProgress > 0.78 && progress < 0.22) {
      if (isPlayer && this.phase === 'racing') {
        this.bankPendingCombo(c);
        if (c.lap >= this.laps) {
          this.finishBattle();
        } else {
          c.lap += 1;
          this.setFeedback('lap', `VOLTA ${c.lap}/${this.laps}`, c.lap === this.laps ? 'ÚLTIMA VOLTA!' : 'Mantenha o drift!');
          this.sound.playTreeBeep(true);
        }
      } else {
        c.lap += 1;
      }
    }
    c.prevProgress = progress;

    // Wall collision clamping with bounce & sparks
    const maxLat = this.track.wallOffset - 1.25;
    if (Math.abs(res.lat) > maxLat) {
      const sign = Math.sign(res.lat);
      const overlap = Math.abs(res.lat) - maxLat;
      c.x -= res.nx * sign * overlap;
      c.z -= res.nz * sign * overlap;

      const vn = c.vx * res.nx * sign + c.vz * res.nz * sign;
      if (vn > 0) {
        c.vx -= res.nx * sign * vn * 1.32;
        c.vz -= res.nz * sign * vn * 1.32;
        c.vx *= 0.84;
        c.vz *= 0.84;

        if (isPlayer && vn > 3.8 && this.phase === 'racing') {
          this.screenShake = Math.min(0.45, vn * 0.04);
          this.spawnSparks(c.x + res.nx * sign * 0.9, 0.5, c.z + res.nz * sign * 0.9, 8);
          if (this.wallSoundCooldown <= 0) {
            this.sound.playWallHit(vn / 12);
            this.wallSoundCooldown = 0.28;
          }
          // Heavy hit drops unbanked combo!
          if (vn > 6.0 && c.pendingPoints > 60) {
            c.pendingPoints = 0;
            c.comboMult = 1;
            c.comboTimer = 0;
            c.driftStreakSec = 0;
            this.setFeedback('crash', 'BATIDA!', 'Combo perdido — retome o drift');
          }
        }
      }
    }
  }

  private resolveCarToCarSeparation(): void {
    const dx = this.player.x - this.rival.x;
    const dz = this.player.z - this.rival.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 2.9;
    if (dist > 0.01 && dist < minDist) {
      const nx = dx / dist;
      const nz = dz / dist;
      const push = (minDist - dist) * 0.55;
      this.player.x += nx * push;
      this.player.z += nz * push;
      this.rival.x -= nx * push * 0.45;
      this.rival.z -= nz * push * 0.45;
    }
  }

  private updateTandemAndScoring(dt: number): void {
    const p = this.player;
    const r = this.rival;
    const speed = Math.hypot(p.vx, p.vz);
    const absAngleDeg = Math.abs(THREE.MathUtils.radToDeg(p.slipAngle));
    const isDrifting = absAngleDeg >= 12 && speed >= 6.5;

    // Proximity tandem check (both sliding near each other!)
    this.tandemDistM = Math.hypot(p.x - r.x, p.z - r.z);
    const wasTandem = this.isTandem;
    this.isTandem = isDrifting && this.tandemDistM <= 11.5;
    if (this.isTandem) {
      p.tandemSeconds += dt;
      if (!wasTandem && this.tandemPingCooldown <= 0) {
        this.sound.playTandemPing();
        this.setFeedback('tandem', 'TANDEM!', 'Proximidade bônus ×2');
        this.tandemPingCooldown = 3.2;
      }
    }

    // Clipping zone detection
    const res = this.track.sampleNearest(p.x, p.z, p.trackIndex);
    let insideClipId = 0;
    if (isDrifting) {
      for (const zone of this.track.clippingZones) {
        const inS =
          zone.startS <= zone.endS
            ? res.s >= zone.startS && res.s <= zone.endS
            : res.s >= zone.startS || res.s <= zone.endS;
        if (inS && res.lat >= zone.minLat && res.lat <= zone.maxLat) {
          insideClipId = zone.id;
          if (p.lastClipIdHit !== zone.id || p.lastClipLap !== p.lap) {
            p.lastClipIdHit = zone.id;
            p.lastClipLap = p.lap;
            p.clippingHits += 1;
            const bonus = 450 * p.comboMult;
            p.pendingPoints += bonus;
            p.comboTimer = COMBO_DECAY_SEC;
            this.sound.playClippingPing();
            this.setFeedback('clipping', 'CLIPPING ZONE!', `+${bonus} pts`);
          }
          break;
        }
      }
    }
    this.activeClipId = insideClipId;

    if (isDrifting) {
      if (absAngleDeg > p.maxAngleDeg) p.maxAngleDeg = Math.round(absAngleDeg);
      p.comboTimer = COMBO_DECAY_SEC;
      p.driftStreakSec += dt;
      // Escalate multiplier smoothly up to x8
      const newMult = Math.min(8, 1 + Math.floor(p.driftStreakSec / 2.2));
      if (newMult > p.comboMult) {
        p.comboMult = newMult;
        if (p.comboMult > p.maxCombo) p.maxCombo = p.comboMult;
      }
      const tandemBonus = this.isTandem ? 2.0 : 1.0;
      const pts = absAngleDeg * (speed / 9.5) * 4.2 * tandemBonus * dt;
      p.pendingPoints += pts;
    } else if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        this.bankPendingCombo(p);
      }
    }
  }

  private bankPendingCombo(c: DriftCarState): void {
    if (c.pendingPoints > 25) {
      const gained = Math.round(c.pendingPoints * c.comboMult);
      c.score += gained;
      if (gained >= 350) {
        this.setFeedback('combo', `+${gained.toLocaleString('pt-BR')} PTS`, `Combo ×${c.comboMult} confirmado`);
        this.sound.playComboBank(c.comboMult);
      }
    }
    c.pendingPoints = 0;
    c.comboMult = 1;
    c.comboTimer = 0;
    c.driftStreakSec = 0;
  }

  private finishBattle(): void {
    if (this.phase === 'finished' || this.phase === 'waiting_opponent') return;
    this.bankPendingCombo(this.player);
    this.resetInputs();

    if (this.isOnlineBattle) {
      this.phase = 'waiting_opponent';
      this.setFeedback('lap', 'LINHA DE CHEGADA!', 'Aguardando adversário finalizar...');
      this.onlineBattleFinishCb?.({
        score: Math.round(this.player.score),
        maxCombo: this.player.maxCombo,
        maxAngleDeg: Math.round(this.player.maxAngleDeg),
        tandemSeconds: Math.round(this.player.tandemSeconds * 10) / 10,
        clippingHits: this.player.clippingHits,
        elapsedTime: this.elapsedTime,
      });
      this.emitHud();
      return;
    }

    this.phase = 'finished';
    const pScore = Math.round(this.player.score);
    const rScore = Math.round(this.rival.score);
    const won = pScore >= rScore;
    this.sound.playFinish(won);

    const rawResult: DriftResult = {
      isOnline: false,
      won,
      laps: this.laps,
      opponentName: this.rivalPreset.name,
      opponentTitle: this.rivalPreset.title,
      rival: this.rivalPreset,
      playerScore: pScore,
      rivalScore: rScore,
      maxCombo: this.player.maxCombo,
      maxAngleDeg: Math.round(this.player.maxAngleDeg),
      tandemSeconds: Math.round(this.player.tandemSeconds * 10) / 10,
      clippingHits: this.player.clippingHits,
      elapsedTime: this.elapsedTime,
      baseReward: 0,
      bonusTandem: 0,
      bonusCombo: 0,
      bonusRecord: 0,
      totalReward: 0,
      isNewRecord: false,
      previousRecord: null,
      unlockedNextTier: false,
    };
    this.onFinish(rawResult);
  }

  private syncCarVisuals(handle: Car3DHandle, state: DriftCarState, dt: number, isPlayer: boolean): void {
    handle.group.position.set(state.x, 0, state.z);
    handle.group.rotation.y = state.heading;

    handle.bodyGroup.rotation.z = state.rollAngle;
    handle.bodyGroup.rotation.x = state.pitchAngle;

    // Spin all 4 wheels + visibly steer/counter-steer front wheel pivots!
    for (const w of handle.wheels) {
      w.rotation.x = state.wheelAngle;
    }
    for (const fp of handle.frontWheelPivots) {
      fp.rotation.y = state.steerAngle;
    }

    // Nitro flames
    const showFlames = state.nitroActive || state.backfireTimer > 0;
    for (const fl of handle.flames) {
      fl.visible = showFlames;
      if (showFlames) {
        const s = 0.8 + Math.random() * 0.65;
        fl.scale.set(1, 1, s * (state.nitroActive ? 1.55 : 0.9));
      }
    }
    state.backfireTimer = Math.max(0, state.backfireTimer - dt);

    // Emit billowing white tire smoke & persistent rubber skid marks when drifting!
    const absSlip = Math.abs(state.slipAngle);
    const speed = Math.hypot(state.vx, state.vz);
    const slidingHard = speed > 6.5 && (absSlip > 0.14 || (isPlayer && this.input.handbrake));

    if (slidingHard) {
      const fwdX = Math.sin(state.heading);
      const fwdZ = Math.cos(state.heading);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const d = CAR_DIMS[state.carId];
      const rearDist = d.rearWheelZ;
      const halfAxle = d.width * 0.44;

      const lx = state.x + fwdX * rearDist - rightX * halfAxle;
      const lz = state.z + fwdZ * rearDist - rightZ * halfAxle;
      const rx = state.x + fwdX * rearDist + rightX * halfAxle;
      const rz = state.z + fwdZ * rearDist + rightZ * halfAxle;

      if (state.hasPrevSkid) {
        this.addSkidSegment(state.lastRearLeftX, state.lastRearLeftZ, lx, lz);
        this.addSkidSegment(state.lastRearRightX, state.lastRearRightZ, rx, rz);
      }
      state.lastRearLeftX = lx;
      state.lastRearLeftZ = lz;
      state.lastRearRightX = rx;
      state.lastRearRightZ = rz;
      state.hasPrevSkid = true;

      this.smokeAccum += dt * (isPlayer ? 28 : 16);
      if (this.smokeAccum >= 1) {
        this.smokeAccum = 0;
        const size = 0.72 + Math.min(0.85, absSlip * 1.15);
        this.spawnSmoke(lx, 0.25, lz, size);
        this.spawnSmoke(rx, 0.25, rz, size);
      }
    } else {
      state.hasPrevSkid = false;
    }

    this.animateHeadlightFlares(handle, true);
  }

  private addSkidSegment(x0: number, z0: number, x1: number, z1: number): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.12 || len > 5.0) return;

    _skidPos.set((x0 + x1) * 0.5, 0.025, (z0 + z1) * 0.5);
    _skidQuat.setFromAxisAngle(_upAxis, Math.atan2(dx, dz));
    _skidScale.set(1, 1, len * 1.06);
    _dummyMatrix.compose(_skidPos, _skidQuat, _skidScale);
    this.skidMesh.setMatrixAt(this.skidCursor, _dummyMatrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidCursor = (this.skidCursor + 1) % MAX_SKID_MARKS;
  }

  private spawnSmoke(x: number, y: number, z: number, scale: number): void {
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (!s.mesh.visible) {
        s.mesh.visible = true;
        s.mesh.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25);
        s.vx = (Math.random() - 0.5) * 1.1;
        s.vy = 1.05 + Math.random() * 1.0;
        s.vz = (Math.random() - 0.5) * 1.1;
        s.life = 0;
        s.maxLife = 0.72 + Math.random() * 0.35;
        s.startScale = scale;
        s.mesh.scale.setScalar(scale * 0.7);
        return;
      }
    }
  }

  private spawnSparks(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.sparkPool.length && spawned < count; i++) {
      const sp = this.sparkPool[i];
      if (!sp.mesh.visible) {
        sp.mesh.visible = true;
        sp.mesh.position.set(x, y, z);
        sp.vx = (Math.random() - 0.5) * 9;
        sp.vy = 2.5 + Math.random() * 4.5;
        sp.vz = (Math.random() - 0.5) * 9;
        sp.life = 0;
        sp.maxLife = 0.25 + Math.random() * 0.2;
        spawned++;
      }
    }
  }

  private updateFxPools(dt: number): void {
    for (const s of this.smokePool) {
      if (!s.mesh.visible) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.mesh.visible = false;
        continue;
      }
      const t = s.life / s.maxLife;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(s.startScale * (0.75 + t * 2.15));
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.44;
    }

    for (const sp of this.sparkPool) {
      if (!sp.mesh.visible) continue;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 14 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
    }
  }

  private animateHeadlightFlares(handle: Car3DHandle, onTrack: boolean): void {
    for (const f of handle.headlightFlares) {
      const pulse = 0.94 + Math.sin(this.totalTime * 6.5 + f.phaseOffset) * 0.08;
      f.main.scale.setScalar(f.baseMainScale * pulse * (onTrack ? 1.1 : 1));
      f.glint.scale.setScalar(f.baseGlintScale * pulse);
      (f.main.material as THREE.SpriteMaterial).opacity = f.baseMainOpacity * (onTrack ? 1.0 : 0.85);
      (f.glint.material as THREE.SpriteMaterial).opacity = f.baseGlintOpacity;
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const speed = Math.hypot(p.vx, p.vz);

    if (this.screenMode === 'menu') {
      // Sweeping low broadcast camera tracking the drifting pair live!
      const midX = (p.x + this.rival.x) * 0.5;
      const midZ = (p.z + this.rival.z) * 0.5;
      const orbitA = this.totalTime * 0.22;
      _camPos.set(midX + Math.sin(orbitA) * 14.5, 4.4, midZ + Math.cos(orbitA) * 14.5);
      _camLook.set(midX, 0.9, midZ);
      this.camSmoothedPos.lerp(_camPos, 1 - Math.exp(-3.2 * dt));
      this.camSmoothedLook.lerp(_camLook, 1 - Math.exp(-5 * dt));
      this.camera.position.copy(this.camSmoothedPos);
      this.camera.lookAt(this.camSmoothedLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Blend chase angle between car heading and velocity direction so car's drift angle shines!
    const velDir = speed > 4.5 ? Math.atan2(p.vx, p.vz) : p.heading;
    const angleDiff = normalizeAngle(p.heading - velDir);
    const camDir = normalizeAngle(velDir + angleDiff * 0.34);
    const backX = Math.sin(camDir);
    const backZ = Math.cos(camDir);

    let targetFov = 58 + Math.min(10, speed * 0.25) + (p.nitroActive ? 5 : 0);

    if (this.cameraMode === 'hood') {
      const fX = Math.sin(p.heading);
      const fZ = Math.cos(p.heading);
      _camPos.set(p.x + fX * 0.9, 1.24, p.z + fZ * 0.9);
      _camLook.set(p.x + fX * 18, 1.02, p.z + fZ * 18);
      this.camSmoothedPos.copy(_camPos);
      this.camSmoothedLook.copy(_camLook);
      targetFov = 64 + Math.min(9, speed * 0.22) + (p.nitroActive ? 6 : 0);
    } else if (this.cameraMode === 'chase_far') {
      _camPos.set(p.x - backX * 10.8, 4.45, p.z - backZ * 10.8);
      _camLook.set(p.x + backX * 5.2, 1.0, p.z + backZ * 5.2);
      this.camSmoothedPos.lerp(_camPos, 1 - Math.exp(-11 * dt));
      this.camSmoothedLook.lerp(_camLook, 1 - Math.exp(-14 * dt));
      targetFov = 62 + Math.min(11, speed * 0.26) + (p.nitroActive ? 5 : 0);
    } else {
      // chase_near
      _camPos.set(p.x - backX * 6.4, 2.7, p.z - backZ * 6.4);
      _camLook.set(p.x + backX * 4.5, 1.05, p.z + backZ * 4.5);
      this.camSmoothedPos.lerp(_camPos, 1 - Math.exp(-13 * dt));
      this.camSmoothedLook.lerp(_camLook, 1 - Math.exp(-16 * dt));
    }

    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    this.camera.position.set(this.camSmoothedPos.x + shakeX, this.camSmoothedPos.y + shakeY, this.camSmoothedPos.z);
    this.camera.lookAt(this.camSmoothedLook);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    const p = this.player;
    const r = this.rival;
    const isOpen = this.screenMode === 'open_world';
    const pMap = isOpen ? this.openWorld.mapToMinimap(p.x, p.z) : this.track.mapToMinimap(p.x, p.z);
    const rMap = isOpen ? { mx: 50, my: 50 } : this.track.mapToMinimap(r.x, r.z);
    const remoteMapDots: MinimapDot[] = isOpen
      ? Array.from(this.remoteCars.values()).map((e) => {
          const pos = this.openWorld.mapToMinimap(e.x, e.z);
          return { id: e.id, x: pos.mx, y: pos.my, isDrifting: e.isDrifting };
        })
      : [];
    const nearbyTarget = isOpen ? this.getNearestRemotePlayer() : null;

    const absAngleDeg = Math.round(Math.abs(THREE.MathUtils.radToDeg(p.slipAngle)));
    const totalPlayerScore = Math.round(p.score + p.pendingPoints * p.comboMult);
    const totalRivalScore = Math.round(r.score);

    this.onHudUpdate({
      mode: isOpen ? 'open_world' : 'circuit',
      isOnlineBattle: this.isOnlineBattle,
      opponentName: this.isOnlineBattle ? this.onlineOpponentName : this.rivalPreset.name,
      phase: this.phase,
      laps: this.laps,
      currentLap: Math.min(this.laps, p.lap),
      countdownStep: this.countdownStep,
      elapsedTime: this.elapsedTime,
      playerScore: Math.round(p.score),
      rivalScore: totalRivalScore,
      pendingPoints: Math.round(p.pendingPoints),
      comboMult: p.comboMult,
      comboTimerNorm: Math.max(0, Math.min(1, p.comboTimer / COMBO_DECAY_SEC)),
      driftAngleDeg: absAngleDeg,
      isDrifting: absAngleDeg >= 12 && Math.hypot(p.vx, p.vz) >= 6.5,
      isTandem: this.isTandem,
      tandemDistanceM: Math.round(this.tandemDistM * 10) / 10,
      playerSpeedKmh: Math.round(Math.hypot(p.vx, p.vz) * 3.6),
      playerRpm: Math.round(p.rpm),
      playerRedline: CAR_SPECS[p.carId].redlineRpm,
      playerMaxRpm: CAR_SPECS[p.carId].maxRpm,
      playerGear: p.gear,
      playerTotalGears: p.stats.gearRatios.length,
      nitroCharge: p.nitroCharge,
      nitroActive: p.nitroActive,
      handbrakeActive: this.input.handbrake,
      playerMapX: pMap.mx,
      playerMapY: pMap.my,
      playerMapHeading: p.heading,
      rivalMapX: rMap.mx,
      rivalMapY: rMap.my,
      remoteMapDots,
      nearbyTarget,
      clippingHits: p.clippingHits,
      maxCombo: p.maxCombo,
      maxAngleDeg: Math.round(p.maxAngleDeg),
      feedback: this.feedback,
      winning: totalPlayerScore >= totalRivalScore,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onBoundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onBoundContextRestored);
    this.renderer.domElement.removeEventListener('pointerdown', this.onBoundPointerDown);
    window.removeEventListener('pointermove', this.onBoundPointerMove);
    window.removeEventListener('pointerup', this.onBoundPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.onBoundWheel);

    this.clearRemotePlayers();
    this.clearRivalNameplate();
    this.playerTrackCar?.dispose();
    this.rivalTrackCar?.dispose();
    this.garageCar?.dispose();
    this.driftWorld.dispose();
    this.openWorld.dispose();
    this.garageWorld.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.smokePool.forEach((s) => (s.mesh.material as THREE.Material).dispose());
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
