# Turbo Rush — Multiplayer Protocol Specification

All Socket.IO event contracts and payload types are defined in `packages/shared/src/events/contracts.ts`.

## 1. Simulation & Network Rates
- **Server simulation tick rate:** `30 Hz` (`dt = 1/30 s`)
- **Snapshot broadcast rate:** `15 Hz` (every 2 simulation ticks)
- **Client fixed-step input cadence:** `30 Hz` (via `setInterval` independent of slow rendering)
- **Remote interpolation delay:** `100 ms` (bounded extrapolation up to `150 ms`)
- **Clock sync:** `net:ping` bursts at connect, then every `2 s`, using minimum-RTT sample offset estimation.

## 2. Race Lifecycle State Machine
```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> lobby-ready: >= 2 connected & all ready
    lobby-ready --> waiting: player unready or leaves
    lobby-ready --> loading: host emits race:start
    loading --> countdown: all loaded or 10s timeout
    countdown --> racing: 3s countdown expires
    racing --> finishing: first player crosses final lap
    racing --> results: all players done/disconnected
    finishing --> results: all done or finishTimeoutSec
    results --> returning: rematch / return / 60s auto timer
    returning --> waiting: reset non-rematch ready flags
    returning --> lobby-ready: >= 2 rematched & ready
```

## 3. Client → Server Events
| Event | Payload | Ack Response | Validation & Rules |
|---|---|---|---|
| `room:create` | `{ nickname, vehicleId, color }` | `Ack<{ room, playerId }>` | Nickname 2–16 chars, valid vehicle & color, rate-limited |
| `room:join` | `{ code, nickname, vehicleId, color }` | `Ack<{ room, playerId }>` | 6-char alphabet code, room exists, lobby phase (or reconnect by token), capacity check |
| `room:leave` | none | `Ack<{ left: true }>` | Removes player in lobby (host transfer); marks disconnected in race |
| `room:settings` | `Partial<MatchSettings>` | `Ack<RoomState>` | Host only, lobby phase only, integer bounds |
| `player:update` | `{ vehicleId, color }` | `Ack<RoomState>` | Lobby phase only |
| `player:ready` | `{ ready: boolean }` | `Ack<RoomState>` | Lobby phase only; recomputes `waiting`/`lobby-ready` |
| `race:start` | none | `Ack<{ started: true }>` | Host only; requires `>= 2` connected and all ready |
| `race:loaded` | none | none | Marks scene ready during `loading` phase |
| `player:input` | `InputFrame` | none | Untrusted input only (`seq, throttle, brake, steer, handbrake, nitro`); rate limited (`45/s`, burst `60`) |
| `vehicle:reset` | none | `Ack<{ reset: true }>` | Active race only, `3 s` cooldown |
| `race:rematch` | none | `Ack<RoomState>` | Returns room to lobby with caller marked ready |
| `room:return` | none | `Ack<RoomState>` | Returns room to lobby with caller not ready |
| `net:ping` | `{ clientTime }` | `Ack<{ clientTime, serverTime }>` | Clock sync & RTT measurement |

Clients **cannot** emit position, lap count, checkpoint completion, nitro balance, finish status, or placement.

## 4. Server → Client Events
| Event | Payload | Description |
|---|---|---|
| `room:update` | `RoomState` | Authoritative room roster, host, settings, phase |
| `race:load` | `{ trackId, laps, grid }` | Instructs clients to mount 3D track & emit `race:loaded` |
| `race:countdown` | `{ startAt, durationMs }` | Synchronized server-timestamped 3-second countdown |
| `race:start` | `{ startAt }` | Unfreezes cars and begins simulation |
| `race:snapshot` | `Snapshot` | `tick`, `serverTime`, `raceTimeMs`, and per-player `{ state, lastSeq, progress, place }` |
| `race:event` | `RaceEvent` | `checkpoint`, `lap`, `finish`, `respawn`, `boost`, `wrong-way` |
| `race:finish` | `{ playerId, place, timeMs }` | Fired once per finishing racer |
| `race:results` | `RaceResults` | Authoritative final standings |
| `player:disconnect` | `{ playerId, nickname, inRace }` | Notification of peer disconnect |
| `error:notice` | `{ code, message }` | Out-of-band rate-limit or fatal notice |

## 5. Error Codes
`INVALID_PAYLOAD`, `INVALID_NICKNAME`, `INVALID_ROOM_CODE`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `RACE_IN_PROGRESS`, `NOT_HOST`, `NOT_IN_ROOM`, `NOT_ENOUGH_READY`, `INVALID_PHASE`, `RATE_LIMITED`, `COOLDOWN`.

## 6. Multiplayer Sequence Diagram
```mermaid
sequenceDiagram
    participant A as Client A (Host)
    participant S as Authoritative Server
    participant B as Client B
    A->>S: room:create
    S-->>A: Ack { room, playerId }
    B->>S: room:join { code }
    S-->>B: Ack { room, playerId }
    S-->>A: room:update
    A->>S: player:ready (true)
    B->>S: player:ready (true)
    S-->>A: room:update (lobby-ready)
    S-->>B: room:update (lobby-ready)
    A->>S: race:start
    S-->>A: race:load
    S-->>B: race:load
    A->>S: race:loaded
    B->>S: race:loaded
    S-->>A: race:countdown { startAt }
    S-->>B: race:countdown { startAt }
    S-->>A: race:start
    S-->>B: race:start
    loop 30 Hz Input / 15 Hz Snapshot
        A->>S: player:input { seq, ... }
        B->>S: player:input { seq, ... }
        S-->>A: race:snapshot { tick, players }
        S-->>B: race:snapshot { tick, players }
    end
    S-->>A: race:results
    S-->>B: race:results
```

## 7. Client-Server Synchronization Diagram
```mermaid
flowchart LR
    I[Keyboard / Autopilot Input] --> P[Local Prediction: stepCar]
    I --> N[Socket.IO player:input]
    N --> SRV[Server RaceSimulation 30 Hz]
    SRV -->|15 Hz Snapshot| REC[Reconciliation: replay pending inputs]
    SRV -->|15 Hz Snapshot| BUF[Snapshot Buffer - 100 ms delay]
    P --> REC
    REC -->|Smooth Error Decay| R[3D Render]
    BUF -->|Lerp Pos / Yaw| R
```
