import type { BuiltTrack, CheckpointGate } from '../tracks/buildTrack';
import { distanceToNextGate, nearestSample } from '../tracks/query';
import type { RacerProgress } from '../types/race';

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
    nextCheckpoint: 0, // Must cross gate 0 forward to start lap 1
    lastCheckpointIndex,
    distance: 0,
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
 * Checks whether segment (x0,z0)->(x1,z1) crosses gate's infinite line
 * in the forward tangent direction and intersects within halfWidth + margin.
 */
export function didCrossGateForward(
  gate: CheckpointGate,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): boolean {
  const d0 = (x0 - gate.x) * gate.tx + (z0 - gate.z) * gate.tz;
  const d1 = (x1 - gate.x) * gate.tx + (z1 - gate.z) * gate.tz;
  // Must transition from strictly behind/on to strictly ahead/on (forward crossing)
  if (!(d0 <= 0 && d1 > 0)) return false;

  const denom = d1 - d0;
  if (Math.abs(denom) < 1e-6) return false;
  const t = -d0 / denom;
  const ix = x0 + (x1 - x0) * t;
  const iz = z0 + (z1 - z0) * t;
  const lateral = (ix - gate.x) * gate.nx + (iz - gate.z) * gate.nz;
  return Math.abs(lateral) <= gate.halfWidth + 2.0;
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

  if (didCrossGateForward(gate, prevX, prevZ, newX, newZ)) {
    passedCheckpoint = nextCheckpoint;
    lastCheckpointIndex = nextCheckpoint;

    if (nextCheckpoint === 0) {
      if (!lapStarted) {
        // First crossing of the start line: begin lap 1 timer, do NOT count a lap
        lapStarted = true;
        lapStartMs = raceTimeMs;
        nextCheckpoint = 1;
      } else {
        // Completed a full lap in order
        const lapDuration = raceTimeMs - lapStartMs;
        if (lapDuration > 0 && (bestLapMs === null || lapDuration < bestLapMs)) {
          bestLapMs = lapDuration;
        }
        lap += 1;
        completedLap = lap;
        lapStartMs = raceTimeMs;

        if (lap >= totalLaps) {
          finished = true;
          finishTimeMs = raceTimeMs;
        } else {
          nextCheckpoint = 1;
        }
      }
    } else {
      nextCheckpoint = (nextCheckpoint + 1) % gateCount;
    }
  }

  // Compute monotonic total progress distance for standings
  const nearest = nearestSample(track, newX, newZ, trackIndex);
  const segLen = track.length / gateCount;
  let distance = 0;
  if (finished) {
    distance = totalLaps * track.length;
  } else if (!lapStarted) {
    // Behind start line before crossing gate 0
    const distBehind = distanceToNextGate(track, nearest.s, 0);
    distance = -distBehind;
  } else {
    const completedCheckpoints = nextCheckpoint === 0 ? gateCount - 1 : nextCheckpoint - 1;
    const distToNext = distanceToNextGate(track, nearest.s, nextCheckpoint);
    const inSegment = Math.max(0, Math.min(segLen, segLen - distToNext));
    distance = lap * track.length + completedCheckpoints * segLen + inSegment;
  }

  // Wrong-way detection
  const smp = track.samples[nearest.index];
  const forwardSpeed = vx * smp.tx + vz * smp.tz;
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
