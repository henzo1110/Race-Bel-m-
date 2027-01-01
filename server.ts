import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BattleFinishPlayerSummary,
  ChallengeInvite,
  ClientWsMessage,
  PlayerProfilePayload,
  RemoteCarMotion,
  RemotePlayerSnapshot,
  RoomKind,
  ServerWsMessage,
} from './src/game/multiplayerTypes.ts';
import type { CarId, DriftLaps } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_OPEN_WORLD_PLAYERS = 8;
const VALID_CARS: Set<CarId> = new Set(['fusca', 'uno', 'gol', 'opala', 'chrysler']);

interface ClientSession {
  id: string;
  ws: WebSocket;
  profile: PlayerProfilePayload;
  location: 'idle' | 'open_world' | 'queue' | 'battle';
  roomCode: string | null;
  roomKind: RoomKind | null;
  battleId: string | null;
  motion: RemoteCarMotion;
  lastReturnRoom: { kind: RoomKind; roomCode: string } | null;
}

interface OpenWorldRoom {
  code: string;
  kind: RoomKind;
  players: Map<string, ClientSession>;
}

interface QueueEntry {
  playerId: string;
  kind: RoomKind;
  roomCode: string;
  laps: DriftLaps;
  joinedAt: number;
}

interface BattleSession {
  id: string;
  laps: DriftLaps;
  players: [ClientSession, ClientSession];
  results: Map<string, BattleFinishPlayerSummary>;
  rematchVotes: Set<string>;
  finishTimeout: ReturnType<typeof setTimeout> | null;
  finished: boolean;
}

interface PendingChallenge {
  invite: ChallengeInvite;
  timer: ReturnType<typeof setTimeout>;
}

function sanitizeNick(raw: unknown): string {
  const cleaned = String(raw || '')
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .trim()
    .slice(0, 14);
  return cleaned || 'PilotoBR';
}

function sanitizeCode(raw: unknown): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function sanitizeProfile(raw: Partial<PlayerProfilePayload> | undefined): PlayerProfilePayload {
  const carId: CarId = raw && VALID_CARS.has(raw.carId as CarId) ? (raw.carId as CarId) : 'fusca';
  const visual = raw?.visual ?? {
    color: '#c7be9b',
    finish: 'gloss',
    stripeColor: '#e2e8f0',
    wheel: 'stock',
    wheelColor: '#d1d5db',
    livery: 'none',
    spoiler: 'none',
    exhaust: 'single',
    stance: 0,
    tint: 'clear',
    plate: 'DRFTBR',
  };
  const upgrades = raw?.upgrades ?? { engine: 1, turbo: 0, gearbox: 1, tires: 1, nitro: 0 };
  return {
    nickname: sanitizeNick(raw?.nickname),
    carId,
    visual: {
      ...visual,
      plate: String(visual.plate || 'DRFTBR').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7) || 'DRFTBR',
    },
    upgrades: {
      engine: Math.min(5, Math.max(1, Number(upgrades.engine) || 1)),
      turbo: Math.min(5, Math.max(0, Number(upgrades.turbo) || 0)),
      gearbox: Math.min(5, Math.max(1, Number(upgrades.gearbox) || 1)),
      tires: Math.min(5, Math.max(1, Number(upgrades.tires) || 1)),
      nitro: Math.min(5, Math.max(0, Number(upgrades.nitro) || 0)),
    },
  };
}

function toSnapshot(client: ClientSession): RemotePlayerSnapshot {
  return {
    ...client.motion,
    nickname: client.profile.nickname,
    carId: client.profile.carId,
    visual: client.profile.visual,
    upgrades: client.profile.upgrades,
  };
}

