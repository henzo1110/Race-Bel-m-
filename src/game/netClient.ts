import { MqttMultiplayerTransport } from './mqttTransport';
import {
  ClientWsMessage,
  PlayerProfilePayload,
  ServerWsMessage,
} from './multiplayerTypes';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

type TransportMode = 'ws' | 'mqtt' | null;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private mqttTransport: MqttMultiplayerTransport | null = null;
  private transportMode: TransportMode = null;
  private probingPromise: Promise<'ws' | 'mqtt'> | null = null;
  private wsOpenedOnce = false;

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

  private getCustomWsUrl(): string {
    const raw = (import.meta.env.VITE_WS_URL as string | undefined) || '';
    return raw.trim();
  }

  private async resolveTransport(): Promise<'ws' | 'mqtt'> {
    if (this.transportMode) return this.transportMode;
    if (this.getCustomWsUrl()) {
      this.transportMode = 'ws';
      return 'ws';
    }
    if (this.probingPromise) return this.probingPromise;

    this.probingPromise = (async () => {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 1600);
      try {
        const res = await fetch('/api/health', {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        window.clearTimeout(timer);
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const body = (await res.json()) as { ok?: boolean };
          if (body?.ok) {
            this.transportMode = 'ws';
            return 'ws';
          }
        }
      } catch {
        window.clearTimeout(timer);
      }
      this.transportMode = 'mqtt';
      return 'mqtt';
    })();

    return this.probingPromise;
  }

  public connect(profile: PlayerProfilePayload, initialAction?: ClientWsMessage): void {
    this.pendingProfile = profile;
    if (initialAction) {
      this.pendingAction = initialAction;
    }
    this.setStatus('connecting');

    void this.resolveTransport().then((mode) => {
      if (this.disposed) return;

      if (mode === 'mqtt') {
        this.connectMqtt(profile, initialAction);
        return;
      }

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.setStatus('connected');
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
    });
  }

  private connectMqtt(profile: PlayerProfilePayload, initialAction?: ClientWsMessage): void {
    if (!this.mqttTransport) {
      this.mqttTransport = new MqttMultiplayerTransport(
        (msg) => {
          if (msg.type === 'welcome') {
            this.playerId = msg.playerId;
          }
          this.onMessageCb(msg);
        },
        (st, pid) => {
          this.playerId = pid;
          this.setStatus(st);
        },
      );
    }
    this.mqttTransport.connect(profile, initialAction);
    this.pendingAction = null;
  }

  private openSocket(): void {
    if (this.disposed) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const customUrl = this.getCustomWsUrl();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = customUrl || `${proto}//${window.location.host}/ws`;
    this.wsOpenedOnce = false;
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.wsOpenedOnce = true;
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
        if (this.disposed) return;

        // If native /ws is unreachable on static hosting, fall back to serverless MQTT-over-WSS!
        if (!this.wsOpenedOnce && !customUrl && this.pendingProfile) {
          this.transportMode = 'mqtt';
          const prof = this.pendingProfile;
          const act = this.pendingAction ?? undefined;
          this.connectMqtt(prof, act);
          return;
        }

        this.setStatus('disconnected');
        if (!this.wsOpenedOnce && customUrl) {
          this.onMessageCb({
            type: 'error',
            message: 'Não foi possível conectar ao servidor online configurado.',
          });
          return;
        }

        this.reconnectTimer = window.setTimeout(() => {
          if (!this.disposed && this.pendingProfile) {
            this.openSocket();
          }
        }, 2200);
      };

      ws.onerror = () => {
        // Error triggers onclose automatically
      };
    } catch {
      if (!customUrl && this.pendingProfile) {
        this.transportMode = 'mqtt';
        this.connectMqtt(this.pendingProfile, this.pendingAction ?? undefined);
      } else {
        this.setStatus('disconnected');
      }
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
    if (this.transportMode === 'mqtt' && this.mqttTransport) {
      this.mqttTransport.send(msg);
      return;
    }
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
    if (this.mqttTransport) {
      this.mqttTransport.disconnect();
    }
    this.playerId = null;
    this.setStatus('disconnected');
  }

  public dispose(): void {
    this.disposed = true;
    this.disconnect();
    if (this.mqttTransport) {
      this.mqttTransport.dispose();
      this.mqttTransport = null;
    }
  }
}
