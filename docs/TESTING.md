# Turbo Rush: Midnight Pass — Testing, Visual QA & Performance Report

This document records **only actually executed automated tests, verified visual captures, and real measured build/rendering metrics**, plus manual multi-device tests pending physical team execution.

---

## 1. Automated Verification Summary

| Suite | Command | Result | Coverage |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` | **PASS** (0 errors) | `@turbo-rush/shared`, `@turbo-rush/server`, `@turbo-rush/client` |
| ESLint Static Analysis | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint 9 + `typescript-eslint` + `eslint-plugin-react-hooks` |
| Shared Physics, Steering, Track, Customization & Collision | `npm test` (`packages/shared`) | **PASS** (52 / 52) | **6 new Progressive Steering tests** (`progressiveSteering.test.ts`: logs before/after 100 ms high-speed tap telemetry showing `-84.0%` peak front-wheel angle and `-91.7%` heading snap on `Balanced` default; verifies smooth progressive ramp, faster return-to-neutral, crisp left↔right reversal, continuous monotonic speed-dependent curve, drift-aware countersteer authority expansion, low-speed hairpin turns, uphill/downhill slalom across all 7 cars, post-guardrail recovery, server-validated clamping, `< 0.001 m` client-server parity, and latency packet-stall steering decay), 4 JDM Customization tests, 10 Wheel-Gutter & Guardrail tests, 3D spline geometry, elevation gravity, 9 dual-axle drift tests, **7-car balance benchmark (`3.07%` 1-lap / `2.98%` 3-lap spread)**, slipstream, weather/AWD, `full`/`ghost`/`grace` collision rules, and 24,000+ fuzz steps |
| Client PBR Asset Pipeline, Customization, Audio, Camera, Escape & Replay | `npm test` (`apps/client`) | **PASS** (32 / 32) | 3 Customization & Paint Engine tests, 9 Audio Overhaul tests (86 RFC 7845 Ogg Opus files), 4 PBR/GLB rig tests (v3.0 multi-zone & 8-wheel rigs), 8 chase camera tests (30–144 FPS), 3 replay/latency tests, 3 Socket URL tests, 2 input/Escape tests |
| Server Unit, Expansion, Customization, Steering Sync & Deployment Tests | `npm test` (`apps/server`) | **PASS** (19 / 19) | **1 new Steering Sync & Validation test** (`steeringSync.test.ts`: verifies server-side clamping of tampered steering payloads, independent per-player `Smooth`/`Responsive` simulation, and live mid-race `player:steering` updates), 1 Multiplayer Customization Sync test, plus Room capacity, host permissions, FakeClock circuit & Downhill Sprint (`< 0.001 m` 3D prediction parity), reconnection tokens, public/private browser isolation, spectator role guards, host migration, quick-chat rate limits, deterministic voting, and single-port Codespaces/LAN CORS/origin tests |
| Server Live Socket.IO Integration | `npm test` (`apps/server`) | **PASS** (2 / 2) | Live server on port 0: create/join/ready/start, identical `startAt` countdown across clients, live snapshots, malformed payload resilience, rate limiting, and `/health` |
| Production Build & Code Splitting | `npm run build` | **PASS** (0 warnings) | `tsup` server bundle (`199.13 KB`) + code-split Vite client bundle (`index-*.js`: `492.42 KB` / `138.28 KB` gzip; `vendor-rapier` 2.26 MB lazily deferred off boot path) + `14` v3.0 multi-zone/8-wheel `.glb` models + `86` compressed Ogg Opus audio files (`3.58 MB` total) |
| Playwright E2E — Progressive Keyboard Steering & Controls | `npx playwright test tests/e2e/steering.spec.ts` | **PASS** (1 / 1) | Verifies `Smooth`/`Balanced`/`Responsive` steering presets, all 4 sliders, `Reset to Default`, reload persistence in Settings and Escape → Control Settings mid-race, calm brief `A` tap (`< 0.65`) and smooth neutral recentering in live gameplay with zero page errors |
| Playwright E2E — Advanced JDM Customization & Multiplayer Sync | `npx playwright test tests/e2e/customization.spec.ts` | **PASS** (2 / 2) | Verifies Midnight Sapphire Metallic `#0754A6` across Workshop, Daylight, and Midnight lighting modes; tests Paint Finishes, Multi-Zone Paint, 8 Wheels, Tire Lettering, Spoilers, Body Kits, Stance, Exhausts, Decals, License Plates, Undo/Redo, Compare Stock, Saved Builds reload persistence, and live 2-player Multiplayer customization sync (`custom-01` through `custom-06`) with zero page errors |
| Playwright E2E — Audio Overhaul & Settings Persistence | `npx playwright test tests/e2e/audioOverhaul.spec.ts` | **PASS** (2 / 2) | Fetches & decodes Ogg Opus music, multi-RPM engines, turbo BOV, transmission, drift tires, guardrail impacts, tunnel IR & UI SFX in real Chromium `decodeAudioData()`; verifies all 7 volume sliders, Mute All, Dynamic Range, 3D Spatial/Stereo, Playlist persistence, Escape audio tab mid-race, and clean teardown with zero console/page errors |
| Playwright E2E — Graphics Overhaul & 15 Visual Shots | `npx playwright test tests/e2e/graphicsOverhaul.spec.ts` | **PASS** (1 / 1) | Captures all 15+ semi-realistic PBR views (including single-car Midnight Sapphire Workshop & 4-car JDM Showcase) + `Low`/`Medium`/`High`/`Ultra` comparison shots, verifies **zero HTTP 404s** on `.glb`/`.png` assets and **zero console/page errors** |
| Playwright E2E — Single-Port Production Hosting | `npx playwright test tests/e2e/singlePortProd.spec.ts` | **PASS** (1 / 1) | Verifies `scripts/start-prod.mjs` on `0.0.0.0:3101` serving frontend, WebSocket, `.glb` models, PBR `.png` textures, `manifest.json`, compressed `.ogg` audio & audio manifest, remote `?join=CODE` join & live race launch |
| Playwright E2E — Escape & Settings Accessibility | `npx playwright test tests/e2e/escapeSettings.spec.ts` | **PASS** (2 / 2) | Solo intro/countdown/racing pause + clickable HUD Settings button; Multiplayer non-pausing Escape, zero stuck inputs, leave confirmation, and spectator Escape |
| Playwright E2E — Smoke, Camera, Elevation, Expansion & Multiplayer | `npx playwright test tests/e2e/smoke.spec.ts tests/e2e/camera.spec.ts tests/e2e/elevation.spec.ts tests/e2e/expansion.spec.ts tests/e2e/multiplayer.spec.ts` | **PASS** (9 / 9) | Smoke tests; chase camera smoothness (`jitterFlips: 0`, `hasNaN: false`); genuine 3D elevation travel (`-25.5 m` Downhill, `+8.9 m` Uphill, `+23.7 m` Circuit); full 7-car Garage, Public Browser, Spectator, Replay, Photo Mode, Rain, Fog, Slipstream & Wheel-Based Gutter Cornering; full 10-step 2-player Socket.IO race |

