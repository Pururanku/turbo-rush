import {
  COUNTDOWN_MS,
  LOADING_TIMEOUT_MS,
  MAX_CATCHUP_TICKS,
  RECONNECT_GRACE_MS,
  RESULTS_AUTO_RETURN_MS,
  SNAPSHOT_EVERY_TICKS,
  TICK_DT,
  TICK_RATE,
  getTrack,
  type InputFrame,
  type RaceEvent,
  type RaceLoadPayload,
  type RaceResults,
  type Snapshot,
  type SteeringSettings,
} from '@turbo-rush/shared';
import { RaceSimulation } from '@turbo-rush/shared';
import type { Room } from '../rooms/Room';
import type { Clock, ClockTimer } from '../services/clock';

export interface RaceSessionHooks {
  onRoomUpdate(room: Room): void;
  onLoad(roomCode: string, payload: RaceLoadPayload): void;
  onCountdown(roomCode: string, startAt: number, durationMs: number): void;
  onStart(roomCode: string, startAt: number): void;
  onSnapshot(roomCode: string, snapshot: Snapshot): void;
  onEvent(roomCode: string, event: RaceEvent): void;
  onFinish(roomCode: string, playerId: string, place: number, timeMs: number): void;
  onResults(roomCode: string, results: RaceResults): void;
  onReturnedToLobby(room: Room): void;
}

export class RaceSession {
  readonly room: Room;
  readonly sim: RaceSimulation;
  readonly grid: { playerId: string; slot: number }[];
  private clock: Clock;
  private hooks: RaceSessionHooks;
  private loadedIds = new Set<string>();
  private loadingTimer: ClockTimer | null = null;
  private countdownTimer: ClockTimer | null = null;
  private finishTimer: ClockTimer | null = null;
  private resultsTimer: ClockTimer | null = null;
  private loopTimer: ClockTimer | null = null;
  private disconnectTimers = new Map<string, ClockTimer>();
  private startAtMs = 0;
  private lastLoopMs = 0;
  private accumulatorS = 0;
  private finishedEmitted = new Set<string>();
  private disposed = false;

  constructor(room: Room, clock: Clock, hooks: RaceSessionHooks) {
    this.room = room;
    this.clock = clock;
    this.hooks = hooks;

    const track = getTrack(room.settings.trackId);
    const connected = room.connectedPlayers();
    this.grid = connected.map((p, slot) => ({ playerId: p.id, slot }));

    this.sim = new RaceSimulation(
      track,
      room.settings.laps,
      connected.map((p, slot) => ({
        id: p.id,
        nickname: p.nickname,
        vehicleId: p.vehicleId,
        color: p.color,
        slot,
        steering: p.steering,
      })),
      room.code,
      room.settings.handlingMode,
      room.settings.weather,
      room.settings.collisionMode,
    );
  }

  get startAt(): number {
    return this.startAtMs;
  }

  beginLoading(): void {
    this.room.transition('loading');
    this.hooks.onRoomUpdate(this.room);
    this.hooks.onLoad(this.room.code, {
      trackId: this.room.settings.trackId,
      timeOfDay: this.room.settings.timeOfDay,
      weather: this.room.settings.weather,
      handlingMode: this.room.settings.handlingMode,
      collisionMode: this.room.settings.collisionMode,
      laps: this.sim.laps,
      grid: this.grid,
    });

    this.loadingTimer = this.clock.setTimeout(() => {
      if (this.room.phase === 'loading') {
        this.beginCountdown();
      }
    }, LOADING_TIMEOUT_MS);
  }

  markLoaded(playerId: string): void {
    if (this.room.phase !== 'loading') return;
    this.loadedIds.add(playerId);
    const connected = this.room.connectedPlayers();
    if (connected.every((p) => this.loadedIds.has(p.id))) {
      this.beginCountdown();
    }
  }

