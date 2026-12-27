# Turbo Rush — Technical Architecture

## 1. System Architecture
```mermaid
flowchart TB
    subgraph Client["apps/client (React + Vite + R3F)"]
        UI[Pages & Tailwind HUD]
        CTRL["GameController<br/>(Local / Net)"]
        PRED["Prediction & Reconciliation<br/>(stepCar)"]
        BUF["Snapshot Buffer<br/>(100 ms interpolation)"]
        R3F["Three.js / WebGL2<br/>Track, Cars, City, Effects"]
        RAP["Rapier Physics<br/>(Cosmetic Corner Cones)"]
        SND["Web Audio Synthesizer"]
    end

    subgraph Shared["packages/shared (Pure TypeScript)"]
        CONST[Constants & Event Contracts]
        TRACK[Centripetal Spline & Neon Circuit]
        SIM["stepCar, Collisions, Progress,<br/>Standings, Autopilot, RaceSimulation"]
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

## 3. Physics Architecture Decision (Documented Deviation)
The **authoritative vehicle physics** runs a deterministic pure-TypeScript arcade model (`packages/shared/src/simulation/vehicle.ts`) on a flat closed circuit with analytic track-boundary collision and pairwise circle-vs-circle car collisions.

**Why?** Server-authoritative multiplayer with client-side prediction and server reconciliation requires cheap, bit-deterministic replay of pending input frames on every incoming snapshot (`15 Hz`). Running and snapshotting a full rigid-body physics world on every client reconciliation tick adds substantial overhead and non-determinism risk. Sharing `stepCar()` directly guarantees the server and client compute identical single-car motion, while car-to-car collisions remain strictly server-authoritative.

**Where Rapier (`@react-three/rapier`) is used:** Client-side cosmetic dynamic props (knockable neon traffic cones along corner apexes on Medium/High presets). The local car drives a `kinematicPosition` proxy body inside Rapier's `<Physics>` world so players can scatter cones dynamically without affecting authoritative lap times.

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
