# Turbo Rush: Midnight Pass — Deployment & Remote Multiplayer Guide

> **Note:** Turbo Rush requires **zero paid hosting services** and **no external accounts or OAuth** for gameplay. Do not automatically publish or push changes without team/instructor approval.

---

## Single-Port Production Architecture

When started with `npm start` (via `scripts/start-prod.mjs`), the Node.js server binds to **`0.0.0.0:${PORT}`** (default `3001`) and serves **both** the built React/Three.js frontend (`apps/client/dist`) and the Socket.IO authoritative backend (`/socket.io`, WebSocket `ws://` / `wss://` with HTTP polling upgrade) on a **single configurable port**.

- **Client auto-origin:** The browser client connects to `window.location.origin` automatically (`https://` upgrades to `wss://`; `http://` upgrades to `ws://`) and never falls back to a hardcoded `localhost` URL on remote hosts.
- **Forwarded-port & HTTPS proxy ready:** Express sets `trust proxy = 1`, honors `X-Forwarded-Proto` and `X-Forwarded-Host`, auto-detects `CODESPACE_NAME`, allows exact same-origin forwarded hosts and private LAN origins in single-port mode (`SERVE_CLIENT=true`), and rejects foreign cross-site origins.

---

## Option 1: GitHub Codespaces (Remote Multiplayer Across Different Networks)

Recommended for testing with teammates on separate computers, homes, or Wi-Fi networks — zero router port-forwarding required and free within GitHub Codespaces allowance.

A pre-configured [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json) forwards port **`3001`** automatically and runs `npm install && npm run build` when the Codespace starts.

### Exact Steps & Commands (Codespaces Terminal)

1. Open the repository in **GitHub Codespaces** (from the GitHub repo page: **Code > Codespaces > Create codespace on main**).
2. If the repository root contains `turbo-rush/` as a subfolder, enter it first:
   ```bash
   cd turbo-rush
   ```
3. Install dependencies and build the production client + server bundle (if not already completed by `postCreateCommand`):
   ```bash
   npm install
   npm run build
   ```
4. Start the unified single-port production server (default port `3001`, or pick any custom `PORT`):
   ```bash
   npm start
   ```
   To run on a custom port (e.g., `4000`):
   ```bash
   PORT=4000 npm start
   ```
5. Make the forwarded port **Public** so teammates can connect without signing into your Codespace:
   - Open the **Ports** tab in VS Code / Codespaces bottom panel.
   - Locate port **`3001`** (`Turbo Rush (Web + Socket.IO)`).
   - Right-click its **Visibility** column → choose **Port Visibility > Public**.
   - Copy the **Forwarded Address**, which looks like:
     ```text
     https://<your-codespace-name>-3001.app.github.dev
     ```
6. Verify server health before inviting teammates:
   - Open `https://<your-codespace-name>-3001.app.github.dev/health` in your browser.
   - Confirm it returns `{"ok":true,"serveClient":true,"clientBuilt":true,...}`.
7. Race with teammates:
   - Share the HTTPS Codespaces URL directly (so teammates can join from the **Public Room Browser**), OR create a room and click **Copy Invite Link** (`https://<your-codespace-name>-3001.app.github.dev/?join=ROOMCODE`).
   - Note: On the first visit to a public Codespaces URL, GitHub displays a one-time *"You are about to access a development port"* confirmation page — teammates simply click **Continue** and the game loads over HTTPS + WSS automatically.

---

## Option 2: Windows Local-Area-Network (LAN) Hosting (Classroom / Same Wi-Fi)

Recommended for ultra-low latency (`< 10 ms`) classroom demos when all group laptops share the same Wi-Fi network or mobile hotspot.

> **PowerShell tip:** Windows PowerShell execution policies sometimes block `npm.ps1`. Use `npm.cmd` and `node` as shown below.

### Exact Steps & Commands (Windows PowerShell)

1. Open **PowerShell** inside the `turbo-rush` directory:
   ```powershell
   cd C:\dev\ConnectSix\turbo-rush
   ```
2. Install dependencies and build the unified production bundle:
   ```powershell
   npm.cmd install
   npm.cmd run build
   ```
