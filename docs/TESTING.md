# Turbo Rush: Midnight Pass — Testing & QA Report

This document records **only actually executed tests** and their verified outcomes, plus manual multi-device tests pending team execution.

## 1. Automated Verification Summary

| Suite | Command | Result | Coverage |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` | **PASS** (0 errors) | `@turbo-rush/shared`, `@turbo-rush/server`, `@turbo-rush/client` |
| ESLint Static Analysis | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint 9 + `typescript-eslint` + `eslint-plugin-react-hooks` |
| Shared Physics, Track & Elevation Tests | `npm test` (`packages/shared`) | **PASS** (26 / 26) | 3D spline geometry & non-self-intersection for all 3 courses, elevation continuity, uphill vs. flat vs. downhill gravity acceleration, downhill coasting momentum, bounded overspeed & reverse on slopes, sloped drift stability, multi-level switchback collision vertical separation & checkpoint anti-skipping, full Downhill & Uphill Sprint completion, 20k random-input fuzz, **1.46%** 3-lap balance spread, and 9 dual-axle drift tests |
| Client Chase Camera Tests | `npm test` (`apps/client`) | **PASS** (8 / 8) | Frame-rate-independent convergence & zero jitter at 30/60/120/144 FPS (~54 m/s), zero spring overshoot on sharp turns, smooth drift tracking, braking & FOV transitions, configurable distance/height/stiffness/damping, camera shake toggle, respawn snap vs. smooth reconciliation, and 3D uphill/downhill/crest tracking with road anti-clipping |
| Server Unit Tests | `npm test` (`apps/server`) | **PASS** (9 / 9) | Room creation/joining, 6-player capacity (`ROOM_FULL`), host permissions (`NOT_HOST`), ready gates (`NOT_ENOUGH_READY`), illegal phase transitions, host transfer, join-during-race rejection, FakeClock 1-lap circuit completion, **authoritative 2-player Downhill Sprint with `< 0.001 m` 3D client-prediction parity**, finish timeout DNF, disconnect grace & token reconnect, rematch flags |
| Server Socket.IO Integration | `npm test` (`apps/server`) | **PASS** (2 / 2) | Live server on port 0: create/join/ready/start, identical `startAt` countdown across 2 clients, live snapshots with both racers, malformed payload resilience, input flood rate limiting & `/health` survival |
| Production Build | `npm run build` | **PASS** | `tsup` server bundle + Vite client bundle |
| Playwright E2E Suite | `npx playwright test tests/e2e/elevation.spec.ts tests/e2e/camera.spec.ts tests/e2e/smoke.spec.ts tests/e2e/multiplayer.spec.ts --reporter=list` | **PASS** (6 / 6) | Lobby elevation telemetry & Circuit/Downhill/Uphill mode switching; live 3D Downhill descent (`350.1 m -> 325.6 m`, `-9.4%`), Uphill climb (`-0.1 m -> +8.3 m`, `+4.0%`), and elevated Circuit climb (`-0.2 m -> +32.3 m`, `+12.2%`); high-speed (~222 km/h) chase camera stability & drifting; solo autopilot smoke & invalid room code error; full 10-step 2-context multiplayer race |

## 2. Visual Acceptance Inspection & Fixes Applied
All screenshots in `docs/screenshots/` (01–09 from the touge visual overhaul and `10-lobby-elevation-modes.png` through `13-circuit-hill-climb.png` from the 3D elevation upgrade) were rendered via Playwright WebGL2 and individually inspected. During visual inspection of the 3D elevation builds, four defects were identified and fixed before re-capturing:
1. **Oversized remote `<Html>` nameplates near chase camera:** Removed inverse-distance `distanceFactor` scaling on rival driver tags in `CarModel.tsx` so close passing opponents never obscure the camera.
2. **AI bot stacking in local lane:** Separated AI racing lane offsets (`-3.2 m`, `+3.2 m`, `-1.6 m`) so solo bots race cleanly side-by-side rather than parking underneath the chase camera.
3. **Hillside tree trunk rooting & circuit grade smoothing:** Lowered conifer trunk anchors into the sloped cliffside contour and tuned Kuroyama Mountain Pass relief to 47 m (~5.4% avg grade) for realistic paved touge gradients.
4. **Dynamic course timer header:** Updated `RaceTimer.tsx` to display the active mode (`KUROYAMA PEAK · DOWNHILL`, `UPHILL`, or `KUROYAMA PASS · CIRCUIT`).

## 3. Known Limitations & Performance Notes
- **Road-constrained elevation physics:** Vehicles remain constrained to the authoritative 3D road ribbon rather than simulating airborne jumps or full four-wheel rigid-body suspension; this preserves bit-deterministic client prediction and low-latency multiplayer reconciliation.
- **Instanced rendering:** Guardrails, posts, reflectors, forest trees/bushes, tire smoke, skid marks, and speed lines all use `THREE.InstancedMesh` batching.
- **Software WebGL in CI:** Headless Playwright tests run on Chromium SwiftShader (~10–15 FPS); real GPU 60/120+ FPS gameplay should be verified directly on physical student laptops.

## 4. Manual Multi-Device Checklist (Pending Team Execution)
- [ ] Two or more separate physical laptops racing on Kuroyama Mountain Pass and Kuroyama Peak Run (Downhill & Uphill) over LAN (`http://<HOST_IP>:3001`).
- [ ] Six simultaneous group members connected in one room for the Lab 4 demonstration video.
- [ ] Cloud deployment end-to-end verification (Vercel frontend + Render/Railway backend over WSS).
- [ ] Real GPU 60 FPS measurement across Low / Medium / High / Ultra presets.
