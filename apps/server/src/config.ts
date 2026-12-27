import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FINISH_TIMEOUT_DEFAULT_S,
  SNAPSHOT_EVERY_TICKS,
  TICK_RATE,
} from '@turbo-rush/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface ServerConfig {
  port: number;
  host: string;
  nodeEnv: string;
  isProduction: boolean;
  allowedOrigins: string[];
  serveClient: boolean;
  clientDistPath: string;
  tickRate: number;
  snapshotRate: number;
  finishTimeoutSec: number;
}

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const PRIVATE_LAN_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

export function isOriginAllowed(
  origin: string | undefined,
  config: Pick<ServerConfig, 'allowedOrigins' | 'isProduction'>,
): boolean {
  if (!origin) return true; // same-origin / curl / server-to-server
  if (config.allowedOrigins.includes(origin)) return true;
  if (!config.isProduction && PRIVATE_LAN_ORIGIN.test(origin)) return true;
  return false;
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const port = Number.parseInt(process.env.PORT ?? '3001', 10) || 3001;
  const host = process.env.HOST ?? '0.0.0.0';
  const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  if (process.env.FRONTEND_URL && !allowedOrigins.includes(process.env.FRONTEND_URL)) {
    allowedOrigins.push(process.env.FRONTEND_URL);
  }
  const serveClient =
    process.env.SERVE_CLIENT !== undefined
      ? process.env.SERVE_CLIENT === 'true'
      : isProduction;
  const clientDistPath = process.env.CLIENT_DIST_PATH
    ? path.resolve(process.env.CLIENT_DIST_PATH)
    : path.resolve(__dirname, '../../client/dist');
  const finishTimeoutSec =
    Number.parseInt(process.env.FINISH_TIMEOUT_SEC ?? String(FINISH_TIMEOUT_DEFAULT_S), 10) ||
    FINISH_TIMEOUT_DEFAULT_S;

  return {
    port,
    host,
    nodeEnv,
    isProduction,
    allowedOrigins,
    serveClient,
    clientDistPath,
    tickRate: TICK_RATE,
    snapshotRate: TICK_RATE / SNAPSHOT_EVERY_TICKS,
    finishTimeoutSec,
  };
}
