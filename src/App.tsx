import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Play,
  Swords,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { GarageCategory, GarageDrawer } from './components/GarageDrawer';
import { RaceHud } from './components/RaceHud';
import { ResultsModal } from './components/ResultsModal';
import { RotateOverlay } from './components/RotateOverlay';
import {
  CAR_ORDER,
  CAR_SPECS,
  RIVALS,
  UPGRADE_CATEGORIES,
  computeCarStats,
  createDefaultUpgrades,
  createDefaultVisual,
  formatMoney,
  formatScore,
} from './game/catalog';
import { DriftGameEngine, OnlineBattleFinishPayload } from './game/engine3d';
import {
  ChallengeInvite,
  PlayerProfilePayload,
  RemotePlayerSnapshot,
  RoomKind,
  ServerWsMessage,
  sanitizeNickname,
  sanitizeRoomCode,
} from './game/multiplayerTypes';
import { ConnectionStatus, MultiplayerClient } from './game/netClient';
import { loadSave, persistSave } from './game/storage';
import {
  CameraMode,
  CarId,
  DriftHudSnapshot,
  DriftLaps,
  DriftOpponentType,
  DriftResult,
  MechanicalUpgrades,
  PlayCategory,
  PlayerSave,
  ScreenMode,
  VisualCustomization,
} from './game/types';
import { useFullscreen } from './hooks/useFullscreen';

const INITIAL_HUD: DriftHudSnapshot = {
  mode: 'circuit',
  isOnlineBattle: false,
  opponentName: RIVALS[0].name,
  phase: 'idle',
  laps: 2,
  currentLap: 1,
  countdownStep: 0,
  elapsedTime: 0,
  playerScore: 0,
  rivalScore: 0,
  pendingPoints: 0,
  comboMult: 1,
  comboTimerNorm: 0,
  driftAngleDeg: 0,
  isDrifting: false,
  isTandem: false,
  tandemDistanceM: 99,
  playerSpeedKmh: 0,
  playerRpm: 900,
  playerRedline: 6000,
  playerMaxRpm: 6600,
  playerGear: 1,
  playerTotalGears: 4,
  nitroCharge: 0,
  nitroActive: false,
  handbrakeActive: false,
  playerMapX: 50,
  playerMapY: 50,
  playerMapHeading: 0,
  rivalMapX: 50,
  rivalMapY: 50,
  remoteMapDots: [],
  nearbyTarget: null,
  clippingHits: 0,
  maxCombo: 1,
  maxAngleDeg: 0,
  feedback: { kind: 'none', label: '', seq: 0 },
  winning: true,
};

