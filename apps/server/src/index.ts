import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAuth,
} from '@turbo-rush/shared';
import { isOriginAllowed, loadConfig, type ServerConfig } from './config';
import type { RaceSession } from './game/RaceSession';
import { registerSocketHandlers } from './networking/registerHandlers';
import { RoomManager } from './rooms/RoomManager';
import { realClock, type Clock } from './services/clock';

export interface TurboRushServer {
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuth>;
  roomManager: RoomManager;
  sessions: Map<string, RaceSession>;
  config: ServerConfig;
  close: () => Promise<void>;
}

export function createTurboRushServer(
  overrides: Partial<ServerConfig> = {},
  clock: Clock = realClock,
): TurboRushServer {
  const config: ServerConfig = { ...loadConfig(), ...overrides };
  const startedAt = Date.now();
  const roomManager = new RoomManager(config.finishTimeoutSec);
  const sessions = new Map<string, RaceSession>();
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin, config)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin not allowed: ${origin}`));
        }
      },
      credentials: true,
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      uptimeS: Math.floor((Date.now() - startedAt) / 1000),
      rooms: roomManager.roomCount,
      players: io.engine.clientsCount,
      tickRate: config.tickRate,
      snapshotRate: config.snapshotRate,
    });
  });

  if (config.serveClient && fs.existsSync(config.clientDistPath)) {
    app.use(express.static(config.clientDistPath));
    app.get(/^(?!\/socket\.io|\/health).*/, (_req, res) => {
      res.sendFile(path.join(config.clientDistPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketAuth
  >(httpServer, {
    maxHttpBufferSize: 16 * 1024,
    cors: {
      origin(origin, callback) {
        if (isOriginAllowed(origin, config)) {
          callback(null, true);
        } else {
          callback(new Error(`Socket origin not allowed: ${origin}`));
        }
      },
      credentials: true,
    },
  });

  const ctx = { io, roomManager, sessions, clock };
  io.on('connection', (socket) => {
    registerSocketHandlers(ctx, socket);
  });

  const close = () =>
    new Promise<void>((resolve, reject) => {
      for (const s of sessions.values()) s.dispose();
      sessions.clear();
      io.close(() => {
        httpServer.close((err) => {
          if (err && (err as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING') {
            reject(err);
          } else {
            resolve();
          }
        });
      });
    });

  return { httpServer, io, roomManager, sessions, config, close };
}

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const server = createTurboRushServer();
  server.httpServer.listen(server.config.port, server.config.host, () => {
    console.log(
      `[turbo-rush] server listening on http://${server.config.host}:${server.config.port} (${server.config.nodeEnv})`,
    );
  });
  const shutdown = () => {
    server.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
