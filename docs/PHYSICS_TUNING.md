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

## 4. Development Physics Diagnostics (`F4`)
In dev builds (`npm run dev`), press **`F4`** during any Solo or Multiplayer run to toggle the Physics Diagnostics Overlay and 3D vector lines (Ivory = vehicle heading, Amber = actual world velocity, Crimson = lateral slip) showing forward/lateral/world speed, heading vs. movement direction, slip angle, yaw rate, front/rear grip, steering, weight transfer, lateral G, drift state, handbrake, and stabilization strength. Disabled by default in production builds.
