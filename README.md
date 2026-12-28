# TURBO RUSH: MIDNIGHT PASS — Japanese Touge 3D Multiplayer Racing

**Turbo Rush: Midnight Pass** (`黒山峠`) is an original browser-based cel-shaded 3D Japanese mountain touge multiplayer racing game inspired by late-1990s and early-2000s automotive anime culture. Built with **Three.js / React Three Fiber (WebGL2)**, **Rapier Physics**, and an authoritative **Node.js + Socket.IO** game server for **Lab 4 — In-Browser Graphics & Multiplayer Loop**.

---

## Verified Visual Acceptance Screenshots (14-Shot Expansion Showcase)

| 1. Public Room Browser (Private Rooms Isolated) | 2. Multiplayer Lobby (Invites, Spectators, Voting & Chat) |
|---|---|
| ![Public Room Browser](docs/screenshots/exp-01-public-room-browser.png) | ![Multiplayer Lobby](docs/screenshots/exp-02-multiplayer-lobby.png) |

| 3. Expanded 7-Car Garage Lineup & Customization | 4. New Vehicles Showcase (Kitsune, Hayate, Shiden, Enso) |
|---|---|
| ![Expanded Garage](docs/screenshots/exp-03-garage-lineup.png) | ![New Vehicles Showcase](docs/screenshots/exp-04-new-vehicles-showcase.png) |

| 5. Live Multiplayer Spectator Interface | 6. Cinematic Replay Theater (7 Cameras, 0.25x–2x) |
|---|---|
| ![Spectator Interface](docs/screenshots/exp-05-spectator-interface.png) | ![Cinematic Replay](docs/screenshots/exp-06-cinematic-replay.png) |

| 7. In-Game Photo Mode Studio (WebGL2 PNG Export) | 8. Functional RHD Cockpit Camera & Rearview Mirror |
|---|---|
| ![Photo Mode](docs/screenshots/exp-07-photo-mode.png) | ![Cockpit Camera](docs/screenshots/exp-08-cockpit-camera.png) |

| 9. Synchronized Heavy Rain Driving | 10. Atmospheric Mountain Fog Descent |
|---|---|
| ![Rain Driving](docs/screenshots/exp-09-rain-driving.png) | ![Mountain Fog](docs/screenshots/exp-10-mountain-fog.png) |

| 11. Aerodynamic Slipstream Drafting | 12. Inner-Hairpin Gutter Cornering |
|---|---|
| ![Slipstream Activation](docs/screenshots/exp-11-slipstream-activation.png) | ![Gutter Cornering](docs/screenshots/exp-12-gutter-cornering.png) |

| 13. Synchronized Race Introduction Cinematic | 14. Podium Results & Watch Replay |
|---|---|
| ![Race Introduction](docs/screenshots/exp-13-race-introduction.png) | ![Final Race Results](docs/screenshots/exp-14-final-race-results.png) |

---

## Academic Requirements Mapping (Lab 4)

| Requirement | Implementation in Turbo Rush |
|---|---|
| WebGL / WebGL2 in-browser 3D graphics | Custom Three.js cel-shading pipeline (3/4-band `DataTexture` toon ramps, selective inverted-hull outlines, volumetric headlights, 3D elevation courses, dynamic rain/snow/fog, RHD 3D cockpit, WebGL2 guard) |
| Genuine real-time multiplayer connections | Authoritative Express + Socket.IO server (`30 Hz` simulation, `15 Hz` state snapshots), client-side prediction, server reconciliation, remote interpolation, automatic token reconnection, and host migration |
| Separate computers / browsers | Public Room Browser + Private 6-character codes, shareable `/?join=CODE` invitation links, dedicated spectator slots, CORS-configured cloud deployment (Vercel + Render), and single-port LAN host mode (`0.0.0.0`) |
| Ready for video demonstration | Complete 12-segment team script in [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md), Cinematic Replay Theater, Photo Mode, and live Solo / Multiplayer touge runs |
| Complete GitHub repository & docs | Monorepo (`packages/shared`, `apps/server`, `apps/client`) with technical architecture, protocol spec, physics tuning guide, and automated Vitest + Playwright suites |

---

## Game Features

- **3D Elevation-Aware Mountain Courses:**
  - **Kuroyama Mountain Pass (`黒山峠`):** 1.73 km elevated closed-loop touge circuit (±47 m relief, 5.41% avg grade) with 8 ordered checkpoints, 3 boost zones, and 6 designated inner-hairpin concrete drainage gutters.
  - **Kuroyama Peak Run — Downhill & Uphill Sprints (`黒山山頂`):** 4.26 km point-to-point mountain sprint with **350 m** elevation change (`850 m → 500 m` downhill or `500 m → 850 m` uphill, 8.22% avg grade), 10 ordered sector gates, switchback safety isolation, and true slope gravity & weight transfer.
