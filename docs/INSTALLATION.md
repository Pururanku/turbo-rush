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

## LAN Multiplayer (Classroom / Lab Fallback)

Both the Vite dev server and the production Node.js server bind to `0.0.0.0`:

1. Find the host computer's local IP address:
   - Windows: `ipconfig` (look for **IPv4 Address**, e.g. `192.168.1.42`)
   - macOS/Linux: `hostname -I` or `ifconfig`
2. Allow ports `5173` (dev) or `3001` (production) through Windows Firewall if prompted.
3. Have other group members on the same Wi-Fi/LAN open:
   - Dev mode: `http://<HOST_IP>:5173` (Vite proxies `/socket.io` automatically)
   - Production single-server mode:
     ```bash
     npm run build
     NODE_ENV=production npm start
     ```
     Then open `http://<HOST_IP>:3001` on all devices.

## Verification Commands
```bash
npm run typecheck   # Type-check shared, server, and client
npm run lint        # ESLint check across all workspaces
npm test            # Vitest unit & Socket.IO integration tests
npm run build       # Production build (tsup server + Vite client)
npm run test:e2e    # Playwright smoke & 2-browser multiplayer E2E tests
```
