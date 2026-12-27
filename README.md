# TURBO RUSH — Full-Stack 3D Multiplayer Arcade Racing Game

**Turbo Rush** is an original browser-based 3D multiplayer arcade racing game built with **Three.js / React Three Fiber (WebGL2)**, **Rapier Physics**, and an authoritative **Node.js + Socket.IO** game server. Developed as the academic submission for **Lab 4 — In-Browser Graphics & Multiplayer Loop**.

---

## Screenshots

| Main Menu (3D Showcase) | Garage (Interactive 3D Preview) |
|---|---|
| ![Main Menu](docs/screenshots/01-main-menu.png) | ![Garage](docs/screenshots/02-garage.png) |

| Multiplayer Lobby (2 Connected Drivers) | Live Multiplayer Race HUD (WebGL2) |
|---|---|
| ![Multiplayer Lobby](docs/screenshots/03-lobby.png) | ![Live Race HUD](docs/screenshots/04-race-hud.png) |

| Server-Confirmed Race Results |
|---|
| ![Race Results](docs/screenshots/05-results.png) |

---

## Academic Requirements Mapping (Lab 4)

| Requirement | Implementation in Turbo Rush |
|---|---|
| WebGL / WebGL2 in-browser 3D graphics | Three.js + React Three Fiber + Drei + Postprocessing rendering on WebGL2 with explicit compatibility guard (`WebGLError.tsx`) |
| Genuine real-time multiplayer connections | Authoritative Express + Socket.IO server (`30 Hz` simulation, `15 Hz` state snapshots), client-side prediction, server reconciliation, and remote interpolation |
| Separate computers / browsers | Private 6-character room codes, CORS-configured cloud deployment support (Vercel + Render), and zero-config LAN host mode (`0.0.0.0`) |
| Ready for video demonstration | Complete 12-segment team script in [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) and Solo/Multiplayer live demo flows |
| Complete GitHub repository & docs | Monorepo (`packages/shared`, `apps/server`, `apps/client`) with full technical docs, Mermaid diagrams, and automated tests |

---

## Technology Stack

- **Frontend:** React 19, TypeScript 5, Vite 6, Three.js, React Three Fiber 9, React Three Drei 10, `@react-three/postprocessing`, `@react-three/rapier`, Zustand 5, Tailwind CSS 4, Socket.IO Client 4
- **Backend:** Node.js, Express 5, Socket.IO 4, `tsx`, `tsup`
- **Shared Core:** Deterministic arcade vehicle physics, closed centripetal Catmull-Rom spline track builder, checkpoint/lap validation, standings engine, typed Socket.IO contracts, payload guards
- **Testing & Quality:** Vitest 3, Playwright, ESLint 9, Prettier 3

---

## Game Features

- **Neon Circuit:** Closed illuminated futuristic night circuit with glowing cyan/purple instanced barriers, instanced neon skyline, 8 ordered checkpoint arches, checkered start/finish line, 3 animated chevron boost pads, and knockable Rapier corner cones.
- **3 Balanced Original Vehicles:** **Velocity** (balanced), **Phantom** (high speed), and **Titan** (stable grip & large nitro tank) — verified within a **2.81%** 3-lap autopilot balance spread — with 6 selectable neon paint colors.
- **Arcade Physics & Mechanics:** Acceleration, braking, reverse, speed-scaled steering, handbrake drifting (bonus nitro regen), nitro boost, barrier & vehicle collisions, wrong-way detection, and automatic/manual checkpoint respawn.
- **Real-Time Multiplayer (2–6 Players):** Private room creation/joining via 6-character codes, host-controlled match settings (laps 1–5, max players 2–6), synchronized 3-second countdown, live positions/gaps, disconnect grace period & token reconnection, finish timeout DNF handling, server-confirmed results, and rematch/return to lobby.
- **Camera, HUD & Accessibility:** Chase, Hood (first-person), and Cinematic cameras (`C`); digital speedometer, position/lap, timer/best lap, nitro bar, SVG minimap, checkpoint arrow, nearby player gaps, connection RTT badge, `F3` developer metrics overlay, Low/Medium/High graphics presets, reduced-motion toggle, and independent Music/Engine/SFX audio controls.

---

## System Requirements

- **Node.js:** v20.0.0+ (tested on Node v26.15.0)
- **Browser:** Modern desktop browser with WebGL2 enabled (Chrome, Edge, Firefox, or Safari)

---

## Quick Start (Local Installation)

```bash
# 1. Install all monorepo dependencies
npm install

# 2. Run both server (:3001) and Vite client (:5173) in dev mode
npm run dev
```

Open `http://localhost:5173` in two browser windows (or regular + Incognito) to test real-time multiplayer locally.