- **7 Balanced Sculpted Original JDM Tuner Vehicles** (verified within a **2.30%** 1-lap / **2.81%** 3-lap autopilot spread):
  - **Hachiro (`八郎 GT-S`, FR):** Lightweight retro compact coupe with animated pop-up headlights and beginner-friendly technical balance.
  - **Kage (`影 TURBO-R`, FR):** Low-profile turbocharged drift coupe with GT wing and aggressive sustained oversteer.
  - **Raijin (`雷神 GT-W`, FR):** Wide-body grand tourer with flared fenders, quad taillights, and high-speed stability.
  - **Kitsune (`狐 ROTARY-X`, FR):** Curved aerodynamic rotary coupe with high-revving 9,200 RPM engine note and rapid turn-in.
  - **Hayate (`疾風 AWD-R`, AWD):** Turbocharged all-wheel-drive rally sedan with hood intercooler scoop, rally fog lamps, and genuine AWD wet/snow/uphill traction advantage.
  - **Shiden (`紫電 TT-GT`, FR):** Twin-turbo flagship grand tourer with high terminal velocity and planted high-speed stability.
  - **Enso (`円相 ROADSTER`, FR):** Open-top lightweight roadster with visible cockpit tub, chrome roll hoops, and agile hairpin responsiveness.
  - **Full Customization (Synced in Multiplayer):** 6 automotive paints, 4 original vinyl liveries (`Two-Tone`, `Factory Clean`, `Racing Stripe`, `Touge Club`), 4 alloy wheel designs (`5-Spoke`, `Mesh`, `Deep Dish`, `Rally Gold`), 4 spoiler kits (`Factory`, `GT Wing`, `Ducktail`, `Wingless`), and 3 headlight tints (`Warm Halogen`, `Xenon Ice`, `Amber Fog`).
- **Touge Driving Mechanics:**
  - **Dual-Axle Momentum & Progressive Drifting:** World-space lateral velocity, slip angle, handbrake rear-traction loss, countersteering, weight transfer, and lobby-shared handling presets (`Assisted`, `Balanced`, `Expert`).
  - **Aerodynamic Slipstream Drafting:** Server-authoritative drag reduction & bounded pull behind aligned same-direction rivals above 72 km/h (vertical elevation checked, non-stacking, disabled in Ghost Mode).
  - **Gutter Cornering:** Designated inner-hairpin recessed concrete drainage channels with amber/ivory curb bollards providing bounded lateral stability, outward-slide resistance, and moderate channel drag penalty without locking steering.
  - **Synchronized Dynamic Weather:** `Clear`, `Light Rain`, `Heavy Rain`, `Mountain Fog`, and `Snow` — synchronizing both visual atmosphere/precipitation and authoritative tire grip/braking physics (including AWD wet/snow advantages).
- **Multiplayer Quality-of-Life:**
  - **Public & Private Rooms:** Server-authoritative Public Room Browser with course/status/availability filters and strict private-room isolation.
  - **Invitation Links & Reconnection:** Shareable `/?join=CODE` invite URLs (zero credentials in URL), automatic token-based reconnection with controlled-braking fallback, and seamless host migration.
  - **Dedicated Spectator Mode:** Separate spectator capacity (0–6), late joining into live races, target car switcher, 7 cinematic cameras, zero racer control permissions.
  - **Communication & Match Rules:** Rate-limited Quick Chat (8 presets + per-player mute), server-validated Next Touge Voting with deterministic tie-breaking, collision rules (`Full Contact`, `Ghost Mode`, `10s Grace`), and live RTT quality badges (`Excellent`, `Good`, `Fair`, `Poor`).
- **Cinematics, Replay Theater, Photo Mode & Audio:**
  - **Replay Theater:** Bounded local replay recording (~15 Hz, max 6,000 frames), Play/Pause, `0.25x`/`0.5x`/`1x`/`2x` playback speed, timeline scrubbing, car switcher, and **7 cinematic cameras** (`Chase`, `Low Rear`, `Side Track`, `Roadside`, `Overhead`, `Orbit`, `Broadcast`).
  - **Photo Mode:** Orbit angle, pitch, distance, height, FOV, exposure, solo lighting override, VFX & UI toggles, and direct WebGL2 PNG download (pauses solo only; multiplayer restricted to spectators/replays/finished racers).
  - **Functional RHD Cockpit Camera:** Vehicle-specific 3D dashboard, steering wheel responding live to steer input, live `CanvasTexture` tachometer/speed/gear/boost/draft/gutter cluster, and rearview mirror radar (disabled on `Low`).
  - **Synchronized Race Intro & Podium:** Short synchronized grid flyover during the 3-second countdown (skippable via Settings without unfair starts) and Top-3 podium results screen.
  - **Procedural Web Audio:** Vehicle-specific engine oscillators (inline-4, rotary, boxer AWD, twin-turbo GT), turbo spool whine, tire squeal, gutter rumble, rain/wind ambience, distance-attenuated rival hum, and original 148 BPM Eurobeat-style synth track.

