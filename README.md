# TURBO RUSH: MIDNIGHT PASS — Japanese Touge 3D Multiplayer Racing

**Turbo Rush: Midnight Pass** (`黒山峠`) is an original browser-based cel-shaded 3D Japanese mountain touge multiplayer racing game inspired by late-1990s and early-2000s automotive anime culture. Built with **Three.js / React Three Fiber (WebGL2)**, **Rapier Physics**, and an authoritative **Node.js + Socket.IO** game server for **Lab 4 — In-Browser Graphics & Multiplayer Loop**.

---

## Verified Visual Acceptance Screenshots

| 1. Main Menu — Moonlit Mountain Overlook | 2. Garage — Japanese Tuner Workshop |
|---|---|
| ![Main Menu Overlook](docs/screenshots/01-main-menu-overlook.png) | ![Garage Workshop](docs/screenshots/02-garage-workshop.png) |

| 3. Multiplayer Lobby | 4. Race Starting Grid & Countdown |
|---|---|
| ![Multiplayer Lobby](docs/screenshots/03-multiplayer-lobby.png) | ![Race Starting Grid](docs/screenshots/04-race-starting-grid.png) |

| 5. Nighttime Mountain Driving | 6. Hairpin Corner Drifting |
|---|---|
| ![Nighttime Mountain](docs/screenshots/05-nighttime-mountain.png) | ![Hairpin Drifting](docs/screenshots/06-hairpin-drifting.png) |

| 7. Forested Mountain Pass Section | 8. Cinematic Headlight Illumination |
|---|---|
| ![Forest Section](docs/screenshots/07-forest-section.png) | ![Headlight Illumination](docs/screenshots/08-headlight-illumination.png) |

| 9. Server-Confirmed Race Results |
|---|
| ![Race Results](docs/screenshots/09-race-results.png) |

---

## Academic Requirements Mapping (Lab 4)

| Requirement | Implementation in Turbo Rush |
|---|---|
| WebGL / WebGL2 in-browser 3D graphics | Custom Three.js cel-shading pipeline (3/4-band `DataTexture` toon ramps, selective inverted-hull anime outlines, soft volumetric headlights, WebGL2 guard) |
| Genuine real-time multiplayer connections | Authoritative Express + Socket.IO server (`30 Hz` simulation, `15 Hz` state snapshots), client-side prediction, server reconciliation, and remote interpolation |
| Separate computers / browsers | Private 6-character room codes, CORS-configured cloud deployment support (Vercel + Render), and unified single-port LAN host mode (`0.0.0.0`) |
| Ready for video demonstration | Complete 12-segment team script in [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) and live Solo / Multiplayer touge runs |
| Complete GitHub repository & docs | Monorepo (`packages/shared`, `apps/server`, `apps/client`) with technical docs, Mermaid diagrams, and automated test suites |

---

## Game Features

- **Kuroyama Mountain Pass (`黒山峠`):** Closed-loop rural Japanese mountain touge circuit featuring weathered mountain asphalt with amber center lines & concrete drainage edges, sloped cliffside retaining walls, galvanized W-beam steel guardrails with cat-eye reflectors, utility poles with overhead power lines, warm sodium streetlights, orange convex corner mirrors, yellow/black chevron curve signs, 40 km/h mountain speed signs, a rural overlook shelter & glowing vending machine, and an instanced cedar/pine/maple forest.
- **3 Sculpted Original JDM Tuner Vehicles:**
  - **Hachiro (`八郎 GT-S`):** Lightweight 1980s retro coupe with animated retractable pop-up headlights and razor-sharp cornering.
  - **Kage (`影 TURBO-R`):** Low-profile turbocharged drift coupe with GT wing and strong acceleration.
  - **Raijin (`雷神 GT-W`):** Wide-body grand tourer with flared overfenders, quad taillights, and top-end stability.
  - Verified within a **2.87%** 3-lap autopilot balance spread across all 3 vehicles, with 6 automotive paints and 4 original vinyl liveries (`Two-Tone`, `Factory Clean`, `Racing Stripe`, `Touge Club`).
- **Anime Rendering & Touge Presentation:** 3/4-band cel shading, toggleable inverted-hull ink outlines, animated wheel spin/steering/body-roll/pitch/brake & reverse lights, soft additive headlight beams + local real-time `SpotLight`, tire smoke & persistent rubber skid marks, peripheral manga speed lines, turbo exhaust flame bursts, and **Midnight / Twilight / Overcast** time-of-day presets.
- **Retro Motorsport HUD & Audio:** Analog sweeping RPM tachometer with redline & gear indicator (`R`, `1`–`5`), digital speedometer, `BAR` turbo boost gauge, course minimap, nearby rival gaps, RPM-linked engine audio, tire screech, and an original 148 BPM procedural Eurobeat-style synth track (independent Music / Engine / SFX toggles).
- **Graphics Presets:** `Low`, `Medium`, `High`, and `Ultra` presets plus granular toggles (toon outlines, shadows, fog, headlight quality, particles, post-processing, speed lines, forest density, chase camera distance, reduced motion).

