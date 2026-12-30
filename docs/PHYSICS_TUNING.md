# Turbo Rush: Midnight Pass — Vehicle Physics & Handling Tuning Guide

This document explains the arcade-simulation dual-axle touge handling model in [vehicle.ts](file:///c:/dev/ConnectSix/turbo-rush/packages/shared/src/simulation/vehicle.ts), [definitions.ts](file:///c:/dev/ConnectSix/turbo-rush/packages/shared/src/vehicles/definitions.ts), and [handling.ts](file:///c:/dev/ConnectSix/turbo-rush/packages/shared/src/constants/handling.ts).

## 1. Root Causes Identified in the Previous Physics Model
Before this overhaul, manual gameplay testing showed vehicles feeling glued to the road. Inspecting `vehicle.ts` revealed five root causes:
1. **Velocity re-aligned to heading every tick:** World velocity was decomposed in the old yaw frame and rebuilt in the new yaw frame, rotating momentum for free with zero centrifugal slip.
2. **Zero angular inertia:** `yawRate` was set directly from `steer`, halting rotation in 1 tick on release.
3. **Instantaneous lateral damping snap-back:** Releasing handbrake jumped lateral damping immediately from `1.7` to `~8.0 /s`, eliminating `99%` of lateral velocity in `0.33 s` (`vL = 0.03 m/s`).
4. **No weight transfer or dual-axle grip split:** Braking/acceleration did not shift front/rear axle load.
5. **Artificial handbrake & inverted countersteer sign:** Drift visuals lacked hysteresis and did not follow physical slip.

## 2. Arcade-Simulation Dual-Axle Bicycle Model
- **Persistent World Velocity (`vx, vz`):** World-space velocity persists across ticks; turning changes heading (`yaw`) independently of momentum, producing genuine slip angle (`β = atan2(vL, |vF|)`).
- **2 Internal Substeps (`60 Hz` inside each `30 Hz` server tick):** Keeps front/rear Pacejka-like lateral tire forces (`-(2/π) · F_peak · grip · atan(stiffness · α)`) smooth and stable across all client frame rates.
- **Angular Momentum (`yawAccel = yawTorque / angularInertia`):** Yaw torque arises naturally from front vs. rear axle lateral force imbalance (`-F_front · L_f + F_rear · L_r`), bounded to `±3.4 rad/s`.
- **Simplified Weight Transfer:** Longitudinal acceleration shifts load rearward (`weightTransfer ∈ [-1, 1]`), braking loads the front axle for trail-braking turn-in, and `lateralG` modulates peak grip and visual chassis body roll.
- **Progressive Handbrake & Recovery:** Holding `Space` degrades `rearGrip` progressively toward each vehicle's floor (`0.33–0.44`) with moderate braking resistance while preserving sideways momentum; releasing recovers `rearGrip` gradually (`0.95–1.9 /s`) so players can sustain, countersteer, and smoothly exit drifts.
- **Hysteresis Drift Detection:** Enters `drifting` at `speed > 10 m/s` and `|slipAngle| > 11°` (or `|vL| > 3.1 m/s`); exits only below `5.5°` and `1.5 m/s` (or `speed < 6 m/s`). Stationary cars never trigger smoke or skid marks.

## 3. Main Configurable Tuning Parameters

### Global Physics Constants (`PHYSICS_TUNING` in `packages/shared/src/simulation/vehicle.ts`)
| Parameter | Value | Effect |
|---|---:|---|
| `substeps` | `2` | Internal substeps per `30 Hz` tick (`60 Hz` tire integration) |
| `cornerStiffnessF` / `cornerStiffnessR` | `6.4` / `5.8` | Pacejka-like lateral tire curve responsiveness |
| `baseLateralAccel` | `26.0 m/s²` | Peak cornering G budget before tire saturation |
| `handbrakeBrakeDecel` | `11.5 m/s²` | Rear lockup braking resistance while Space is held |
| `driftEnterSlipRad` / `driftExitSlipRad` | `0.19` / `0.095` | Hysteresis thresholds (`~11°` enter / `~5.5°` exit) |
| `maxYawRate` | `3.4 rad/s` | Hard angular velocity safety clamp |

### Vehicle Handling Personalities (`packages/shared/src/vehicles/definitions.ts`)
| Vehicle | Mass | Angular Inertia | Front Grip | Rear Grip | Throttle Oversteer | Handbrake Rear Floor | Recovery Mult | Character |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Hachiro** | `0.92` | `0.86` | `1.06` | `0.96` | `0.34` | `0.36` | `1.15` | Lightweight, progressive, easy initiation & predictable recovery |
| **Kage** | `1.04` | `0.96` | `1.08` | `0.91` | `0.42` | `0.33` | `0.94` | Strong rear oversteer, longer sustained drifts, responsive countersteer |
| **Raijin** | `1.26` | `1.22` | `1.14` | `1.12` | `0.22` | `0.44` | `1.08` | Heavy inertia, planted high-speed cornering, harder to kick loose |

### Handling Presets (`packages/shared/src/constants/handling.ts`)
Shared lobby-level setting in multiplayer (host-selected, validated by server, applied identically to all clients for fairness) and selectable in Solo Settings:

| Preset | Stabilization | Countersteer Assist | Rear Recovery Rate | Soft Max Slip |
|---|---:|---:|---:|---:|
| **Assisted** | `0.62` | `0.38` | `1.90 /s` | `~41°` |
| **Balanced** *(default)* | `0.34` | `0.18` | `1.30 /s` | `~53°` |
| **Expert** | `0.12` | `0.05` | `0.95 /s` | `~64°` |

## 4. Wheel-Based Gutter Cornering & Guardrail Collision Model (`wheels.ts`)

### Root Causes Diagnosed in the Previous Implementation
1. **Unusable Gutter Window (`0.70 m` Overlap With Invisible Wall):** Gutter detection previously sampled the **vehicle center** (`surf.lateral ∈ [6.85, 9.15] m`) while guardrail collision used an oversized sphere (`CAR_RADIUS = 1.95 m`) against `halfWidth = 9.5 m`, placing an invisible collision wall at `7.55 m` — `1.60 m` *inside* the outer guardrail and cutting straight through the gutter zone.
2. **Exponential Guardrail Speed Loss (`98.9%` Lost in 1.0 s):** Every `30 Hz` tick in barrier contact previously executed `vx *= 0.86; vz *= 0.86; yawRate *= 0.5;` unconditionally — compounding to $0.86^{30} = 1.08\%$ remaining speed after `1.0 s` (`35.00 m/s → 0.38 m/s`) and sticking vehicles against the railing.

### Individual 4-Wheel Surface Contact (`computeVehicleWheelContacts`)
- Computes world-space contact patches for **`FL`, `FR`, `RL`, `RR`** every substep using each vehicle's exact `.glb`-matched `dimensions` (`bodyWidth`, `bodyLength`, `frontAxleZ`, `rearAxleZ`, `trackHalfX`, `wheelRadius`, `suspensionCompliance`) in `packages/shared/src/vehicles/definitions.ts`.
- Classifies each individual wheel independently onto **`asphalt`**, **`gutter`**, **`kerb`**, **`gravel`**, or **`grass`**.
- **Authoritative Gutter & Guardrail Clearance (1:1 Physics ↔ 3D Visuals):**
  - Road asphalt half-width: `9.50 m`
  - Concrete drainage gutter trough (`GutterChannels.tsx` & `buildTrack.ts`): **`7.95 m .. 9.35 m`** (`width = 1.40 m`, `depth = 0.16 m`, smooth `entryTransitionSamples` & `exitTransitionSamples` smoothstep ramps)
  - Physical & visual W-beam guardrail face (`Barriers.tsx` & `track.barrierOffset`): **`10.15 m`** (`halfWidth + 0.65 m`)
  - Guaranteed clearance: `>= 0.80 m` outer gravel shoulder from gutter outer lip to guardrail, leaving **`1.48 m`–`1.68 m`** of body-to-guardrail clearance across all 7 vehicles when inside wheels are centered in the trough (`0` unintended guardrail contacts during valid gutter cornering).
- **Progressive Wheel-Based Activation (`evaluateWheelGutterState`):**
  - Distinguishes **`none`**, **`front-only`** (`≤ 0.65`), **`rear-only`** (`≤ 0.42`), **`both-inside`** (`≤ 1.0`), and **`invalid`** (stationary/slow, over-speed, wrong-way, outside wheel in trough, or car center pushed past trough mid -> `0` handling bonus + gentle rough-channel drag).
  - Applies axle-weighted front/rear lateral grip bonuses, bounded outward-sliding resistance, moderate concrete rolling resistance (`dragPenalty`, never artificial free speed), smooth `gutterFactor` & `gutterSuspensionDrop` ramps, and steering-away exit release grace so the car never locks onto the spline.

### Physically Motivated Guardrail Collisions (`resolveGuardrailCollision`)
- **True Oriented Body Extent:** Projects each vehicle's actual `bodyWidth` and `bodyLength` along the road normal (`cosRel * halfW + sinRel * halfL`) against `track.barrierOffset = 10.15 m`.
- **Normal / Tangential Velocity Decomposition:** Resolves penetration and bounded restitution (`0` flush slide for `vNormal < 1.8 m/s`, `0.08..0.22` rebound for impacts) strictly along the barrier normal while preserving tangential momentum along the W-beam.
- **Differentiated Collision Regimes (Applied ONCE on New Contact or Significant Re-Impact `vNormal > 2.4 m/s`):**
  - **Light grazing (`vNormal < 4.5 m/s`, shallow angle `< 14°`):** `0–3%` initial scrub; preserves parallel momentum.
  - **Moderate side impact (`4.5–12 m/s`):** `3–20%` proportionate speed loss.
  - **Direct high-energy impact (`>= 12 m/s`):** `20–48%` proportionate speed loss.
- **Bounded Timestep-Invariant Coulomb Scraping & Anti-Sticking:** Persistent scraping applies linear `dt`-scaled deceleration (`2.2–7.2 m/s² * dt`), continuous-contact proximity hysteresis prevents `1`-substep micro-bounce re-impact chatter across adjacent spline segments, front-fender rail-plane deflection keeps grazing noses aligned instead of plowing sideways, and steering away from the rail preserves full outward steering torque for immediate detachment (`<= 0.20 s`).

## 5. Development Physics Diagnostics (`F4`)
In dev builds (`npm run dev`), press **`F4`** during any Solo or Multiplayer run to toggle the Physics Diagnostics Overlay and 3D vector/contact visuals:
- **3D Scene (`PhysicsVectors.tsx`):** Heading (ivory), velocity (amber), lateral slip (crimson), **4 color-coded wheel contact spheres** (green = asphalt, gold = gutter, amber = kerb, tan = gravel, red = grass), oriented vehicle collision wireframe box, highlighted track gutter corridors, guardrail collision boundary rails, and live cyan guardrail contact-normal arrow.
- **2D HUD (`PhysicsDebugOverlay.tsx`):** Forward/lateral/world speed, slip angle, yaw rate, front/rear grip, weight transfer, lateral G, drift state, **per-wheel `FL/FR/RL/RR` surface badges**, gutter mode & strength %, suspension drop (`cm`), guardrail contact side, `Vn / Vt`, and per-contact speed loss. Disabled by default in production builds.