  beginCountdown(): void {
    if (this.room.phase !== 'loading' || this.disposed) return;
    this.loadingTimer?.cancel();
    this.loadingTimer = null;

    this.room.transition('countdown');
    this.startAtMs = this.clock.now() + COUNTDOWN_MS;
    this.hooks.onRoomUpdate(this.room);
    this.hooks.onCountdown(this.room.code, this.startAtMs, COUNTDOWN_MS);

    this.countdownTimer = this.clock.setTimeout(() => {
      if (this.room.phase === 'countdown') {
        this.beginRacing();
      }
    }, COUNTDOWN_MS);
  }

  beginRacing(): void {
    if (this.room.phase !== 'countdown' || this.disposed) return;
    this.countdownTimer?.cancel();
    this.countdownTimer = null;

    this.room.transition('racing');
    this.sim.setStarted(true);
    this.hooks.onRoomUpdate(this.room);
    this.hooks.onStart(this.room.code, this.startAtMs);

    // Emit initial snapshot immediately so clients see grid & race state
    this.hooks.onSnapshot(this.room.code, this.sim.getSnapshot(this.clock.now()));

    this.lastLoopMs = this.clock.now();
    this.accumulatorS = 0;
    this.loopTimer = this.clock.setInterval(() => this.onLoopInterval(), Math.round(1000 / TICK_RATE));
  }

  private onLoopInterval(): void {
    if (this.disposed || !this.room.isRacePhase()) return;
    const now = this.clock.now();
    const dtS = Math.max(0, (now - this.lastLoopMs) / 1000);
    this.lastLoopMs = now;
    this.accumulatorS += Math.min(dtS, TICK_DT * MAX_CATCHUP_TICKS);

    let steps = 0;
    while (this.accumulatorS >= TICK_DT - 1e-6 && steps < MAX_CATCHUP_TICKS) {
      this.tickOnce();
      this.accumulatorS -= TICK_DT;
      steps += 1;
      if (!this.room.isRacePhase()) break;
    }
  }

  tickOnce(): RaceEvent[] {
    if (this.disposed || !this.sim.started) return [];
    const events = this.sim.step(TICK_DT);

    for (const ev of events) {
      this.hooks.onEvent(this.room.code, ev);
      if (ev.type === 'finish' && !this.finishedEmitted.has(ev.playerId)) {
        this.finishedEmitted.add(ev.playerId);
        const snap = this.sim.getSnapshot(this.clock.now());
        const sp = snap.players.find((p) => p.id === ev.playerId);
        this.hooks.onFinish(
          this.room.code,
          ev.playerId,
          sp?.place ?? 1,
          sp?.progress.finishTimeMs ?? this.sim.raceTimeMs,
        );
      }
    }

    if (this.sim.tick % SNAPSHOT_EVERY_TICKS === 0) {
      this.hooks.onSnapshot(this.room.code, this.sim.getSnapshot(this.clock.now()));
    }

    // Transition racing -> finishing on first finisher
    if (this.room.phase === 'racing' && this.sim.hasAnyFinisher()) {
      this.room.transition('finishing');
      this.hooks.onRoomUpdate(this.room);
      this.finishTimer = this.clock.setTimeout(() => {
        if (this.room.phase === 'finishing') {
          this.finalizeResults();
        }
      }, this.room.settings.finishTimeoutSec * 1000);
    }

    if (this.sim.isComplete() && (this.room.phase === 'racing' || this.room.phase === 'finishing')) {
      this.finalizeResults();
    }

    return events;
  }

  queueInput(playerId: string, frame: InputFrame): boolean {
    if (this.room.phase !== 'racing' && this.room.phase !== 'finishing') return false;
    return this.sim.queueInput(playerId, frame);
  }

  updatePlayerSteering(playerId: string, steering: SteeringSettings): boolean {
    return this.sim.setPlayerSteering(playerId, steering);
  }