**Total Automated Tests Executed & Passing (Post Progressive Keyboard Steering Refinement):** **105 / 105 Vitest tests (20 test files)** + **18 / 18 Playwright E2E tests** (`steering` 1/1, `smoke` 2/2, `camera` 1/1, `escapeSettings` 2/2, `multiplayer` 1/1, `singlePortProd` 1/1 re-verified after steering changes; `customization` 2/2, `audioOverhaul` 2/2, `elevation` 2/2, `expansion` 3/3, `graphicsOverhaul` 1/1 verified cleanly).

### Measured Before-vs-After Progressive Keyboard Steering Telemetry (`progressiveSteering.test.ts` — 100 ms `A` Tap at `142 km/h`)
| Steering Configuration | Peak Smoothed Input | Peak Front Wheel Angle | Peak Yaw Rate | Heading Change (`100 ms` Tap) | Lateral Shift | End Steer (Post-Release) |
|---|---:|---:|---:|---:|---:|---:|
| **Legacy (Before: `6.5/s` linear + `0.42` speed scale)** | `0.650` | `13.03°` | `0.787 rad/s` | **`11.50°`** (aggressive swerve) | — | `0.000` |
| **Smooth Preset** (`sens 0.78`, `resp 0.75`, `ret 0.92`, `hsAssist 0.92`) | `0.216` | **`0.83°`** (-93.6%) | `0.035 rad/s` | **`0.34°`** (-97.0%) | `0.06 m` | `0.000` |
| **Balanced Preset (Default)** (`sens 1.00`, `resp 1.00`, `ret 1.05`, `hsAssist 0.78`) | `0.288` | **`2.08°`** (-84.0%) | `0.091 rad/s` | **`0.96°`** (-91.7%) | `0.15 m` | `0.000` |
| **Responsive Preset** (`sens 1.20`, `resp 1.28`, `ret 1.25`, `hsAssist 0.58`) | `0.368` | **`4.23°`** (-67.5%) | `0.200 rad/s` | **`2.12°`** (-81.6%) | `0.34 m` | `0.000` |

