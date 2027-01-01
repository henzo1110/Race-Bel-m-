import type {
  CarId,
  DriftLaps,
  MechanicalUpgrades,
  VisualCustomization,
} from './types.ts';

export type RoomKind = 'public' | 'private';

export interface PlayerProfilePayload {
  nickname: string;
  carId: CarId;
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
}

export interface RemoteCarMotion {
  id: string;
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  slipAngle: number;
  steerAngle: number;
  rpm: number;
  nitroActive: boolean;
  handbrake: boolean;
  score: number;
  pendingPoints: number;
  comboMult: number;
  isDrifting: boolean;
  lap: number;
}

export interface RemotePlayerSnapshot extends RemoteCarMotion {
  nickname: string;
  carId: CarId;
  visual: VisualCustomization;
  upgrades: MechanicalUpgrades;
}

export interface ChallengeInvite {
  id: string;
  fromId: string;
  fromNickname: string;
  toId: string;
  laps: DriftLaps;
  expiresAt: number;
}

export interface BattleFinishPlayerSummary {
  id: string;
  nickname: string;
  score: number;
  maxCombo: number;
  maxAngleDeg: number;
  tandemSeconds: number;
  clippingHits: number;
  elapsedTime: number;
}

export type ClientWsMessage =
  | { type: 'hello'; profile: PlayerProfilePayload }
  | {
      type: 'open_world:join';
      kind: RoomKind;
      roomCode?: string;
      profile: PlayerProfilePayload;
    }
  | { type: 'open_world:leave' }
  | {
      type: 'match:find';
      kind: RoomKind;
      roomCode?: string;
      laps: DriftLaps;
      profile: PlayerProfilePayload;
    }
  | { type: 'match:cancel' }
  | { type: 'player:profile'; profile: PlayerProfilePayload }
  | {
      type: 'player:state';
      x: number;
      z: number;
      heading: number;
      vx: number;
      vz: number;
      slipAngle: number;
      steerAngle: number;
      rpm: number;
      nitroActive: boolean;
      handbrake: boolean;
      score: number;
      pendingPoints: number;
      comboMult: number;
      isDrifting: boolean;
      lap: number;
    }
  | { type: 'challenge:send'; targetId: string; laps: DriftLaps }
  | { type: 'challenge:respond'; challengeId: string; accept: boolean }
  | {
      type: 'battle:finish';
      score: number;
      maxCombo: number;
      maxAngleDeg: number;
      tandemSeconds: number;
      clippingHits: number;
      elapsedTime: number;
    }
  | { type: 'battle:leave' }
  | { type: 'battle:rematch' }
  | { type: 'ping' };

export type ServerWsMessage =
  | { type: 'welcome'; playerId: string }
  | {
      type: 'open_world:init';
      roomCode: string;
      kind: RoomKind;
      players: RemotePlayerSnapshot[];
    }
  | { type: 'player:joined'; player: RemotePlayerSnapshot }
  | { type: 'player:left'; playerId: string }
  | { type: 'player:updated'; player: RemotePlayerSnapshot }
  | { type: 'room:states'; players: RemoteCarMotion[] }
  | {
      type: 'match:searching';
      kind: RoomKind;
      roomCode?: string;
      laps: DriftLaps;
      queueSize: number;
    }
  | { type: 'match:cancelled' }
  | { type: 'challenge:received'; challenge: ChallengeInvite }
  | {
      type: 'challenge:sent';
      challenge: ChallengeInvite;
      targetNickname: string;
    }
  | {
      type: 'challenge:status';
      challengeId: string;
      status: 'declined' | 'expired' | 'busy' | 'accepted';
      message: string;
    }
  | {
      type: 'battle:start';
      battleId: string;
      laps: DriftLaps;
      slot: 0 | 1;
      startAtMs: number;
      opponent: RemotePlayerSnapshot;
      returnRoom: { kind: RoomKind; roomCode: string } | null;
    }
  | {
      type: 'battle:finish_result';
      battleId: string;
      winnerId: string | null;
      reason: 'completed' | 'opponent_left';
      players: BattleFinishPlayerSummary[];
    }
  | {
      type: 'battle:rematch_waiting';
      battleId: string;
      fromId: string;
    }
  | { type: 'error'; message: string }
  | { type: 'pong' };

export function sanitizeNickname(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .trim()
    .slice(0, 14);
  return cleaned || 'PilotoBR';
}

export function sanitizeRoomCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}
