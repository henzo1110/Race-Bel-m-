import mqtt, { type MqttClient } from 'mqtt';
import {
  type BattleFinishPlayerSummary,
  type ChallengeInvite,
  type ClientWsMessage,
  type PlayerProfilePayload,
  type RemoteCarMotion,
  type RemotePlayerSnapshot,
  type RoomKind,
  type ServerWsMessage,
  sanitizeNickname,
  sanitizeRoomCode,
} from './multiplayerTypes';
import type { DriftLaps } from './types';

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const TOPIC_PREFIX = 'driftbr/v3';
const STALE_MS = 14000;
const HEARTBEAT_MS = 3500;

interface PresencePacket {
  snapshot: RemotePlayerSnapshot;
  ts: number;
}

interface WaitingPacket {
  id: string;
  laps: DriftLaps;
  profile: PlayerProfilePayload;
  ts: number;
}

type OpenWorldCtrlPacket =
  | { kind: 'challenge_invite'; invite: ChallengeInvite }
  | { kind: 'challenge_status'; challengeId: string; status: 'declined' | 'expired' | 'busy' | 'accepted'; message: string }
  | { kind: 'challenge_start'; battleId: string; laps: DriftLaps; opponent: RemotePlayerSnapshot };

type QueuePairPacket =
  | { kind: 'pair_offer'; battleId: string; fromId: string; profile: PlayerProfilePayload; laps: DriftLaps }
  | { kind: 'pair_ack'; battleId: string; fromId: string; profile: PlayerProfilePayload };

type BattleCtrlPacket =
  | { kind: 'finish'; summary: BattleFinishPlayerSummary }
  | { kind: 'rematch' }
  | { kind: 'leave' };

function emptyMotion(id: string): RemoteCarMotion {
  return {
    id,
    x: 0,
    z: 0,
    heading: 0,
    vx: 0,
    vz: 0,
    slipAngle: 0,
    steerAngle: 0,
    rpm: 900,
    nitroActive: false,
    handbrake: false,
    score: 0,
    pendingPoints: 0,
    comboMult: 1,
    isDrifting: false,
    lap: 1,
  };
}

function normalizeProfile(p: PlayerProfilePayload): PlayerProfilePayload {
  return {
    ...p,
    nickname: sanitizeNickname(p.nickname),
  };
}

function toSnapshot(
  id: string,
  profile: PlayerProfilePayload,
  motion: RemoteCarMotion,
): RemotePlayerSnapshot {
  return {
    ...motion,
    id,
    nickname: profile.nickname,
    carId: profile.carId,
    visual: profile.visual,
    upgrades: profile.upgrades,
  };
}

/**
 * Serverless WebSocket pub/sub multiplayer transport over TLS WSS (MQTT-over-WSS).
 * Works across all mobile 4G/5G/Wi-Fi networks and static hosts like Vercel without NAT/TURN issues.
 */
export class MqttMultiplayerTransport {
  private client: MqttClient | null = null;
  private brokerIdx = 0;
  private localId: string;
  private localProfile: PlayerProfilePayload | null = null;
  private localMotion: RemoteCarMotion;

  private mode: 'idle' | 'open_world' | 'queue' | 'battle' = 'idle';
  private roomKey = '';
  private roomCode = '';
  private roomKind: RoomKind = 'public';
  private returnRoom: { kind: RoomKind; roomCode: string } | null = null;

  private queueKey = '';
  private queueLaps: DriftLaps = 2;
  private waitingPeers = new Map<string, WaitingPacket>();
  private pendingOffer: { battleId: string; targetId: string; laps: DriftLaps; targetProfile: PlayerProfilePayload; timer: number } | null = null;
  private ignoredQueueIds = new Set<string>();

  private openWorldPeers = new Map<string, { snapshot: RemotePlayerSnapshot; lastSeen: number }>();
  private outgoingChallengeTimer: number | null = null;
  private activeOutgoingChallenge: ChallengeInvite | null = null;

