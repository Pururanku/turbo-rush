# Turbo Rush — Multiplayer Protocol Specification

All Socket.IO event contracts and payload types are defined in `packages/shared/src/events/contracts.ts`.

## 1. Simulation, Network & Security Rules
- **Server simulation tick rate:** `30 Hz` (`dt = 1/30 s`)
- **Snapshot broadcast rate:** `15 Hz` (every 2 simulation ticks)
- **Client fixed-step input cadence:** `30 Hz` (via `setInterval` fallback + foreground accumulator)
- **Remote interpolation delay:** `100 ms` (bounded extrapolation up to `150 ms`)
- **Clock sync & RTT quality:** `net:ping` bursts at connect, then every `2 s`, computing real round-trip latency classified into `Excellent` (`<55 ms`), `Good` (`<115 ms`), `Fair` (`<200 ms`), and `Poor` (`>=200 ms`).
- **Expiring session tokens & invite safety:** Each client sends a private 32-hex `playerToken` only in the Socket.IO `auth` handshake (4-hour server TTL for automatic reconnection). Publicly shareable invitation links use `/?join=<ROOM_CODE>` exclusively and **never** embed session tokens or credentials.

## 2. Race Lifecycle State Machine
```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> lobby-ready: >= 2 connected racers & all ready
    lobby-ready --> waiting: racer unready or leaves
    lobby-ready --> loading: host emits race:start
    loading --> countdown: all racers loaded or 10s timeout
    countdown --> racing: 3s synchronized countdown expires
    racing --> finishing: first racer crosses finish
    racing --> results: all racers finished/disconnected
    finishing --> results: all done or finishTimeoutSec
    results --> returning: rematch / return / 60s auto timer
    returning --> waiting: reset non-rematch ready flags
    returning --> lobby-ready: >= 2 rematched & ready
```

## 3. Client → Server Events
| Event | Payload | Ack Response | Validation & Rules |
|---|---|---|---|
| `room:list` | none | `Ack<PublicRoomSummary[]>` | Returns **only** `visibility === 'public'` rooms; strictly isolates private rooms |
| `room:create` | `{ nickname, vehicleId, color, vinyl?, wheelStyle?, spoilerStyle?, headlightTint?, visibility?, roomName? }` | `Ack<{ room, playerId, role }>` | Nickname 2–16 chars, valid 7-car ID & customization, visibility (`private`/`public`), rate-limited |
| `room:join` | `{ code, nickname, vehicleId, color, ..., asSpectator? }` | `Ack<{ room, playerId, role }>` | 6-char code, lobby racer join OR late spectator join into active races (when `maxSpectators > 0`) OR valid non-expired token reconnect |
| `room:leave` | none | `Ack<{ left: true }>` | Removes racer/spectator in lobby (migrates host if needed); marks disconnected with controlled braking in active race |
| `room:settings` | `Partial<MatchSettings>` | `Ack<RoomState>` | Host racer only, lobby phase only; validates `visibility`, `roomName`, `trackId`, `timeOfDay`, `weather`, `handlingMode`, `collisionMode`, `laps`, `maxPlayers`, `maxSpectators`, `votingEnabled` |
| `player:update` | `{ vehicleId, color, vinyl?, wheelStyle?, spoilerStyle?, headlightTint? }` | `Ack<RoomState>` | Active racers in lobby only (`FORBIDDEN_ROLE` for spectators) |
| `player:ready` | `{ ready: boolean }` | `Ack<RoomState>` | Active racers in lobby only; recomputes `waiting`/`lobby-ready` |
| `race:start` | none | `Ack<{ started: true }>` | Host racer only; requires `>= 2` connected racers and all ready |
| `race:loaded` | none | none | Active racers only; marks 3D scene ready during `loading` |
| `player:input` | `InputFrame` | none | Active racers only (`seq, throttle, brake, steer, handbrake, nitro`); rate limited (`45/s`, burst `60`). Spectators ignored. |
| `vehicle:reset` | none | `Ack<{ reset: true }>` | Active racers in live race only, `3 s` cooldown |
| `chat:send` | `{ messageId: QuickChatId }` | `Ack<{ sent: true }>` | Predefined 8-message allowlist, per-socket rate limiter (~1 msg / 1.5 s, burst 3), room-isolated |
| `vote:start` | none | `Ack<VoteState>` | Host racer only when `votingEnabled` is true; 20 s vote window |
| `vote:cast` | `{ optionId: string }` | `Ack<VoteState>` | Active racers only; prevents duplicate votes (updates choice), closes early if all connected racers voted, deterministic tie-breaking by option order, auto-applies winning course/weather/laps |
| `race:rematch` | none | `Ack<RoomState>` | Active racers only; returns room to lobby with caller marked ready |
| `room:return` | none | `Ack<RoomState>` | Returns room to lobby with caller not ready |
| `net:ping` | `{ clientTime }` | `Ack<{ clientTime, serverTime }>` | Clock sync & real RTT measurement |

