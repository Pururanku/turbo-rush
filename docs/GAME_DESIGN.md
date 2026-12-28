# Turbo Rush: Midnight Pass — Game Design Document

## 1. Visual Direction & Palette
**Turbo Rush: Midnight Pass** (`黒山峠`) delivers an original cel-shaded 1990s/early-2000s Japanese mountain touge racing aesthetic with warm highlights, cool moonlight shadows, and muted natural colors:

| Name | Hex | Usage |
|---|---|---|
| Asphalt Black | `#15171B` | UI panels, shadows, dark trim |
| Racing Ivory | `#F4F0E8` | Primary typography, body paint, road markings |
| Crimson Red | `#D92C32` | Motorsport accents, redline, brake lights, CTAs |
| Forest Green | `#263E34` | Cedar/pine slopes, ready/finish badges |
| Midnight Blue | `#17243B` | Night sky, atmospheric mountain depth |
| Warm Amber | `#E9AA54` | Streetlamps, road center lines, boost gauge, gutter markers |

## 2. Expanded 7-Car Original JDM Roster & Balance Benchmarks
All seven vehicles use deterministic touge physics in `packages/shared/src/vehicles/definitions.ts` and were verified via automated autopilot benchmarks across **Kuroyama Mountain Pass** within a **2.30%** 1-lap spread and **2.81%** 3-lap spread (well within the 6% competitive balance budget):

| Vehicle | JP Badge | Drive | Archetype | Top Speed (m/s) | Accel | Handling | Mass | 1-Lap Time | 3-Lap Time |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| **Hachiro** | `八郎 GT-S` | FR | Lightweight Retro Coupe (pop-up lights) | 50.8 | 23.0 | 2.50 | 0.92 | 39.97 s | 117.80 s |
| **Kage** | `影 TURBO-R` | FR | Turbocharged Drift Coupe (GT wing) | 52.5 | 24.0 | 2.30 | 1.05 | 39.47 s | 116.30 s |
| **Raijin** | `雷神 GT-W` | FR | Wide-Body Grand Tourer (quad taillights) | 54.2 | 20.5 | 2.08 | 1.24 | 39.57 s | 116.10 s |
| **Kitsune** | `狐 ROTARY-X` | FR | High-Rev Rotary Coupe (9.2k RPM) | 52.2 | 23.6 | 2.58 | 0.95 | 39.53 s | 116.43 s |
| **Hayate** | `疾風 AWD-R` | AWD | AWD Turbo Rally Sedan (hood scoop + fogs) | 50.8 | 25.0 | 2.36 | 1.14 | 39.57 s | 116.60 s |
| **Shiden** | `紫電 TT-GT` | FR | Twin-Turbo Flagship GT (widebody + wing) | 55.2 | 21.8 | 2.02 | 1.28 | 39.17 s | 114.97 s |
| **Enso** | `円相 ROADSTER` | FR | Open-Top Lightweight Roadster (roll hoops) | 49.8 | 23.5 | 2.66 | 0.86 | 40.07 s | 118.20 s |

- **Cosmetic Customization (Synced in Multiplayer):**
  - **6 Automotive Paints:** Racing Ivory, Crimson Red, Midnight Blue, Forest Green, Warm Amber, Gunmetal Slate.
  - **4 Original Vinyl Liveries:** `Two-Tone`, `Factory Clean`, `Racing Stripe`, `Touge Club`.
  - **4 Alloy Wheel Styles:** `5-Spoke`, `Mesh`, `Deep Dish`, `Rally Gold`.
  - **4 Rear Spoiler Kits:** `Factory`, `GT Wing`, `Ducktail`, `Wingless`.
  - **3 Headlight Tints:** `Warm Halogen`, `Xenon Ice`, `Amber Fog`.

## 3. Elevation-Aware Mountain Courses & Race Modes
- **Kuroyama Mountain Pass (`黒山峠` — Mountain Circuit):** 1.73 km elevated closed loop (`±47 m` relief, `5.41%` average grade), 8 ordered checkpoints, 3 boost zones, and 6 designated inner-hairpin concrete drainage gutters.
- **Kuroyama Peak Run — Downhill Sprint (`黒山山頂下り`):** 4.26 km point-to-point descent (`850 m → 500 m`, `-350 m` drop, `8.22%` avg grade), 10 ordered checkpoints, consecutive switchback hairpins, and steep downhill braking zones.
- **Kuroyama Peak Run — Uphill Sprint (`黒山山頂登り`):** 4.26 km point-to-point ascent (`500 m → 850 m`, `+350 m` climb, `8.22%` avg grade) with reversed checkpoint ordering, staging grid, and signage — rewarding engine power, momentum, and AWD traction.
- **Atmosphere & Synchronized Dynamic Weather:**
  - **Time of Day:** `Midnight` (default), `Twilight`, `Overcast`.
  - **Weather Conditions:** `Clear`, `Light Rain` (wet asphalt sheen, `-12%` grip), `Heavy Rain` (dense rain streaks, reflective wet road, `-22%` grip / `-24%` braking), `Mountain Fog` (dense mist visibility with clear headlights/chevrons), and `Snow` (frost-dusted road, snow crystals, `-32%` grip — where **Hayate AWD** excels on climbs).

## 4. Core Touge Gameplay Systems
- **Progressive Drifting & Turbo Boost:** Dual-axle tire forces, slip angle, handbrake rear-grip release, countersteer recovery, and lobby-shared `Assisted` / `Balanced` / `Expert` presets. Holding `Shift` triggers **Turbo Boost** (`1.45 BAR` peak); drifting recharges boost reserve faster.
- **Aerodynamic Slipstream Drafting:** Aligning within `4.5–36 m` behind a same-direction opponent at matching elevation above `72 km/h` reduces air drag (up to `45%`) and applies a bounded drafting pull (`+4.5%` terminal speed), lighting up the subtle `DRAFT XX%` HUD indicator.
- **Inner-Hairpin Gutter Cornering:** Hooking inside tires into designated recessed concrete drainage channels (marked with amber entry and ivory exit bollards on sharp hairpins) grants bounded lateral stability (`+0.22` grip) and outward-slide resistance (`8.2 m/s²` cap) balanced by moderate channel drag (`3.4 m/s²`), with smooth steering freedom and exit recovery.
- **Cinematics, Replay Theater, Photo Mode & Cockpit View:** Synchronized 3-second grid flyover introduction, post-race Top-3 podium & local Replay Theater (`0.25x`–`2x`, timeline scrubbing, 7 cameras), interactive Photo Mode with direct WebGL2 PNG capture, and RHD 3D Cockpit perspective with live gauges and rearview radar.
