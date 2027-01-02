import Peer, { type DataConnection } from 'peerjs';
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

const PEER_NS = 'driftbr-v2';
const MAX_OPEN_WORLD_PLAYERS = 8;
const MAX_PUBLIC_SLOTS = 4;

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

interface HostPeerSlot {
  id: string;
  conn: DataConnection;
  profile: PlayerProfilePayload;
  motion: RemoteCarMotion;
  location: 'idle' | 'open_world' | 'battle';
  battleId: string | null;
  lastReturnRoom: { kind: RoomKind; roomCode: string } | null;
}

interface HostBattleSession {
  id: string;
  laps: DriftLaps;
  playerIds: [string, string];
  results: Map<string, BattleFinishPlayerSummary>;
  rematchVotes: Set<string>;
  finishTimeout: number | null;
  finished: boolean;
}

interface HostChallengeEntry {
  invite: ChallengeInvite;
  timer: number;
}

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
 * Serverless WebRTC Peer-to-Peer multiplayer transport using PeerJS cloud signaling.
 * Automatically activates when deployed on static hosts without WebSocket servers (e.g. Vercel).
 */
export class PeerMultiplayerTransport {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private isHost = false;
  private localId = '';
  private localProfile: PlayerProfilePayload | null = null;
  private localMotion: RemoteCarMotion = emptyMotion('');
  private localLocation: 'idle' | 'open_world' | 'queue' | 'battle' = 'idle';
  private localBattleId: string | null = null;
  private localReturnRoom: { kind: RoomKind; roomCode: string } | null = null;

  private roomCode = '';
  private roomKind: RoomKind = 'public';
  private queueLaps: DriftLaps = 2;
  private hostPeers = new Map<string, HostPeerSlot>();
  private hostBattles = new Map<string, HostBattleSession>();
  private hostChallenges = new Map<string, HostChallengeEntry>();
  private syncInterval: number | null = null;
  private seq = 1;
  private disposed = false;
  private intentionalClose = false;

  private onMessageCb: (msg: ServerWsMessage) => void;
  private onStatusCb: (status: 'disconnected' | 'connecting' | 'connected', playerId: string | null) => void;

  constructor(
    onMessage: (msg: ServerWsMessage) => void,
    onStatus: (status: 'disconnected' | 'connecting' | 'connected', playerId: string | null) => void,
  ) {
    this.onMessageCb = onMessage;
    this.onStatusCb = onStatus;
  }

  public connect(profile: PlayerProfilePayload, initialAction?: ClientWsMessage): void {
    this.localProfile = normalizeProfile(profile);
    if (!initialAction) return;

    if (initialAction.type === 'open_world:join') {
      void this.startOpenWorld(initialAction.kind, initialAction.roomCode, initialAction.profile);
    } else if (initialAction.type === 'match:find') {
      void this.startMatchmaking(initialAction.kind, initialAction.roomCode, initialAction.laps, initialAction.profile);
    }
  }

  public send(msg: ClientWsMessage): void {
    if (this.disposed) return;

    if (msg.type === 'ping') return;

    if (msg.type === 'open_world:join') {
      void this.startOpenWorld(msg.kind, msg.roomCode, msg.profile);
      return;
    }

    if (msg.type === 'match:find') {
      void this.startMatchmaking(msg.kind, msg.roomCode, msg.laps, msg.profile);
      return;
    }

    if (msg.type === 'open_world:leave' || msg.type === 'match:cancel') {
      this.teardownSession();
      this.onStatusCb('disconnected', null);
      if (msg.type === 'match:cancel') {
        this.onMessageCb({ type: 'match:cancelled' });
      }
      return;
    }

    if (this.isHost) {
      this.handleClientMessageAsHost(this.localId, msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
      if (msg.type === 'battle:leave') {
        this.teardownSession();
        this.onStatusCb('disconnected', null);
      }
    }
  }

  public disconnect(): void {
    this.teardownSession();
    this.onStatusCb('disconnected', null);
  }

  public dispose(): void {
    this.disposed = true;
    this.teardownSession();
  }

  private teardownSession(): void {
    this.intentionalClose = true;
    if (this.syncInterval !== null) {
      window.clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    for (const c of this.hostChallenges.values()) {
      window.clearTimeout(c.timer);
    }
    this.hostChallenges.clear();

    for (const b of this.hostBattles.values()) {
      if (b.finishTimeout !== null) {
        window.clearTimeout(b.finishTimeout);
      }
    }
    this.hostBattles.clear();

    for (const slot of this.hostPeers.values()) {
      try {
        slot.conn.close();
      } catch {
        // Ignore close error
      }
    }
    this.hostPeers.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Ignore close error
      }
      this.hostConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore destroy error
      }
      this.peer = null;
    }