### Measured Before-vs-After Guardrail Speed-Loss Telemetry (`gutterAndGuardrail.test.ts` at `35.00 m/s` / `126 km/h`)
| Scenario | Legacy Implementation (`0.86^n` per tick, `CAR_RADIUS = 1.95 m`) | Overhauled Physics (`wheels.ts` Normal/Tangential + Coulomb) |
|---|---|---|
| **1.0 s Light Shallow Grazing (`~5°`, full throttle)** | `35.00 → 0.38 m/s` (**98.9% speed wiped out** — trapped on rail) | **`35.00 → 35.31 m/s`** (initial brush `33.08 m/s` / `-5.5%`; engine pulls cleanly past scrape) |
| **1.0 s Coasting Scrape vs Open Asphalt (`throttle = 0`)** | Exponential decay (`-98.9%` in `1.0 s`) | Open asphalt `22.51 m/s` vs rail scrape `17.54 m/s` (**`4.98 m/s`** pure bounded linear friction) |
| **Moderate Side Collision (`~25°` impact)** | Identical flat `×0.86` per tick | **`35.00 → 23.39 m/s`** (`-33.2%`, severity `0.695`, clean rebound) |
| **Direct High-Energy Impact (`~60°` impact)** | Identical flat `×0.86` per tick | **`35.00 → 9.92 m/s`** (`-71.7%`, severity `1.000`, normal impulse resolution) |
| **Gutter-to-Guardrail Clearance (Widest Car `shiden`)** | **`-0.55 m` overlap** (invisible wall at `7.55 m` cut through gutter!) | **`+1.48 m` clearance** (gutter `7.95–9.35 m`, guardrail `10.15 m`, `0` unintended hits across all 7 cars) |
| **Anti-Sticking Separation (Steer Away From Contact)** | Trapped by repeated `yawRate *= 0.5` & speed collapse | Clean detachment (`barrierContactSide === 0`) within **`<= 0.20 s`** |
| **Timestep Consistency (`30 Hz` vs `60 Hz` vs `120 Hz`)** | Strongly tick-rate dependent (`0.86^hz`) | Agrees within **`< 5%`** across `30 / 60 / 120 Hz` |

---

## 2. Measured Performance & Bundle Optimization Metrics

### Bundle Size Optimization (`apps/client/dist/assets/`)
| Metric | Pre-Overhaul Baseline (`pre-pbr-overhaul`) | Post-Overhaul (Code-Split + Lazy Rapier) |
|---|---|---|
| Main Entry JS (`index-*.js`) | `3,841.98 KB` (monolithic chunk, Vite >500 KB warning) | **`483.35 KB`** (`135.83 KB` gzip — **-87.4%**) |
| `vendor-three` (cached separately) | Bundled into `index` | `736.60 KB` (`190.71 KB` gzip) |
| `vendor-core` / `vendor-r3f` / `vendor-postprocessing` / `vendor-socketio` | Bundled into `index` | `347.35 KB` / `182.13 KB` / `96.38 KB` / `42.23 KB` |
| `vendor-rapier` WASM (lazy-loaded on race start only) | Bundled into `index` | `2,260.72 KB` (deferred off Menu/Garage/Lobby boot) |
| Vite Large-Chunk / Circular Warnings | 1 warning | **0 warnings** |

