import { io, type Socket } from 'socket.io-client';
import {
  generatePlayerToken,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAuth,
} from '@turbo-rush/shared';

export type TurboSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const TOKEN_KEY = 'turbo-rush-player-token';
const LOCALHOST_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Resolves the authoritative Socket.IO endpoint URL cleanly for all hosting modes:
 * - Single-port production (GitHub Codespaces HTTPS, Windows LAN, localhost): uses current `window.location.origin`
 *   so Socket.IO automatically negotiates `https://` -> `wss://` or `http://` -> `ws://`.
 * - Split cloud deployment (e.g. Vercel frontend + Render backend): honors explicit non-localhost `VITE_SOCKET_URL`.
 * - Guards against accidental leftover `localhost` `VITE_SOCKET_URL` when accessed from a remote host or LAN IP.
 */
export function resolveSocketUrl(
  envSocketUrl: string | undefined,
  locationLike: Pick<Location, 'origin' | 'hostname'>,
): string {
  const trimmed = envSocketUrl?.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return locationLike.origin;
  }

  try {
    const parsed = new URL(trimmed);
    const pageIsLocal = LOCALHOST_HOSTS.has(locationLike.hostname);
    const targetIsLocal = LOCALHOST_HOSTS.has(parsed.hostname);
    if (!pageIsLocal && targetIsLocal) {
      // Never point remote LAN / Codespaces browsers at their own localhost
      return locationLike.origin;
    }
    return parsed.origin;
  } catch {
    return locationLike.origin;
  }
}

export function getPlayerToken(): string {
  try {
    const existing = window.sessionStorage.getItem(TOKEN_KEY);
    if (existing && /^[0-9a-f]{32}$/.test(existing)) return existing;
    const token = generatePlayerToken();
    window.sessionStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch {
    return generatePlayerToken();
  }
}

let socketInstance: TurboSocket | null = null;

export function getSocket(): TurboSocket {
  if (!socketInstance) {
    const url = resolveSocketUrl(import.meta.env.VITE_SOCKET_URL, window.location);
    const auth: SocketAuth = { playerToken: getPlayerToken() };
    socketInstance = io(url, {
      autoConnect: false,
      // Polling -> WebSocket upgrade ensures reliable HTTPS forwarded-port & proxy handshakes (Codespaces/LAN)
      // while upgrading seamlessly to low-latency wss:// / ws:// WebSockets
      transports: ['polling', 'websocket'],
      upgrade: true,
      withCredentials: true,
      auth,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
  }
  return socketInstance;
}
