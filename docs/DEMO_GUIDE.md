# Turbo Rush — Academic Video Demonstration Guide

**Course Activity:** Lab 4 — In-Browser Graphics & Multiplayer Loop  
**Target Duration:** ~8 minutes  
**Participants:** All 6 group members present (per instructor requirement).

## Pre-Flight Checklist
- [ ] Backend and frontend running (either deployed URLs or shared LAN host IP).
- [ ] At least 2–6 devices/browsers open and tested on the same server before recording.
- [ ] Audio toggles checked (engine/music balanced below microphone voice).
- [ ] OBS Studio / screen recorder capturing `1280×720` or `1920×1080` at 30–60 fps.
- [ ] `F3` dev metrics overlay ready to toggle briefly during the networking explanation.
- [ ] Clean browser tabs showing the GitHub repository and `docs/` files.

## 12-Segment Demonstration Script

| # | Time | Speaker | On Screen | Talking Points / Actions |
|---|---|---|---|---|
| 1 | 0:00–0:45 | Member 1 | Main Menu | Introduce **Turbo Rush**, Lab 4 objectives, and introduce all 6 team members present. |
| 2 | 0:45–1:25 | Member 2 | Main Menu + Race Track | Explain **WebGL2**, Three.js, React Three Fiber, instanced neon city, procedural `CanvasTexture`, and Low/Medium/High presets. |
| 3 | 1:25–2:00 | Member 5 | Main Menu → Settings → How to Play | Walk through the dark neon UI palette, keyboard controls table, reduced-motion accessibility option, and audio controls. |
| 4 | 2:00–2:30 | Member 4 | Multiplayer Menu → Create Room | Enter nickname, click **Create Private Room**, copy the 6-character room code, show connection status badge. |
| 5 | 2:30–3:15 | Members 2–6 | Lobby | Have teammates join from separate devices/browsers using the room code; show live roster updates and host indicator. |
| 6 | 3:15–3:55 | Member 3 | Garage + Lobby | Show **Velocity**, **Phantom**, and **Titan**, selectable paint colors, balanced stat bars, and confirm selections sync in lobby. |
| 7 | 3:55–4:25 | Member 4 | Lobby → Countdown | Toggle all players Ready, host clicks **Start Race**, highlight synchronized server-timestamped `3 - 2 - 1 - GO!` countdown. |
| 8 | 4:25–5:25 | All / Member 4 | Live Multiplayer Race | Race together in real time. Briefly toggle `F3` to point out FPS, draw calls, RTT, server tick rate (30 Hz), and snapshot rate (15 Hz). |
| 9 | 5:25–6:15 | Member 3 | Live Race Close-Up | Demonstrate drifting (`Space`), nitro boost (`Shift`), orange boost pads, barrier collisions, checkpoint arches, and lap counting. |
| 10 | 6:15–6:50 | Member 5 | Results Screen | Complete the race and display server-confirmed rankings, total race times, best lap times, finish statuses, and Return to Lobby / Play Again. |
| 11 | 6:50–7:30 | Member 1 | `docs/ARCHITECTURE.md` | Briefly explain the authoritative Node.js/Socket.IO server, client prediction & reconciliation, shared physics, and cosmetic Rapier cones. |
| 12 | 7:30–8:00 | Member 6 | GitHub Repo + Docs | Show the monorepo layout, automated test suite, installation/deployment guides, and close the presentation. |

## Recording Tips
- Record **Display Capture + Mic + Desktop Audio** in OBS so teammate reactions and live SFX stay balanced.
- If demonstrating on one machine as a backup, use two separate browser windows side-by-side (one regular, one Incognito).
- Keep the final race lap count at **1 or 2 laps** during recording so the video stays crisp and engaging.
