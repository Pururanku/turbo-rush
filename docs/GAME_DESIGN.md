# Turbo Rush — Game Design Document

## 1. Concept & Art Direction
**Turbo Rush** is an original browser-based 3D futuristic arcade racing game built for **Lab 4 — In-Browser Graphics & Multiplayer Loop**. Players compete on closed illuminated circuits inside a stylized low-poly neon cityscape at night.

### Color Palette
| Name | Hex | Usage |
|---|---|---|
| Midnight Black | `#080B14` | Sky, fog, dark UI surfaces |
| Electric Cyan | `#00E5FF` | Primary accents, active gates, HUD |
| Neon Purple | `#8B5CF6` | Barriers, secondary UI, skyline highlights |
| Racing Orange | `#FF6B35` | Boost pads, warnings, start/finish arch |
| Frost White | `#F5F7FA` | Primary readable text, headlights |

All 3D geometry, textures (via `CanvasTexture`), and audio (via Web Audio API oscillators) are procedurally generated with zero paid assets or external CDN dependencies.

## 2. Vehicles
All three vehicles share deterministic arcade physics in `packages/shared/src/vehicles/definitions.ts`. Automated autopilot balance tests verify all three complete 3 laps within a **2.81% lap-time spread** (under the 6% target):

| Vehicle | Archetype | Top Speed (m/s) | Accel | Steer Rate | Grip | Nitro Cap | Mass | 3-Lap Autopilot Time |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Velocity** | Balanced | 52.0 | 22 | 2.20 rad/s | 8.0 | 100 | 1.0 | 101.47 s |
| **Phantom** | High Speed | 55.0 | 18 | 1.90 rad/s | 6.2 | 85 | 0.9 | 99.63 s |
| **Titan** | Stable Handling | 50.5 | 25 | 2.45 rad/s | 10.5 | 120 | 1.4 | 102.43 s |

Six selectable paint colors: `#00E5FF`, `#8B5CF6`, `#FF6B35`, `#F5F7FA`, `#FF2E88`, `#39FF14`.

## 3. Primary Circuit — Neon Circuit
- Closed centripetal Catmull-Rom spline (`packages/shared/src/tracks/neonCircuit.ts`).
- Uniform arc-length resampling every `2 m`, road half-width `11 m` (`22 m` wide).
- **8 ordered checkpoint gates** (`gate 0` = start/finish line). First crossing of gate 0 begins lap 1 without prematurely counting a lap.
- **6 staggered spawn slots** in 2 columns (`±4.5 m` lateral) across 3 rows behind the start line (`8 m`, `16 m`, `24 m`).
- **3 boost pads** on straights granting `1.2 s` of `+20 m/s²` acceleration and `1.2×` effective top speed.
- Non-self-intersection guaranteed by automated geometry tests.

## 4. Core Mechanics & Rules
- **Arcade Handling:** Responsive acceleration, braking, reverse (`-12 m/s`), speed-scaled steering, handbrake drifting (`Space`), and barrier bounce restitution (`0.2`, keeping `90%` speed).
- **Nitro System:** Holding `Shift` with throttle consumes `35/s` nitro for `+16 m/s²` acceleration and `1.25×` speed cap. Regenerates `6/s` after a `0.8 s` cooldown, plus `+12/s` bonus regeneration while drifting.
- **Checkpoints & Respawn:** Skipping gates or crossing backward is ignored. Players driving wrong-way for `> 1.5 s` see a flashing warning; wrong-way `> 6 s` or stuck `> 4 s` triggers automatic respawn at the last valid checkpoint. Manual reset (`R`) has a `3 s` cooldown.
- **Match Defaults:** 2–6 players, 3 laps (adjustable 1–5), 3-second synchronized countdown, configurable finish timeout (default 30 s; unfinished racers marked DNF).

## 5. Controls
| Key | Action |
|---|---|
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / Reverse |
| `A` / `←` | Steer Left |
| `D` / `→` | Steer Right |
| `Space` | Handbrake / Drift |
| `Shift` | Nitro Boost |
| `R` | Reset Vehicle |
| `C` | Cycle Camera (Chase / Hood / Cinematic) |
| `Esc` | Pause / Settings |
| `F3` | Developer Metrics Overlay |
