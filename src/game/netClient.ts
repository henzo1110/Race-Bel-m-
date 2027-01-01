import {
  ClientWsMessage,
  PlayerProfilePayload,
  ServerWsMessage,
} from './multiplayerTypes';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private playerId: string | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;
  private pendingProfile: PlayerProfilePayload | null = null;
  private pendingAction: ClientWsMessage | null = null;
  private onMessageCb: (msg: ServerWsMessage) => void;
  private onStatusCb: (status: ConnectionStatus, playerId: string | null) => void;

  constructor(
    onMessage: (msg: ServerWsMessage) => void,
    onStatus: (status: ConnectionStatus, playerId: string | null) => void,
  ) {
    this.onMessageCb = onMessage;
    this.onStatusCb = onStatus;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public connect(profile: PlayerProfilePayload, initialAction?: ClientWsMessage): void {
    this.pendingProfile = profile;
    if (initialAction) {
      this.pendingAction = initialAction;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (initialAction) {
        this.send(initialAction);
        this.pendingAction = null;
      }
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.setStatus('connected');
        if (this.pendingProfile) {
          this.send({ type: 'hello', profile: this.pendingProfile });
        }
        if (this.pendingAction) {
          this.send(this.pendingAction);
          this.pendingAction = null;
        }
        this.startHeartbeat();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
          if (msg.type === 'welcome') {
            this.playerId = msg.playerId;
            this.onStatusCb(this.status, this.playerId);
          }
          if (msg.type === 'pong') return;
          this.onMessageCb(msg);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.stopHeartbeat();
        if (this.ws === ws) {
          this.ws = null;
        }
        if (!this.disposed) {
          this.setStatus('disconnected');
          this.reconnectTimer = window.setTimeout(() => {
            if (!this.disposed && this.pendingProfile) {
              this.openSocket();
            }
          }, 2200);
        }
      };

      ws.onerror = () => {
        // Error triggers onclose automatically
      };
    } catch {
      this.setStatus('disconnected');
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping' });
    }, 10000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.onStatusCb(status, this.playerId);
  }

  public send(msg: ClientWsMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect(): void {
    this.pendingAction = null;
    this.pendingProfile = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.playerId = null;
    this.setStatus('disconnected');
  }

  public dispose(): void {
    this.disposed = true;
    this.disconnect();
  }
}
