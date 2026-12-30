import { spawn, type ChildProcess } from 'node:child_process';
import { expect, test } from '@playwright/test';

const PROD_PORT = 3101;
const PROD_URL = `http://127.0.0.1:${PROD_PORT}`;

async function waitForHealth(url: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}/health`);
}

test.describe('Single-Port Production Hosting (Codespaces / LAN Verification)', () => {
  let proc: ChildProcess | null = null;
  let startupLogs = '';

  test.beforeAll(async () => {
    proc = spawn(process.execPath, ['scripts/start-prod.mjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        HOST: '0.0.0.0',
        PORT: String(PROD_PORT),
        SERVE_CLIENT: 'true',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stdout?.on('data', (chunk) => {
      startupLogs += String(chunk);
    });
    proc.stderr?.on('data', (chunk) => {
      startupLogs += String(chunk);
    });
    await waitForHealth(PROD_URL);
  });

  test.afterAll(async () => {
    if (proc && !proc.killed) {
      proc.kill();
      await new Promise((r) => setTimeout(r, 250));
    }
  });

  test('serves built frontend + Socket.IO WebSocket on one configurable port (0.0.0.0) and completes remote join + race launch', async ({
    browser,
  }) => {
    test.setTimeout(90_000);

    // Verify 0.0.0.0 binding and startup diagnostics
    expect(startupLogs).toContain(`http://0.0.0.0:${PROD_PORT} (production)`);
    expect(startupLogs).toContain('Serving single-port frontend bundle');

    const health = (await (await fetch(`${PROD_URL}/health`)).json()) as {
      ok: boolean;
      serveClient: boolean;
      clientBuilt: boolean;
    };
    expect(health.ok).toBe(true);
    expect(health.serveClient).toBe(true);
    expect(health.clientBuilt).toBe(true);

    // Verify sculpted GLB vehicle models, PBR textures, and manifest serve cleanly from single port
    const glbRes = await fetch(`${PROD_URL}/assets/models/vehicles/hachiro.glb`);
    expect(glbRes.status).toBe(200);
    expect((await glbRes.arrayBuffer()).byteLength).toBeGreaterThan(200_000);

    const texRes = await fetch(`${PROD_URL}/assets/textures/asphalt_albedo.png`);
    expect(texRes.status).toBe(200);

    const manifestRes = await fetch(`${PROD_URL}/assets/manifest.json`);
    expect(manifestRes.status).toBe(200);
    const manifest = (await manifestRes.json()) as { vehicles: unknown[]; textures: unknown[] };
    expect(manifest.vehicles.length).toBe(7);
    expect(manifest.textures.length).toBeGreaterThanOrEqual(25);

    // Verify compressed Ogg Opus studio audio assets & audio manifest serve cleanly on single port
    const audioManifestRes = await fetch(`${PROD_URL}/assets/audio/manifest.json`);
    expect(audioManifestRes.status).toBe(200);
    const audioManifest = (await audioManifestRes.json()) as { totalFiles: number };
    expect(audioManifest.totalFiles).toBeGreaterThanOrEqual(80);

    const musicRes = await fetch(`${PROD_URL}/assets/audio/music/race_midnight_rush.ogg`);
    expect(musicRes.status).toBe(200);
    expect((await musicRes.arrayBuffer()).byteLength).toBeGreaterThan(200_000);

    const engineRes = await fetch(`${PROD_URL}/assets/audio/engines/hachiro/mid.ogg`);
    expect(engineRes.status).toBe(200);
    expect((await engineRes.arrayBuffer()).byteLength).toBeGreaterThan(10_000);

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const wsUrlsA: string[] = [];
    const wsUrlsB: string[] = [];
    pageA.on('websocket', (ws) => wsUrlsA.push(ws.url()));
    pageB.on('websocket', (ws) => wsUrlsB.push(ws.url()));

    try {
      // Host loads built production frontend directly from single port (NO Vite dev server!)
      await pageA.goto(PROD_URL);
      await expect(pageA.getByTestId('menu-multiplayer')).toBeVisible();
      await expect(pageA.getByTestId('connection-badge')).toContainText(/Online|Excellent|Good|Fair|Poor/i, {
        timeout: 15_000,
      });

      // Confirm WebSocket upgraded cleanly against the current website origin (:3101), not localhost:3001
      expect(wsUrlsA.some((u) => u.startsWith(`ws://127.0.0.1:${PROD_PORT}/socket.io/`))).toBe(true);

      // Host creates a public room
      await pageA.getByTestId('menu-multiplayer').click();
      await pageA.getByTestId('nickname-input').fill('ProdHost');
      await pageA.getByTestId('visibility-public').click();
      await pageA.getByTestId('room-name-input').fill('Single Port Touge');
      await pageA.getByTestId('create-room-btn').click();
      await expect(pageA.getByTestId('lobby-room-code')).toBeVisible();
      const code = (await pageA.getByTestId('lobby-room-code').textContent())!.trim();

      // Remote peer joins via shareable single-port invite URL (/?join=CODE)
      await pageB.goto(`${PROD_URL}/?join=${code}`);
      await expect(pageB.getByTestId('invite-banner')).toBeVisible();
      await expect(pageB.getByTestId('room-code-input')).toHaveValue(code);
      await pageB.getByTestId('nickname-input').fill('RemoteJoin');
      await pageB.getByTestId('join-room-btn').click();
      await expect(pageB.getByTestId('lobby-room-code')).toHaveText(code);
      expect(wsUrlsB.some((u) => u.startsWith(`ws://127.0.0.1:${PROD_PORT}/socket.io/`))).toBe(true);

      // Both players ready up and launch a live multiplayer race on the single production port
      await pageA.getByTestId('ready-btn').click();
      await pageB.getByTestId('ready-btn').click();
      await expect(pageA.getByTestId('lobby-phase')).toHaveText('lobby-ready');
      await pageA.getByTestId('start-race-btn').click();

      await expect(pageA.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });
      await expect(pageB.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });

      // Wait past 3s countdown and verify race timer advances live on both browsers
      await expect
        .poll(async () => (await pageA.getByTestId('hud-timer').textContent()) ?? '', {
          timeout: 15_000,
        })
        .not.toBe('00:00.000');
      await expect
        .poll(async () => (await pageB.getByTestId('hud-timer').textContent()) ?? '', {
          timeout: 15_000,
        })
        .not.toBe('00:00.000');
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
