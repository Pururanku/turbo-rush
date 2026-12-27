import { io, type Socket } from 'socket.io-client';
import {
  generatePlayerToken,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAuth,
} from '@turbo-rush/shared';

export type TurboSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const TOKEN_KEY = 'turbo-rush-player-token';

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
    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const auth: SocketAuth = { playerToken: getPlayerToken() };
    socketInstance = io(url, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      auth,
      reconnectionAttempts: 10,
      reconnectionDelay: 500,
    });
  }
  return socketInstance;
}