  requestReset(playerId: string): boolean {
    if (this.room.phase !== 'racing' && this.room.phase !== 'finishing') return false;
    const ok = this.sim.requestReset(playerId, this.clock.now());
    if (ok) {
      this.hooks.onEvent(this.room.code, {
        type: 'respawn',
        playerId,
        data: { reason: 'manual' },
      });
    }
    return ok;
  }

  handlePlayerDisconnect(playerId: string): void {
    // Pause car immediately during grace period
    this.sim.markDisconnected(playerId);
    const prev = this.disconnectTimers.get(playerId);
    prev?.cancel();

    const timer = this.clock.setTimeout(() => {
      this.disconnectTimers.delete(playerId);
      // Still disconnected after grace -> stays marked disconnected in results
      if (this.sim.isComplete() && (this.room.phase === 'racing' || this.room.phase === 'finishing')) {
        this.finalizeResults();
      }
    }, RECONNECT_GRACE_MS);
    this.disconnectTimers.set(playerId, timer);

    if (this.room.connectedPlayers().length === 0) {
      this.dispose();
      return;
    }

    if (this.sim.isComplete() && (this.room.phase === 'racing' || this.room.phase === 'finishing')) {
      this.finalizeResults();
    }
  }

  getSpectatorSyncPayload(): {
    loadPayload: RaceLoadPayload;
    startAt: number;
    phase: Room['phase'];
    snapshot: Snapshot;
  } {
    return {
      loadPayload: {
        trackId: this.room.settings.trackId,
        timeOfDay: this.room.settings.timeOfDay,
        weather: this.room.settings.weather,
        handlingMode: this.room.settings.handlingMode,
        collisionMode: this.room.settings.collisionMode,
        laps: this.sim.laps,
        grid: this.grid,
        spectating: true,
      },
      startAt: this.startAtMs,
      phase: this.room.phase,
      snapshot: this.sim.getSnapshot(this.clock.now()),
    };
  }

  handlePlayerReconnect(playerId: string): {
    loadPayload: RaceLoadPayload;
    startAt: number;
    phase: Room['phase'];
  } {
    const timer = this.disconnectTimers.get(playerId);
    if (timer) {
      timer.cancel();
      this.disconnectTimers.delete(playerId);
    }
    this.sim.markReconnected(playerId);
    return {
      loadPayload: {
        trackId: this.room.settings.trackId,
        timeOfDay: this.room.settings.timeOfDay,
        weather: this.room.settings.weather,
        handlingMode: this.room.settings.handlingMode,
        collisionMode: this.room.settings.collisionMode,
        laps: this.sim.laps,
        grid: this.grid,
      },
      startAt: this.startAtMs,
      phase: this.room.phase,
    };
  }

  finalizeResults(): RaceResults {
    this.stopTimers();
    this.sim.markAllUnfinishedDnf();
    if (this.room.phase === 'racing' || this.room.phase === 'finishing') {
      this.room.transition('results');
    }
    const results = this.sim.getResults();
    // Emit one final snapshot so clients see final car positions
    this.hooks.onSnapshot(this.room.code, this.sim.getSnapshot(this.clock.now()));
    this.hooks.onRoomUpdate(this.room);
    this.hooks.onResults(this.room.code, results);

    this.resultsTimer = this.clock.setTimeout(() => {
      if (this.room.phase === 'results') {
        this.room.returnToLobby();
        this.hooks.onReturnedToLobby(this.room);
      }
    }, RESULTS_AUTO_RETURN_MS);

    return results;
  }

  private stopTimers(): void {
    this.loadingTimer?.cancel();
    this.countdownTimer?.cancel();
    this.finishTimer?.cancel();
    this.loopTimer?.cancel();
    this.loadingTimer = null;
    this.countdownTimer = null;
    this.finishTimer = null;
    this.loopTimer = null;
  }

  dispose(): void {
    this.disposed = true;
    this.stopTimers();
    this.resultsTimer?.cancel();
    this.resultsTimer = null;
    for (const timer of this.disconnectTimers.values()) {
      timer.cancel();
    }
    this.disconnectTimers.clear();
  }
}