---

## Technology Stack

- **Frontend:** React 19, TypeScript 5, Vite 6, Three.js, React Three Fiber 9, React Three Drei 10, `@react-three/postprocessing`, `@react-three/rapier`, Zustand 5, Tailwind CSS 4, Socket.IO Client 4
- **Backend:** Node.js, Express 5, Socket.IO 4, `tsx`, `tsup`
- **Shared Core:** Deterministic touge vehicle physics, closed centripetal Catmull-Rom spline track builder, checkpoint/lap validation, standings engine, typed Socket.IO contracts
- **Testing & QA:** Vitest 3, Playwright, ESLint 9, Prettier 3

---

## Quick Start (Local & LAN Multiplayer)

```bash
# Install monorepo dependencies
npm install

# Development mode (server :3001 + Vite client :5173)
npm run dev
```

Open `http://localhost:5173` in two browser windows (or regular + Incognito) for local multiplayer.

```bash
# Production build + unified single-port LAN server (:3001)
npm run build
NODE_ENV=production npm start
```

Teammates on the same Wi-Fi/LAN open `http://<HOST_IP>:3001` (allow port `3001` through Windows Firewall if prompted). See [docs/INSTALLATION.md](docs/INSTALLATION.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Render + Vercel setup.

---

## Controls

| Key | Function |
|---|---|
| `W` / `Up Arrow` | Throttle |
| `S` / `Down Arrow` | Brake / Reverse |
| `A` / `Left Arrow` | Steer Left |
| `D` / `Right Arrow` | Steer Right |
| `Space` | Handbrake / Drift |
| `Shift` | Turbo Boost |
| `R` | Reset Car (3 s cooldown) |
| `C` | Cycle Camera (Chase / Hood / Cinematic) |
| `Esc` | Pause / Settings |
| `F3` | Telemetry Overlay |
| `F4` | Physics Drift Diagnostics & 3D Vectors (Dev) |

See [docs/PHYSICS_TUNING.md](docs/PHYSICS_TUNING.md) for full dual-axle touge handling & preset tuning parameters.

---

## Team Members & Individual Contributions

Preserving the 6-member **ConnectSix** team roster. Only Member 1's identity is documented in the existing project files; Members 2–6 must enter their real names/handles and commit genuine work from their own GitHub accounts.

| # | Member Name | GitHub Username | Responsibility Group |
|---|---|---|---|
| **1** | **Frank Lloyd Anthony B. Gutierrez** | [`@Pururanku`](https://github.com/Pururanku) | Project Management & System Architecture |
| **2** | `[Member 2 Full Name]` | `[@member2-username]` | 3D Environment & Cel-Shaded Rendering |
| **3** | `[Member 3 Full Name]` | `[@member3-username]` | Vehicle Physics & Touge Gameplay |
| **4** | `[Member 4 Full Name]` | `[@member4-username]` | Multiplayer Server & Networking |
| **5** | `[Member 5 Full Name]` | `[@member5-username]` | UI/UX & Retro Motorsport Frontend |
| **6** | `[Member 6 Full Name]` | `[@member6-username]` | Testing, Documentation & Deployment |

See [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) and [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md).

---

## Asset Manifest & License

- **Project License:** [MIT License](LICENSE) — Copyright (c) 2026 Mindanao State University - Iligan Institute of Technology.
- **3D Models & Environments:** 100% original procedural Three.js `ExtrudeGeometry` automotive meshes (Hachiro, Kage, Raijin), mountain terrain ribbons, guardrails, signs, and instanced conifers — no copyrighted models or franchise liveries.
- **Textures & Shaders:** 100% original procedural HTML5 `CanvasTexture` generators (mountain asphalt, retaining wall, corner chevron & speed signs, workshop floor, posters, soft light cones) and `DataTexture` toon ramps.
- **Audio:** 100% original Web Audio API procedural synthesis (RPM engine, tire screech noise filter, turbo chirp, original 148 BPM Eurobeat-style synth sequence).
- **Fonts:** `Orbitron` and `Inter` bundled locally via `@fontsource/orbitron` and `@fontsource/inter` (**SIL Open Font License 1.1**).

---

## Known Limitations

- **Authoritative Physics vs. Rapier Scope:** Authoritative racing simulation runs deterministic pure-TypeScript touge physics in `packages/shared` (flat road elevation `y = 0` with sloped surrounding mountain cliffs/valleys) so server reconciliation stays bit-deterministic; `@react-three/rapier` runs client-side cosmetic corner pylons.
- **Primary Course Only:** **Kuroyama Mountain Pass** is fully implemented as a closed-loop touge course; optional secondary courses (Aokiri Ridge, Momiji Valley) and optional fourth vehicle (Kitsune) are deferred.
- **Pending Multi-Device Live Session:** Automated 2-context Playwright E2E and Socket.IO integration tests pass locally; live multi-laptop LAN racing and cloud deployment remain pending manual team execution.