### Scene Draw Calls & Geometry Scaling Across Presets (Measured on Kuroyama Mountain Pass)
Measured directly from the live WebGL2 scene graph (`docs/screenshots/perf-metrics.json`) after instancing forest vegetation (`6` instanced meshes), W-beam guardrails (`3` instanced meshes), and roadside poles/lamps/mirrors/chevrons (`10` instanced meshes — cutting total draw calls from **814 → 226–276**):

| Graphics Preset | Shadows | Reflections (PMREM) | Post-Processing | Scene Draw Calls | Scene Triangles | Headless SwiftShader FPS* |
|---|---|---|---|---:|---:|---:|
| **Low** | Off (contact AO only) | 64 px | Off | **273** | **88,680** | 1–4 FPS (CPU software) |
| **Medium** | 512 px soft | 128 px | Bloom + Vignette + ACES | **335** | **111,434** | 1–4 FPS (CPU software) |
| **High** (Default) | 1024 px soft | 128 px | Bloom + Vignette + ACES (+Replay/Photo DOF) | **336** | **114,026** | 1–4 FPS (CPU software) |
| **Ultra** | 2048 px soft (+tree shadows) | 256 px | MSAA 4× + Bloom + Vignette + ACES + DOF | **334** | **113,986** | 1–4 FPS (CPU software) |

> *\*Transparency Note:* Automated Playwright benchmarks run in headless Chromium using **CPU-emulated SwiftShader WebGL2** (no hardware GPU), which rasterizes PBR shaders on the CPU at ~1–4 FPS regardless of scene lightness. Real hardware GPU FPS (30/60/120+ FPS on integrated/discrete GPUs) must be measured directly on physical machines; draw-call instancing (`~276` calls), shadow-caster silhouette culling (`Chassis_Paint` + `Spoiler` + `Tire` only), matte terrain/foliage Lambert shading (`envMapIntensity = 0`), and vehicle LODs (`_lod.glb`) are explicitly engineered to keep hardware GPU frame times smooth.

---

## 3. Visual Acceptance Inspection & Bugs Caught/Fixed During Overhaul

All **15+ post-overhaul PBR screenshots** (`docs/screenshots/v2-01-main-menu.png` through `v2-15d-preset-ultra.png`) were rendered in real WebGL2 and individually inspected against archived `docs/screenshots/before/` baselines. Six visual & technical defects were caught directly from screenshot inspection and resolved:

1. **Inverted Body-Shell Winding Order (`scripts/build-vehicle-glbs.mjs`):** Initial lofted body/roof/two-tone meshes had inward-facing triangle winding, causing WebGL backface culling to make hoods and doors see-through. Flipped winding, added an automated outward-normal dot-product assertion (`outwardDotSum > 0`) in the GLB compiler, and verified solid glossy metallic bodywork across all 7 cars.
2. **Wheel-Well Inner Tub Ground & Hood Clearance (`scripts/build-vehicle-glbs.mjs`):** Adjusted semicircular wheel-well tub orientation (`thetaStart = 0, thetaLength = PI`) and capped tub height strictly below `beltY - 0.06` so `minY ≈ 0.002 m` (zero ground clipping, zero black arches poking through low hoods).
3. **Flush Automotive Pillars & Projector Headlights (`scripts/build-vehicle-glbs.mjs`):** Replaced thick cylindrical A/B/C pillars with flush lofted structural strips and seated dual-projector headlights cleanly along the front fascia contour.
4. **Cockpit Instrument Binnacle & Steering Wheel Alignment (`CockpitInterior.tsx`):** Raised the open-front instrument binnacle and lowered the 3-spoke suede/alloy steering wheel slightly so the entire live analog tachometer, red needle, gear indicator, digital speed, and turbo bar are 100% unobstructed (`v2-06-cockpit-camera.png`).
5. **React 19 `<Html>` Portal Unmount Race (`CarModel.tsx`):** Replaced `@react-three/drei` `<Html>` DOM portals on remote driver nameplates with pure-WebGL2 `<sprite>` (`CanvasTexture`) tags, permanently eliminating `removeChild` DOM exceptions during screen transitions and making tags cleanly visible in WebGL PNG captures.
6. **Roadside Draw-Call Spike & First-Frame Countdown Sync (`RoadsideDetails.tsx`, `LocalGameController.ts`, `Forest.tsx`):** Converted all roadside utility poles, crossarms, sodium lamps, chevrons, and convex traffic mirrors to GPU `InstancedMesh` batches (**814 → ~336 draw calls** with multi-zone customizable player cars), restricted expensive alpha-tested foliage shadow casting to `Ultra`, and synced solo countdown start to the first rendered 3D frame so shader compilation never steals countdown time.