Clients **cannot** emit position, elevation, lap count, checkpoint completion, slipstream, gutter state, nitro balance, finish status, or placement.

## 4. Server → Client Events
| Event | Payload | Description |
|---|---|---|
| `room:update` | `RoomState` | Authoritative room roster (`players` + `spectators`), host, expanded settings, vote state, phase |
| `room:host-migrated` | `{ previousHostId, newHostId, newHostNickname }` | Broadcast when host ownership transfers on disconnect/leave |
| `chat:message` | `QuickChatBroadcast` | Validated quick-chat broadcast to room participants |
| `vote:update` | `VoteState \| null` | Live vote counts, voter choices, timer, and winning option ID |
| `race:load` | `{ trackId, laps, timeOfDay, weather, handlingMode, collisionMode, grid }` | Instructs racers & spectators to mount the 3D scene with synchronized conditions |
| `race:countdown` | `{ startAt, durationMs }` | Synchronized server-timestamped 3-second countdown & Race Intro trigger |
| `race:start` | `{ startAt }` | Unfreezes all vehicles at the identical authoritative timestamp |
| `race:snapshot` | `Snapshot` | `tick`, `serverTime`, `raceTimeMs`, and per-player `{ state (incl. slipstream/inGutter), lastSeq, progress, place }` |
| `race:event` | `RaceEvent` | `checkpoint`, `lap`, `finish`, `respawn`, `boost`, `wrong-way` |
| `race:finish` | `{ playerId, place, timeMs }` | Fired once per finishing racer (never pauses other racers) |
| `race:results` | `RaceResults` | Authoritative final standings |
| `player:disconnect` | `{ playerId, nickname, inRace }` | Notification of peer disconnect |
| `error:notice` | `{ code, message }` | Out-of-band rate-limit or fatal notice |

## 5. Error Codes
`INVALID_PAYLOAD`, `INVALID_NICKNAME`, `INVALID_ROOM_CODE`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `SPECTATORS_FULL`, `RACE_IN_PROGRESS`, `NOT_HOST`, `NOT_IN_ROOM`, `FORBIDDEN_ROLE`, `NOT_ENOUGH_READY`, `INVALID_PHASE`, `VOTE_INACTIVE`, `INVALID_VOTE_OPTION`, `RATE_LIMITED`, `COOLDOWN`.

## 6. Multiplayer Sequence Diagram
```mermaid
sequenceDiagram
    participant A as Client A (Host)
    participant S as Authoritative Server
    participant B as Client B (Invite Link)
    participant C as Client C (Spectator)
    A->>S: room:create { visibility: "public" }
    S-->>A: Ack { room, playerId, role: "racer" }
    C->>S: room:list
    S-->>C: PublicRoomSummary[] (private rooms excluded)
    B->>S: room:join { code } (from ?join=CODE)
    S-->>B: Ack { room, playerId, role: "racer" }
    C->>S: room:join { code, asSpectator: true }
    S-->>C: Ack { room, playerId, role: "spectator" }
    A->>S: vote:start / vote:cast / chat:send
    S-->>A: vote:update & chat:message
    S-->>B: vote:update & chat:message
    S-->>C: vote:update & chat:message
    A->>S: player:ready + race:start
    S-->>A: race:load { weather, collisionMode, ... }
    S-->>B: race:load { weather, collisionMode, ... }
    S-->>C: race:load (observer only)
    loop 30 Hz Input / 15 Hz Snapshot
        A->>S: player:input { seq, ... }
        B->>S: player:input { seq, ... }
        S-->>A: race:snapshot
        S-->>B: race:snapshot
        S-->>C: race:snapshot (spectator cameras)
    end
    S-->>A: race:results
    S-->>B: race:results
    S-->>C: race:results
```
