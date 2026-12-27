# Turbo Rush — Shared Task Checklist

## Phase 1 — Foundation
- [x] Initialize `turbo-rush` monorepo (`packages/shared`, `apps/server`, `apps/client`)
- [x] Configure TypeScript, ESLint, Prettier, Vitest, Playwright
- [x] Configure React 19, Vite, Tailwind CSS v4, R3F, Drei, Three.js WebGL2
- [x] Configure Express + Socket.IO server with `/health` and CORS
- [x] Define typed shared Socket.IO event contracts

## Phase 2 — Single-Player Prototype
- [x] Build closed centripetal Catmull-Rom track (`Neon Circuit`)
- [x] Implement deterministic arcade physics (`stepCar`), collisions, boost pads
- [x] Implement ordered 8-gate checkpoint validation & lap counting
- [x] Verify autopilot balance spread ≤ 6% (measured **2.81%**)
- [x] Implement `LocalGameController`, chase/hood/cinematic cameras, HUD, solo results

## Phase 3 — Multiplayer Foundation
- [x] Implement `RoomManager`, `Room` explicit state machine, host transfer
- [x] Implement `RaceSession` (30 Hz sim, 15 Hz snapshots, injectable `Clock`)
- [x] Implement payload validation guards and per-socket token bucket rate limiter
- [x] Build Multiplayer Menu & Lobby UI with room code copy and ready gates
- [x] Write server unit tests and live Socket.IO integration tests

## Phase 4 — Complete Multiplayer Gameplay
- [x] Implement client-side prediction, server reconciliation, and remote interpolation
- [x] Implement synchronized countdown via `ClockSync` (`net:ping`)
- [x] Implement disconnect grace period & `playerToken` reconnection
- [x] Implement finish timeout/DNF, server-confirmed results, rematch & return to lobby
- [x] Pass 2-context Playwright E2E 10-step multiplayer race verification

## Phase 5 — Visual Polish
- [x] Procedural neon cityscape (`InstancedMesh`) & `CanvasTexture` asphalt/windows/chevrons
- [x] Postprocessing bloom & boost chromatic aberration (Medium/High)
- [x] Animated 3D Main Menu background & interactive Garage preview
- [x] Tire smoke, speed lines, nitro flame cone, cosmetic Rapier corner cones
- [x] Web Audio procedural engine, SFX, and music with independent toggles
- [x] Graphics presets (Low / Medium / High) and reduced-motion option
- [x] Developer metrics overlay (`F3`)

## Phase 6 & 7 — QA, Deployment & Docs
- [x] Verify production single-server LAN fallback (`/` + `/health`)
- [x] Capture and visually inspect all 5 documentation screenshots in `docs/screenshots/`
- [x] Complete `docs/TESTING.md`, `README.md`, `ARCHITECTURE.md`, `GAME_DESIGN.md`, `MULTIPLAYER_PROTOCOL.md`, `INSTALLATION.md`, `DEPLOYMENT.md`, `CONTRIBUTIONS.md`, `DEMO_GUIDE.md`
- [ ] Team manually fills Members 2–6 names/handles and runs 2+ computer LAN test
- [ ] Record academic demonstration video
