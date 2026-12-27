# Turbo Rush — Group Contributions & Responsibilities

This project continues the **6-member ConnectSix team** from Lab 3. Only Member 1's identity is documented in the existing ConnectSix repository; Members 2–6 remain placeholders until each teammate fills in their real name and commits their own genuine work.

> **Academic Integrity Policy:** Never fabricate team member names, GitHub handles, or commit authorship. Every group member must commit genuine work from their own GitHub account.

## Team Roster & Responsibility Groups

| # | Member Name | GitHub Username | Responsibility Group | Owned Areas |
|---|---|---|---|---|
| **1** | **Frank Lloyd Anthony B. Gutierrez** | `@Pururanku` | Project Management & System Architecture | Monorepo setup, shared contracts, server/client integration, repo management |
| **2** | `[Member 2 Full Name]` | `[@member2-username]` | 3D Environment & Rendering | `apps/client/src/game/tracks/`, `City.tsx`, `textures.ts`, lighting & `Effects.tsx` |
| **3** | `[Member 3 Full Name]` | `[@member3-username]` | Vehicle Physics & Gameplay | `packages/shared/src/simulation/`, `vehicles/`, `tracks/`, `RapierProps.tsx` |
| **4** | `[Member 4 Full Name]` | `[@member4-username]` | Multiplayer Server & Networking | `apps/server/src/`, `apps/client/src/game/networking/`, rate limiting & sync |
| **5** | `[Member 5 Full Name]` | `[@member5-username]` | UI/UX & Frontend | `apps/client/src/pages/`, `components/`, `hud/`, `styles/`, accessibility |
| **6** | `[Member 6 Full Name]` | `[@member6-username]` | Testing, Documentation & Deployment | `tests/e2e/`, `apps/server/test/`, `docs/`, `render.yaml`, `vercel.json` |

## Presentation Demo Segments (1 per Member)
- **Member 1:** Introduction, system architecture, monorepo overview, and closing summary.
- **Member 2:** WebGL2 / Three.js rendering, Neon Circuit environment, lighting, and graphics presets.
- **Member 3:** Vehicle selection in Garage, arcade physics, drifting, nitro, boost pads, and checkpoints.
- **Member 4:** Room creation, join by code, synchronized countdown, real-time multiplayer sync, and server authority.
- **Member 5:** Main menu, lobby UI, HUD readability, camera modes, and results screen.
- **Member 6:** Automated testing evidence, GitHub repository walkthrough, deployment guide, and documentation.

## Recommended Git Commit History
```text
chore: scaffold Turbo Rush monorepo (client, server, shared)
feat(shared,client): Neon Circuit, arcade vehicle physics, solo race loop
feat(server): rooms, lobby, authoritative race session with Socket.IO
feat: multiplayer prediction, interpolation, results and rematch
feat(client): neon visuals, garage, effects, audio, graphics presets
test: unit, integration and multiplayer e2e coverage
docs: architecture, protocol, deployment and demo guide
```