    this.isHost = false;
    this.localLocation = 'idle';
    this.localBattleId = null;
    this.intentionalClose = false;
  }

  private async startOpenWorld(
    kind: RoomKind,
    requestedCode: string | undefined,
    profile: PlayerProfilePayload,
  ): Promise<void> {
    this.teardownSession();
    this.localProfile = normalizeProfile(profile);
    this.onStatusCb('connecting', null);

    if (kind === 'private') {
      const code = sanitizeRoomCode(requestedCode ?? '') || `PRIV${Math.floor(10 + Math.random() * 89)}`;
      const hostId = `${PEER_NS}-ow-priv-${code}`;
      const ok = await this.joinOrHostOpenWorldSlot(hostId, code, 'private');
      if (!ok && !this.disposed) {
        this.onStatusCb('disconnected', null);
        this.onMessageCb({
          type: 'error',
          message: `Não foi possível entrar na sala ${code}. Tente novamente.`,
        });
      }
      return;
    }

    // Public room: try slots 1..MAX_PUBLIC_SLOTS
    for (let slot = 1; slot <= MAX_PUBLIC_SLOTS; slot++) {
      if (this.disposed) return;
      const code = `CID-${slot}`;
      const hostId = `${PEER_NS}-ow-pub-${slot}`;
      const ok = await this.joinOrHostOpenWorldSlot(hostId, code, 'public');
      if (ok) return;
    }

    if (!this.disposed) {
      this.onStatusCb('disconnected', null);
      this.onMessageCb({
        type: 'error',
        message: 'Não foi possível conectar à sala pública online.',
      });
    }
  }

  private async startMatchmaking(
    kind: RoomKind,
    requestedCode: string | undefined,
    laps: DriftLaps,
    profile: PlayerProfilePayload,
  ): Promise<void> {
    this.teardownSession();
    this.localProfile = normalizeProfile(profile);
    this.queueLaps = laps === 3 ? 3 : 2;
    this.onStatusCb('connecting', null);

    if (kind === 'private') {
      const code = sanitizeRoomCode(requestedCode ?? '');
      if (!code) {
        this.onStatusCb('disconnected', null);
        this.onMessageCb({ type: 'error', message: 'Digite um código de sala para duelo privado.' });
        return;
      }
      const hostId = `${PEER_NS}-q-priv-${code}`;
      const ok = await this.joinOrHostQueueSlot(hostId, 'private', code);
      if (!ok && !this.disposed) {
        this.onStatusCb('disconnected', null);
        this.onMessageCb({ type: 'error', message: `Sala ${code} ocupada ou indisponível.` });
      }
      return;
    }

    for (let slot = 1; slot <= MAX_PUBLIC_SLOTS; slot++) {
      if (this.disposed) return;
      const hostId = `${PEER_NS}-q-pub-${slot}`;
      const ok = await this.joinOrHostQueueSlot(hostId, 'public', undefined);
      if (ok) return;
    }

    if (!this.disposed) {
      this.onStatusCb('disconnected', null);
      this.onMessageCb({
        type: 'error',
        message: 'Filas ocupadas no momento. Tente novamente em instantes.',
      });
    }
  }

  private tryOpenPeer(desiredId?: string): Promise<{ peer: Peer; id: string }> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = desiredId ? new Peer(desiredId, PEER_OPTIONS) : new Peer(PEER_OPTIONS);
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          peer.destroy();
        } catch {
          // Ignore
        }
        reject(new Error('timeout'));
      }, 6500);

      peer.on('open', (id) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({ peer, id });
      });

      peer.on('error', (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          peer.destroy();
        } catch {
          // Ignore
        }
        reject(err);
      });
    });
  }

  private tryConnectHost(peer: Peer, hostId: string): Promise<DataConnection> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const conn = peer.connect(hostId, { reliable: true });
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          conn.close();
        } catch {
          // Ignore
        }
        reject(new Error('conn-timeout'));
      }, 6500);

      const onPeerErr = (err: { type?: string }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        peer.off('error', onPeerErr);
        reject(err);
      };
      peer.on('error', onPeerErr);

      conn.on('open', () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        peer.off('error', onPeerErr);
        resolve(conn);
      });

      conn.on('error', (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        peer.off('error', onPeerErr);
        reject(err);
      });
    });
  }

  private async joinOrHostOpenWorldSlot(
    hostId: string,
    roomCode: string,
    kind: RoomKind,
  ): Promise<boolean> {
    // 1) Try claiming host ID
    try {
      const { peer, id } = await this.tryOpenPeer(hostId);
      if (this.disposed) {
        peer.destroy();
        return false;
      }
      this.becomeOpenWorldHost(peer, id, roomCode, kind);
      return true;
    } catch (err: unknown) {
      const errType = (err as { type?: string })?.type;
      if (errType !== 'unavailable-id') {
        return false;
      }
    }

    // 2) Host already exists: connect as client
    let clientPeer: Peer;
    let clientId: string;
    try {
      const res = await this.tryOpenPeer();
      clientPeer = res.peer;
      clientId = res.id;
    } catch {
      return false;
    }

    try {
      const conn = await this.tryConnectHost(clientPeer, hostId);
      if (this.disposed) {
        clientPeer.destroy();
        return false;
      }
      const accepted = await this.handshakeAsClient(clientPeer, clientId, conn, {
        type: 'open_world:join',
        kind,
        roomCode,
        profile: this.localProfile!,
      });
      if (!accepted) {
        clientPeer.destroy();
        return false;
      }
      return true;
    } catch {
      try {
        clientPeer.destroy();
      } catch {
        // Ignore
      }
      return false;
    }
  }

  private async joinOrHostQueueSlot(
    hostId: string,
    kind: RoomKind,
    roomCode?: string,
  ): Promise<boolean> {
    try {
      const { peer, id } = await this.tryOpenPeer(hostId);
      if (this.disposed) {
        peer.destroy();
        return false;
      }
      this.becomeQueueHost(peer, id, kind, roomCode);
      return true;
    } catch (err: unknown) {
      const errType = (err as { type?: string })?.type;
      if (errType !== 'unavailable-id') {
        return false;
      }
    }

    let clientPeer: Peer;
    let clientId: string;
    try {
      const res = await this.tryOpenPeer();
      clientPeer = res.peer;
      clientId = res.id;
    } catch {
      return false;
    }

    try {
      const conn = await this.tryConnectHost(clientPeer, hostId);
      if (this.disposed) {
        clientPeer.destroy();
        return false;
      }
      const accepted = await this.handshakeAsClient(clientPeer, clientId, conn, {
        type: 'match:find',
        kind,
        roomCode,
        laps: this.queueLaps,
        profile: this.localProfile!,
      });
      if (!accepted) {
        clientPeer.destroy();
        return false;
      }
      return true;
    } catch {
      try {
        clientPeer.destroy();
      } catch {
        // Ignore
      }
      return false;
    }
  }

  private handshakeAsClient(
    clientPeer: Peer,
    clientId: string,
    conn: DataConnection,
    joinMsg: ClientWsMessage,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(false);
      }, 4500);

      const handleData = (raw: unknown) => {
        const msg = raw as ServerWsMessage;
        if (!settled) {
          if (msg.type === 'error' && (msg.message === 'ROOM_FULL' || msg.message === 'QUEUE_BUSY')) {
            settled = true;
            window.clearTimeout(timer);
            conn.off('data', handleData);
            resolve(false);
            return;
          }
          if (msg.type === 'open_world:init' || msg.type === 'battle:start' || msg.type === 'match:searching') {
            settled = true;
            window.clearTimeout(timer);
            this.peer = clientPeer;
            this.hostConn = conn;
            this.isHost = false;
            this.localId = clientId;
            if (msg.type === 'open_world:init') {
              this.localLocation = 'open_world';
              this.roomCode = msg.roomCode;
              this.roomKind = msg.kind;
            } else if (msg.type === 'battle:start') {
              this.localLocation = 'battle';
            } else {
              this.localLocation = 'queue';
            }
            this.onStatusCb('connected', clientId);
            this.onMessageCb({ type: 'welcome', playerId: clientId });
            this.onMessageCb(msg);
            this.attachClientConnListeners(clientPeer, conn);
            resolve(true);
            return;
          }
        }
      };

      conn.on('data', handleData);
      conn.on('close', () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(false);
        }
      });

      conn.send(joinMsg);
    });
  }

  private attachClientConnListeners(clientPeer: Peer, conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as ServerWsMessage;
      if (msg.type === 'battle:start') this.localLocation = 'battle';
      this.onMessageCb(msg);
    });
    conn.on('close', () => {
      if (this.hostConn === conn && !this.intentionalClose && !this.disposed) {
        const wasOpenWorld = this.localLocation === 'open_world';
        const prevKind = this.roomKind;
        const prevCode = this.roomCode;
        const prevProfile = this.localProfile;
        this.teardownSession();
        if (wasOpenWorld && prevProfile) {
          this.onMessageCb({ type: 'error', message: 'Reconectando sala online...' });
          void this.startOpenWorld(prevKind, prevCode, prevProfile);
          return;
        }
        this.onStatusCb('disconnected', null);
        this.onMessageCb({
          type: 'error',
          message: 'Conexão com o anfitrião da sala encerrada.',
        });
      }
    });
    clientPeer.on('disconnected', () => {
      if (!this.intentionalClose && !this.disposed) {
        try {
          clientPeer.reconnect();
        } catch {
          // Ignore
        }
      }
    });
  }

  private becomeOpenWorldHost(
    peer: Peer,
    id: string,
    roomCode: string,
    kind: RoomKind,
  ): void {
    this.peer = peer;
    this.isHost = true;
    this.localId = id;
    this.roomCode = roomCode;
    this.roomKind = kind;
    this.localLocation = 'open_world';
    this.localReturnRoom = { kind, roomCode };
    this.localMotion = emptyMotion(id);
    this.localMotion.x = -4.5;
    this.localMotion.z = -18;

    this.setupHostLifecycle(peer);
    this.onStatusCb('connected', id);
    this.onMessageCb({ type: 'welcome', playerId: id });
    this.onMessageCb({
      type: 'open_world:init',
      roomCode,
      kind,
      players: [],
    });
  }

  private becomeQueueHost(
    peer: Peer,
    id: string,
    kind: RoomKind,
    roomCode?: string,
  ): void {
    this.peer = peer;
    this.isHost = true;
    this.localId = id;
    this.roomCode = roomCode ?? '';
    this.roomKind = kind;
    this.localLocation = 'queue';
    this.localReturnRoom = null;
    this.localMotion = emptyMotion(id);

    this.setupHostLifecycle(peer);
    this.onStatusCb('connected', id);
    this.onMessageCb({ type: 'welcome', playerId: id });
    this.onMessageCb({
      type: 'match:searching',
      kind,
      roomCode,
      laps: this.queueLaps,
      queueSize: 1,
    });
  }

  private setupHostLifecycle(peer: Peer): void {
    peer.on('connection', (conn) => {
      conn.on('data', (raw) => {
        const msg = raw as ClientWsMessage;
        this.handleIncomingPeerMessage(conn, msg);
      });
      conn.on('close', () => {
        this.handlePeerDisconnected(conn);
      });
    });

    this.syncInterval = window.setInterval(() => {
      this.broadcastTick();
    }, 50);
  }

  private sendToPlayer(playerId: string, msg: ServerWsMessage): void {
    if (playerId === this.localId) {
      this.onMessageCb(msg);
      return;
    }
    const slot = this.hostPeers.get(playerId);
    if (slot && slot.conn.open) {
      slot.conn.send(msg);
    }
  }

  private broadcastOpenWorld(msg: ServerWsMessage, exceptId?: string): void {
    if (this.localLocation === 'open_world' && this.localId !== exceptId) {
      this.onMessageCb(msg);
    }
    for (const slot of this.hostPeers.values()) {
      if (slot.location === 'open_world' && slot.id !== exceptId && slot.conn.open) {
        slot.conn.send(msg);
      }
    }
  }

  private getPlayerProfile(playerId: string): PlayerProfilePayload | null {
    if (playerId === this.localId) return this.localProfile;
    return this.hostPeers.get(playerId)?.profile ?? null;
  }

  private getPlayerMotion(playerId: string): RemoteCarMotion | null {
    if (playerId === this.localId) return this.localMotion;
    return this.hostPeers.get(playerId)?.motion ?? null;
  }

  private getPlayerLocation(playerId: string): 'idle' | 'open_world' | 'queue' | 'battle' {
    if (playerId === this.localId) return this.localLocation;
    return this.hostPeers.get(playerId)?.location ?? 'idle';
  }

  private handleIncomingPeerMessage(conn: DataConnection, msg: ClientWsMessage): void {
    const peerId = conn.peer;

    if (msg.type === 'open_world:join') {
      const openCount =
        (this.localLocation === 'open_world' ? 1 : 0) +
        Array.from(this.hostPeers.values()).filter((p) => p.location === 'open_world').length;

      if (openCount >= MAX_OPEN_WORLD_PLAYERS) {
        conn.send({ type: 'error', message: 'ROOM_FULL' } satisfies ServerWsMessage);
        window.setTimeout(() => conn.close(), 150);
        return;
      }

      const profile = normalizeProfile(msg.profile);
      const motion = emptyMotion(peerId);
      const idx = openCount;
      motion.x = idx % 2 === 0 ? -4.5 : 4.5;
      motion.z = -18 + idx * 6.5;

      const existing: RemotePlayerSnapshot[] = [];
      if (this.localLocation === 'open_world' && this.localProfile) {
        existing.push(toSnapshot(this.localId, this.localProfile, this.localMotion));
      }
      for (const slot of this.hostPeers.values()) {
        if (slot.location === 'open_world') {
          existing.push(toSnapshot(slot.id, slot.profile, slot.motion));
        }
      }

      const newSlot: HostPeerSlot = {
        id: peerId,
        conn,
        profile,
        motion,
        location: 'open_world',
        battleId: null,
        lastReturnRoom: { kind: this.roomKind, roomCode: this.roomCode },
      };
      this.hostPeers.set(peerId, newSlot);

      conn.send({
        type: 'open_world:init',
        roomCode: this.roomCode,
        kind: this.roomKind,
        players: existing,
      } satisfies ServerWsMessage);

      this.broadcastOpenWorld(
        { type: 'player:joined', player: toSnapshot(peerId, profile, motion) },
        peerId,
      );
      return;
    }

    if (msg.type === 'match:find') {
      if (this.localLocation !== 'queue' || this.hostPeers.size > 0) {
        conn.send({ type: 'error', message: 'QUEUE_BUSY' } satisfies ServerWsMessage);
        window.setTimeout(() => conn.close(), 150);
        return;
      }
      const profile = normalizeProfile(msg.profile);
      const motion = emptyMotion(peerId);
      this.hostPeers.set(peerId, {
        id: peerId,
        conn,
        profile,
        motion,
        location: 'battle',
        battleId: null,
        lastReturnRoom: null,
      });
      this.startHostBattle(this.localId, peerId, this.queueLaps);
      return;
    }

    this.handleClientMessageAsHost(peerId, msg);
  }

  private handleClientMessageAsHost(senderId: string, msg: ClientWsMessage): void {
    switch (msg.type) {
      case 'player:profile': {
        const clean = normalizeProfile(msg.profile);
        if (senderId === this.localId) {
          this.localProfile = clean;
        } else {
          const slot = this.hostPeers.get(senderId);
          if (slot) slot.profile = clean;
        }
        const motion = this.getPlayerMotion(senderId);
        if (motion && this.getPlayerLocation(senderId) === 'open_world') {
          this.broadcastOpenWorld(
            { type: 'player:updated', player: toSnapshot(senderId, clean, motion) },
            senderId,
          );
        }
        break;
      }

      case 'player:state': {
        const target = this.getPlayerMotion(senderId);
        if (!target) return;
        target.x = msg.x;
        target.z = msg.z;
        target.heading = msg.heading;
        target.vx = msg.vx;
        target.vz = msg.vz;
        target.slipAngle = msg.slipAngle;
        target.steerAngle = msg.steerAngle;
        target.rpm = msg.rpm;
        target.nitroActive = msg.nitroActive;
        target.handbrake = msg.handbrake;
        target.score = msg.score;
        target.pendingPoints = msg.pendingPoints;
        target.comboMult = msg.comboMult;
        target.isDrifting = msg.isDrifting;
        target.lap = msg.lap;
        break;
      }

      case 'challenge:send': {
        if (this.getPlayerLocation(senderId) !== 'open_world') return;
        if (this.getPlayerLocation(msg.targetId) !== 'open_world' || msg.targetId === senderId) {
          this.sendToPlayer(senderId, {
            type: 'challenge:status',
            challengeId: '',
            status: 'busy',
            message: 'Jogador não está mais disponível na sala.',
          });
          return;
        }

        const senderProfile = this.getPlayerProfile(senderId);
        const targetProfile = this.getPlayerProfile(msg.targetId);
        if (!senderProfile || !targetProfile) return;

        for (const [cid, entry] of this.hostChallenges) {
          if (entry.invite.fromId === senderId) {
            window.clearTimeout(entry.timer);
            this.hostChallenges.delete(cid);
          }
        }

        const cid = `C-${Date.now()}-${this.seq++}`;
        const invite: ChallengeInvite = {
          id: cid,
          fromId: senderId,
          fromNickname: senderProfile.nickname,
          toId: msg.targetId,
          laps: msg.laps === 3 ? 3 : 2,
          expiresAt: Date.now() + 15000,
        };
        const timer = window.setTimeout(() => {
          if (!this.hostChallenges.has(cid)) return;
          this.hostChallenges.delete(cid);
          this.sendToPlayer(senderId, {
            type: 'challenge:status',
            challengeId: cid,
            status: 'expired',
            message: `${targetProfile.nickname} não respondeu a tempo.`,
          });
          this.sendToPlayer(msg.targetId, {
            type: 'challenge:status',
            challengeId: cid,
            status: 'expired',
            message: 'Desafio expirado.',
          });
        }, 15000);

        this.hostChallenges.set(cid, { invite, timer });
        this.sendToPlayer(senderId, {
          type: 'challenge:sent',
          challenge: invite,
          targetNickname: targetProfile.nickname,
        });
        this.sendToPlayer(msg.targetId, { type: 'challenge:received', challenge: invite });
        break;
      }

      case 'challenge:respond': {
        const entry = this.hostChallenges.get(msg.challengeId);
        if (!entry || entry.invite.toId !== senderId) return;
        window.clearTimeout(entry.timer);
        this.hostChallenges.delete(msg.challengeId);

        const responderProfile = this.getPlayerProfile(senderId);
        if (!msg.accept) {
          this.sendToPlayer(entry.invite.fromId, {
            type: 'challenge:status',
            challengeId: entry.invite.id,
            status: 'declined',
            message: `${responderProfile?.nickname ?? 'Rival'} recusou o desafio.`,
          });
          return;
        }

        if (
          this.getPlayerLocation(entry.invite.fromId) !== 'open_world' ||
          this.getPlayerLocation(senderId) !== 'open_world'
        ) {
          this.sendToPlayer(senderId, {
            type: 'challenge:status',
            challengeId: entry.invite.id,
            status: 'busy',
            message: 'O desafiante não está mais disponível.',
          });
          return;
        }

        this.sendToPlayer(entry.invite.fromId, {
          type: 'challenge:status',
          challengeId: entry.invite.id,
          status: 'accepted',
          message: 'Desafio aceito! Carregando circuito...',
        });
        this.startHostBattle(entry.invite.fromId, senderId, entry.invite.laps);
        break;
      }

      case 'battle:finish': {
        const battleId =
          senderId === this.localId ? this.localBattleId : this.hostPeers.get(senderId)?.battleId ?? null;
        if (!battleId) return;
        const battle = this.hostBattles.get(battleId);
        if (!battle || battle.finished) return;
        const prof = this.getPlayerProfile(senderId);

        battle.results.set(senderId, {
          id: senderId,
          nickname: prof?.nickname ?? 'PilotoBR',
          score: Math.round(msg.score),
          maxCombo: Math.max(1, msg.maxCombo),
          maxAngleDeg: Math.round(msg.maxAngleDeg),
          tandemSeconds: Math.round(msg.tandemSeconds * 10) / 10,
          clippingHits: Math.max(0, msg.clippingHits),
          elapsedTime: msg.elapsedTime,
        });

        if (battle.results.size >= 2) {
          this.finalizeHostBattle(battle, 'completed');
        } else if (battle.finishTimeout === null) {
          battle.finishTimeout = window.setTimeout(() => {
            this.finalizeHostBattle(battle, 'completed');
          }, 4500);
        }
        break;
      }

      case 'battle:rematch': {
        const battleId =
          senderId === this.localId ? this.localBattleId : this.hostPeers.get(senderId)?.battleId ?? null;
        if (!battleId) return;
        const battle = this.hostBattles.get(battleId);
        if (!battle) return;
        const [p0, p1] = battle.playerIds;
        const otherId = p0 === senderId ? p1 : p0;
        const otherBattleId =
          otherId === this.localId ? this.localBattleId : this.hostPeers.get(otherId)?.battleId ?? null;
        if (otherBattleId !== battle.id) {
          this.sendToPlayer(senderId, { type: 'error', message: 'O adversário saiu da batalha.' });
          return;
        }
        battle.rematchVotes.add(senderId);
        if (battle.rematchVotes.size >= 2) {
          this.hostBattles.delete(battle.id);
          this.startHostBattle(p0, p1, battle.laps);
        } else {
          this.sendToPlayer(otherId, {
            type: 'battle:rematch_waiting',
            battleId: battle.id,
            fromId: senderId,
          });
          this.sendToPlayer(senderId, {
            type: 'battle:rematch_waiting',
            battleId: battle.id,
            fromId: senderId,
          });
        }
        break;
      }

      case 'battle:leave': {
        this.leaveHostBattle(senderId);
        if (senderId === this.localId) {
          this.teardownSession();
          this.onStatusCb('disconnected', null);
        }
        break;
      }
    }
  }

  private startHostBattle(idA: string, idB: string, laps: DriftLaps): void {
    const profA = this.getPlayerProfile(idA);
    const profB = this.getPlayerProfile(idB);
    const motA = this.getPlayerMotion(idA);
    const motB = this.getPlayerMotion(idB);
    if (!profA || !profB || !motA || !motB) return;

    const wasOpenA = this.getPlayerLocation(idA) === 'open_world';
    const wasOpenB = this.getPlayerLocation(idB) === 'open_world';
    if (wasOpenA) this.broadcastOpenWorld({ type: 'player:left', playerId: idA }, idA);
    if (wasOpenB) this.broadcastOpenWorld({ type: 'player:left', playerId: idB }, idB);

    const battleId = `B-${Date.now()}-${this.seq++}`;
    const setLoc = (id: string) => {
      if (id === this.localId) {
        this.localLocation = 'battle';
        this.localBattleId = battleId;
      } else {
        const s = this.hostPeers.get(id);
        if (s) {
          s.location = 'battle';
          s.battleId = battleId;
        }
      }
    };
    setLoc(idA);
    setLoc(idB);

    motA.score = 0;
    motA.pendingPoints = 0;
    motA.comboMult = 1;
    motA.lap = 1;
    motB.score = 0;
    motB.pendingPoints = 0;
    motB.comboMult = 1;
    motB.lap = 1;

    const session: HostBattleSession = {
      id: battleId,
      laps,
      playerIds: [idA, idB],
      results: new Map(),
      rematchVotes: new Set(),
      finishTimeout: null,
      finished: false,
    };
    this.hostBattles.set(battleId, session);

    const retA = idA === this.localId ? this.localReturnRoom : this.hostPeers.get(idA)?.lastReturnRoom ?? null;
    const retB = idB === this.localId ? this.localReturnRoom : this.hostPeers.get(idB)?.lastReturnRoom ?? null;
    const startAtMs = Date.now() + 300;

    this.sendToPlayer(idA, {
      type: 'battle:start',
      battleId,
      laps,
      slot: 0,
      startAtMs,
      opponent: toSnapshot(idB, profB, motB),
      returnRoom: retA,
    });
    this.sendToPlayer(idB, {
      type: 'battle:start',
      battleId,
      laps,
      slot: 1,
      startAtMs,
      opponent: toSnapshot(idA, profA, motA),
      returnRoom: retB,
    });
  }

  private finalizeHostBattle(
    battle: HostBattleSession,
    reason: 'completed' | 'opponent_left',
  ): void {
    if (battle.finished) return;
    battle.finished = true;
    if (battle.finishTimeout !== null) {
      window.clearTimeout(battle.finishTimeout);
      battle.finishTimeout = null;
    }

    const [id0, id1] = battle.playerIds;
    const buildFallback = (id: string): BattleFinishPlayerSummary => {
      const prof = this.getPlayerProfile(id);
      const mot = this.getPlayerMotion(id);
      return {
        id,
        nickname: prof?.nickname ?? 'PilotoBR',
        score: mot ? Math.round(mot.score + mot.pendingPoints * mot.comboMult) : 0,
        maxCombo: Math.max(1, mot?.comboMult ?? 1),
        maxAngleDeg: 0,
        tandemSeconds: 0,
        clippingHits: 0,
        elapsedTime: 0,
      };
    };

    const s0 = battle.results.get(id0) ?? buildFallback(id0);
    const s1 = battle.results.get(id1) ?? buildFallback(id1);
    const b0 = id0 === this.localId ? this.localBattleId : this.hostPeers.get(id0)?.battleId ?? null;

    let winnerId: string | null = null;
    if (reason === 'opponent_left') {
      winnerId = b0 === battle.id ? id0 : id1;
    } else if (s0.score > s1.score) {
      winnerId = s0.id;
    } else if (s1.score > s0.score) {
      winnerId = s1.id;
    } else {
      winnerId = s0.id;
    }

    const msg: ServerWsMessage = {
      type: 'battle:finish_result',
      battleId: battle.id,
      winnerId,
      reason,
      players: [s0, s1],
    };
    if ((id0 === this.localId ? this.localBattleId : this.hostPeers.get(id0)?.battleId) === battle.id) {
      this.sendToPlayer(id0, msg);
    }
    if ((id1 === this.localId ? this.localBattleId : this.hostPeers.get(id1)?.battleId) === battle.id) {
      this.sendToPlayer(id1, msg);
    }
  }

  private leaveHostBattle(playerId: string): void {
    const battleId =
      playerId === this.localId ? this.localBattleId : this.hostPeers.get(playerId)?.battleId ?? null;
    if (playerId === this.localId) {
      this.localBattleId = null;
      if (this.localLocation === 'battle') this.localLocation = 'idle';
    } else {
      const slot = this.hostPeers.get(playerId);
      if (slot) {
        slot.battleId = null;
        if (slot.location === 'battle') slot.location = 'idle';
      }
    }
    if (!battleId) return;
    const battle = this.hostBattles.get(battleId);
    if (!battle) return;
    if (!battle.finished) {
      this.finalizeHostBattle(battle, 'opponent_left');
    }
  }

  private handlePeerDisconnected(conn: DataConnection): void {
    const peerId = conn.peer;
    const slot = this.hostPeers.get(peerId);
    if (!slot) return;
    const wasOpen = slot.location === 'open_world';
    this.leaveHostBattle(peerId);
    this.hostPeers.delete(peerId);

    for (const [cid, entry] of this.hostChallenges) {
      if (entry.invite.fromId === peerId || entry.invite.toId === peerId) {
        window.clearTimeout(entry.timer);
        this.hostChallenges.delete(cid);
      }
    }

    if (wasOpen) {
      this.broadcastOpenWorld({ type: 'player:left', playerId: peerId });
    }
  }

  private broadcastTick(): void {
    // Open world 20 Hz state sync
    const openStates: RemoteCarMotion[] = [];
    if (this.localLocation === 'open_world') {
      openStates.push({ ...this.localMotion });
    }
    for (const slot of this.hostPeers.values()) {
      if (slot.location === 'open_world') {
        openStates.push({ ...slot.motion });
      }
    }
    if (openStates.length >= 2) {
      this.broadcastOpenWorld({ type: 'room:states', players: openStates });
    }

    // Active 1v1 battles 20 Hz state sync
    for (const battle of this.hostBattles.values()) {
      if (battle.finished) continue;
      const [idA, idB] = battle.playerIds;
      const motA = this.getPlayerMotion(idA);
      const motB = this.getPlayerMotion(idB);
      if (motA && motB) {
        this.sendToPlayer(idA, { type: 'room:states', players: [{ ...motB }] });
        this.sendToPlayer(idB, { type: 'room:states', players: [{ ...motA }] });
      }
    }
  }
}
