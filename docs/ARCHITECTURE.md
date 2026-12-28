# Turbo Rush — Technical Architecture

## 1. System Architecture
```mermaid
flowchart TB
    subgraph Client["apps/client (React + Vite + R3F)"]
        UI[Pages & Tailwind HUD]
        CTRL["GameController<br/>(Local / Net)"]
        PRED["Prediction & Reconciliation<br/>(stepCar)"]
        BUF["Snapshot Buffer<br/>(100 ms interpolation)"]
        R3F["Three.js / WebGL2<br/>3D Touge Road, Cars, Forest, Effects"]
        RAP["Rapier Physics<br/>(Cosmetic Corner Pylons)"]
        SND["Web Audio Synthesizer"]
    end

    subgraph Shared["packages/shared (Pure TypeScript)"]
        CONST[Constants & Event Contracts]
        TRACK["3D Centripetal Splines<br/>Kuroyama Pass & Peak Run"]
        SIM["stepCar (3D Slope/Drift), Collisions,<br/>Progress, Standings, Autopilot, RaceSimulation"]
        VAL[Validation Guards]
    end

    subgraph Server["apps/server (Node.js + Express + Socket.IO)"]
        RM[RoomManager & Room FSM]
        SESS["RaceSession<br/>(30 Hz Tick, 15 Hz Snapshot)"]
        RL[Per-Socket Token Bucket Rate Limiter]
        CLK[Injectable Clock]
    end

    UI --> CTRL
    CTRL --> PRED
    CTRL --> BUF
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
| `apps/server` | `@turbo-rush/server` | Authoritative Node.js game server, room state machine, rate limiting, production static serving |
| `apps/client` | `@turbo-rush/client` | React 19 UI, Zustand stores, R3F/Three.js WebGL2 rendering, client prediction & interpolation |

## 3. Physics Architecture Decision (3D Elevation-Aware Road-Constrained Model)
The **authoritative vehicle physics** runs a deterministic pure-TypeScript dual-axle arcade-simulation bicycle model (`packages/shared/src/simulation/vehicle.ts`) constrained to a continuous interpolated 3D road profile (`packages/shared/src/tracks/buildTrack.ts` & `query.ts`):
- **3D Road Profile:** Every track sample carries world position `(x, y, z)`, 3D unit tangent `(tx, ty, tz)`, 3D surface normal `(upX, upY, upZ)`, pitch, gradient (`dy / ds_horiz`), curvature, cross-slope banking, and cumulative 3D arc length `s`. Both closed-loop circuits (**Kuroyama Mountain Pass**, 1.73 km, 47 m relief) and open point-to-point sprints (**Kuroyama Peak Run — Downhill / Uphill**, 4.26 km, 350 m elevation change, 8.22% average grade) share the exact same authoritative representation.
- **Gravity & Slope Forces:** Longitudinal (`-g * sin(headingSlope)`) and cross-slope lateral gravity components project continuously along the vehicle's heading and right axes, resisting uphill climbs, accelerating downhill descents (with bounded overspeed and lighter downhill coast drag), and shifting front/rear tire load transfer on slopes.
- **Switchback & Elevation Safety:** Local segment continuity plus vertical elevation weighting prevent vehicles, checkpoints, and pairwise car-to-car collisions (`|dy| > 2.6 m` skip) from cross-triggering across stacked switchbacks.
- **Visual Decoupling & Chase Camera:** Visual surface pitch/roll alignment is smoothed independently of physics, cosmetic chassis suspension roll/pitch/bump is isolated inside `CarModel.tsx`, and the critically-damped chase camera (`chaseCameraSolver.ts`) follows the sub-tick interpolated visual root transform after vehicle transforms commit each frame.

**Why road-constrained instead of full 3D rigid-body?** Server-authoritative multiplayer with client-side prediction and server reconciliation requires cheap, bit-deterministic replay of pending input frames on every incoming snapshot (`15 Hz`). Sharing `stepCar()` guarantees `< 0.001 m` 3D prediction parity between client and server while delivering genuine uphill/downhill physics, progressive drifting, and stable multiplayer sync.

**Where Rapier (`@react-three/rapier`) is used:** Client-side cosmetic dynamic props (knockable safety pylons placed on sloped local ground pads at hairpin apexes on Medium/High/Ultra presets). The local car drives a `kinematicPosition` proxy body inside Rapier's `<Physics>` world so players can scatter pylons dynamically without affecting authoritative race times.

## 4. Key Dependencies (Installed Majors)
- **Frontend:** `react@19`, `three@0.174`, `@react-three/fiber@9`, `@react-three/drei@10`, `@react-three/postprocessing@3`, `@react-three/rapier@2`, `zustand@5`, `socket.io-client@4`, `tailwindcss@4`, `@fontsource/orbitron`, `@fontsource/inter`, `vite@6`
- **Backend:** `express@5`, `socket.io@4`, `cors@2`, `tsx@4`, `tsup@8`
- **Tooling & QA:** `typescript@5`, `vitest@3`, `@playwright/test@1`, `eslint@9`, `concurrently@9`

## 5. Performance Optimizations
- `InstancedMesh` batching for track barriers, neon barrier strips, city skyline buildings, building roof caps, tire smoke particles, and speed lines.
- Procedural `CanvasTexture` caching in `apps/client/src/game/tracks/textures.ts`.
- Per-frame transforms mutated directly via Three.js refs inside `useFrame` (never React state).
- HUD Zustand store updates throttled to ~10 Hz.
- Graphics presets (`Low`, `Medium`, `High`): `Low` disables bloom, chromatic aberration, shadows, speed lines, remote name tags, and Rapier cones for older student laptops.
- Fixed-interval simulation (`setInterval(1000/30)`) keeps input/physics cadence steady even under slow software WebGL rendering.
