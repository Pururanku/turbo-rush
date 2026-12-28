import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ClientToServerEvents, ServerToClientEvents } from '@turbo-rush/shared';
import {
  isOriginAllowed,
  isRequestOriginAllowed,
  resolveRequestOrigin,
  type ServerConfig,
} from '../src/config';
import { createTurboRushServer, type TurboRushServer } from '../src/index';

type TypedClient = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectClient(
  url: string,
  token: string,
  extraHeaders: Record<string, string> = {},
  transports: ('polling' | 'websocket')[] = ['polling', 'websocket'],
): Promise<TypedClient> {
  return new Promise((resolve, reject) => {
    const sock: TypedClient = createClient(url, {
      transports,
      auth: { playerToken: token },
      extraHeaders,
      reconnection: false,
      timeout: 5000,
    });
    sock.once('connect', () => resolve(sock));
    sock.once('connect_error', (err) => {
      sock.close();
      reject(err);
    });
  });
}

describe('Single-port production server, Codespaces HTTPS/WSS & LAN hosting', () => {
  it('validates CORS origins accurately for Codespaces, Windows LAN, split production, and hostile cross-site origins', () => {
    const singlePortProd: Pick<
      ServerConfig,
      'allowedOrigins' | 'isProduction' | 'serveClient' | 'codespaceOrigin'
    > = {
      allowedOrigins: [],
      isProduction: true,
      serveClient: true,
      codespaceOrigin: 'https://turbo-space-3001.app.github.dev',
    };

    // Exact Codespaces HTTPS forwarded-port origin allowed
    expect(
      isRequestOriginAllowed(
        'https://turbo-space-3001.app.github.dev',
        {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'turbo-space-3001.app.github.dev',
        },
        singlePortProd,
      ),
    ).toBe(true);

    // Custom forwarded proxy domain matching exact X-Forwarded-Host + X-Forwarded-Proto allowed
    expect(
      isRequestOriginAllowed(
        'https://touge-demo.example.edu',
        {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'touge-demo.example.edu',
        },
        singlePortProd,
      ),
    ).toBe(true);

    // Windows LAN IPv4 origin allowed in single-port self-hosted mode
    expect(
      isRequestOriginAllowed(
        'http://192.168.1.42:3001',
        { host: '192.168.1.42:3001' },
        singlePortProd,
      ),
    ).toBe(true);
    expect(
      isRequestOriginAllowed(
        'http://10.0.0.18:4000',
        { host: '10.0.0.18:4000' },
        singlePortProd,
      ),
    ).toBe(true);

    // Foreign cross-site origin MUST be rejected even in single-port mode
    expect(
      isRequestOriginAllowed(
        'https://evil.example.com',
        {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'turbo-space-3001.app.github.dev',
        },
        singlePortProd,
      ),
    ).toBe(false);

    // Split production mode (serveClient: false) strictly restricts to ALLOWED_ORIGINS
    const splitProd: Pick<
      ServerConfig,
      'allowedOrigins' | 'isProduction' | 'serveClient' | 'codespaceOrigin'
    > = {
      allowedOrigins: ['https://turbo-rush.vercel.app'],
      isProduction: true,
      serveClient: false,
      codespaceOrigin: null,
    };
    expect(isOriginAllowed('https://turbo-rush.vercel.app/', splitProd)).toBe(true);
    expect(isOriginAllowed('http://192.168.1.42:5173', splitProd)).toBe(false);
    expect(isOriginAllowed('https://evil.example.com', splitProd)).toBe(false);

    expect(
      resolveRequestOrigin({
        'x-forwarded-proto': 'https, http',
        'x-forwarded-host': 'demo-3001.app.github.dev',
      }),
    ).toBe('https://demo-3001.app.github.dev');
  });

  describe('live single-port production HTTP + Socket.IO verification', () => {
    let server: TurboRushServer;
    let baseUrl: string;
    let clientDistDir: string;

    beforeAll(async () => {
      clientDistDir = path.resolve(process.cwd(), 'apps/client/dist');
      if (!fs.existsSync(path.join(clientDistDir, 'index.html'))) {
        // Fallback when vitest workspace cwd is apps/server
        clientDistDir = path.resolve(process.cwd(), '../client/dist');
      }
      server = createTurboRushServer({
        port: 0,
        host: '0.0.0.0',
        nodeEnv: 'production',
        isProduction: true,
        serveClient: true,
        clientDistPath: clientDistDir,
        allowedOrigins: [],
        codespaceOrigin: 'https://test-space-3001.app.github.dev',
      });
      await new Promise<void>((resolve) => {
        server.httpServer.listen(0, '0.0.0.0', () => resolve());
      });
      const addr = server.httpServer.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
    });

    afterAll(async () => {
      await server.close();
    });

    it('serves built frontend SPA, invite-link routes, and /health on one single port', async () => {
      const healthRes = await fetch(`${baseUrl}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        ok: boolean;
        serveClient: boolean;
        clientBuilt: boolean;
      };
      expect(health.ok).toBe(true);
      expect(health.serveClient).toBe(true);
      expect(health.clientBuilt).toBe(true);

      const indexRes = await fetch(`${baseUrl}/`);
      expect(indexRes.status).toBe(200);
      expect(indexRes.headers.get('cache-control')).toContain('no-cache');
      const html = await indexRes.text();
      expect(html).toContain('<div id="root">');

      // Invite link URL fallback serves the SPA cleanly
      const inviteRes = await fetch(`${baseUrl}/?join=ABC234`);
      expect(inviteRes.status).toBe(200);
      expect(await inviteRes.text()).toContain('<div id="root">');
    });

    it('accepts forwarded Codespaces HTTPS + LAN Socket.IO clients, rejects hostile origins, and coordinates room creation & remote join', async () => {
      // Host connects simulating GitHub Codespaces forwarded HTTPS proxy + polling->websocket upgrade
      const hostSock = await connectClient(
        baseUrl,
        'aa000000000000000000000000000001',
        {
          origin: 'https://test-space-3001.app.github.dev',
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'test-space-3001.app.github.dev',
        },
        ['polling', 'websocket'],
      );

      // Remote peer connects simulating Windows LAN client over direct WebSocket
      const peerSock = await connectClient(
        baseUrl,
        'bb000000000000000000000000000002',
        {
          origin: 'http://192.168.1.50:3001',
        },
        ['websocket'],
      );

      // Unauthorized cross-site origin MUST be rejected
      await expect(
        connectClient(
          baseUrl,
          'cc000000000000000000000000000003',
          { origin: 'https://malicious.invalid' },
          ['polling'],
        ),
      ).rejects.toThrow();

      try {
        // Host creates a public room
        const created = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
          hostSock.emit(
            'room:create',
            {
              nickname: 'CodespaceHost',
              vehicleId: 'hayate',
              color: '#F4F0E8',
              visibility: 'public',
              roomName: 'Remote Test Pass',
            },
            (res) => resolve(res.ok ? { ok: true, code: res.data.room.code } : { ok: false }),
          );
        });
        expect(created.ok).toBe(true);
        expect(created.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

        // Peer discovers room via public browser and joins remotely
        const publicList = await new Promise<string[]>((resolve) => {
          peerSock.emit('room:list', (res) =>
            resolve(res.ok ? res.data.map((r) => r.code) : []),
          );
        });
        expect(publicList).toContain(created.code);

        const joined = await new Promise<boolean>((resolve) => {
          peerSock.emit(
            'room:join',
            {
              code: created.code!,
              nickname: 'LanPeer',
              vehicleId: 'kitsune',
              color: '#D92C32',
            },
            (res) => resolve(res.ok && res.data.room.players.length === 2),
          );
        });
        expect(joined).toBe(true);
      } finally {
        hostSock.close();
        peerSock.close();
      }
    });
  });
});