### Advanced JDM Customization Visual QA & Defects Caught/Fixed (`custom-01` through `custom-06`)
All 6 customization showcase screenshots (`custom-01-midnight-sapphire-workshop.png`, `custom-02-midnight-sapphire-daylight.png`, `custom-03-midnight-sapphire-midnight.png`, `custom-04-midnight-purple-wheels.png`, `custom-05-widebody-rear-exhaust.png`, `custom-06-gameplay-midnight-sapphire.png`) plus `v2-05a-garage-single-raijin.png` and `v2-05-garage-showcase.png` were rendered and visually inspected. Five concrete defects were caught directly from screenshots and fixed:

1. **Multi-Zone Body-Shell Faceting Stripes (`scripts/build-vehicle-glbs.mjs`):** Initial per-strip zone partitioning ran `computeVertexNormals()` on 2-ring pairs, breaking longitudinal normal smoothing across flanks. Replaced with unified smooth vertex normal computation across the full lofted body (with symmetric `nx = 0` spine welding) *before* partitioning indexed quads into `Chassis_Paint`, `Zone_Hood`, `Zone_FrontBumper`, `Zone_RearBumper`, and `Zone_SideSkirts` — eliminating corrugated shading ribs and reducing Hero GLB size while delivering liquid-smooth **Midnight Sapphire Metallic (`#0754A6`, metalness `0.78`, roughness `0.24`, clearcoat `1.0`, clearcoatRoughness `0.11`, micro-metallic flake normal map)** reflections across all lighting environments.
2. **Boxy Front/Rear Aero Bumper Extensions (`AftermarketParts.tsx`):** Replaced rectangular box chin lips and rear spats with sculpted curved lofted geometries (`buildCurvedFrontLipGeo`, `buildCurvedRearSpatGeo`) following each vehicle's rounded planform, fixed outward triangle winding on splitters/lips/spats, and tucked front aero dive-plane canards cleanly into bumper corners.
3. **Roll Cage Roof Clearance & Open-Top Roadster Handling (`AftermarketParts.tsx`):** Narrowed and lowered `Interior_RollCage` (`cageHalfX = width * 0.195`, `cageTopY = roofY - 0.16`) so zero cage tubes ever poke through greenhouse glass, and suppressed front roof bars on the open-top `enso` roadster.
4. **Garage Workshop 1280×720 HUD Overlap (`Garage.tsx`):** Refactored top/bottom bars into strict `shrink-0` single-row rails with `min-h-0 flex-1` workshop viewport and docked Lighting (`Workshop` / `Daylight` / `Midnight`) and Camera (`360°` / `Front` / `Rear` / `Side` / `Wheels` / `Interior`) controls cleanly above the 7-car roster.
5. **Daylight & Midnight Mountain Overlook Floor Surface (`Garage.tsx`):** Switched outdoor preview pads away from lane-striped road asphalt + bright night puddle speckles to a clean matte/satin mountain overlook concrete pad backed by a galvanized Japanese guardrail and starry night sky.

---

## 4. Known Limitations & Pending Manual Verification

