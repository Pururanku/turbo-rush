# Turbo Rush: Midnight Pass — Testing & QA Report

This document records **only actually executed tests** and their verified outcomes, plus manual multi-device tests pending team execution.

## 1. Automated Verification Summary

| Suite | Command | Result | Coverage |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` | **PASS** (0 errors) | `@turbo-rush/shared`, `@turbo-rush/server`, `@turbo-rush/client` |
| ESLint Static Analysis | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint 9 + `typescript-eslint` + `eslint-plugin-react-hooks` |
| Shared Physics & Track Tests | `npm test` (`packages/shared`) | **PASS** (18 / 18) | Kuroyama Pass geometry & non-self-intersection, 20k random-input fuzz, **2.06%** 3-lap balance spread, plus 9 deterministic touge drift physics tests (world-velocity momentum, handbrake rear-grip drop & gradual recovery, countersteering, Kage/Hachiro/Raijin personalities, 30 Hz vs 60 Hz stability, reverse, handling presets, 6k aggressive drift transition fuzz) |
| Client Chase Camera Tests | `npm test` (`apps/client`) | **PASS** (7 / 7) | Frame-rate-independent convergence & zero jitter at 30/60/120/144 FPS (~54 m/s), zero spring overshoot on sharp turns, smooth drift tracking, braking & FOV transitions, configurable distance/height/stiffness/damping, camera shake toggle, respawn snap vs. smooth reconciliation |
| Server Unit Tests | `npm test` (`apps/server`) | **PASS** (8 / 8) | Room creation/joining, 6-player capacity (`ROOM_FULL`), host permissions (`NOT_HOST`), ready gates (`NOT_ENOUGH_READY`), illegal phase transitions, host transfer, join-during-race rejection, FakeClock 1-lap race completion, finish timeout DNF, disconnect grace & token reconnect, rematch flags |
| Server Socket.IO Integration | `npm test` (`apps/server`) | **PASS** (2 / 2) | Live server on port 0: create/join/ready/start, identical `startAt` countdown across 2 clients, live snapshots with both racers, malformed payload resilience, input flood rate limiting & `/health` survival |
| Production Build | `npm run build` | **PASS** | `tsup` server bundle + Vite client bundle |
| Production Single-Server Mode | `NODE_ENV=production SERVE_CLIENT=true node apps/server/dist/index.js` | **PASS** | `/health` HTTP `200` (`tickRate: 30, snapshotRate: 15`) and `/` HTTP `200` |
| Playwright E2E Suite | `npx playwright test tests/e2e/camera.spec.ts tests/e2e/smoke.spec.ts tests/e2e/multiplayer.spec.ts --reporter=list` | **PASS** (4 / 4) | Configurable chase camera settings & live high-speed (~222 km/h) + handbrake drift/braking smoothness (`jitterFlips: 0`); solo WebGL canvas & autopilot chase camera stability; invalid room code UI error; full 10-step 2-context multiplayer race |

## 2. Visual Acceptance Inspection & Fixes Applied
All 9 screenshots in `docs/screenshots/` were rendered via Playwright WebGL2 and individually inspected. During visual inspection, four defects were identified and fixed before re-capturing:
1. **ExtrudeGeometry UV split on car hood/trunk:** Replaced UV-mapped body paint stripes with symmetrical 3D trim geometry so `two-tone`, `racing-stripe`, and `touge-club` liveries align cleanly from every camera angle.
2. **Hard-edged headlight cone cutoff:** Added a soft vertical-fade `CanvasTexture` with `AdditiveBlending` and flipped cone apex orientation to the headlight housing.
3. **Hard polygon edges on streetlamp light pools:** Replaced flat circles with a soft radial-gradient `CanvasTexture` (`AdditiveBlending`).
4. **Multiplayer lobby top clipping at 1280×720:** Tightened lobby card spacing and switched vertical centering so the full lobby fits without scroll or clipping.

## 3. Performance Notes
- Guardrails, posts, cat-eye reflectors, cedar/pine/maple forest trunks & canopy tiers, roadside bushes, tire smoke clouds, asphalt skid marks, and manga speed lines all use `THREE.InstancedMesh` batching.
- Remote vehicles use lightweight additive headlight cones without expensive per-car `SpotLight` shadow casters; only the local vehicle uses a real-time `SpotLight` (toggleable in Settings).
- Headless Playwright tests run on Chromium SwiftShader software rendering; hardware GPU frame rates should be measured directly on student laptops.

## 4. Manual Multi-Device Checklist (Pending Team Execution)
- [ ] Two or more separate physical laptops racing on Kuroyama Mountain Pass over LAN (`http://<HOST_IP>:3001`).
- [ ] Six simultaneous group members connected in one room for the Lab 4 demonstration video.
- [ ] Cloud deployment end-to-end verification (Vercel frontend + Render/Railway backend over WSS).
- [ ] Real GPU 60 FPS measurement across Low / Medium / High / Ultra presets.