---

## Technology Stack

- **Frontend:** React 19, TypeScript 5, Vite 6, Three.js, React Three Fiber 9, React Three Drei 10, `@react-three/postprocessing`, `@react-three/rapier`, Zustand 5, Tailwind CSS 4, Socket.IO Client 4
- **Backend:** Node.js, Express 5, Socket.IO 4, `tsx`, `tsup`
- **Shared Core:** Deterministic 3D elevation & drift vehicle physics, slipstream & gutter simulation, centripetal 3D spline track builder, checkpoint/lap/sprint validation, standings engine, typed Socket.IO contracts
- **Testing & QA:** Vitest 3 (**59/59 tests passing**), Playwright (**9/9 E2E tests passing**), ESLint 9, Prettier 3

---

## Quick Start (Local, GitHub Codespaces & Windows LAN)

```bash
# Install monorepo dependencies
npm install

# Development mode (server :3001 + Vite client :5173)
npm run dev
```

Open `http://localhost:5173` in multiple browser windows (or regular + Incognito) for local multiplayer.

```bash
# Unified single-port production server (serves frontend + Socket.IO on PORT, default 3001)
npm run build
npm start
```

- **GitHub Codespaces:** Run `npm run build && npm start` (`.devcontainer/devcontainer.json` forwards port `3001`), set port `3001` visibility to **Public** in the **Ports** tab, and share `https://<codespace>-3001.app.github.dev` (or a `/?join=CODE` invite link).
- **Windows LAN (PowerShell):** Run `npm.cmd run build; npm.cmd start` — the server prints your exact `http://<HOST_IP>:3001` LAN URL automatically (allow port `3001` in Windows Firewall). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for exact firewall rules, custom `PORT` setup, and troubleshooting.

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
| `C` | Cycle Camera (`Chase` / `Cockpit` / `Hood` / `Cinematic`) |
| `P` | Photo Mode (Solo / Spectator / Replay / Post-Finish) |
| `T` | Toggle Quick Chat (Multiplayer) |
| `Esc` | Pause / Settings |
| `F3` | Network & Performance Telemetry Overlay |
| `F4` | Physics Drift, Slipstream & Gutter Diagnostics (Dev) |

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
- **3D Models & Environments:** 100% original procedural Three.js `ExtrudeGeometry` automotive meshes (Hachiro, Kage, Raijin, Kitsune, Hayate, Shiden, Enso), RHD 3D cockpit interiors, elevated mountain terrain ribbons, concrete drainage gutters, guardrails, signs, and instanced conifers — no copyrighted models or franchise liveries.
- **Textures & Shaders:** 100% original procedural HTML5 `CanvasTexture` generators (mountain asphalt, retaining wall, corner chevron & speed signs, workshop floor, posters, live cockpit cluster & mirror radar, soft light cones) and `DataTexture` toon ramps.
- **Audio:** 100% original Web Audio API procedural synthesis (vehicle-specific engines, turbo whine, tire screech, gutter rumble, rain/wind ambience, rival engine presence, and original 148 BPM Eurobeat-style synth sequence).
- **Fonts:** `Orbitron` and `Inter` bundled locally via `@fontsource/orbitron` and `@fontsource/inter` (**SIL Open Font License 1.1**).

---

## Known Limitations

- **Road-Constrained 3D Elevation Physics:** Authoritative racing simulation runs deterministic pure-TypeScript 3D road-constrained physics (`packages/shared`) rather than airborne full-body rigid-body jumps, preserving `< 0.001 m` client-server prediction parity; `@react-three/rapier` powers client-side cosmetic corner pylons.
- **Local Replays Only:** Replays are stored in bounded client memory (~6,000 frames / ~6.6 min) for the active session without persistent cloud storage.
- **Cockpit Rearview Mirror Implementation:** To preserve 60 FPS on student laptops without doubling 3D scene draw calls, the cockpit rearview mirror renders a live 2D `CanvasTexture` rear road horizon and approaching rival headlight radar (automatically disabled on `Low` preset).
- **Pending Multi-Device Live Session:** Automated multi-context Playwright E2E and live Socket.IO integration tests pass locally; live multi-laptop LAN/cloud racing with all 6 group members remains pending manual team execution.
