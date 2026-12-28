# Turbo Rush — Technical Architecture

## 1. System Architecture
```mermaid
flowchart TB
    subgraph Client["apps/client (React + Vite + R3F)"]
        UI[Pages, Public Browser, Lobby, Garage & HUD]
        CTRL["GameController<br/>(Local / Net / Replay)"]
        PRED["Prediction & Reconciliation<br/>(stepCar + Slipstream Est.)"]
        BUF["Snapshot Buffer<br/>(100 ms interpolation)"]
        REC["ReplayRecorder<br/>(15 Hz, max 6000 frames)"]
        R3F["Three.js / WebGL2<br/>3D Touge, 7 Cars, Cockpit, Gutters, Weather"]
        RAP["Rapier Physics<br/>(Cosmetic Corner Pylons)"]
        SND["Procedural Web Audio Synthesizer"]
    end

    subgraph Shared["packages/shared (Pure TypeScript)"]
        CONST[Constants, Weather & Event Contracts]
        TRACK["3D Centripetal Splines<br/>Kuroyama Pass, Peak Run & Gutter Zones"]
        SIM["stepCar (3D Slope/Drift/Weather/Gutter),<br/>Slipstream, Collisions (Full/Ghost/Grace), RaceSimulation"]
        VAL[Validation Guards & Invite URL Parser]
    end

    subgraph Server["apps/server (Node.js + Express + Socket.IO)"]
        RM[RoomManager, Public Registry & Room FSM]
        SESS["RaceSession<br/>(30 Hz Tick, 15 Hz Snapshot, Spectators)"]
        RL[Per-Socket Rate Limiter: Inputs, Rooms, Chat]
        CLK[Injectable Clock & Expiring Session Tokens]
    end

    UI --> CTRL
    CTRL --> PRED
    CTRL --> BUF
    CTRL --> REC
    PRED --> R3F
    BUF --> R3F
    R3F --> RAP
    CTRL --> SND
    PRED --> SIM
    SESS --> SIM
    RM --> VAL
    CTRL <-->|"Socket.IO (WS / Polling)"| SESS
    SESS --> RL
    SESS --> CLK
```

## 2. Monorepo Structure
| Workspace | Package | Role |
|---|---|---|
| `packages/shared` | `@turbo-rush/shared` | Pure TypeScript source consumed directly by client (Vite), server (`tsx` / `tsup`), and tests (Vitest) |
| `apps/server` | `@turbo-rush/server` | Authoritative Node.js game server, public/private room registry, spectator slots, voting, quick chat, rate limiting, production static serving |
| `apps/client` | `@turbo-rush/client` | React 19 UI, Zustand stores, R3F/Three.js WebGL2 rendering, 7-car workshop, Replay Theater, Photo Mode, Cockpit camera, prediction & interpolation |

## 3. Physics Architecture Decision (3D Elevation-Aware Road-Constrained Model)
The **authoritative vehicle physics** runs a deterministic pure-TypeScript dual-axle arcade-simulation bicycle model (`packages/shared/src/simulation/vehicle.ts`) constrained to a continuous interpolated 3D road profile (`packages/shared/src/tracks/buildTrack.ts` & `query.ts`):
- **3D Road Profile & Gutter Zones:** Every track sample carries world position `(x, y, z)`, 3D unit tangent, 3D surface normal, pitch, gradient, curvature, cross-slope banking, and cumulative 3D arc length `s`. Sharp mountain hairpins (`|curvature| >= 0.0145`) generate explicit inner-apex `GutterZone` segments used by both physics (`findActiveGutterZone`) and 3D recessed channel rendering (`GutterChannels.tsx`).
- **Gravity, Weather & AWD Mechanics:** Longitudinal and cross-slope gravity components project continuously along vehicle heading/right axes. Synchronized weather presets (`clear`, `light-rain`, `heavy-rain`, `fog`, `snow`) scale road grip, braking authority, and drag; AWD vehicles (`Hayate`) receive a physically modeled wet/snow grip and uphill drive advantage.
- **Aerodynamic Slipstream (`simulation/slipstream.ts`):** Pure deterministic evaluation checks trailing speed (`>= 20 m/s`), bumper clearance (`4.5–36 m`), lateral wake offset (`<= 3.1 m`), vertical separation (`<= 3.2 m` so switchbacks never cross-draft), forward cone alignment, and heading direction. Only the single strongest eligible leader contributes (no infinite stacking), disabled in Ghost Mode, and approximated in `NetGameController` prediction to minimize reconciliation error.
- **Switchback, Collision & Disconnect Safety:** Local segment continuity plus vertical elevation weighting prevent switchback cross-triggering. Pairwise vehicle collisions respect `full`, `ghost`, and `grace` (`10 s` starting grace) modes and vertical separation (`|dy| > 2.6 m`). Disconnected players automatically fall back to server-authoritative controlled braking during the reconnection grace window.
- **Zero-Lag Visual Hierarchy & Camera Rig:** `<CockpitInterior />` mounts directly inside each car's world `<group>` so dashboard, rotating steering wheel, and gauges track at zero frame lag at any speed/FPS. The critically damped chase camera (`chaseCameraSolver.ts`) executes strictly after visual vehicle transforms commit, seamlessly inheriting from the synchronized Race Intro glide at `GO!`.

**Where Rapier (`@react-three/rapier`) is used:** Client-side cosmetic dynamic props (knockable safety pylons placed on sloped local ground pads at hairpin apexes on Medium/High/Ultra presets) driven by a kinematic car proxy so players can scatter pylons without affecting authoritative race times.

## 4. Key Dependencies (Installed Majors)
- **Frontend:** `react@19`, `three@0.174`, `@react-three/fiber@9`, `@react-three/drei@10`, `@react-three/postprocessing@3`, `@react-three/rapier@2`, `zustand@5`, `socket.io-client@4`, `tailwindcss@4`, `@fontsource/orbitron`, `@fontsource/inter`, `vite@6`
- **Backend:** `express@5`, `socket.io@4`, `cors@2`, `tsx@4`, `tsup@8`
- **Tooling & QA:** `typescript@5`, `vitest@3`, `@playwright/test@1`, `eslint@9`, `concurrently@9`

## 5. Performance Optimizations
- `InstancedMesh` batching for guardrails, reflectors, forest conifers, tire smoke, skid marks, speed lines, and dynamic rain/snow precipitation (`WeatherSystem.tsx`, scaled by graphics preset without altering authoritative physics).
- Procedural `CanvasTexture` caching in `apps/client/src/game/tracks/textures.ts` and throttled (~15 Hz) live cockpit cluster & rearview mirror radar updates (mirror automatically disabled on `Low` preset).
- Per-frame transforms mutated directly via Three.js refs inside `useFrame` (never React state).
- HUD Zustand store updates throttled to ~10 Hz; ReplayRecorder strictly capped at `6,000` frames (~6.6 min) to bound memory usage.
- Graphics presets (`Low`, `Medium`, `High`, `Ultra`): `Low` disables toon outlines, bloom, shadows, speed lines, particles, cockpit mirrors, remote name tags, and Rapier pylons for older student laptops.
