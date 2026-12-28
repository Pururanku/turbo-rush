import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');
const clientIndex = path.join(rootDir, 'apps', 'client', 'dist', 'index.html');

if (!fs.existsSync(serverEntry) || !fs.existsSync(clientIndex)) {
  console.error(
    '[turbo-rush] Production build artifacts are missing. Run "npm run build" (or "npm.cmd run build" on Windows PowerShell) first.',
  );
  process.exit(1);
}

process.env.NODE_ENV = process.env.NODE_ENV || 'production';
process.env.HOST = process.env.HOST || '0.0.0.0';
process.env.PORT = process.env.PORT || '3001';
if (process.env.SERVE_CLIENT === undefined) {
  process.env.SERVE_CLIENT = 'true';
}

const mod = await import(pathToFileURL(serverEntry).href);
mod.startStandaloneServer();
