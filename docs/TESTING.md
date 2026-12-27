# Turbo Rush — Testing & QA Report

This document records **only actually executed tests** and their verified outcomes, plus the manual multi-device test checklist pending live team execution.

## 1. Automated Test Summary

| Suite | Command | Result | Coverage |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` | **PASS** (0 errors) | `@turbo-rush/shared`, `@turbo-rush/server`, `@turbo-rush/client` |
| Static Linting | `npm run lint` | **PASS** (0 errors, 0 warnings) | ESLint 9 + `typescript-eslint` + `eslint-plugin-react-hooks` |
| Shared Unit & Physics Tests | `npm test` (`packages/shared`) | **PASS** (9 / 9) | Track closure & non-self-intersection, 8 ordered gates, frozen car, speed cap, 20,000-step random barrier/NaN fuzz, checkpoint skipping & wrong-way rejection, standings ordering, 3-lap autopilot balance (2.81% spread), validation guards |
| Server Unit Tests | `npm test` (`apps/server`) | **PASS** (8 / 8) | Room creation/joining, room capacity (7th rejected `ROOM_FULL`), host permissions (`NOT_HOST`), ready validation (`NOT_ENOUGH_READY`), illegal phase transition guard, host transfer, join-during-race rejection, FakeClock 1-lap completion, finish timeout DNF, disconnect grace & token reconnect, rematch flags |
| Server Socket.IO Integration | `npm test` (`apps/server`) | **PASS** (2 / 2) | Live server on ephemeral port: room create/join/ready/start, identical `startAt` countdown across 2 clients, live snapshots containing both players, malformed payloads (`null`, invalid code, missing ack, NaN input), input flood rate limiting & `/health` survival |
| Production Build | `npm run build` | **PASS** | `tsup` server bundle + Vite client bundle |
| Production Single-Server LAN Fallback | `NODE_ENV=production SERVE_CLIENT=true node apps/server/dist/index.js` | **PASS** | `/health` HTTP 200 (`tickRate: 30, snapshotRate: 15`) and `/` HTTP 200 (`index.html`) |
| Playwright E2E Suite | `npm run test:e2e` | **PASS** (4 / 4) | Solo WebGL canvas + autopilot timer progression; nonexistent room code error alert; full 10-step multiplayer race across 2 isolated browser contexts; genuine UI screenshot capture |

## 2. Full 10-Step Multiplayer E2E Checklist (`tests/e2e/multiplayer.spec.ts`)
Executed with two isolated Chromium browser contexts (`browser.newContext()`) against the live authoritative server and Vite client:

1. **PASS** — Player A (`Alpha`) creates a private room and receives a valid 6-character code.
2. **PASS** — Player B (`Bravo`) joins using Player A's room code.
3. **PASS** — Both players mark themselves Ready (`lobby-ready`).
4. **PASS** — Host sets 1 lap and clicks Start Race.
5. **PASS** — Both players enter the 3D race canvas and observe the synchronized countdown.
6. **PASS** — Both players observe each other's vehicle moving in real time (verified > 5 m displacement over 2.5 s via `window.__TURBO_RUSH__`).
7. **PASS** — Both players complete the full circuit lap.
8. **PASS** — Authoritative server determines final rankings (`P1`, `P2`, total times, best laps).
9. **PASS** — Both clients display identical server-confirmed result rows.
10. **PASS** — Clicking Return to Lobby returns both clients to the synchronized lobby (`waiting`).

## 3. Defects Found & Resolved During QA
- **`Panel` component dropped `data-testid`:** `apps/client/src/components/Panel.tsx` did not forward `HTMLAttributes<HTMLDivElement>`, causing `<Panel data-testid="results-screen">` in `Results.tsx` to be unreachable in E2E tests. Fixed by forwarding `...props`.
- **Chase camera spring lag at low headless FPS:** `CameraRig.tsx` clamped `dt` to `0.05` during exponential lerping, causing excessive camera trailing under software WebGL (~4 FPS). Fixed by allowing catch-up `dt` up to `0.25` and capping maximum lag offset to `2.5 m`.
- **Compact controls pill wrapping:** Key labels (`W / ↑`, `S / ↓`) wrapped onto two lines in the Lobby sidebar. Fixed with `whitespace-nowrap shrink-0` and single-column compact layout.
- **Playwright webServer teardown hang on Windows:** Replaced `npm run dev` (`tsx watch`) and `npx vite` wrappers in `playwright.config.ts` with direct `node` commands (`node apps/server/dist/index.js` and `node ./node_modules/vite/bin/vite.js`).

## 4. Performance Notes
- Track barriers, neon barrier strips, city skyline buildings, building roof caps, tire smoke particles, and speed lines all use `THREE.InstancedMesh` batching to keep draw calls well under ~250 even on High preset.
- Headless Playwright tests run under Chromium SwiftShader software WebGL; headless FPS numbers are not representative of real GPU performance and are therefore not claimed as hardware benchmarks.

## 5. Manual Multi-Device Verification (Pending Team Execution)
The following checks require separate physical computers/networks and are honestly marked **pending manual execution by the team**:

- [ ] Two or more separate physical laptops connected over classroom LAN Wi-Fi (`http://<HOST_IP>:3001`).
- [ ] Six simultaneous group members connected in one room for the full Lab 4 demonstration.
- [ ] Cloud deployment end-to-end test (Vercel frontend + Render/Railway backend over WSS).
- [ ] Hardware GPU 60 FPS verification across Low, Medium, and High presets on student laptops.
