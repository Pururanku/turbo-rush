# Turbo Rush: Midnight Pass — Game Design Document

## 1. Visual Direction & Palette
**Turbo Rush: Midnight Pass** (`黒山峠`) transforms the game into an original cel-shaded 1990s/early-2000s Japanese mountain touge racing experience with warm highlights, cool moonlight shadows, and muted natural colors:

| Name | Hex | Usage |
|---|---|---|
| Asphalt Black | `#15171B` | UI panels, shadows, dark trim |
| Racing Ivory | `#F4F0E8` | Primary typography, body paint, road markings |
| Crimson Red | `#D92C32` | Motorsport accents, redline, brake lights, CTAs |
| Forest Green | `#263E34` | Cedar/pine slopes, ready/finish badges |
| Midnight Blue | `#17243B` | Night sky, atmospheric mountain depth |
| Warm Amber | `#E9AA54` | Streetlamps, road center lines, boost gauge, warnings |

## 2. Vehicles (Sculpted Retro JDM Machines)
All three vehicles use deterministic touge physics in `packages/shared/src/vehicles/definitions.ts` and complete 3 autopilot laps within a **2.87% spread** (under the 6% balance budget):

| Vehicle | JP Badge | Archetype | Top Speed (m/s) | Accel | Steer Rate | Grip | Boost Cap | Mass | 3-Lap Time |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Hachiro** | `八郎 GT-S` | Lightweight Touge Coupe (pop-up lights) | 50.5 | 23.0 | 2.50 rad/s | 9.2 | 105 | 0.92 | 107.50 s |
| **Kage** | `影 TURBO-R` | Turbocharged Drift Coupe (GT wing) | 52.5 | 24.0 | 2.30 rad/s | 7.4 | 115 | 1.05 | 104.70 s |
| **Raijin** | `雷神 GT-W` | Wide-Body Grand Tourer (quad taillights) | 54.5 | 20.0 | 2.05 rad/s | 8.6 | 90 | 1.28 | 104.50 s |

- **6 Automotive Paints:** Racing Ivory, Crimson Red, Midnight Blue, Forest Green, Warm Amber, Gunmetal Slate.
- **4 Original Vinyl Liveries:** `Two-Tone`, `Factory Clean`, `Racing Stripe`, `Touge Club`.

## 3. Primary Course — Kuroyama Mountain Pass (`黒山峠`)
- Closed centripetal Catmull-Rom spline (`packages/shared/src/tracks/kuroyamaPass.ts`) resampled every `2 m`, road half-width `9.5 m` (`19 m` drivable surface).
- **8 ordered sector checkpoints** (gate 0 = start/finish steel gantry), 6 staggered grid slots, 3 amber painted chevron boost zones.
- Seamless cliffside retaining walls & rising mountain ridges on the inner slope, valley forest embankment on the outer drop-off, steel W-beam guardrails with reflectors, utility poles & overhead power lines, convex traffic mirrors, yellow/black corner chevron markers, 40 km/h speed signs, overlook shelter + illuminated vending machine, and instanced cedar/pine/maple forest.
- **Time-of-Day Presets:** `Midnight` (primary default), `Twilight`, and `Overcast`.

## 4. Touge Drifting, Gears & Turbo Boost
- Progressive oversteer & countersteer recovery in `packages/shared/src/simulation/vehicle.ts`, synced with 5-speed gear + RPM telemetry (`1000..8500 RPM`), braking/reversing flags (driving real-time brake & reverse lights), body roll, suspension pitch, tire smoke, and persistent asphalt skid marks.
- Holding `Shift` engages **Turbo Boost** (`1.45 BAR` peak), emitting brief exhaust flames and faster acceleration; drifting hairpins recharges turbo reserve at `+14/s` bonus rate.