function buildProfilePayload(s: PlayerSave): PlayerProfilePayload {
  const owned = s.ownedCars[s.selectedCarId]!;
  return {
    nickname: sanitizeNickname(s.nickname),
    carId: s.selectedCarId,
    visual: owned.visual,
    upgrades: owned.upgrades,
  };
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DriftGameEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);
  const saveRef = useRef<PlayerSave>(loadSave());
  const hudRef = useRef<DriftHudSnapshot>(INITIAL_HUD);
  const onlinePlayerIdRef = useRef<string | null>(null);
  const roomPlayersRef = useRef<RemotePlayerSnapshot[]>([]);
  const lastLeaderboardSyncRef = useRef<number>(0);
  const activeBattleRef = useRef<{
    battleId: string;
    laps: DriftLaps;
    opponent: RemotePlayerSnapshot;
    returnRoom: { kind: RoomKind; roomCode: string } | null;
  } | null>(null);

  const inputFlagsRef = useRef({
    left: false,
    right: false,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  });

  const [save, setSave] = useState<PlayerSave>(() => saveRef.current);
  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [playCategory, setPlayCategory] = useState<PlayCategory>('open_world');
  const [driftOpponent, setDriftOpponent] = useState<DriftOpponentType>('bot');
  const [roomKind, setRoomKind] = useState<RoomKind>('public');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [garageTab, setGarageTab] = useState<GarageCategory>('cars');
  const [browsedCarId, setBrowsedCarId] = useState<CarId>(() => saveRef.current.selectedCarId);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase_near');
  const [hud, setHud] = useState<DriftHudSnapshot>(INITIAL_HUD);
  const [minimapPath, setMinimapPath] = useState<string>('');
  const [lastResult, setLastResult] = useState<DriftResult | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dismissedRotate, setDismissedRotate] = useState(false);

  // Multiplayer UI state
  const [netStatus, setNetStatus] = useState<ConnectionStatus>('disconnected');
  const [isJoiningOpenWorld, setIsJoiningOpenWorld] = useState(false);
  const [isSearchingMatch, setIsSearchingMatch] = useState(false);
  const [roomInfo, setRoomInfo] = useState<{ code: string; kind: RoomKind } | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RemotePlayerSnapshot[]>([]);
  const [incomingChallenge, setIncomingChallenge] = useState<ChallengeInvite | null>(null);
  const [outgoingChallengeTarget, setOutgoingChallengeTarget] = useState<string | null>(null);
  const [challengeNotice, setChallengeNotice] = useState<string | null>(null);
  const [rematchWaiting, setRematchWaiting] = useState(false);
  const [returnRoom, setReturnRoom] = useState<{ kind: RoomKind; roomCode: string } | null>(null);
  const [netToast, setNetToast] = useState<string | null>(null);

  const {
    isFullscreen,
    isPortraitMobile,
    enterFullscreenLandscape,
    toggleFullscreen,
  } = useFullscreen();

  const showToast = useCallback((msg: string) => {
    setNetToast(msg);
    window.setTimeout(() => {
      setNetToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const showChallengeNotice = useCallback((msg: string) => {
    setChallengeNotice(msg);
    window.setTimeout(() => {
      setChallengeNotice((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const commitSave = useCallback((updater: (prev: PlayerSave) => PlayerSave) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  const syncEngineInputs = useCallback(() => {
    const f = inputFlagsRef.current;
    engineRef.current?.setInput({
      steer: (f.left ? 1 : 0) - (f.right ? 1 : 0),
      throttle: f.throttle,
      brake: f.brake,
      handbrake: f.handbrake,
      nitro: f.nitro,
    });
  }, []);

  const clearInputs = useCallback(() => {
    inputFlagsRef.current = {
      left: false,
      right: false,
      throttle: false,
      brake: false,
      handbrake: false,
      nitro: false,
    };
    engineRef.current?.resetInputs();
  }, []);

  const finalizeAndSaveResult = useCallback(
    (raw: DriftResult) => {
      const curSave = saveRef.current;
      const owned = curSave.ownedCars[curSave.selectedCarId]!;
      const prevRec = owned.bestDriftScore;
      const isNewRecord = prevRec === null || raw.playerScore > prevRec;

      const basePool = raw.isOnline
        ? raw.laps === 2
          ? 1800
          : 2500
        : raw.laps === 2
        ? raw.rival?.reward2Laps ?? 1400
        : raw.rival?.reward3Laps ?? 2000;
      const baseReward = raw.won ? basePool : Math.round(basePool * 0.35);
      const bonusTandem = Math.round(raw.tandemSeconds * 45);
      const bonusCombo = raw.maxCombo >= 3 ? raw.maxCombo * 120 : 0;
      const bonusRecord = isNewRecord && raw.playerScore > 0 ? 350 : 0;
      const totalReward = baseReward + bonusTandem + bonusCombo + bonusRecord;

      const unlockedNextTier =
        !raw.isOnline &&
        raw.won &&
        raw.rival !== undefined &&
        raw.rival.tier === curSave.maxUnlockedTier &&
        curSave.maxUnlockedTier < RIVALS.length - 1;

      const finalized: DriftResult = {
        ...raw,
        baseReward,
        bonusTandem,
        bonusCombo,
        bonusRecord,
        totalReward,
        isNewRecord,
        previousRecord: prevRec,
        unlockedNextTier,
      };

      commitSave((prev) => {
        const car = prev.ownedCars[prev.selectedCarId]!;
        const bestDriftScore =
          car.bestDriftScore === null || raw.playerScore > car.bestDriftScore
            ? raw.playerScore
            : car.bestDriftScore;

        return {
          ...prev,
          money: prev.money + totalReward,
          wins: prev.wins + (raw.won ? 1 : 0),
          races: prev.races + 1,
          maxUnlockedTier: unlockedNextTier ? prev.maxUnlockedTier + 1 : prev.maxUnlockedTier,
          ownedCars: {
            ...prev.ownedCars,
            [prev.selectedCarId]: {
              ...car,
              bestDriftScore,
            },
          },
        };
      });

      setLastResult(finalized);
      setScreen('results');
    },
    [commitSave],
  );

  // Initialize Three.js Drift Engine & WebSocket Multiplayer Client once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const handleHud = (snap: DriftHudSnapshot) => {
      hudRef.current = snap;
      setHud(snap);
    };

    const engine = new DriftGameEngine(el, handleHud, finalizeAndSaveResult, setContextLost);
    engineRef.current = engine;
    setMinimapPath(engine.getTrackMinimapPath());

    engine.setOnlineBattleFinishCallback((payload: OnlineBattleFinishPayload) => {
      netRef.current?.send({
        type: 'battle:finish',
        ...payload,
      });
    });

    const initSave = saveRef.current;
    const initOwned = initSave.ownedCars[initSave.selectedCarId]!;
    engine.setMuted(initSave.muted);
    engine.setLaps(initSave.selectedLaps);
    engine.setPlayerCar(initSave.selectedCarId, initOwned.visual, initOwned.upgrades);
    engine.setRival(RIVALS[initSave.selectedTier] ?? RIVALS[0]);
    engine.setScreenMode('menu');

    const net = new MultiplayerClient(
      (msg: ServerWsMessage) => {
        switch (msg.type) {
          case 'welcome': {
            onlinePlayerIdRef.current = msg.playerId;
            engineRef.current?.setLocalPlayerId(msg.playerId);
            break;
          }

          case 'open_world:init': {
            activeBattleRef.current = null;
            setIsJoiningOpenWorld(false);
            setIsSearchingMatch(false);
            setRematchWaiting(false);
            setIncomingChallenge(null);
            setOutgoingChallengeTarget(null);
            setLastResult(null);
            setReturnRoom(null);
            setRoomInfo({ code: msg.roomCode, kind: msg.kind });
            roomPlayersRef.current = msg.players;
            setRoomPlayers(msg.players);

            clearInputs();
            const cur = saveRef.current;
            const owned = cur.ownedCars[cur.selectedCarId]!;
            engineRef.current?.setPlayerCar(cur.selectedCarId, owned.visual, owned.upgrades);
            engineRef.current?.syncOpenWorldPlayers(msg.players);
            setScreen('open_world');
            engineRef.current?.enterOpenWorld();
            break;
          }

          case 'player:joined': {
            const next = [
              ...roomPlayersRef.current.filter((p) => p.id !== msg.player.id),
              msg.player,
            ];
            roomPlayersRef.current = next;
            setRoomPlayers(next);
            engineRef.current?.upsertRemotePlayer(msg.player);
            break;
          }

          case 'player:left': {
            const next = roomPlayersRef.current.filter((p) => p.id !== msg.playerId);
            roomPlayersRef.current = next;
            setRoomPlayers(next);
            engineRef.current?.removeRemotePlayer(msg.playerId);
            break;
          }

          case 'player:updated': {
            const next = roomPlayersRef.current.map((p) =>
              p.id === msg.player.id ? msg.player : p,
            );
            roomPlayersRef.current = next;
            setRoomPlayers(next);
            engineRef.current?.upsertRemotePlayer(msg.player);
            break;
          }

          case 'room:states': {
            engineRef.current?.applyRoomMotionStates(msg.players);
            if (roomPlayersRef.current.length > 0) {
              const map = new Map(msg.players.map((s) => [s.id, s]));
              roomPlayersRef.current = roomPlayersRef.current.map((rp) => {
                const st = map.get(rp.id);
                return st ? { ...rp, ...st } : rp;
              });
              const now = performance.now();
              if (now - lastLeaderboardSyncRef.current > 280) {
                lastLeaderboardSyncRef.current = now;
                setRoomPlayers([...roomPlayersRef.current]);
              }
            }
            break;
          }

          case 'match:searching': {
            setIsSearchingMatch(true);
            break;
          }

          case 'match:cancelled': {
            setIsSearchingMatch(false);
            break;
          }

          case 'challenge:received': {
            setIncomingChallenge(msg.challenge);
            engineRef.current?.sound.playTandemPing();
            break;
          }

          case 'challenge:sent': {
            setOutgoingChallengeTarget(msg.targetNickname);
            break;
          }

          case 'challenge:status': {
            setOutgoingChallengeTarget(null);
            setIncomingChallenge((cur) => (cur && cur.id === msg.challengeId ? null : cur));
            showChallengeNotice(msg.message);
            break;
          }

          case 'battle:start': {
            setIsSearchingMatch(false);
            setIncomingChallenge(null);
            setOutgoingChallengeTarget(null);
            setRematchWaiting(false);
            setRoomInfo(null);
            setRoomPlayers([]);
            roomPlayersRef.current = [];
            engineRef.current?.clearRemotePlayers();

            activeBattleRef.current = {
              battleId: msg.battleId,
              laps: msg.laps,
              opponent: msg.opponent,
              returnRoom: msg.returnRoom,
            };
            setReturnRoom(msg.returnRoom);
            setLastResult(null);
            clearInputs();

            const cur = saveRef.current;
            const owned = cur.ownedCars[cur.selectedCarId]!;
            engineRef.current?.setPlayerCar(cur.selectedCarId, owned.visual, owned.upgrades);
            setScreen('racing');
            engineRef.current?.startOnlineBattle(msg.slot, msg.laps, msg.opponent);
            break;
          }

          case 'battle:finish_result': {
            const battle = activeBattleRef.current;
            if (!battle || battle.battleId !== msg.battleId) return;
            engineRef.current?.markOnlineBattleFinished();
            clearInputs();

            const myId = onlinePlayerIdRef.current;
            const me = msg.players.find((p) => p.id === myId) ?? msg.players[0];
            const opp = msg.players.find((p) => p.id !== myId) ?? msg.players[1];
            const won =
              msg.reason === 'opponent_left'
                ? true
                : msg.winnerId !== null
                ? msg.winnerId === myId
                : me.score >= opp.score;

            engineRef.current?.sound.playFinish(won);

            finalizeAndSaveResult({
              isOnline: true,
              won,
              laps: battle.laps,
              opponentName: opp.nickname,
              opponentTitle: 'Piloto Online',
              playerScore: me.score,
              rivalScore: opp.score,
              maxCombo: me.maxCombo,
              maxAngleDeg: me.maxAngleDeg,
              tandemSeconds: me.tandemSeconds,
              clippingHits: me.clippingHits,
              elapsedTime: me.elapsedTime,
              baseReward: 0,
              bonusTandem: 0,
              bonusCombo: 0,
              bonusRecord: 0,
              totalReward: 0,
              isNewRecord: false,
              previousRecord: null,
              unlockedNextTier: false,
              opponentDisconnected: msg.reason === 'opponent_left',
            });
            break;
          }

          case 'battle:rematch_waiting': {
            if (msg.fromId === onlinePlayerIdRef.current) {
              setRematchWaiting(true);
            } else {
              showToast('O adversário pediu revanche!');
            }
            break;
          }

          case 'error': {
            setIsJoiningOpenWorld(false);
            setIsSearchingMatch(false);
            showToast(msg.message);
            break;
          }
        }
      },
      (status, pid) => {
        setNetStatus(status);
        onlinePlayerIdRef.current = pid;
        engineRef.current?.setLocalPlayerId(pid);
      },
    );
    netRef.current = net;

    return () => {
      net.dispose();
      netRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [clearInputs, finalizeAndSaveResult, showChallengeNotice, showToast]);

  // Keep menu/garage background music strictly synced with current screen
  useEffect(() => {
    const eligible = screen === 'menu' || screen === 'garage';
    engineRef.current?.sound.setMusicAllowed(eligible, true);
  }, [screen]);

  // Pause menu/garage music when browser tab is hidden and unlock audio on first gesture
  useEffect(() => {
    const handleVisibility = () => {
      engineRef.current?.sound.setTabHidden(document.hidden);
    };
    const handleGestureUnlock = () => {
      engineRef.current?.sound.unlock();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('keydown', handleGestureUnlock);
    };
  }, []);

  // 20 Hz motion transmitter while in Open World or Online 1v1 Battle
  useEffect(() => {
    const isOnlineSession =
      screen === 'open_world' || (screen === 'racing' && activeBattleRef.current !== null);
    if (!isOnlineSession) return;

    const timer = window.setInterval(() => {
      const payload = engineRef.current?.getLocalMotionPayload();
      if (payload) {
        netRef.current?.send({ type: 'player:state', ...payload });
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [screen]);

  // Push updated car/nickname profile to server whenever changed
  useEffect(() => {
    if (netStatus === 'connected') {
      netRef.current?.send({
        type: 'player:profile',
        profile: buildProfilePayload(save),
      });
    }
  }, [save.nickname, save.selectedCarId, save.ownedCars, netStatus]);

  const previewCarOnStage = useCallback((id: CarId) => {
    const owned = saveRef.current.ownedCars[id];
    if (owned) {
      engineRef.current?.setPlayerCar(id, owned.visual, owned.upgrades);
    } else {
      engineRef.current?.setPlayerCar(id, createDefaultVisual(id), createDefaultUpgrades());
    }
  }, []);

  const browseCar = useCallback(
    (id: CarId) => {
      engineRef.current?.sound.playClick();
      setBrowsedCarId(id);
      previewCarOnStage(id);
      if (saveRef.current.ownedCars[id]) {
        commitSave((prev) => ({ ...prev, selectedCarId: id }));
      }
    },
    [commitSave, previewCarOnStage],
  );

  const browsePrevCar = useCallback(() => {
    const idx = CAR_ORDER.indexOf(browsedCarId);
    const nextIdx = (idx - 1 + CAR_ORDER.length) % CAR_ORDER.length;
    browseCar(CAR_ORDER[nextIdx]);
  }, [browsedCarId, browseCar]);

  const browseNextCar = useCallback(() => {
    const idx = CAR_ORDER.indexOf(browsedCarId);
    const nextIdx = (idx + 1) % CAR_ORDER.length;
    browseCar(CAR_ORDER[nextIdx]);
  }, [browsedCarId, browseCar]);

  const cycleCamera = useCallback(() => {
    engineRef.current?.sound.playClick();
    setCameraMode((prev) => {
      const order: CameraMode[] = ['chase_near', 'chase_far', 'hood'];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const joinOpenWorldRoom = useCallback(
    (kindOverride?: RoomKind, codeOverride?: string) => {
      const k = kindOverride ?? roomKind;
      const code = sanitizeRoomCode(codeOverride ?? roomCodeInput);
      if (k === 'private' && !code) {
        showToast('Digite um código de sala (ex: DRIFT1) para sala privada.');
        return;
      }
      engineRef.current?.sound.unlock();
      engineRef.current?.sound.playClick();
      setIsSearchingMatch(false);
      setIsJoiningOpenWorld(true);
      netRef.current?.connect(buildProfilePayload(saveRef.current), {
        type: 'open_world:join',
        kind: k,
        roomCode: code || undefined,
        profile: buildProfilePayload(saveRef.current),
      });
    },
    [roomKind, roomCodeInput, showToast],
  );

  const startOnlineMatchmaking = useCallback(() => {
    const code = sanitizeRoomCode(roomCodeInput);
    if (roomKind === 'private' && !code) {
      showToast('Digite um código de sala para duelo privado.');
      return;
    }
    engineRef.current?.sound.unlock();
    engineRef.current?.sound.playClick();
    setIsSearchingMatch(true);
    netRef.current?.connect(buildProfilePayload(saveRef.current), {
      type: 'match:find',
      kind: roomKind,
      roomCode: code || undefined,
      laps: saveRef.current.selectedLaps,
      profile: buildProfilePayload(saveRef.current),
    });
  }, [roomKind, roomCodeInput, showToast]);

  const cancelOnlineMatchmaking = useCallback(() => {
    engineRef.current?.sound.playClick();
    setIsSearchingMatch(false);
    netRef.current?.send({ type: 'match:cancel' });
  }, []);

  const startBotBattle = useCallback(
    (tierOverride?: number) => {
      activeBattleRef.current = null;
      setReturnRoom(null);
      const t = tierOverride !== undefined ? tierOverride : saveRef.current.selectedTier;
      const rival = RIVALS[t] ?? RIVALS[0];
      if (tierOverride !== undefined) {
        commitSave((prev) => ({ ...prev, selectedTier: t }));
      }
      clearInputs();
      const owned = saveRef.current.ownedCars[saveRef.current.selectedCarId]!;
      engineRef.current?.setLaps(saveRef.current.selectedLaps);
      engineRef.current?.setPlayerCar(saveRef.current.selectedCarId, owned.visual, owned.upgrades);
      engineRef.current?.setRival(rival);
      setLastResult(null);
      setScreen('racing');
      engineRef.current?.startBattle();
    },
    [clearInputs, commitSave],
  );

  const sendChallenge = useCallback((targetId: string) => {
    engineRef.current?.sound.playClick();
    netRef.current?.send({
      type: 'challenge:send',
      targetId,
      laps: saveRef.current.selectedLaps,
    });
  }, []);

  const respondChallenge = useCallback((challengeId: string, accept: boolean) => {
    engineRef.current?.sound.playClick();
    setIncomingChallenge(null);
    netRef.current?.send({
      type: 'challenge:respond',
      challengeId,
      accept,
    });
  }, []);

  const copyRoomCode = useCallback(() => {
    if (!roomInfo?.code) return;
    navigator.clipboard?.writeText(roomInfo.code).catch(() => {});
    showToast(`Código ${roomInfo.code} copiado!`);
  }, [roomInfo, showToast]);

  // Keyboard bindings (works in both Racing & Open World!)
  useEffect(() => {
    const setKeyFlag = (code: string, down: boolean): boolean => {
      const f = inputFlagsRef.current;
      if (code === 'KeyA' || code === 'ArrowLeft') {
        f.left = down;
        return true;
      }
      if (code === 'KeyD' || code === 'ArrowRight') {
        f.right = down;
        return true;
      }
      if (code === 'KeyW' || code === 'ArrowUp') {
        f.throttle = down;
        return true;
      }
      if (code === 'KeyS' || code === 'ArrowDown') {
        f.brake = down;
        return true;
      }
      if (code === 'Space') {
        f.handbrake = down;
        return true;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyN' || code === 'KeyX') {
        f.nitro = down;
        return true;
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }

      if (screen === 'garage' && !e.repeat) {
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          browsePrevCar();
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          browseNextCar();
        }
        return;
      }

      if (screen !== 'racing' && screen !== 'open_world') return;

      if (setKeyFlag(e.code, true)) {
        e.preventDefault();
        syncEngineInputs();
      } else if (!e.repeat && e.code === 'KeyC') {
        e.preventDefault();
        cycleCamera();
      } else if (!e.repeat && e.code === 'KeyR' && screen === 'racing' && !activeBattleRef.current) {
        e.preventDefault();
        startBotBattle();
      } else if (!e.repeat && e.code === 'KeyE' && screen === 'open_world') {
        const target = hudRef.current.nearbyTarget;
        if (target) {
          e.preventDefault();
          sendChallenge(target.id);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (screen !== 'racing' && screen !== 'open_world') return;
      if (setKeyFlag(e.code, false)) {
        e.preventDefault();
        syncEngineInputs();
      }
    };

    const onBlur = () => clearInputs();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    screen,
    toggleFullscreen,
    browsePrevCar,
    browseNextCar,
    cycleCamera,
    syncEngineInputs,
    clearInputs,
    startBotBattle,
    sendChallenge,
  ]);

  const activeOwned = save.ownedCars[save.selectedCarId]!;
  const activeRival = RIVALS[save.selectedTier] ?? RIVALS[0];

  const leaveOnlineSession = useCallback(() => {
    setIsJoiningOpenWorld(false);
    setIsSearchingMatch(false);
    setIncomingChallenge(null);
    setOutgoingChallengeTarget(null);
    setRematchWaiting(false);
    setRoomInfo(null);
    setRoomPlayers([]);
    roomPlayersRef.current = [];
    engineRef.current?.clearRemotePlayers();
    if (activeBattleRef.current) {
      netRef.current?.send({ type: 'battle:leave' });
      activeBattleRef.current = null;
    } else {
      netRef.current?.send({ type: 'open_world:leave' });
    }
  }, []);

  const openGarage = () => {
    clearInputs();
    leaveOnlineSession();
    engineRef.current?.sound.playClick();
    setGarageTab('cars');
    engineRef.current?.setGarageFocus('cars');
    setBrowsedCarId(saveRef.current.selectedCarId);
    setScreen('garage');
    engineRef.current?.setScreenMode('garage');
    previewCarOnStage(saveRef.current.selectedCarId);
  };

  const openMenu = () => {
    clearInputs();
    leaveOnlineSession();
    engineRef.current?.sound.playClick();
    const owned = saveRef.current.ownedCars[saveRef.current.selectedCarId]!;
    engineRef.current?.setPlayerCar(saveRef.current.selectedCarId, owned.visual, owned.upgrades);
    setScreen('menu');
    engineRef.current?.setScreenMode('menu');
  };

  const handleGarageTabChange = useCallback((tab: GarageCategory) => {
    setGarageTab(tab);
    engineRef.current?.setGarageFocus(tab);
  }, []);

  const selectCar = (id: CarId) => {
    const owned = save.ownedCars[id];
    if (!owned) return;
    engineRef.current?.sound.playClick();
    setBrowsedCarId(id);
    commitSave((prev) => ({ ...prev, selectedCarId: id }));
    engineRef.current?.setPlayerCar(id, owned.visual, owned.upgrades);
  };

  const buyCar = (id: CarId) => {
    const spec = CAR_SPECS[id];
    if (save.ownedCars[id] || save.money < spec.price) return;
    engineRef.current?.sound.playFinish(true);
    const visual = createDefaultVisual(id);
    const upgrades = createDefaultUpgrades();
    setBrowsedCarId(id);
    commitSave((prev) => ({
      ...prev,
      money: prev.money - spec.price,
      selectedCarId: id,
      ownedCars: {
        ...prev.ownedCars,
        [id]: { visual, upgrades, bestDriftScore: null },
      },
    }));
    engineRef.current?.setPlayerCar(id, visual, upgrades);
  };

  const updateVisual = (patch: Partial<VisualCustomization>) => {
    engineRef.current?.sound.playClick();
    const cur = save.ownedCars[save.selectedCarId]!;
    const nextVisual = { ...cur.visual, ...patch };
    commitSave((prev) => ({
      ...prev,
      ownedCars: {
        ...prev.ownedCars,
        [prev.selectedCarId]: {
          ...prev.ownedCars[prev.selectedCarId]!,
          visual: nextVisual,
        },
      },
    }));
    engineRef.current?.setPlayerCar(save.selectedCarId, nextVisual, cur.upgrades, true);
    if (
      garageTab !== 'paint' &&
      garageTab !== 'livery' &&
      garageTab !== 'neon' &&
      garageTab !== 'cars' &&
      garageTab !== 'tuning'
    ) {
      engineRef.current?.setGarageFocus(garageTab);
    }
  };

  const buyUpgrade = (key: keyof MechanicalUpgrades) => {
    const cat = UPGRADE_CATEGORIES.find((c) => c.key === key)!;
    const cur = save.ownedCars[save.selectedCarId]!;
    const curLvl = cur.upgrades[key];
    if (curLvl >= cat.maxLevel) return;
    const cost = cat.costs[curLvl + 1];
    if (save.money < cost) return;
    engineRef.current?.sound.playShift(key === 'turbo' ? curLvl + 1 : 0, true);
    const nextUpgrades = { ...cur.upgrades, [key]: curLvl + 1 };
    commitSave((prev) => ({
      ...prev,
      money: prev.money - cost,
      ownedCars: {
        ...prev.ownedCars,
        [prev.selectedCarId]: {
          ...prev.ownedCars[prev.selectedCarId]!,
          upgrades: nextUpgrades,
        },
      },
    }));
    engineRef.current?.setPlayerCar(save.selectedCarId, cur.visual, nextUpgrades, true);
  };

  const setLaps = (laps: DriftLaps) => {
    engineRef.current?.sound.playClick();
    commitSave((prev) => ({ ...prev, selectedLaps: laps }));
    engineRef.current?.setLaps(laps);
  };

  const setTier = (tier: number) => {
    if (tier > save.maxUnlockedTier) return;
    engineRef.current?.sound.playClick();
    commitSave((prev) => ({ ...prev, selectedTier: tier }));
    engineRef.current?.setRival(RIVALS[tier]);
  };

  const toggleMute = () => {
    const next = !save.muted;
    commitSave((prev) => ({ ...prev, muted: next }));
    engineRef.current?.setMuted(next);
  };

  const setTouchFlag = (key: keyof typeof inputFlagsRef.current, val: boolean) => {
    inputFlagsRef.current[key] = val;
    syncEngineInputs();
  };

  const handleGarageRaceCta = () => {
    if (playCategory === 'open_world') {
      joinOpenWorldRoom();
    } else if (driftOpponent === 'online') {
      openMenu();
    } else {
      startBotBattle();
    }
  };

  const handleResultsRematch = () => {
    if (lastResult?.isOnline) {
      setRematchWaiting(true);
      netRef.current?.send({ type: 'battle:rematch' });
    } else {
      startBotBattle();
    }
  };

  const handleReturnToOpenWorld = () => {
    const target = returnRoom;
    if (activeBattleRef.current) {
      netRef.current?.send({ type: 'battle:leave' });
      activeBattleRef.current = null;
    }
    if (target) {
      joinOpenWorldRoom(target.kind, target.roomCode);
    } else {
      joinOpenWorldRoom('public');
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#0f1424]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {isPortraitMobile && !dismissedRotate && (
        <RotateOverlay
          onFullscreenLandscape={() => {
            void enterFullscreenLandscape();
            setDismissedRotate(true);
          }}
          onDismiss={() => setDismissedRotate(true)}
        />
      )}

      {netToast && (
        <div className="pointer-events-none fixed inset-x-0 top-12 z-50 flex justify-center px-4">
          <div className="hazard-panel rounded-md px-4 py-1.5 text-xs font-bold text-amber-200 shadow-xl">
            {netToast}
          </div>
        </div>
      )}

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90 p-6 text-center text-white">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-2xl font-extrabold italic">Renderização 3D pausada</h2>
            <p className="text-sm text-slate-300">
              O contexto WebGL foi reiniciado. Aguarde um instante ou recarregue a página.
            </p>
          </div>
        </div>
      )}

      {/* START MENU */}
      {screen === 'menu' && (
        <div className="safe-area-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
          <div className="pointer-events-none fixed inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0b091c]/70 to-transparent" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0b091c]/85 to-transparent" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-amber-300 uppercase">
                <MapPin className="h-3.5 w-3.5 text-orange-400" />
                <span className="hidden sm:inline">Cidade &amp; Autódromo Drift</span>
                <span className="sm:hidden">Drift Online</span>
              </div>
              <label className="hud-panel flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-white">
                <User className="h-3.5 w-3.5 text-sky-300" />
                <input
                  type="text"
                  maxLength={14}
                  value={save.nickname}
                  onChange={(e) => {
                    const v = e.target.value;
                    commitSave((prev) => ({ ...prev, nickname: v }));
                  }}
                  onBlur={() => {
                    commitSave((prev) => ({ ...prev, nickname: sanitizeNickname(prev.nickname) }));
                  }}
                  placeholder="Apelido"
                  className="w-24 bg-transparent text-xs font-bold text-white outline-none placeholder:text-slate-400 sm:w-28"
                />
              </label>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="hud-panel flex items-center gap-2.5 rounded-lg px-3 py-1 text-white">
                <span className="font-display text-lg font-extrabold italic leading-none text-amber-300 tabular-nums sm:text-xl">
                  {formatMoney(save.money)}
                </span>
                <span className="hidden items-center gap-1 border-l border-white/15 pl-2.5 text-[10px] font-semibold text-slate-200 tabular-nums sm:flex">
                  <Trophy className="h-3 w-3 text-amber-400" />
                  {save.wins}
                </span>
              </div>
              <button
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal (F)'}
                className="hud-panel flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-white transition-colors hover:bg-slate-900/85 cursor-pointer whitespace-nowrap"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                <span className="hidden md:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
              </button>
              <button
                onClick={toggleMute}
                aria-label={save.muted ? 'Ativar som' : 'Silenciar'}
                className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-white transition-colors hover:bg-slate-900/85 cursor-pointer"
              >
                {save.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="relative z-10 mb-auto mt-2 flex flex-col items-start sm:mt-4">
            <div className="flex items-end gap-2.5">
              <div className="hud-text-shadow flex flex-col leading-[0.82]">
                <span className="font-display text-3xl font-extrabold italic tracking-tight text-amber-400 sm:text-5xl">
                  DRIFT
                </span>
                <span className="font-display text-5xl font-black italic tracking-tight text-white sm:text-7xl">
                  CLÁSSICO
                </span>
              </div>
              <div className="mb-1 rounded-sm border-2 border-amber-400 bg-[#0d1026] px-2 py-0.5 font-pixel text-sm font-bold text-amber-300 shadow-lg sm:mb-2 sm:text-lg">
                BR
              </div>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="h-[3px] w-10 bg-gradient-to-r from-orange-500 to-amber-300" />
              <span className="hud-text-shadow text-[10px] font-bold tracking-[0.22em] text-slate-100 uppercase sm:text-xs">
                Mundo Aberto Online &amp; Batalhas Drift
              </span>
            </div>
          </div>

          {/* Launch Dock */}
          <div className="pointer-events-auto relative z-10 mx-auto flex w-full max-w-[1000px] flex-col gap-2">
            {/* Mode Selector Tabs */}
            <div className="flex items-center gap-2 self-start">
              <button
                onClick={() => {
                  engineRef.current?.sound.playClick();
                  cancelOnlineMatchmaking();
                  setPlayCategory('open_world');
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
                  playCategory === 'open_world'
                    ? 'border-sky-400 bg-sky-500 text-slate-950 shadow-lg'
                    : 'border-white/15 bg-[#090c1a]/88 text-slate-200 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Mundo Aberto Online
              </button>
              <button
                onClick={() => {
                  engineRef.current?.sound.playClick();
                  cancelOnlineMatchmaking();
                  setPlayCategory('drift_race');
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
                  playCategory === 'drift_race'
                    ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-lg'
                    : 'border-white/15 bg-[#090c1a]/88 text-slate-200 hover:text-white'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                Corrida de Drift
              </button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              {/* Mode Configuration Strip */}
              <div className="hud-panel flex flex-1 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-white">
                {playCategory === 'open_world' ? (
                  <>
                    <div className="flex shrink-0 items-center gap-1 rounded-md bg-slate-950/70 p-0.5">
                      <button
                        onClick={() => {
                          engineRef.current?.sound.playClick();
                          setRoomKind('public');
                        }}
                        className={`rounded px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                          roomKind === 'public' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Sala Pública
                      </button>
                      <button
                        onClick={() => {
                          engineRef.current?.sound.playClick();
                          setRoomKind('private');
                        }}
                        className={`rounded px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                          roomKind === 'private' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Por Código
                      </button>
                    </div>

                    {roomKind === 'private' ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-300">Código:</span>
                        <input
                          type="text"
                          maxLength={6}
                          value={roomCodeInput}
                          onChange={(e) => setRoomCodeInput(sanitizeRoomCode(e.target.value))}
                          placeholder="EX: DRIFT1"
                          className="w-28 rounded-md border border-sky-400/50 bg-slate-950/80 px-2.5 py-1 font-mono text-xs font-extrabold uppercase tracking-wider text-amber-300 outline-none placeholder:text-slate-500"
                        />
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1 text-center text-xs font-semibold text-slate-200 sm:text-left">
                        Cidade noturna com estacionamento, placar ao vivo e desafios 1v1
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex shrink-0 items-center gap-1 rounded-md bg-slate-950/70 p-0.5">
                      <button
                        onClick={() => {
                          engineRef.current?.sound.playClick();
                          cancelOnlineMatchmaking();
                          setDriftOpponent('bot');
                        }}
                        className={`rounded px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                          driftOpponent === 'bot' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Contra Bot
                      </button>
                      <button
                        onClick={() => {
                          engineRef.current?.sound.playClick();
                          setDriftOpponent('online');
                        }}
                        className={`rounded px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                          driftOpponent === 'online' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Online 1v1
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-md bg-slate-950/70 p-0.5">
                      {([2, 3] as DriftLaps[]).map((l) => (
                        <button
                          key={l}
                          onClick={() => setLaps(l)}
                          className={`rounded px-2 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                            save.selectedLaps === l ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {l}V
                        </button>
                      ))}
                    </div>

                    {driftOpponent === 'bot' ? (
                      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                        <button
                          onClick={() => setTier(Math.max(0, save.selectedTier - 1))}
                          disabled={save.selectedTier <= 0}
                          aria-label="Rival anterior"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-slate-950/60 transition-colors ${
                            save.selectedTier <= 0
                              ? 'text-slate-600 cursor-not-allowed'
                              : 'text-amber-300 hover:bg-amber-400 hover:text-slate-950 cursor-pointer'
                          }`}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>

                        <div className="min-w-0 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <span className="truncate font-display text-base font-extrabold italic leading-none text-white sm:text-lg">
                              {activeRival.tier + 1}. {activeRival.name}
                            </span>
                            {activeRival.tier > save.maxUnlockedTier && <Lock className="h-3 w-3 text-slate-400" />}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-300 tabular-nums">
                            {activeRival.title} ·{' '}
                            <span className="text-amber-300">
                              {formatMoney(save.selectedLaps === 2 ? activeRival.reward2Laps : activeRival.reward3Laps)}
                            </span>
                            {activeOwned.bestDriftScore !== null && (
                              <span className="hidden text-sky-300 md:inline">
                                {' '}· Rec. {formatScore(activeOwned.bestDriftScore)} pts
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => setTier(Math.min(save.maxUnlockedTier, save.selectedTier + 1))}
                          disabled={save.selectedTier >= save.maxUnlockedTier}
                          aria-label="Próximo rival"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-slate-950/60 transition-colors ${
                            save.selectedTier >= save.maxUnlockedTier
                              ? 'text-slate-600 cursor-not-allowed'
                              : 'text-amber-300 hover:bg-amber-400 hover:text-slate-950 cursor-pointer'
                          }`}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                        <div className="flex items-center gap-1 rounded-md bg-slate-950/70 p-0.5">
                          <button
                            onClick={() => {
                              cancelOnlineMatchmaking();
                              setRoomKind('public');
                            }}
                            className={`rounded px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                              roomKind === 'public' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                            }`}
                          >
                            Pública
                          </button>
                          <button
                            onClick={() => {
                              cancelOnlineMatchmaking();
                              setRoomKind('private');
                            }}
                            className={`rounded px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                              roomKind === 'private' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                            }`}
                          >
                            Código
                          </button>
                        </div>
                        {roomKind === 'private' && (
                          <input
                            type="text"
                            maxLength={6}
                            value={roomCodeInput}
                            onChange={(e) => setRoomCodeInput(sanitizeRoomCode(e.target.value))}
                            placeholder="CÓDIGO"
                            className="w-24 rounded-md border border-sky-400/50 bg-slate-950/80 px-2 py-1 font-mono text-xs font-extrabold uppercase text-amber-300 outline-none"
                          />
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={openGarage}
                  className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400/75 bg-[#0f1328]/90 px-5 py-2.5 font-display text-lg font-extrabold italic tracking-wide text-amber-300 shadow-lg transition-all hover:bg-amber-400 hover:text-slate-950 cursor-pointer whitespace-nowrap sm:py-3 sm:text-xl"
                >
                  <Wrench className="h-4 w-4 sm:h-5 sm:w-5" />
                  Garagem
                </button>

                {playCategory === 'open_world' ? (
                  <button
                    onClick={() => joinOpenWorldRoom()}
                    disabled={isJoiningOpenWorld}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-sky-300 bg-gradient-to-r from-sky-500 to-cyan-400 px-6 py-2.5 font-display text-xl font-black italic tracking-wider text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.45)] transition-all whitespace-nowrap sm:flex-none sm:py-3 sm:text-2xl ${
                      isJoiningOpenWorld ? 'opacity-80 cursor-wait' : 'hover:scale-[1.02] active:scale-95 cursor-pointer'
                    }`}
                  >
                    {isJoiningOpenWorld ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Conectando...
                      </>
                    ) : (
                      <>
                        <Globe className="h-5 w-5" />
                        Entrar na Cidade
                      </>
                    )}
                  </button>
                ) : driftOpponent === 'bot' ? (
                  <button
                    onClick={() => startBotBattle()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-orange-300 bg-gradient-to-r from-orange-500 to-amber-500 px-7 py-2.5 font-display text-xl font-black italic tracking-wider text-slate-950 shadow-[0_0_24px_rgba(249,115,22,0.5)] transition-all hover:scale-[1.02] active:scale-95 cursor-pointer whitespace-nowrap sm:flex-none sm:py-3 sm:text-2xl"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    Drift!
                  </button>
                ) : isSearchingMatch ? (
                  <button
                    onClick={cancelOnlineMatchmaking}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-red-400 bg-red-500/90 px-5 py-2.5 font-display text-lg font-extrabold italic text-white shadow-lg transition-all hover:bg-red-400 cursor-pointer whitespace-nowrap sm:flex-none sm:py-3"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Buscando...
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={startOnlineMatchmaking}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-sky-300 bg-gradient-to-r from-sky-500 to-amber-400 px-6 py-2.5 font-display text-xl font-black italic tracking-wider text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.45)] transition-all hover:scale-[1.02] active:scale-95 cursor-pointer whitespace-nowrap sm:flex-none sm:py-3 sm:text-2xl"
                  >
                    <Swords className="h-5 w-5" />
                    Procurar 1v1
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GARAGE MODE */}
      {screen === 'garage' && (() => {
        const bOwned = save.ownedCars[browsedCarId];
        const bSpec = CAR_SPECS[browsedCarId];
        const bStats = computeCarStats(browsedCarId, bOwned ? bOwned.upgrades : createDefaultUpgrades());
        return (
          <>
            <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.5rem,env(safe-area-inset-top))]">
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  onClick={openMenu}
                  className="hud-panel flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Voltar
                </button>
                <div className="hidden items-center gap-2 rounded-lg border border-amber-400/35 bg-[#090c1a]/88 px-3 py-1 sm:flex">
                  <span className="font-display text-base font-extrabold italic leading-none text-white">
                    {bSpec.name}
                  </span>
                  <span className="border-l border-white/15 pl-2 text-[10px] font-bold text-amber-300 tabular-nums">
                    {bStats.hp} cv · {bStats.weight} kg · Âng. {bStats.maxDriftAngleDeg}°
                  </span>
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  onClick={() => void toggleFullscreen()}
                  title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal'}
                  className="hud-panel flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <div className="hud-panel rounded-lg px-3 py-1 font-display text-xl font-extrabold italic text-amber-300 tabular-nums">
                  {formatMoney(save.money)}
                </div>
              </div>
            </div>

            {garageTab === 'cars' && (
              <div className="pointer-events-none fixed inset-x-0 top-[46%] z-20 flex -translate-y-1/2 items-center justify-between px-[max(0.6rem,env(safe-area-inset-left))] sm:px-5">
                <button
                  onClick={browsePrevCar}
                  aria-label="Carro anterior"
                  className="pointer-events-auto hazard-panel flex h-12 w-10 items-center justify-center rounded-md text-amber-300 shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer sm:h-14 sm:w-12"
                >
                  <ChevronLeft className="h-7 w-7" />
                </button>
                <button
                  onClick={browseNextCar}
                  aria-label="Próximo carro"
                  className="pointer-events-auto hazard-panel flex h-12 w-10 items-center justify-center rounded-md text-amber-300 shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer sm:h-14 sm:w-12"
                >
                  <ChevronRight className="h-7 w-7" />
                </button>
              </div>
            )}

            <GarageDrawer
              save={save}
              browsedCarId={browsedCarId}
              activeTab={garageTab}
              onTabChange={handleGarageTabChange}
              onBrowseCar={browseCar}
              onSelectCar={selectCar}
              onBuyCar={buyCar}
              onUpdateVisual={updateVisual}
              onUpgrade={buyUpgrade}
              onRace={handleGarageRaceCta}
            />
          </>
        );
      })()}

      {/* OPEN WORLD & DRIFT BATTLE HUD */}
      {(screen === 'open_world' || screen === 'racing') && (
        <RaceHud
          hud={hud}
          minimapPath={minimapPath}
          money={save.money}
          hasNitro={activeOwned.upgrades.nitro > 0}
          muted={save.muted}
          isFullscreen={isFullscreen}
          cameraMode={cameraMode}
          localNickname={sanitizeNickname(save.nickname)}
          roomInfo={roomInfo}
          roomPlayers={roomPlayers}
          incomingChallenge={incomingChallenge}
          outgoingChallengeTarget={outgoingChallengeTarget}
          challengeNotice={challengeNotice}
          onSendChallenge={sendChallenge}
          onRespondChallenge={respondChallenge}
          onCopyRoomCode={copyRoomCode}
          onCycleCamera={cycleCamera}
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleMute={toggleMute}
          onExit={openMenu}
          onSteerLeftDown={() => setTouchFlag('left', true)}
          onSteerLeftUp={() => setTouchFlag('left', false)}
          onSteerRightDown={() => setTouchFlag('right', true)}
          onSteerRightUp={() => setTouchFlag('right', false)}
          onThrottleDown={() => setTouchFlag('throttle', true)}
          onThrottleUp={() => setTouchFlag('throttle', false)}
          onBrakeDown={() => setTouchFlag('brake', true)}
          onBrakeUp={() => setTouchFlag('brake', false)}
          onHandbrakeDown={() => setTouchFlag('handbrake', true)}
          onHandbrakeUp={() => setTouchFlag('handbrake', false)}
          onNitroDown={() => setTouchFlag('nitro', true)}
          onNitroUp={() => setTouchFlag('nitro', false)}
        />
      )}

      {/* DRIFT RESULTS MODAL */}
      {screen === 'results' && lastResult && (
        <ResultsModal
          result={lastResult}
          rematchWaiting={rematchWaiting}
          canReturnOpenWorld={Boolean(lastResult.isOnline && returnRoom)}
          onRematch={handleResultsRematch}
          onGarage={openGarage}
          onMenu={openMenu}
          onReturnOpenWorld={handleReturnToOpenWorld}
          onNextRival={
            !lastResult.isOnline && lastResult.rival && lastResult.rival.tier < RIVALS.length - 1
              ? () => startBotBattle(lastResult.rival!.tier + 1)
              : undefined
          }
        />
      )}
    </div>
  );
}

export default App;
