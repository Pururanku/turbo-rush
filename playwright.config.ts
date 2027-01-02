import { defineConfig } from '@playwright/test';

const serverPort = process.env.PW_SERVER_PORT || '3001';
const clientPort = process.env.PW_CLIENT_PORT || '5173';
const skipWebServer = process.env.PW_SKIP_WEBSERVER === '1';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${clientPort}`,
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        '--enable-unsafe-swiftshader',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  ...(skipWebServer
    ? {}
    : {
        webServer: [
          {
            command: 'node apps/server/dist/index.js',
            url: `http://127.0.0.1:${serverPort}/health`,
            reuseExistingServer: true,
            timeout: 30_000,
          },
          {
            command: `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${clientPort} apps/client`,
            url: `http://127.0.0.1:${clientPort}`,
            reuseExistingServer: true,
            timeout: 30_000,
          },
        ],
      }),
});
