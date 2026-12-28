import type { BuiltTrack, CheckpointGate } from '../tracks/buildTrack';
import { distanceToNextGate, nearestSample } from '../tracks/query';
import type { RacerProgress } from '../types/race';
import { clamp } from '../utilities/math';

export interface ProgressUpdateResult {
  progress: RacerProgress;
  passedCheckpoint: number | null;
  completedLap: number | null;
  finished: boolean;
  wrongWayTimer: number;
}

export function createInitialProgress(lastCheckpointIndex = 0): RacerProgress {
  return {
    lap: 0,
    lapStarted: false,
    nextCheckpoint: 0, // Must cross gate 0 forward to start run/lap 1
    lastCheckpointIndex,
    distance: 0,
    progressPct: 0,
    finished: false,
    finishTimeMs: null,
    bestLapMs: null,
    lapStartMs: 0,
    dnf: false,
    disconnected: false,
    respawnCount: 0,
    wrongWay: false,
  };
}

/**
 * Checks whether segment (x0,z0)->(x1,z1) crosses gate's plane in the forward
 * horizontal tangent direction within halfWidth + margin AND matching elevation
 * so switchbacks stacked above/below can never trigger the wrong checkpoint.
 */
export function didCrossGateForward(
  gate: CheckpointGate,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y1?: number,
): boolean {
  if (y1 !== undefined && Math.abs(y1 - gate.y) > 8.5) {
    return false;
  }
  const d0 = (x0 - gate.x) * gate.htx + (z0 - gate.z) * gate.htz;
  const d1 = (x1 - gate.x) * gate.htx + (z1 - gate.z) * gate.htz;
  // Must transition from behind/on to strictly ahead (forward crossing)
  if (!(d0 <= 0 && d1 > 0)) return false;

  const denom = d1 - d0;
  if (Math.abs(denom) < 1e-6) return false;
  const t = -d0 / denom;
  const ix = x0 + (x1 - x0) * t;
  const iz = z0 + (z1 - z0) * t;
  const lateral = (ix - gate.x) * gate.nx + (iz - gate.z) * gate.nz;
  return Math.abs(lateral) <= gate.halfWidth + 2.5;
}

export function updateProgress(
  prev: RacerProgress,
  prevX: number,
  prevZ: number,
  newX: number,
  newZ: number,
  vx: number,
  vz: number,
  trackIndex: number,
  track: BuiltTrack,
  totalLaps: number,
  raceTimeMs: number,
  wrongWayTimer: number,
  dt: number,
  newY?: number,
): ProgressUpdateResult {
  if (prev.finished || prev.dnf) {
    return {
      progress: prev,
      passedCheckpoint: null,
      completedLap: null,
      finished: false,
      wrongWayTimer: 0,
    };
  }

  const effectiveLaps = track.isClosed ? totalLaps : 1;
  let lap = prev.lap;
  let lapStarted = prev.lapStarted;
  let nextCheckpoint = prev.nextCheckpoint;
  let lastCheckpointIndex = prev.lastCheckpointIndex;
  let finished = false;
  let finishTimeMs = prev.finishTimeMs;
  let bestLapMs = prev.bestLapMs;
  let lapStartMs = prev.lapStartMs;
  let passedCheckpoint: number | null = null;
  let completedLap: number | null = null;

  const gateCount = track.checkpoints.length;
  const gate = track.checkpoints[nextCheckpoint];

  // Segment continuity check: car must be within a reasonable sample window of expected gate
  const sampleDelta = Math.abs(trackIndex - gate.sampleIndex);
  const wrappedDelta = track.isClosed
    ? Math.min(sampleDelta, track.samples.length - sampleDelta)
    : sampleDelta;
  const nearExpectedGate = wrappedDelta <= 40;

  if (nearExpectedGate && didCrossGateForward(gate, prevX, prevZ, newX, newZ, newY)) {
    passedCheckpoint = nextCheckpoint;
    lastCheckpointIndex = nextCheckpoint;

    if (track.isClosed) {
      // Closed-loop Mountain Circuit lap validation
      if (nextCheckpoint === 0) {
        if (!lapStarted) {
          lapStarted = true;
          lapStartMs = raceTimeMs;
          nextCheckpoint = 1;
        } else {
          const lapDuration = raceTimeMs - lapStartMs;
          if (lapDuration > 0 && (bestLapMs === null || lapDuration < bestLapMs)) {
            bestLapMs = lapDuration;
          }
          lap += 1;
          completedLap = lap;
          lapStartMs = raceTimeMs;

          if (lap >= effectiveLaps) {
            finished = true;
            finishTimeMs = raceTimeMs;
          } else {
            nextCheckpoint = 1;
          }
        }
      } else {
        nextCheckpoint = (nextCheckpoint + 1) % gateCount;
      }
    } else {
      // Point-to-point Downhill / Uphill Sprint validation
      if (nextCheckpoint === 0) {
        lapStarted = true;
        lapStartMs = raceTimeMs;
        nextCheckpoint = 1;
      } else if (nextCheckpoint === gateCount - 1) {
        // Crossed the final summit/valley Finish Gate after completing all prior sectors in order
        const runDuration = raceTimeMs - lapStartMs;
        if (runDuration > 0) {
          bestLapMs = runDuration;
        }
        lap = 1;
        completedLap = 1;
        finished = true;
        finishTimeMs = raceTimeMs;
      } else {
        nextCheckpoint += 1;
      }
    }
  }

  // Compute monotonic total progress distance using checkpoint continuity (switchback-safe)
  const nearest = nearestSample(track, newX, newZ, trackIndex, newY);
  let distance = 0;
  let progressPct = 0;

  if (finished) {
    distance = effectiveLaps * track.length;
    progressPct = 100;
  } else if (!lapStarted) {
    const distBehind = distanceToNextGate(track, nearest.s, 0);
    distance = -distBehind;
    progressPct = 0;
  } else if (track.isClosed) {
    const segLen = track.length / gateCount;
    const completedCheckpoints = nextCheckpoint === 0 ? gateCount - 1 : nextCheckpoint - 1;
    const distToNext = distanceToNextGate(track, nearest.s, nextCheckpoint);
    const inSegment = clamp(segLen - distToNext, 0, segLen);
    distance = lap * track.length + completedCheckpoints * segLen + inSegment;
    progressPct = clamp((distance / (effectiveLaps * track.length)) * 100, 0, 100);
  } else {
    const startS = track.checkpoints[0].s;
    const prevGate = track.checkpoints[Math.max(0, nextCheckpoint - 1)];
    const nextGate = track.checkpoints[nextCheckpoint];
    const segSpan = Math.max(1, nextGate.s - prevGate.s);
    const inSeg = clamp(nearest.s - prevGate.s, 0, segSpan);
    distance = prevGate.s - startS + inSeg;
    progressPct = clamp((distance / Math.max(1, track.length)) * 100, 0, 100);
  }

  // Wrong-way detection using horizontal road tangent
  const smp = track.samples[nearest.index];
  const forwardSpeed = vx * smp.htx + vz * smp.htz;
  const nextWrongWayTimer = forwardSpeed < -5 ? wrongWayTimer + dt : 0;
  const wrongWay = nextWrongWayTimer > 1.5;

  return {
    progress: {
      ...prev,
      lap,
      lapStarted,
      nextCheckpoint,
      lastCheckpointIndex,
      distance,
      progressPct,
      finished,
      finishTimeMs,
      bestLapMs,
      lapStartMs,
      wrongWay,
    },
    passedCheckpoint,
    completedLap,
    finished,
    wrongWayTimer: nextWrongWayTimer,
  };
}