function send(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const clients = new Map<string, ClientSession>();
  const openRooms = new Map<string, OpenWorldRoom>();
  const matchQueue: QueueEntry[] = [];
  const battles = new Map<string, BattleSession>();
  const challenges = new Map<string, PendingChallenge>();
  let nextIdSeq = 1;
  let pubRoomCounter = 1;

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      playersOnline: clients.size,
      openRooms: openRooms.size,
      activeBattles: battles.size,
    });
  });

  function broadcastToOpenRoom(room: OpenWorldRoom, msg: ServerWsMessage, exceptId?: string): void {
    for (const [pid, peer] of room.players) {
      if (pid !== exceptId) {
        send(peer.ws, msg);
      }
    }
  }

  function removeFromQueue(playerId: string): void {
    for (let i = matchQueue.length - 1; i >= 0; i--) {
      if (matchQueue[i].playerId === playerId) {
        matchQueue.splice(i, 1);
      }
    }
  }

  function cancelChallengesFor(playerId: string): void {
    for (const [cid, entry] of challenges) {
      if (entry.invite.fromId === playerId || entry.invite.toId === playerId) {
        clearTimeout(entry.timer);
        challenges.delete(cid);
        const otherId = entry.invite.fromId === playerId ? entry.invite.toId : entry.invite.fromId;
        const other = clients.get(otherId);
        if (other) {
          send(other.ws, {
            type: 'challenge:status',
            challengeId: cid,
            status: 'expired',
            message: 'Desafio cancelado porque o jogador saiu.',
          });
        }
      }
    }
  }

  function leaveOpenWorld(client: ClientSession): void {
    if (!client.roomCode) return;
    const room = openRooms.get(client.roomCode);
    if (room) {
      room.players.delete(client.id);
      broadcastToOpenRoom(room, { type: 'player:left', playerId: client.id });
      if (room.players.size === 0) {
        openRooms.delete(room.code);
      }
    }
    client.roomCode = null;
    client.roomKind = null;
    if (client.location === 'open_world') {
      client.location = 'idle';
    }
  }

  function joinOpenWorld(client: ClientSession, kind: RoomKind, requestedCode?: string): void {
    leaveOpenWorld(client);
    removeFromQueue(client.id);
    if (client.battleId) {
      leaveBattle(client);
    }

    let targetRoom: OpenWorldRoom | undefined;
    if (kind === 'public') {
      for (const r of openRooms.values()) {
        if (r.kind === 'public' && r.players.size < MAX_OPEN_WORLD_PLAYERS) {
          targetRoom = r;
          break;
        }
      }
      if (!targetRoom) {
        const code = `CID-${pubRoomCounter++}`;
        targetRoom = { code, kind: 'public', players: new Map() };
        openRooms.set(code, targetRoom);
      }
    } else {
      const code = sanitizeCode(requestedCode) || `PRIV${Math.floor(10 + Math.random() * 89)}`;
      targetRoom = openRooms.get(code);
      if (!targetRoom) {
        targetRoom = { code, kind: 'private', players: new Map() };
        openRooms.set(code, targetRoom);
      }
      if (targetRoom.players.size >= MAX_OPEN_WORLD_PLAYERS) {
        send(client.ws, { type: 'error', message: `A sala ${code} está cheia.` });
        return;
      }
    }

    // Spawn cleanly along the night city main avenue with spacing
    const idx = targetRoom.players.size;
    client.motion.x = (idx % 2 === 0 ? -4.5 : 4.5);
    client.motion.z = -18 + idx * 6.5;
    client.motion.heading = 0;
    client.motion.vx = 0;
    client.motion.vz = 0;
    client.motion.score = 0;
    client.motion.pendingPoints = 0;
    client.motion.comboMult = 1;
    client.motion.isDrifting = false;

    client.location = 'open_world';
    client.roomCode = targetRoom.code;
    client.roomKind = targetRoom.kind;
    client.lastReturnRoom = { kind: targetRoom.kind, roomCode: targetRoom.code };

    const existingSnapshots: RemotePlayerSnapshot[] = [];
    for (const peer of targetRoom.players.values()) {
      existingSnapshots.push(toSnapshot(peer));
    }
    targetRoom.players.set(client.id, client);

    send(client.ws, {
      type: 'open_world:init',
      roomCode: targetRoom.code,
      kind: targetRoom.kind,
      players: existingSnapshots,
    });

    broadcastToOpenRoom(
      targetRoom,
      { type: 'player:joined', player: toSnapshot(client) },
      client.id,
    );
  }

  function startOnlineBattle(
    a: ClientSession,
    b: ClientSession,
    laps: DriftLaps,
  ): void {
    const aReturn = a.lastReturnRoom;
    const bReturn = b.lastReturnRoom;
    leaveOpenWorld(a);
    leaveOpenWorld(b);
    removeFromQueue(a.id);
    removeFromQueue(b.id);
    cancelChallengesFor(a.id);
    cancelChallengesFor(b.id);

    const battleId = `B-${Date.now()}-${nextIdSeq++}`;
    a.location = 'battle';
    b.location = 'battle';
    a.battleId = battleId;
    b.battleId = battleId;

    a.motion.score = 0;
    a.motion.pendingPoints = 0;
    a.motion.comboMult = 1;
    a.motion.lap = 1;
    b.motion.score = 0;
    b.motion.pendingPoints = 0;
    b.motion.comboMult = 1;
    b.motion.lap = 1;

    const session: BattleSession = {
      id: battleId,
      laps,
      players: [a, b],
      results: new Map(),
      rematchVotes: new Set(),
      finishTimeout: null,
      finished: false,
    };
    battles.set(battleId, session);

    const startAtMs = Date.now() + 300;
    send(a.ws, {
      type: 'battle:start',
      battleId,
      laps,
      slot: 0,
      startAtMs,
      opponent: toSnapshot(b),
      returnRoom: aReturn,
    });
    send(b.ws, {
      type: 'battle:start',
      battleId,
      laps,
      slot: 1,
      startAtMs,
      opponent: toSnapshot(a),
      returnRoom: bReturn,
    });
  }

  function finalizeBattle(battle: BattleSession, reason: 'completed' | 'opponent_left'): void {
    if (battle.finished) return;
    battle.finished = true;
    if (battle.finishTimeout) {
      clearTimeout(battle.finishTimeout);
      battle.finishTimeout = null;
    }

    const [p0, p1] = battle.players;
    const summary0: BattleFinishPlayerSummary = battle.results.get(p0.id) ?? {
      id: p0.id,
      nickname: p0.profile.nickname,
      score: Math.round(p0.motion.score + p0.motion.pendingPoints * p0.motion.comboMult),
      maxCombo: Math.max(1, p0.motion.comboMult),
      maxAngleDeg: 0,
      tandemSeconds: 0,
      clippingHits: 0,
      elapsedTime: 0,
    };
    const summary1: BattleFinishPlayerSummary = battle.results.get(p1.id) ?? {
      id: p1.id,
      nickname: p1.profile.nickname,
      score: Math.round(p1.motion.score + p1.motion.pendingPoints * p1.motion.comboMult),
      maxCombo: Math.max(1, p1.motion.comboMult),
      maxAngleDeg: 0,
      tandemSeconds: 0,
      clippingHits: 0,
      elapsedTime: 0,
    };

    let winnerId: string | null = null;
    if (reason === 'opponent_left') {
      winnerId = p0.battleId === battle.id ? p0.id : p1.id;
    } else if (summary0.score > summary1.score) {
      winnerId = summary0.id;
    } else if (summary1.score > summary0.score) {
      winnerId = summary1.id;
    } else {
      winnerId = summary0.id;
    }

    const msg: ServerWsMessage = {
      type: 'battle:finish_result',
      battleId: battle.id,
      winnerId,
      reason,
      players: [summary0, summary1],
    };
    if (p0.battleId === battle.id) send(p0.ws, msg);
    if (p1.battleId === battle.id) send(p1.ws, msg);
  }

  function leaveBattle(client: ClientSession): void {
    if (!client.battleId) return;
    const battle = battles.get(client.battleId);
    client.battleId = null;
    if (client.location === 'battle') {
      client.location = 'idle';
    }
    if (!battle) return;

    const other = battle.players[0].id === client.id ? battle.players[1] : battle.players[0];
    if (!battle.finished) {
      finalizeBattle(battle, 'opponent_left');
    }
    if (other.battleId !== battle.id) {
      battles.delete(battle.id);
    }
  }

  // 20 Hz state sync loop for Open World rooms and Active Online Battles
  setInterval(() => {
    for (const room of openRooms.values()) {
      if (room.players.size < 2) continue;
      const states: RemoteCarMotion[] = [];
      for (const peer of room.players.values()) {
        states.push({ ...peer.motion });
      }
      const msg: ServerWsMessage = { type: 'room:states', players: states };
      const encoded = JSON.stringify(msg);
      for (const peer of room.players.values()) {
        if (peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.send(encoded);
        }
      }
    }

    for (const battle of battles.values()) {
      if (battle.finished) continue;
      const [a, b] = battle.players;
      if (a.battleId === battle.id && b.battleId === battle.id) {
        send(a.ws, { type: 'room:states', players: [{ ...b.motion }] });
        send(b.ws, { type: 'room:states', players: [{ ...a.motion }] });
      }
    }
  }, 50);

  wss.on('connection', (ws) => {
    const id = `P${nextIdSeq++}`;
    const session: ClientSession = {
      id,
      ws,
      profile: sanitizeProfile(undefined),
      location: 'idle',
      roomCode: null,
      roomKind: null,
      battleId: null,
      lastReturnRoom: null,
      motion: {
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
      },
    };
    clients.set(id, session);
    send(ws, { type: 'welcome', playerId: id });

    ws.on('message', (rawBuf) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(String(rawBuf)) as ClientWsMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'ping':
          send(ws, { type: 'pong' });
          break;

        case 'hello':
          session.profile = sanitizeProfile(msg.profile);
          break;

        case 'player:profile': {
          session.profile = sanitizeProfile(msg.profile);
          if (session.roomCode) {
            const room = openRooms.get(session.roomCode);
            if (room) {
              broadcastToOpenRoom(
                room,
                { type: 'player:updated', player: toSnapshot(session) },
                session.id,
              );
            }
          }
          break;
        }

        case 'open_world:join': {
          session.profile = sanitizeProfile(msg.profile);
          joinOpenWorld(session, msg.kind, msg.roomCode);
          break;
        }

        case 'open_world:leave': {
          leaveOpenWorld(session);
          cancelChallengesFor(session.id);
          break;
        }

        case 'match:find': {
          session.profile = sanitizeProfile(msg.profile);
          leaveOpenWorld(session);
          if (session.battleId) leaveBattle(session);
          removeFromQueue(session.id);

          const code = msg.kind === 'private' ? sanitizeCode(msg.roomCode) : '';
          if (msg.kind === 'private' && !code) {
            send(ws, { type: 'error', message: 'Digite um código de sala para duelo privado.' });
            return;
          }

          const matchIdx = matchQueue.findIndex((q) => {
            if (q.playerId === session.id) return false;
            if (msg.kind === 'private') {
              return q.kind === 'private' && q.roomCode === code;
            }
            return q.kind === 'public';
          });

          if (matchIdx >= 0) {
            const partnerEntry = matchQueue.splice(matchIdx, 1)[0];
            const partner = clients.get(partnerEntry.playerId);
            if (partner && partner.ws.readyState === WebSocket.OPEN) {
              const laps: DriftLaps = partnerEntry.laps || msg.laps || 2;
              startOnlineBattle(partner, session, laps);
              break;
            }
          }

          session.location = 'queue';
          matchQueue.push({
            playerId: session.id,
            kind: msg.kind,
            roomCode: code,
            laps: msg.laps === 3 ? 3 : 2,
            joinedAt: Date.now(),
          });
          send(ws, {
            type: 'match:searching',
            kind: msg.kind,
            roomCode: code || undefined,
            laps: msg.laps === 3 ? 3 : 2,
            queueSize: matchQueue.length,
          });
          break;
        }

        case 'match:cancel': {
          removeFromQueue(session.id);
          if (session.location === 'queue') session.location = 'idle';
          send(ws, { type: 'match:cancelled' });
          break;
        }

        case 'player:state': {
          session.motion.x = Number(msg.x) || 0;
          session.motion.z = Number(msg.z) || 0;
          session.motion.heading = Number(msg.heading) || 0;
          session.motion.vx = Number(msg.vx) || 0;
          session.motion.vz = Number(msg.vz) || 0;
          session.motion.slipAngle = Number(msg.slipAngle) || 0;
          session.motion.steerAngle = Number(msg.steerAngle) || 0;
          session.motion.rpm = Number(msg.rpm) || 900;
          session.motion.nitroActive = Boolean(msg.nitroActive);
          session.motion.handbrake = Boolean(msg.handbrake);
          session.motion.score = Number(msg.score) || 0;
          session.motion.pendingPoints = Number(msg.pendingPoints) || 0;
          session.motion.comboMult = Math.max(1, Number(msg.comboMult) || 1);
          session.motion.isDrifting = Boolean(msg.isDrifting);
          session.motion.lap = Math.max(1, Number(msg.lap) || 1);
          break;
        }

        case 'challenge:send': {
          if (session.location !== 'open_world' || !session.roomCode) return;
          const target = clients.get(msg.targetId);
          if (
            !target ||
            target.id === session.id ||
            target.location !== 'open_world' ||
            target.roomCode !== session.roomCode
          ) {
            send(ws, {
              type: 'challenge:status',
              challengeId: '',
              status: 'busy',
              message: 'Jogador não está mais disponível na sala.',
            });
            return;
          }

          // Replace any prior outgoing challenge from this player
          for (const [cid, entry] of challenges) {
            if (entry.invite.fromId === session.id) {
              clearTimeout(entry.timer);
              challenges.delete(cid);
            }
          }

          const cid = `C-${Date.now()}-${nextIdSeq++}`;
          const invite: ChallengeInvite = {
            id: cid,
            fromId: session.id,
            fromNickname: session.profile.nickname,
            toId: target.id,
            laps: msg.laps === 3 ? 3 : 2,
            expiresAt: Date.now() + 15000,
          };
          const timer = setTimeout(() => {
            if (!challenges.has(cid)) return;
            challenges.delete(cid);
            send(session.ws, {
              type: 'challenge:status',
              challengeId: cid,
              status: 'expired',
              message: `${target.profile.nickname} não respondeu a tempo.`,
            });
            send(target.ws, {
              type: 'challenge:status',
              challengeId: cid,
              status: 'expired',
              message: 'Desafio expirado.',
            });
          }, 15000);

          challenges.set(cid, { invite, timer });
          send(session.ws, {
            type: 'challenge:sent',
            challenge: invite,
            targetNickname: target.profile.nickname,
          });
          send(target.ws, { type: 'challenge:received', challenge: invite });
          break;
        }

        case 'challenge:respond': {
          const entry = challenges.get(msg.challengeId);
          if (!entry || entry.invite.toId !== session.id) return;
          clearTimeout(entry.timer);
          challenges.delete(msg.challengeId);

          const challenger = clients.get(entry.invite.fromId);
          if (!msg.accept) {
            if (challenger) {
              send(challenger.ws, {
                type: 'challenge:status',
                challengeId: entry.invite.id,
                status: 'declined',
                message: `${session.profile.nickname} recusou o desafio.`,
              });
            }
            return;
          }

          if (
            !challenger ||
            challenger.location !== 'open_world' ||
            session.location !== 'open_world'
          ) {
            send(ws, {
              type: 'challenge:status',
              challengeId: entry.invite.id,
              status: 'busy',
              message: 'O desafiante não está mais disponível.',
            });
            return;
          }

          send(challenger.ws, {
            type: 'challenge:status',
            challengeId: entry.invite.id,
            status: 'accepted',
            message: 'Desafio aceito! Carregando circuito...',
          });
          startOnlineBattle(challenger, session, entry.invite.laps);
          break;
        }

        case 'battle:finish': {
          if (!session.battleId) return;
          const battle = battles.get(session.battleId);
          if (!battle || battle.finished) return;

          battle.results.set(session.id, {
            id: session.id,
            nickname: session.profile.nickname,
            score: Math.round(Number(msg.score) || 0),
            maxCombo: Math.max(1, Number(msg.maxCombo) || 1),
            maxAngleDeg: Math.round(Number(msg.maxAngleDeg) || 0),
            tandemSeconds: Math.round((Number(msg.tandemSeconds) || 0) * 10) / 10,
            clippingHits: Math.max(0, Number(msg.clippingHits) || 0),
            elapsedTime: Number(msg.elapsedTime) || 0,
          });

          if (battle.results.size >= 2) {
            finalizeBattle(battle, 'completed');
          } else if (!battle.finishTimeout) {
            battle.finishTimeout = setTimeout(() => {
              finalizeBattle(battle, 'completed');
            }, 4500);
          }
          break;
        }

        case 'battle:rematch': {
          if (!session.battleId) return;
          const battle = battles.get(session.battleId);
          if (!battle) return;
          const [p0, p1] = battle.players;
          const other = p0.id === session.id ? p1 : p0;
          if (other.battleId !== battle.id || other.ws.readyState !== WebSocket.OPEN) {
            send(ws, { type: 'error', message: 'O adversário saiu da batalha.' });
            return;
          }
          battle.rematchVotes.add(session.id);
          if (battle.rematchVotes.size >= 2) {
            battles.delete(battle.id);
            p0.battleId = null;
            p1.battleId = null;
            startOnlineBattle(p0, p1, battle.laps);
          } else {
            send(other.ws, {
              type: 'battle:rematch_waiting',
              battleId: battle.id,
              fromId: session.id,
            });
            send(ws, {
              type: 'battle:rematch_waiting',
              battleId: battle.id,
              fromId: session.id,
            });
          }
          break;
        }

        case 'battle:leave': {
          leaveBattle(session);
          break;
        }
      }
    });

    ws.on('close', () => {
      removeFromQueue(id);
      cancelChallengesFor(id);
      leaveOpenWorld(session);
      leaveBattle(session);
      clients.delete(id);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
