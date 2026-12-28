import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingHttpHeaders } from 'node:http';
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
  codespaceOrigin: string | null;
  tickRate: number;
  snapshotRate: number;
  finishTimeoutSec: number;
}

export function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);
}

const PRIVATE_LAN_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|[a-zA-Z0-9-]+\.local)(:\d+)?$/;

const CODESPACES_ORIGIN = /^https:\/\/[a-z0-9-]+-\d+\.app\.github\.dev$/i;

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(',')[0]?.trim() || undefined;
}

/**
 * Derives the exact external origin for an incoming HTTP / WebSocket upgrade request,
 * honoring reverse-proxy headers (X-Forwarded-Proto, X-Forwarded-Host) used by
 * GitHub Codespaces forwarded ports and TLS-terminating proxies.
 */
export function resolveRequestOrigin(headers: IncomingHttpHeaders): string | null {
  const host = firstHeaderValue(headers['x-forwarded-host']) ?? firstHeaderValue(headers.host);
  if (!host) return null;
  const protoRaw = firstHeaderValue(headers['x-forwarded-proto']);
  const proto = protoRaw === 'https' || protoRaw === 'http' ? protoRaw : 'http';
  return normalizeOrigin(`${proto}://${host}`);
}

export function isOriginAllowed(
  origin: string | undefined,
  config: Pick<ServerConfig, 'allowedOrigins' | 'isProduction' | 'serveClient' | 'codespaceOrigin'>,
): boolean {
  if (!origin) return true; // same-origin / curl / server-to-server
  const norm = normalizeOrigin(origin);
  if (config.allowedOrigins.includes('*') || config.allowedOrigins.includes(norm)) return true;
  if (config.codespaceOrigin && norm === config.codespaceOrigin) return true;
  // In dev or single-port self-hosted mode, allow local & private LAN origins cleanly
  if ((!config.isProduction || config.serveClient) && PRIVATE_LAN_ORIGIN.test(norm)) {
    return true;
  }
  // In single-port self-hosted mode, permit GitHub Codespaces forwarded-port HTTPS origins
  if (config.serveClient && CODESPACES_ORIGIN.test(norm)) {
    return true;
  }
  return false;
}

/**
 * Request-aware origin check used by Express CORS and Socket.IO allowRequest.
 * In single-port mode (`serveClient: true`), any client connecting from the exact
 * same origin serving the web bundle (including HTTPS forwarded ports or LAN IPs)
 * is allowed without weakening cross-site protection against foreign origins.
 */
export function isRequestOriginAllowed(
  origin: string | undefined,
  headers: IncomingHttpHeaders,
  config: Pick<ServerConfig, 'allowedOrigins' | 'isProduction' | 'serveClient' | 'codespaceOrigin'>,
): boolean {
  if (!origin) return true;
  if (isOriginAllowed(origin, config)) return true;
  if (config.serveClient) {
    const reqOrigin = resolveRequestOrigin(headers);
    if (reqOrigin && normalizeOrigin(origin) === reqOrigin) {
      return true;
    }
    // Also support http/https variant matching the exact Host header when proxy omits X-Forwarded-Proto
    const host = firstHeaderValue(headers['x-forwarded-host']) ?? firstHeaderValue(headers.host);
    if (host) {
      const norm = normalizeOrigin(origin);
      if (norm === `https://${host}` || norm === `http://${host}`) {
        return true;
      }
    }
  }
  return false;
}

export function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const out: string[] = [];
  for (const entries of Object.values(nets)) {
    for (const net of entries ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        out.push(net.address);
      }
    }
  }
  return out;
}

export function detectCodespaceOrigin(port: number): string | null {
  const name = process.env.CODESPACE_NAME?.trim();
  if (!name) return null;
  const domain =
    process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN?.trim() || 'app.github.dev';
  return normalizeOrigin(`https://${name}-${port}.${domain}`);
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const port = Number.parseInt(process.env.PORT ?? '3001', 10) || 3001;
  const host = process.env.HOST ?? '0.0.0.0';
  const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  if (process.env.FRONTEND_URL) {
    const normFrontend = normalizeOrigin(process.env.FRONTEND_URL);
    if (normFrontend && !allowedOrigins.includes(normFrontend)) {
      allowedOrigins.push(normFrontend);
    }
  }
  const codespaceOrigin = detectCodespaceOrigin(port);
  if (codespaceOrigin && !allowedOrigins.includes(codespaceOrigin)) {
    allowedOrigins.push(codespaceOrigin);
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
    codespaceOrigin,
    tickRate: TICK_RATE,
    snapshotRate: TICK_RATE / SNAPSHOT_EVERY_TICKS,
    finishTimeoutSec,
  };
}
