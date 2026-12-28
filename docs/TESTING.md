# Turbo Rush: Midnight Pass — Testing & QA Report

This document records **only actually executed tests** and their verified outcomes, plus manual multi-device tests pending team execution.

## 1. Automated Verification Summary

| Suite | Command | Result | Coverage |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` | **PASS** (0 errors) | `@turbo-rush/shared`, `@turbo-rush/server`, `@turbo-rush/client` |
| ESLint Static Analysis | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint 9 + `typescript-eslint` + `eslint-plugin-react-hooks` |
| Shared Physics, Track & Expansion Mechanics | `npm test` (`packages/shared`) | **PASS** (32 / 32) | 3D spline geometry & non-self-intersection for all 3 courses, elevation & slope gravity physics, 9 dual-axle drift tests, **7-car balance benchmark (`2.30%` 1-lap / `2.81%` 3-lap spread)**, slipstream drafting eligibility / anti-stacking / vertical elevation isolation / Ghost Mode disablement, designated inner-hairpin gutter exclusivity & stability, weather traction & **Hayate AWD wet/snow uphill advantage**, `full`/`ghost`/`grace` collision rules, and 24,000+ random-input & aggressive snow+slipstream+gutter fuzz steps |
| Client Chase Camera & Replay Tests | `npm test` (`apps/client`) | **PASS** (11 / 11) | 8 chase camera tests (30/60/120/144 FPS stability, zero overshoot, 3D crest tracking, anti-clipping) + 3 replay & latency tests (bounded 6,000-frame memory cap, binary-search timestamp interpolation, `0.25x`–`2x` playback speeds, vehicle focus switching, `Excellent`/`Good`/`Fair`/`Poor` RTT tiers) |
| Server Unit & Expansion Tests | `npm test` (`apps/server`) | **PASS** (14 / 14) | Room capacity, host permissions, FakeClock circuit & Downhill Sprint (`< 0.001 m` 3D prediction parity), disconnect controlled-braking fallback & expiring token TTL reconnection, public/private room browser isolation, late spectator joins & `FORBIDDEN_ROLE` enforcement, host migration during live races, quick-chat allowlist & rate limiting, and duplicate-proof voting with deterministic tie-breaking |
| Server Live Socket.IO Integration | `npm test` (`apps/server`) | **PASS** (2 / 2) | Live server on port 0: create/join/ready/start, identical `startAt` countdown across clients, live snapshots, malformed payload resilience, rate limiting, and `/health` check |
| Production Build | `npm run build` | **PASS** | `tsup` server bundle (`146.68 KB`) + Vite client bundle |
| Playwright E2E Suite (All 5 Specs) | `npx playwright test tests/e2e/smoke.spec.ts tests/e2e/camera.spec.ts tests/e2e/elevation.spec.ts tests/e2e/multiplayer.spec.ts tests/e2e/expansion.spec.ts --reporter=list` | **PASS** (9 / 9) | Smoke & invalid code checks; live high-speed chase camera smoothness (`maxDistRate: 1.95` straight / `2.56` drift maneuver, `0` jitter flips); 3D Downhill (`350.1 m → 324.8 m`), Uphill (`-0.1 m → +10.1 m`), and Circuit (`-0.2 m → +31.5 m`) elevation tests; full 10-step 2-context multiplayer race; AND full expansion E2E covering 7-car garage + 4-car showcase, public vs. private room browser isolation, `?join=CODE` invite link, spectator mode during live race, voting, quick chat, synchronized Race Intro, Cockpit camera, Photo Mode, Heavy Rain, Mountain Fog, genuine Slipstream (`DRAFT`), genuine inner-hairpin Gutter cornering (`GUTTER`), Podium Results, and Replay Theater |

**Total Automated Tests Executed & Passing:** **59 / 59 Vitest tests** + **9 / 9 Playwright E2E tests**.

## 2. Visual Acceptance Inspection & Bugs Caught/Fixed
All **14 expansion screenshots** (`docs/screenshots/exp-01-public-room-browser.png` through `exp-14-final-race-results.png`) were rendered via Playwright WebGL2 and individually inspected. During visual and E2E verification, six concrete issues were caught and resolved:
1. **Gutter Zone Curvature Sign Inversion (`buildTrack.ts`):** Vector cross-product `a.htx * b.htz - a.htz * b.htx` is negative on left turns (`+N`) and positive on right turns (`-N`), which initially placed drainage channels on the outer shoulder instead of the inner hairpin apex. Flipping `curSide = curv >= 0 ? -1 : 1` and widening `innerLat` cleanly aligned all 6 Kuroyama Pass gutters with inner hairpin apexes (verified in `exp-12-gutter-cornering.png`).
2. **Cockpit Camera Frame-Lag & Countdown Visibility (`CockpitInterior.tsx`, `GameCanvas.tsx`):** Child `useFrame` execution order caused the cockpit interior to lag ~1.6 m behind the camera at 180+ km/h. Nesting `<CockpitInterior />` directly inside each car's parent `<group>`, adding a lower dash firewall skirt, and switching visibility dynamically inside `useFrame` eliminated lag completely (verified in `exp-08-cockpit-camera.png` at 184 km/h with live rearview rival headlights).
3. **Hayate Flush Headlight Depth (`CarModel.tsx`):** Front rally headlights were recessed slightly behind Hayate's boxy bumper; shifting flush lenses forward with dark bezels and adding amber rally fog lamps sharpened the front silhouette (verified in `exp-03` & `exp-04`).
4. **Spectator HUD & `<Html>` Tag Overlap (`RacePage.tsx`, `GameCanvas.tsx`):** Moved the Spectator toolbar to a clean top-center bar (`z-30`) and suppressed floating `<Html>` nameplates over the currently spectated vehicle (verified in `exp-05`).
5. **Race Intro → Chase Camera Handoff (`CameraRig.tsx`):** Completed Shot 3's cubic ease-out glide into exact chase-camera alignment by 88% of countdown so low-FPS transitions into `GO!` produce zero distance snap (verified in `camera.spec.ts`: `maxDistRate` dropped from `111.1` to `2.56`).
6. **Lobby Elevation Change Telemetry (`Lobby.tsx`):** Restored the explicit `Elevation Change` row (`-350m`, `+350m`, `±47m relief`) alongside the new weather/collision/spectator controls (verified in `elevation.spec.ts` and `exp-02`).

## 3. Known Limitations & Performance Notes
- **Road-constrained elevation physics:** Vehicles remain constrained to the authoritative 3D road ribbon rather than simulating airborne jumps or full four-wheel rigid-body suspension; this preserves bit-deterministic client prediction and low-latency multiplayer reconciliation.
- **Cockpit rearview mirror:** Uses a throttled 2D `CanvasTexture` rear road horizon & approaching rival headlight radar rather than a second full-scene WebGL render pass, keeping frame rates smooth on student laptops (disabled automatically on `Low` preset).
- **Local replays only:** Replays are held in bounded browser memory (`<= 6,000` frames) for the active session with no cloud storage requirement.
- **Software WebGL in CI:** Headless Playwright runs on Chromium SwiftShader; real GPU 60/120+ FPS gameplay should be verified directly on physical student laptops.

## 4. Manual Multi-Device Checklist (Pending Team Execution)
- [ ] Two to six separate physical laptops racing over LAN (`http://<HOST_IP>:3001`) using Public Room Browser, `?join=CODE` invite links, Spectator Mode, Voting, Quick Chat, and Weather presets.
- [ ] Verify host migration and automatic reconnection by briefly toggling Wi-Fi on a teammate's laptop mid-race.
- [ ] Cloud deployment end-to-end verification (Vercel frontend + Render/Railway backend over WSS).
- [ ] Real GPU 60 FPS measurement across Low / Medium / High / Ultra presets.