  private battleId = '';
  private battleSlot: 0 | 1 = 0;
  private battleLaps: DriftLaps = 2;
  private battleOpponent: RemotePlayerSnapshot | null = null;
  private battleLocalSummary: BattleFinishPlayerSummary | null = null;
  private battleOppSummary: BattleFinishPlayerSummary | null = null;
  private battleFinishTimer: number | null = null;
  private battleFinished = false;
  private rematchLocalVoted = false;
  private rematchOppVoted = false;
  private rematchRound = 1;

  private activeTopicPrefix = '';
  private heartbeatTimer: number | null = null;
  private disposed = false;
  private pendingAction: ClientWsMessage | null = null;

  private onMessageCb: (msg: ServerWsMessage) => void;
  private onStatusCb: (status: 'disconnected' | 'connecting' | 'connected', playerId: string | null) => void;
  private onBeforeUnloadBound: () => void;

  constructor(
    onMessage: (msg: ServerWsMessage) => void,
    onStatus: (status: 'disconnected' | 'connecting' | 'connected', playerId: string | null) => void,
  ) {
    this.localId = `P${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    this.localMotion = emptyMotion(this.localId);
    this.onMessageCb = onMessage;
    this.onStatusCb = onStatus;

    this.onBeforeUnloadBound = () => {
      this.clearRetainedTopics();
    };
    window.addEventListener('pagehide', this.onBeforeUnloadBound);
  }

  public connect(profile: PlayerProfilePayload, initialAction?: ClientWsMessage): void {
    this.localProfile = normalizeProfile(profile);
    if (initialAction) {
      this.pendingAction = initialAction;
    }

    if (this.client && this.client.connected) {
      if (initialAction) {
        this.executeAction(initialAction);
        this.pendingAction = null;
      }
      return;
    }

    this.onStatusCb('connecting', this.localId);
    if (!this.client) {
      this.openBroker(0);
    }
  }

  private openBroker(idx: number): void {
    if (this.disposed) return;
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // Ignore
      }
      this.client = null;
    }

    this.brokerIdx = idx % MQTT_BROKERS.length;
    const url = MQTT_BROKERS[this.brokerIdx];
    let openedOnce = false;
    let failedTimer = window.setTimeout(() => {
      if (!openedOnce && !this.disposed) {
        if (idx + 1 < MQTT_BROKERS.length) {
          this.openBroker(idx + 1);
        } else {
          this.onStatusCb('disconnected', null);
          this.onMessageCb({
            type: 'error',
            message: 'Não foi possível conectar ao servidor online. Verifique sua internet.',
          });
        }
      }
    }, 5500);

    const client = mqtt.connect(url, {
      clientId: `driftbr_${this.localId}_${Date.now().toString(36)}`,
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 2500,
      keepalive: 20,
    });
    this.client = client;

    client.on('connect', () => {
      if (this.disposed || this.client !== client) return;
      openedOnce = true;
      window.clearTimeout(failedTimer);
      this.onStatusCb('connected', this.localId);
      this.onMessageCb({ type: 'welcome', playerId: this.localId });

      if (this.pendingAction) {
        const act = this.pendingAction;
        this.pendingAction = null;
        this.executeAction(act);
      }
    });

    client.on('message', (topic, payloadBuf) => {
      if (this.disposed || this.client !== client) return;
      this.handleMqttMessage(topic, payloadBuf.toString('utf8'));
    });

    client.on('error', () => {
      // Handled by failedTimer or close
    });

    client.on('close', () => {
      if (this.disposed || this.client !== client) return;
      if (!openedOnce) {
        window.clearTimeout(failedTimer);
        if (idx + 1 < MQTT_BROKERS.length) {
          this.openBroker(idx + 1);
        } else {
          this.onStatusCb('disconnected', null);
          this.onMessageCb({
            type: 'error',
            message: 'Falha ao conectar ao servidor online.',
          });
        }
      }
    });
  }

  public send(msg: ClientWsMessage): void {
    if (this.disposed) return;
    if (msg.type === 'ping') return;

    if (!this.client || !this.client.connected) {
      if (msg.type === 'open_world:join' || msg.type === 'match:find') {
        this.pendingAction = msg;
      }
      return;
    }

    this.executeAction(msg);
  }

  private executeAction(msg: ClientWsMessage): void {
    switch (msg.type) {
      case 'hello':
      case 'player:profile': {
        this.localProfile = normalizeProfile(msg.profile);
        if (this.mode === 'open_world') {
          this.publishOpenWorldPresence();
        }
        break;
      }

      case 'open_world:join': {
        this.localProfile = normalizeProfile(msg.profile);
        this.enterOpenWorld(msg.kind, msg.roomCode);
        break;
      }

      case 'open_world:leave': {
        this.leaveCurrentMode();
        break;
      }

      case 'match:find': {
        this.localProfile = normalizeProfile(msg.profile);
        this.enterMatchQueue(msg.kind, msg.roomCode, msg.laps);
        break;
      }

      case 'match:cancel': {
        this.leaveCurrentMode();
        this.onMessageCb({ type: 'match:cancelled' });
        break;
      }

      case 'player:state': {
        this.localMotion = {
          ...this.localMotion,
          x: msg.x,
          z: msg.z,
          heading: msg.heading,
          vx: msg.vx,
          vz: msg.vz,
          slipAngle: msg.slipAngle,
          steerAngle: msg.steerAngle,
          rpm: msg.rpm,
          nitroActive: msg.nitroActive,
          handbrake: msg.handbrake,
          score: msg.score,
          pendingPoints: msg.pendingPoints,
          comboMult: msg.comboMult,
          isDrifting: msg.isDrifting,
          lap: msg.lap,
        };
        if (this.mode === 'open_world' && this.roomKey) {
          this.publish(`${TOPIC_PREFIX}/ow/${this.roomKey}/state/${this.localId}`, this.localMotion, false, 0);
        } else if (this.mode === 'battle' && this.battleId) {
          this.publish(`${TOPIC_PREFIX}/b/${this.battleId}/state/${this.localId}`, this.localMotion, false, 0);
        }
        break;
      }

      case 'challenge:send': {
        if (this.mode !== 'open_world' || !this.roomKey || !this.localProfile) return;
        const target = this.openWorldPeers.get(msg.targetId);
        if (!target) {
          this.onMessageCb({
            type: 'challenge:status',
            challengeId: '',
            status: 'busy',
            message: 'Jogador não está mais disponível na sala.',
          });
          return;
        }
        if (this.outgoingChallengeTimer !== null) {
          window.clearTimeout(this.outgoingChallengeTimer);
        }
        const cid = `C-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const invite: ChallengeInvite = {
          id: cid,
          fromId: this.localId,
          fromNickname: this.localProfile.nickname,
          toId: msg.targetId,
          laps: msg.laps === 3 ? 3 : 2,
          expiresAt: Date.now() + 15000,
        };
        this.activeOutgoingChallenge = invite;
        this.outgoingChallengeTimer = window.setTimeout(() => {
          if (this.activeOutgoingChallenge?.id === cid) {
            this.activeOutgoingChallenge = null;
            this.onMessageCb({
              type: 'challenge:status',
              challengeId: cid,
              status: 'expired',
              message: `${target.snapshot.nickname} não respondeu a tempo.`,
            });
          }
        }, 15000);

        this.publish(
          `${TOPIC_PREFIX}/ow/${this.roomKey}/ctrl/${msg.targetId}`,
          { kind: 'challenge_invite', invite } satisfies OpenWorldCtrlPacket,
          false,
          1,
        );
        this.onMessageCb({
          type: 'challenge:sent',
          challenge: invite,
          targetNickname: target.snapshot.nickname,
        });
        break;
      }

