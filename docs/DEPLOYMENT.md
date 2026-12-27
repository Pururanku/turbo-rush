# Turbo Rush — Deployment Guide

> **Note:** No paid hosting resources are created automatically. Deploy only with group/instructor approval.

## Architecture
- **Frontend (`apps/client`):** Static Vite bundle suitable for **Vercel**, Netlify, or Cloudflare Pages.
- **Backend (`apps/server`):** Persistent Node.js + Socket.IO server suitable for **Render**, **Railway**, or **Fly.io** (must support WebSockets).
- **Classroom Fallback:** Single-server LAN deployment (`NODE_ENV=production npm start`).

## Environment Variables

### Backend (`apps/server`)
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | HTTP & Socket.IO listening port |
| `HOST` | `0.0.0.0` | Network interface to bind |
| `NODE_ENV` | `development` | Enables strict CORS & default `SERVE_CLIENT=true` in production |
| `FRONTEND_URL` | — | Primary allowed frontend origin |
| `ALLOWED_ORIGINS` | — | Comma-separated list of allowed CORS origins |
| `SERVE_CLIENT` | `true` in prod | Set `false` when frontend is hosted separately on Vercel |
| `CLIENT_DIST_PATH` | `../client/dist` | Path to built static client assets |
| `FINISH_TIMEOUT_SEC` | `30` | Default timeout after first racer finishes (10–90 s) |

### Frontend (`apps/client`)
| Variable | Default | Purpose |
|---|---|---|
| `VITE_SOCKET_URL` | `window.location.origin` | Backend Socket.IO URL (e.g., `https://turbo-rush-server.onrender.com`) |
| `VITE_ENABLE_TEST_HOOKS` | `false` | Must remain `false` in production builds |

## 1. Deploy Backend on Render
A ready-to-use `render.yaml` blueprint is included at the repository root:
1. Push the repository to GitHub.
2. On Render, choose **New > Blueprint** (or **New > Web Service**).
3. Configure:
   - **Build Command:** `npm ci && npm run typecheck -w @turbo-rush/shared && npm run build -w @turbo-rush/server`
   - **Start Command:** `node apps/server/dist/index.js`
   - **Health Check Path:** `/health`
4. Set `NODE_ENV=production`, `SERVE_CLIENT=false`, and `ALLOWED_ORIGINS` to your deployed Vercel frontend URL (no trailing slash).
5. Verify `https://<your-backend>/health` returns `{"ok": true, ...}`.

## 2. Deploy Frontend on Vercel
`apps/client/vercel.json` is pre-configured with SPA rewrites:
1. On Vercel, import the GitHub repository.
2. Set **Root Directory** to `apps/client`.
3. Set **Build Command** to `npm run build` and **Output Directory** to `dist`.
4. Set `VITE_SOCKET_URL` to your deployed backend URL (e.g. `https://turbo-rush-server.onrender.com`).
5. Copy the resulting Vercel URL into Render's `ALLOWED_ORIGINS` and `FRONTEND_URL`, then redeploy the backend.

## 3. Security Checklist
- Never commit `.env` files, tokens, or credentials (`.gitignore` excludes `.env*` except `.env.example`).
- Restrict `ALLOWED_ORIGINS` in production strictly to your deployed frontend domain(s).
- Keep `VITE_ENABLE_TEST_HOOKS=false` in production so `?autopilot=1` and `window.__TURBO_RUSH__` are disabled.
