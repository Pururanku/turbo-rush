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
import {
  getLanIpv4Addresses,
  isOriginAllowed,
  isRequestOriginAllowed,
  loadConfig,
  type ServerConfig,
} from './config';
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

  // Trust reverse proxies (GitHub Codespaces forwarded HTTPS ports, Render, Railway, nginx)
  app.set('trust proxy', 1);

  // Request-aware CORS allowing exact same-origin forwarded hosts & configured origins
  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (isRequestOriginAllowed(origin, req.headers, config)) {
        callback(null, { origin: true, credentials: true });
      } else {
        callback(new Error(`Origin not allowed: ${origin}`));
      }
    }),
  );

  const clientIndexHtml = path.join(config.clientDistPath, 'index.html');
  const clientBuilt = fs.existsSync(clientIndexHtml);

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      uptimeS: Math.floor((Date.now() - startedAt) / 1000),
      rooms: roomManager.roomCount,
      players: io.engine.clientsCount,
      tickRate: config.tickRate,
      snapshotRate: config.snapshotRate,
      serveClient: config.serveClient,
      clientBuilt,
    });
  });

  if (config.serveClient && clientBuilt) {
    app.use(
      express.static(config.clientDistPath, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          }
        },
      }),
    );
    app.get(/^(?!\/socket\.io|\/health).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(clientIndexHtml);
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
    // Support smooth polling -> WebSocket (ws/wss) upgrades behind HTTPS reverse proxies
    transports: ['polling', 'websocket'],
    pingInterval: 20_000,
    pingTimeout: 20_000,
    allowRequest(req, callback) {
      const allowed = isRequestOriginAllowed(req.headers.origin, req.headers, config);
      callback(allowed ? null : `Socket origin not allowed: ${req.headers.origin}`, allowed);
    },
    cors: {
      origin(origin, callback) {
        if (config.serveClient || isOriginAllowed(origin, config)) {
          // Exact host/origin verification is strictly enforced in allowRequest(req) above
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

export function startStandaloneServer(overrides: Partial<ServerConfig> = {}): TurboRushServer {
  const server = createTurboRushServer(overrides);
  const { host, port, nodeEnv, serveClient, clientDistPath, codespaceOrigin } = server.config;
  const hasBuiltClient = fs.existsSync(path.join(clientDistPath, 'index.html'));

  server.httpServer.listen(port, host, () => {
    console.log(`[turbo-rush] server listening on http://${host}:${port} (${nodeEnv})`);
    console.log(`[turbo-rush] Local URL:      http://localhost:${port}`);
    for (const ip of getLanIpv4Addresses()) {
      console.log(`[turbo-rush] LAN URL:        http://${ip}:${port}`);
    }
    if (codespaceOrigin) {
      console.log(`[turbo-rush] Codespaces URL: ${codespaceOrigin}`);
    }
    if (serveClient && hasBuiltClient) {
      console.log(`[turbo-rush] Serving single-port frontend bundle from ${clientDistPath}`);
    } else if (serveClient && !hasBuiltClient) {
      console.warn(
        `[turbo-rush] WARNING: SERVE_CLIENT=true but ${clientDistPath}/index.html was not found. Run "npm run build" first.`,
      );
    }
  });

  const shutdown = () => {
    server.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  startStandaloneServer();
}
