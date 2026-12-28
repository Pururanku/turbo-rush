# Turbo Rush — Installation Guide

## System Requirements
- **Node.js:** v20.0.0 or newer (verified on Node v26.15.0)
- **npm:** v10+ (included with Node.js)
- **Browser:** Modern desktop browser with **WebGL2** enabled (Chrome, Edge, Firefox, or Safari)
- **Network:** Localhost, LAN Wi-Fi/Ethernet, or deployed cloud URL for multiplayer

## Local Setup

1. Clone the repository and enter the project directory:
   ```bash
   git clone <your-repo-url>
   cd turbo-rush
   ```

2. Install all workspace dependencies (shared, server, client):
   ```bash
   npm install
   ```
   > **Windows PowerShell tip:** If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd` and `npx.cmd` instead.

3. (Optional) Copy environment templates if overriding defaults:
   ```bash
   cp apps/server/.env.example apps/server/.env
   cp apps/client/.env.example apps/client/.env
   ```

4. Start both the authoritative server (`:3001`) and Vite dev client (`:5173`):
   ```bash
   npm run dev
   ```

5. Open `http://localhost:5173` in your browser. For a quick two-player local test, open a second Incognito window or a different browser to `http://localhost:5173`.

## Remote & LAN Multiplayer Quick Start

Both the Vite dev server and the unified single-port production server bind to `0.0.0.0`:

### Windows LAN Hosting (PowerShell)
```powershell
npm.cmd install
npm.cmd run build
npm.cmd start
```
The server prints your exact LAN address (e.g., `http://192.168.1.42:3001`). Teammates on the same Wi-Fi open that URL (or a lobby invite link `http://192.168.1.42:3001/?join=ROOMCODE`).

### GitHub Codespaces (Remote Across Networks)
```bash
npm install
npm run build
npm start
```
Set forwarded port `3001` to **Public** in the Codespaces **Ports** tab and share the `https://<codespace>-3001.app.github.dev` URL.

See [DEPLOYMENT.md](DEPLOYMENT.md) for Windows Firewall rules, custom `PORT` configuration, and troubleshooting.

## Verification Commands
```bash
npm run typecheck   # Type-check shared, server, and client
npm run lint        # ESLint check across all workspaces
npm test            # Vitest unit & Socket.IO integration tests
npm run build       # Production build (tsup server + Vite client)
npm run test:e2e    # Playwright smoke & 2-browser multiplayer E2E tests
```
