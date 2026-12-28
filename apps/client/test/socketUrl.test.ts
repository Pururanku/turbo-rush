import { describe, expect, it } from 'vitest';
import { resolveSocketUrl } from '../src/game/networking/socket';

describe('resolveSocketUrl — origin & remote hosting safety', () => {
  it('uses current website origin when VITE_SOCKET_URL is unset (Codespaces HTTPS, LAN, localhost)', () => {
    expect(
      resolveSocketUrl('', {
        origin: 'https://sturdy-touge-3001.app.github.dev',
        hostname: 'sturdy-touge-3001.app.github.dev',
      }),
    ).toBe('https://sturdy-touge-3001.app.github.dev');

    expect(
      resolveSocketUrl(undefined, {
        origin: 'http://192.168.1.42:3001',
        hostname: '192.168.1.42',
      }),
    ).toBe('http://192.168.1.42:3001');
  });

  it('ignores accidental hardcoded localhost VITE_SOCKET_URL when accessed remotely', () => {
    expect(
      resolveSocketUrl('http://localhost:3001', {
        origin: 'https://sturdy-touge-3001.app.github.dev',
        hostname: 'sturdy-touge-3001.app.github.dev',
      }),
    ).toBe('https://sturdy-touge-3001.app.github.dev');

    expect(
      resolveSocketUrl('http://127.0.0.1:3001', {
        origin: 'http://192.168.1.42:3001',
        hostname: '192.168.1.42',
      }),
    ).toBe('http://192.168.1.42:3001');
  });

  it('honors explicit remote VITE_SOCKET_URL for split frontend/backend deployments', () => {
    expect(
      resolveSocketUrl('https://turbo-rush-server.onrender.com/', {
        origin: 'https://turbo-rush.vercel.app',
        hostname: 'turbo-rush.vercel.app',
      }),
    ).toBe('https://turbo-rush-server.onrender.com');
  });
});