      case 'challenge:respond': {
        if (this.mode !== 'open_world' || !this.roomKey || !this.localProfile) return;
        const fromId = this.findChallengerIdByChallenge(msg.challengeId);
        if (!fromId) return;
        if (!msg.accept) {
          this.publish(
            `${TOPIC_PREFIX}/ow/${this.roomKey}/ctrl/${fromId}`,
            {
              kind: 'challenge_status',
              challengeId: msg.challengeId,
              status: 'declined',
              message: `${this.localProfile.nickname} recusou o desafio.`,
            } satisfies OpenWorldCtrlPacket,
            false,
            1,
          );
          return;
        }
        const opp = this.openWorldPeers.get(fromId);
        if (!opp) {
          this.onMessageCb({
            type: 'challenge:status',
            challengeId: msg.challengeId,
            status: 'busy',
            message: 'O desafiante não está mais disponível.',
          });
          return;
        }
        const inviteLaps = this.pendingIncomingChallenges.get(msg.challengeId)?.laps ?? 2;
        this.pendingIncomingChallenges.delete(msg.challengeId);

        const battleId = `B-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const mySnap = toSnapshot(this.localId, this.localProfile, this.localMotion);
        this.publish(
          `${TOPIC_PREFIX}/ow/${this.roomKey}/ctrl/${fromId}`,
          {
            kind: 'challenge_start',
            battleId,
            laps: inviteLaps,
            opponent: mySnap,
          } satisfies OpenWorldCtrlPacket,
          false,
          1,
        );
        this.startBattleSession(battleId, inviteLaps, 1, opp.snapshot, this.returnRoom);
        break;
      }

      case 'battle:finish': {
        if (this.mode !== 'battle' || !this.battleId || !this.localProfile) return;
        const summary: BattleFinishPlayerSummary = {
          id: this.localId,
          nickname: this.localProfile.nickname,
          score: Math.round(msg.score),
          maxCombo: Math.max(1, msg.maxCombo),
          maxAngleDeg: Math.round(msg.maxAngleDeg),
          tandemSeconds: Math.round(msg.tandemSeconds * 10) / 10,
          clippingHits: Math.max(0, msg.clippingHits),
          elapsedTime: msg.elapsedTime,
        };
        this.battleLocalSummary = summary;
        this.publish(
          `${TOPIC_PREFIX}/b/${this.battleId}/ctrl/${this.localId}`,
          { kind: 'finish', summary } satisfies BattleCtrlPacket,
          false,
          1,
        );
        this.checkBattleCompletion();
        break;
      }

      case 'battle:rematch': {
        if (this.mode !== 'battle' || !this.battleId) return;
        this.rematchLocalVoted = true;
        this.publish(
          `${TOPIC_PREFIX}/b/${this.battleId}/ctrl/${this.localId}`,
          { kind: 'rematch' } satisfies BattleCtrlPacket,
          false,
          1,
        );
        this.onMessageCb({
          type: 'battle:rematch_waiting',
          battleId: this.battleId,
          fromId: this.localId,
        });
        this.tryTriggerRematch();
        break;
      }

      case 'battle:leave': {
        if (this.mode === 'battle' && this.battleId && !this.battleFinished) {
          this.publish(
            `${TOPIC_PREFIX}/b/${this.battleId}/ctrl/${this.localId}`,
            { kind: 'leave' } satisfies BattleCtrlPacket,
            false,
            1,
          );
        }
        this.leaveCurrentMode();
        break;
      }
    }
  }

  private pendingIncomingChallenges = new Map<string, ChallengeInvite>();

  private findChallengerIdByChallenge(challengeId: string): string | null {
    return this.pendingIncomingChallenges.get(challengeId)?.fromId ?? null;
  }

  private subscribeTopic(prefix: string): void {
    if (this.activeTopicPrefix && this.client?.connected) {
      this.client.unsubscribe(`${this.activeTopicPrefix}/#`);
    }
    this.activeTopicPrefix = prefix;
    if (prefix && this.client?.connected) {
      this.client.subscribe(`${prefix}/#`, { qos: 0 });
    }
  }

  private publish(topic: string, payload: unknown | '', retain: boolean, qos: 0 | 1): void {
    if (!this.client || !this.client.connected) return;
    const data = payload === '' ? '' : JSON.stringify(payload);
    this.client.publish(topic, data, { retain, qos });
  }

  private clearRetainedTopics(): void {
    if (this.mode === 'open_world' && this.roomKey) {
      this.publish(`${TOPIC_PREFIX}/ow/${this.roomKey}/presence/${this.localId}`, '', true, 0);
    }
    if (this.mode === 'queue' && this.queueKey) {
      this.publish(`${TOPIC_PREFIX}/q/${this.queueKey}/waiting/${this.localId}`, '', true, 0);
    }
  }

  private leaveCurrentMode(): void {
    this.clearRetainedTopics();
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.outgoingChallengeTimer !== null) {
      window.clearTimeout(this.outgoingChallengeTimer);
      this.outgoingChallengeTimer = null;
    }
    if (this.pendingOffer) {
      window.clearTimeout(this.pendingOffer.timer);
      this.pendingOffer = null;
    }
    if (this.battleFinishTimer !== null) {
      window.clearTimeout(this.battleFinishTimer);
      this.battleFinishTimer = null;
    }
    this.activeOutgoingChallenge = null;
    this.pendingIncomingChallenges.clear();
    this.openWorldPeers.clear();
    this.waitingPeers.clear();
    this.ignoredQueueIds.clear();
    this.subscribeTopic('');
    this.mode = 'idle';
    this.roomKey = '';
    this.queueKey = '';
    this.battleId = '';
  }

  private enterOpenWorld(kind: RoomKind, requestedCode?: string): void {
    this.leaveCurrentMode();
    this.mode = 'open_world';
    this.roomKind = kind;
    this.roomCode =
      kind === 'private'
        ? sanitizeRoomCode(requestedCode ?? '') || `PRIV${Math.floor(10 + Math.random() * 89)}`
        : 'CID-1';
    this.roomKey = kind === 'private' ? `priv-${this.roomCode}` : 'pub-1';
    this.returnRoom = { kind, roomCode: this.roomCode };

    this.localMotion = emptyMotion(this.localId);
    this.localMotion.x = (Math.random() > 0.5 ? 4.5 : -4.5);
    this.localMotion.z = -18 + (Math.random() - 0.5) * 14;

    this.subscribeTopic(`${TOPIC_PREFIX}/ow/${this.roomKey}`);
    this.publishOpenWorldPresence();

    this.onMessageCb({
      type: 'open_world:init',
      roomCode: this.roomCode,
      kind: this.roomKind,
      players: [],
    });

    this.heartbeatTimer = window.setInterval(() => {
      if (this.mode !== 'open_world') return;
      this.publishOpenWorldPresence();
      const now = Date.now();
      for (const [pid, entry] of this.openWorldPeers) {
        if (now - entry.lastSeen > STALE_MS) {
          this.openWorldPeers.delete(pid);
          this.onMessageCb({ type: 'player:left', playerId: pid });
        }
      }
    }, HEARTBEAT_MS);
  }

  private publishOpenWorldPresence(): void {
    if (this.mode !== 'open_world' || !this.roomKey || !this.localProfile) return;
    const packet: PresencePacket = {
      snapshot: toSnapshot(this.localId, this.localProfile, this.localMotion),
      ts: Date.now(),
    };
    this.publish(`${TOPIC_PREFIX}/ow/${this.roomKey}/presence/${this.localId}`, packet, true, 0);
  }

  private enterMatchQueue(kind: RoomKind, requestedCode: string | undefined, laps: DriftLaps): void {
    if (kind === 'private' && !sanitizeRoomCode(requestedCode ?? '')) {
      this.onMessageCb({ type: 'error', message: 'Digite um código de sala para duelo privado.' });
      return;
    }
    this.leaveCurrentMode();
    this.mode = 'queue';
    this.roomKind = kind;
    this.roomCode = kind === 'private' ? sanitizeRoomCode(requestedCode ?? '') : '';
    this.queueKey = kind === 'private' ? `priv-${this.roomCode}` : 'pub';
    this.queueLaps = laps === 3 ? 3 : 2;
    this.returnRoom = null;

    this.subscribeTopic(`${TOPIC_PREFIX}/q/${this.queueKey}`);
    this.publishQueueWaiting();

    this.onMessageCb({
      type: 'match:searching',
      kind: this.roomKind,
      roomCode: this.roomCode || undefined,
      laps: this.queueLaps,
      queueSize: 1,
    });

    this.heartbeatTimer = window.setInterval(() => {
      if (this.mode !== 'queue') return;
      this.publishQueueWaiting();
      const now = Date.now();
      for (const [pid, w] of this.waitingPeers) {
        if (now - w.ts > STALE_MS) {
          this.waitingPeers.delete(pid);
        }
      }
      this.tryMatchWithWaitingPeer();
    }, 2500);
  }

  private publishQueueWaiting(): void {
    if (this.mode !== 'queue' || !this.queueKey || !this.localProfile) return;
    const packet: WaitingPacket = {
      id: this.localId,
      laps: this.queueLaps,
      profile: this.localProfile,
      ts: Date.now(),
    };
    this.publish(`${TOPIC_PREFIX}/q/${this.queueKey}/waiting/${this.localId}`, packet, true, 0);
  }

  private tryMatchWithWaitingPeer(allowTieBreakFallback = false): void {
    if (this.mode !== 'queue' || this.pendingOffer || !this.localProfile) return;
    const now = Date.now();

    for (const [pid, w] of this.waitingPeers) {
      if (pid === this.localId || this.ignoredQueueIds.has(pid)) continue;
      if (now - w.ts > STALE_MS) continue;

      // Smaller ID initiates immediately; larger ID initiates after short fallback delay if needed
      if (this.localId < pid || allowTieBreakFallback) {
        const battleId = `B-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const chosenLaps: DriftLaps = w.laps || this.queueLaps;
        const timer = window.setTimeout(() => {
          if (this.pendingOffer?.battleId === battleId) {
            // Target never acked -> likely stale ghost retained packet; clear it and retry others
            this.ignoredQueueIds.add(pid);
            this.waitingPeers.delete(pid);
            this.publish(`${TOPIC_PREFIX}/q/${this.queueKey}/waiting/${pid}`, '', true, 0);
            this.pendingOffer = null;
            this.tryMatchWithWaitingPeer(true);
          }
        }, 3200);

        this.pendingOffer = {
          battleId,
          targetId: pid,
          laps: chosenLaps,
          targetProfile: w.profile,
          timer,
        };
        this.publish(
          `${TOPIC_PREFIX}/q/${this.queueKey}/pair/${pid}`,
          {
            kind: 'pair_offer',
            battleId,
            fromId: this.localId,
            profile: this.localProfile,
            laps: chosenLaps,
          } satisfies QueuePairPacket,
          false,
          1,
        );
        return;
      }
    }
  }

  private startBattleSession(
    battleId: string,
    laps: DriftLaps,
    slot: 0 | 1,
    opponent: RemotePlayerSnapshot,
    returnRoom: { kind: RoomKind; roomCode: string } | null,
  ): void {
    this.leaveCurrentMode();
    this.mode = 'battle';
    this.battleId = battleId;
    this.battleSlot = slot;
    this.battleLaps = laps;
    this.battleOpponent = opponent;
    this.returnRoom = returnRoom;
    this.battleLocalSummary = null;
    this.battleOppSummary = null;
    this.battleFinished = false;
    this.rematchLocalVoted = false;
    this.rematchOppVoted = false;
    this.localMotion = emptyMotion(this.localId);

    this.subscribeTopic(`${TOPIC_PREFIX}/b/${battleId}`);

    this.onMessageCb({
      type: 'battle:start',
      battleId,
      laps,
      slot,
      startAtMs: Date.now() + 300,
      opponent,
      returnRoom,
    });
  }

  private checkBattleCompletion(): void {
    if (this.battleFinished) return;
    if (this.battleLocalSummary && this.battleOppSummary) {
      this.finalizeBattle('completed');
    } else if (this.battleFinishTimer === null && (this.battleLocalSummary || this.battleOppSummary)) {
      this.battleFinishTimer = window.setTimeout(() => {
        this.finalizeBattle('completed');
      }, 4500);
    }
  }

  private finalizeBattle(reason: 'completed' | 'opponent_left'): void {
    if (this.battleFinished || !this.battleOpponent || !this.localProfile) return;
    this.battleFinished = true;
    if (this.battleFinishTimer !== null) {
      window.clearTimeout(this.battleFinishTimer);
      this.battleFinishTimer = null;
    }

    const me: BattleFinishPlayerSummary = this.battleLocalSummary ?? {
      id: this.localId,
      nickname: this.localProfile.nickname,
      score: Math.round(this.localMotion.score + this.localMotion.pendingPoints * this.localMotion.comboMult),
      maxCombo: Math.max(1, this.localMotion.comboMult),
      maxAngleDeg: 0,
      tandemSeconds: 0,
      clippingHits: 0,
      elapsedTime: 0,
    };
    const opp: BattleFinishPlayerSummary = this.battleOppSummary ?? {
      id: this.battleOpponent.id,
      nickname: this.battleOpponent.nickname,
      score: Math.round(this.battleOpponent.score + this.battleOpponent.pendingPoints * this.battleOpponent.comboMult),
      maxCombo: Math.max(1, this.battleOpponent.comboMult),
      maxAngleDeg: 0,
      tandemSeconds: 0,
      clippingHits: 0,
      elapsedTime: 0,
    };

    const winnerId =
      reason === 'opponent_left'
        ? this.localId
        : me.score >= opp.score
        ? me.id
        : opp.id;

    this.onMessageCb({
      type: 'battle:finish_result',
      battleId: this.battleId,
      winnerId,
      reason,
      players: [me, opp],
    });
  }

  private tryTriggerRematch(): void {
    if (!this.rematchLocalVoted || !this.rematchOppVoted || !this.battleOpponent || !this.localProfile) return;
    const nextBattleId = `${this.battleId.split('-R')[0]}-R${this.rematchRound++}`;
    this.startBattleSession(nextBattleId, this.battleLaps, this.battleSlot, this.battleOpponent, this.returnRoom);
  }

  private handleMqttMessage(topic: string, raw: string): void {
    if (!this.activeTopicPrefix || !topic.startsWith(this.activeTopicPrefix + '/')) return;
    const sub = topic.slice(this.activeTopicPrefix.length + 1);
    const parts = sub.split('/');
    const channel = parts[0];
    const senderId = parts[1];
    if (!senderId) return;

    // OPEN WORLD MESSAGES
    if (this.mode === 'open_world') {
      if (senderId === this.localId && channel !== 'ctrl') return;

      if (channel === 'presence') {
        if (!raw) {
          if (this.openWorldPeers.delete(senderId)) {
            this.onMessageCb({ type: 'player:left', playerId: senderId });
          }
          return;
        }
        try {
          const pkt = JSON.parse(raw) as PresencePacket;
          if (!pkt?.snapshot || Date.now() - pkt.ts > STALE_MS) return;
          const existed = this.openWorldPeers.has(senderId);
          this.openWorldPeers.set(senderId, { snapshot: pkt.snapshot, lastSeen: Date.now() });
          this.onMessageCb({
            type: existed ? 'player:updated' : 'player:joined',
            player: pkt.snapshot,
          });
        } catch {
          // Ignore malformed
        }
        return;
      }

      if (channel === 'state' && raw) {
        try {
          const motion = JSON.parse(raw) as RemoteCarMotion;
          const peer = this.openWorldPeers.get(senderId);
          if (peer) {
            peer.lastSeen = Date.now();
            peer.snapshot = { ...peer.snapshot, ...motion };
          }
          this.onMessageCb({ type: 'room:states', players: [motion] });
        } catch {
          // Ignore
        }
        return;
      }

      if (channel === 'ctrl' && senderId === this.localId && raw) {
        try {
          const pkt = JSON.parse(raw) as OpenWorldCtrlPacket;
          if (pkt.kind === 'challenge_invite') {
            this.pendingIncomingChallenges.set(pkt.invite.id, pkt.invite);
            this.onMessageCb({ type: 'challenge:received', challenge: pkt.invite });
          } else if (pkt.kind === 'challenge_status') {
            if (this.outgoingChallengeTimer !== null) {
              window.clearTimeout(this.outgoingChallengeTimer);
              this.outgoingChallengeTimer = null;
            }
            this.activeOutgoingChallenge = null;
            this.onMessageCb({
              type: 'challenge:status',
              challengeId: pkt.challengeId,
              status: pkt.status,
              message: pkt.message,
            });
          } else if (pkt.kind === 'challenge_start') {
            if (this.outgoingChallengeTimer !== null) {
              window.clearTimeout(this.outgoingChallengeTimer);
              this.outgoingChallengeTimer = null;
            }
            this.activeOutgoingChallenge = null;
            this.startBattleSession(pkt.battleId, pkt.laps, 0, pkt.opponent, this.returnRoom);
          }
        } catch {
          // Ignore
        }
      }
      return;
    }

    // QUEUE MATCHMAKING MESSAGES
    if (this.mode === 'queue') {
      if (channel === 'waiting') {
        if (senderId === this.localId) return;
        if (!raw) {
          this.waitingPeers.delete(senderId);
          return;
        }
        try {
          const pkt = JSON.parse(raw) as WaitingPacket;
          if (!pkt?.id || Date.now() - pkt.ts > STALE_MS) return;
          this.waitingPeers.set(senderId, pkt);
          this.tryMatchWithWaitingPeer(false);
          if (this.localId > senderId) {
            window.setTimeout(() => {
              if (this.mode === 'queue') this.tryMatchWithWaitingPeer(true);
            }, 1200);
          }
        } catch {
          // Ignore
        }
        return;
      }

      if (channel === 'pair' && senderId === this.localId && raw && this.localProfile) {
        try {
          const pkt = JSON.parse(raw) as QueuePairPacket;
          if (pkt.kind === 'pair_offer') {
            if (this.pendingOffer) {
              // Both offered simultaneously: smaller ID's offer wins cleanly
              if (pkt.fromId > this.localId) return;
              window.clearTimeout(this.pendingOffer.timer);
              this.pendingOffer = null;
            }
            const mySnap = toSnapshot(this.localId, this.localProfile, this.localMotion);
            this.publish(
              `${TOPIC_PREFIX}/q/${this.queueKey}/pair/${pkt.fromId}`,
              {
                kind: 'pair_ack',
                battleId: pkt.battleId,
                fromId: this.localId,
                profile: this.localProfile,
              } satisfies QueuePairPacket,
              false,
              1,
            );
            const oppSnap = toSnapshot(pkt.fromId, pkt.profile, emptyMotion(pkt.fromId));
            void mySnap;
            this.startBattleSession(pkt.battleId, pkt.laps, 1, oppSnap, null);
          } else if (pkt.kind === 'pair_ack') {
            if (!this.pendingOffer || this.pendingOffer.battleId !== pkt.battleId) return;
            window.clearTimeout(this.pendingOffer.timer);
            const laps = this.pendingOffer.laps;
            this.pendingOffer = null;
            const oppSnap = toSnapshot(pkt.fromId, pkt.profile, emptyMotion(pkt.fromId));
            this.startBattleSession(pkt.battleId, laps, 0, oppSnap, null);
          }
        } catch {
          // Ignore
        }
      }
      return;
    }

    // ACTIVE 1v1 BATTLE MESSAGES
    if (this.mode === 'battle' && senderId !== this.localId && raw) {
      if (channel === 'state') {
        try {
          const motion = JSON.parse(raw) as RemoteCarMotion;
          if (this.battleOpponent) {
            this.battleOpponent = { ...this.battleOpponent, ...motion };
          }
          this.onMessageCb({ type: 'room:states', players: [motion] });
        } catch {
          // Ignore
        }
        return;
      }

      if (channel === 'ctrl') {
        try {
          const pkt = JSON.parse(raw) as BattleCtrlPacket;
          if (pkt.kind === 'finish') {
            this.battleOppSummary = pkt.summary;
            this.checkBattleCompletion();
          } else if (pkt.kind === 'rematch') {
            this.rematchOppVoted = true;
            this.onMessageCb({
              type: 'battle:rematch_waiting',
              battleId: this.battleId,
              fromId: senderId,
            });
            this.tryTriggerRematch();
          } else if (pkt.kind === 'leave') {
            if (!this.battleFinished) {
              this.finalizeBattle('opponent_left');
            }
          }
        } catch {
          // Ignore
        }
      }
    }
  }

  public disconnect(): void {
    this.leaveCurrentMode();
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // Ignore
      }
      this.client = null;
    }
    this.onStatusCb('disconnected', null);
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('pagehide', this.onBeforeUnloadBound);
    this.disconnect();
  }
}