- **Road-constrained elevation physics:** Authoritative racing simulation remains deterministic 3D road-constrained physics (`packages/shared`) rather than airborne full-body rigid-body jumps, preserving `< 0.001 m` client-server parity.
- **Original Parametric GLBs vs. Photogrammetry/Sculpted Artist Assets:** The 7 vehicle `.glb` models are high-resolution original parametric curved meshes (16k–20k tris each) engineered for zero IP/trademark risk; teams wanting bespoke Blender-sculpted interiors/engine bays can swap `.glb` files directly into `apps/client/public/assets/models/vehicles/`.
- **Offline Studio DSP Audio vs. Microphone Field Recordings:** All 86 `.ogg` (Ogg Opus) audio files in `apps/client/public/assets/audio/` are original offline-rendered 48 kHz physical combustion-order / formant / studio synth productions rather than real microphone recordings of vehicles; drop-in replacement `.ogg` stems can replace any file under `apps/client/public/assets/audio/` without code changes.
- **Manual Human Gameplay Feel Acceptance Checklist — Gutter Cornering & Guardrail Collisions (Pending — Automated Tests Verify Physics Math & Telemetry Only, Not Subjective Driving Enjoyment):**
  - [ ] Enter designated hairpins smoothly with inside wheels (`FL/RL` on left turns, `FR/RR` on right turns) dropping into the concrete drainage channel and confirm progressive hook stability, subtle suspension dip, and zero invisible-wall collisions across all 7 vehicles (`hachiro`, `kage`, `raijin`, `kitsune`, `hayate`, `shiden`, `enso`).
  - [ ] Test partial single-wheel gutter contact (`front-only` / `rear-only`), mid-corner gutter exit, smooth return to normal asphalt grip, and intentional wrong-way / overly deep channel entry (confirming no free speed advantage).
  - [ ] Test light guardrail grazing at high speed, moderate side scraping around corners, sustained barrier brushing, direct head-on impacts, and steering cleanly away from guardrails without feeling stuck or losing speed exponentially.
  - [ ] Verify simultaneous gutter hooking + drifting on uphill and downhill hairpins, chase camera stability (zero bounce/jitter from gutter suspension drop), spark/dust visual clarity, and synced multiplayer behavior across 2+ live human players.
- **Manual Human Audio Acceptance Listening Checklist (Pending — Automated Tests Cannot Judge Subjective Audio Quality):**
  - [ ] Audibly inspect engine startup/ignition, idle, slow acceleration, full-throttle pull, high-RPM redline, and throttle-lift overrun across all 7 vehicles (`hachiro`, `kage`, `raijin`, `kitsune`, `hayate`, `shiden`, `enso`).
  - [ ] Verify upshift/downshift clunks, rev-matching, turbo spool, blow-off valve / rally flutter, and exhaust overrun pops feel organic without clicks or unnatural pitch jumps.
  - [ ] Verify braking, controlled touge drifting, roadside gravel/gutter contact, barrier/guardrail collisions, and smooth `ConvolverNode` reverberation inside mountain tunnels (`Kuroyama Ridge Tunnel`, `Upper Cedar Tunnel`, `Lower Gorge Tunnel`).
  - [ ] Verify 3D spatialized multiplayer opponent overtakes, seamless Chase ↔ Cockpit camera acoustic switching (without loop restarts), and smooth soundtrack crossfades across Menu, Garage, Lobby, Racing, Downhill Battle, and Results.
  - [ ] Verify zero audio clipping, zero distortion under simultaneous collisions/drifts, and zero persistent audio after leaving a race.
- **Manual Human Customization & Visual Acceptance Checklist (Pending Team Execution):**
  - [ ] Visually inspect **Midnight Sapphire Metallic (`#0754A6`)** and all 8 paint finishes (`gloss`, `metallic`, `pearlescent`, `matte`, `satin`, `candy`, `iridescent`, `brushed-metal`) across Workshop, Daylight, Midnight, and Wet Rain conditions on a hardware GPU.
  - [ ] Confirm multi-zone painting (Primary Body, Roof, Hood, Bumpers, Skirts, Spoiler, Mirrors), all 8 alloy wheel styles, tire sidewall lettering, spoilers, widebody kits, cosmetic stance (verifying zero wheel ground-clipping or physics/handling change), exhaust tips, interior cockpit trim/gauges, decal layers, and custom license plates across all 7 vehicles (`hachiro`..`enso`).
  - [ ] Confirm 2+ separate human players in a live multiplayer room see each other's full custom paint finishes, body kits, wheels, spoilers, and plates across Lobby, Starting Grid, Active Race, Spectator, Replay, and Results without lag or cross-car material bleed.
- **Manual Hardware GPU & Multi-Device Checklist (Pending Team Execution):**
  - [ ] Measure real 60+ FPS performance on physical laptops (integrated GPU & discrete GPU) across `Low`, `Medium`, `High`, and `Ultra` presets.
  - [ ] Two to six separate physical computers racing over GitHub Codespaces or Windows LAN (`http://<HOST_IP>:3001`) verifying remote joins, host migration, reconnection, spectator mode, and synchronized weather/customizations.