> **Windows PowerShell note:** If execution policy blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.

### Production / Classroom LAN Multiplayer Setup

```bash
# Build shared types, server bundle, and client static bundle
npm run build

# Start unified single-port server (serves both client UI and Socket.IO on :3001)
NODE_ENV=production npm start
```

1. Run `ipconfig` (Windows) or `hostname -I` (Linux/macOS) on the host laptop to get its LAN IPv4 address (e.g., `192.168.1.42`).
2. Allow inbound TCP port `3001` (or `5173` in dev mode) in Windows Firewall if prompted.
3. Have teammates on the same Wi-Fi/LAN open `http://<HOST_IP>:3001` in their browsers, enter a nickname, and join the host's 6-character room code.

See [docs/INSTALLATION.md](docs/INSTALLATION.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Vercel + Render/Railway deployment details.

---

## Controls

| Key | Function |
|---|---|
| `W` / `Up Arrow` | Accelerate |
| `S` / `Down Arrow` | Brake / Reverse |
| `A` / `Left Arrow` | Steer Left |
| `D` / `Right Arrow` | Steer Right |
| `Space` | Handbrake / Drift |
| `Shift` | Nitro Boost |
| `R` | Reset Vehicle (3 s cooldown) |
| `C` | Change Camera (Chase / Hood / Cinematic) |
| `Esc` | Pause / Settings |
| `F3` | Toggle Developer Metrics Overlay |

---

## Team Members & Individual Contributions

Continuing the 6-member **ConnectSix** team roster. Only Member 1's identity is present in existing project documentation; Members 2–6 must enter their own real names/handles and commit genuine work from their own GitHub accounts.

| # | Member Name | GitHub Username | Responsibility Group |
|---|---|---|---|
| **1** | **Frank Lloyd Anthony B. Gutierrez** | [`@Pururanku`](https://github.com/Pururanku) | Project Management & System Architecture |
| **2** | `[Member 2 Full Name]` | `[@member2-username]` | 3D Environment & Rendering |
| **3** | `[Member 3 Full Name]` | `[@member3-username]` | Vehicle Physics & Gameplay |
| **4** | `[Member 4 Full Name]` | `[@member4-username]` | Multiplayer Server & Networking |
| **5** | `[Member 5 Full Name]` | `[@member5-username]` | UI/UX & Frontend |
| **6** | `[Member 6 Full Name]` | `[@member6-username]` | Testing, Documentation & Deployment |

Full breakdown & presentation segments: [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md).

---

## Documentation Index

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture, Mermaid diagrams, physics design rationale
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — Vehicles, balance metrics, Neon Circuit layout, gameplay rules
- [docs/MULTIPLAYER_PROTOCOL.md](docs/MULTIPLAYER_PROTOCOL.md) — Socket.IO events, acks, error codes, state machine & sync diagrams
- [docs/INSTALLATION.md](docs/INSTALLATION.md) — Local development & LAN setup
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Render/Railway backend + Vercel frontend configuration
- [docs/TESTING.md](docs/TESTING.md) — Executed test results, QA defects fixed, pending manual LAN tests
- [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) — Team roles, ownership, and Git workflow
- [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) — 12-segment academic video demonstration script
- [docs/TASKS.md](docs/TASKS.md) — Shared milestone checklist

---

## Known Limitations

- **Authoritative Physics vs. Rapier Scope:** Authoritative vehicle simulation runs a deterministic pure-TypeScript arcade model in `packages/shared` to enable fast, bit-deterministic server reconciliation; `@react-three/rapier` is used client-side for dynamic cosmetic corner cones rather than authoritative car physics (documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- **Single Track Included:** Only the primary **Neon Circuit** track is implemented (optional Desert Velocity and Alpine Drift tracks are deferred).
- **Desktop Controls Only:** Keyboard controls are fully implemented; touch controls, gamepad input, and custom key remapping are optional future enhancements.
- **Pending Live Multi-Device Tests:** Automated 2-context Playwright E2E and Socket.IO integration tests pass locally; live multi-laptop LAN testing, 6-member simultaneous racing, and cloud deployment remain pending manual team execution.

---

## License & Asset Credits

- **License:** [MIT License](LICENSE) — Copyright (c) 2026 Mindanao State University - Iligan Institute of Technology.
- **3D Models, Textures & Audio:** 100% original procedural Three.js geometry, HTML5 `CanvasTexture` generators, and Web Audio API synthesis (no third-party commercial assets).
- **Typography:** `Orbitron` and `Inter` bundled locally via `@fontsource/orbitron` and `@fontsource/inter` under the **SIL Open Font License 1.1**.