3. Allow inbound TCP traffic on port `3001` through **Windows Defender Firewall** (run once in an **Administrator** PowerShell window, or click **Allow access** on Private networks if the Windows Firewall popup appears):
   ```powershell
   New-NetFirewallRule -DisplayName "Turbo Rush Server 3001" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow -Profile Private
   ```
   *(Optional cleanup after the demo: `Remove-NetFirewallRule -DisplayName "Turbo Rush Server 3001"`)*
4. Start the unified single-port production server (binds `0.0.0.0:3001` automatically):
   ```powershell
   npm.cmd start
   ```
   To use a different port (e.g., `4000`):
   ```powershell
   $env:PORT="4000"; npm.cmd start
   ```
5. Find your LAN URL:
   - The server immediately prints all detected LAN IPv4 URLs on startup, e.g.:
     ```text
     [turbo-rush] Local URL:      http://localhost:3001
     [turbo-rush] LAN URL:        http://192.168.1.42:3001
     ```
   - You can also double-check your Wi-Fi IPv4 address via `ipconfig` under **Wireless LAN adapter Wi-Fi → IPv4 Address**.
6. Verify & join from other laptops on the same Wi-Fi:
   - Open `http://<HOST_IP>:3001/health` on a teammate's browser to confirm reachability (`{"ok":true,...}`).
   - Open `http://<HOST_IP>:3001` on all devices, or share the lobby's **Copy Invite Link** (`http://<HOST_IP>:3001/?join=ROOMCODE`).
   - *Campus Wi-Fi note:* Some university networks enable **AP/client isolation** that blocks laptop-to-laptop traffic. If teammates cannot reach `http://<HOST_IP>:3001/health`, either tether all laptops to a phone hotspot or use **Option 1 (GitHub Codespaces)**.

---

## Option 3: Optional Split Cloud Hosting (Free Tiers Only)

If you prefer separate frontend/backend hosting later:
- **Backend (`apps/server`):** Ready-to-use `render.yaml` blueprint (`NODE_ENV=production`, `SERVE_CLIENT=false`, `ALLOWED_ORIGINS=https://<your-frontend>`).
- **Frontend (`apps/client`):** `apps/client/vercel.json` SPA rewrites with `VITE_SOCKET_URL=https://<your-backend>`.

---

## Environment Variables Reference

### Server (`apps/server`)
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | Single configurable HTTP + WebSocket port |
| `HOST` | `0.0.0.0` | Network interface to bind (`0.0.0.0` required for LAN & Codespaces) |
| `NODE_ENV` | `production` (`npm start`) | Enables production caching & CORS rules |
| `SERVE_CLIENT` | `true` (`npm start`) | Serves `apps/client/dist` SPA on the same port as Socket.IO |
| `CLIENT_DIST_PATH` | `../client/dist` | Built frontend directory |
| `FRONTEND_URL` | — | Optional explicit frontend origin (split hosting) |
| `ALLOWED_ORIGINS` | — | Optional comma-separated allowed CORS origins (split hosting) |
| `FINISH_TIMEOUT_SEC` | `30` | Timeout after first racer finishes (10–90 s) |

### Client (`apps/client`)
| Variable | Default | Purpose |
|---|---|---|
| `VITE_SOCKET_URL` | *(empty → `window.location.origin`)* | Leave empty for single-port Codespaces/LAN; set only for split frontend/backend hosting |
| `VITE_ENABLE_TEST_HOOKS` | `false` | Must remain `false` in production builds |

---

## Security Checklist
- Never commit `.env` files, tokens, or credentials (`.gitignore` excludes `.env*` except `.env.example`).
- Keep `VITE_ENABLE_TEST_HOOKS=false` in production so `?autopilot=1` and `window.__TURBO_RUSH__` stay disabled.
- Invitation links (`/?join=ROOMCODE`) carry only the public 6-character room code — private reconnection `playerToken` values stay strictly in `sessionStorage` and Socket.IO handshake `auth`.
- In split hosting (`SERVE_CLIENT=false`), restrict `ALLOWED_ORIGINS` strictly to your frontend origin.
