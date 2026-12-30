import {
  INTERP_DELAY_MS,
  MAX_EXTRAPOLATION_MS,
  SNAPSHOT_BUFFER_MS,
  lerp,
  lerpAngle,
  type CarState,
  type Snapshot,
  type SnapshotPlayer,
} from '@turbo-rush/shared';

export interface InterpolatedPlayer {
  state: CarState;
  progress: SnapshotPlayer['progress'];
  place: number;
}

export class SnapshotBuffer {
  private buffer: Snapshot[] = [];

  push(snapshot: Snapshot): void {
    this.buffer.push(snapshot);
    const cutoff = snapshot.serverTime - SNAPSHOT_BUFFER_MS;
    while (this.buffer.length > 2 && this.buffer[0].serverTime < cutoff) {
      this.buffer.shift();
    }
  }

  clear(): void {
    this.buffer = [];
  }

  latest(): Snapshot | null {
    return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1] : null;
  }

  samplePlayer(playerId: string, estimatedServerNow: number): InterpolatedPlayer | null {
    if (this.buffer.length === 0) return null;
    const renderTime = estimatedServerNow - INTERP_DELAY_MS;

    // Find bracketing snapshots [a, b] where a.serverTime <= renderTime <= b.serverTime
    let a: Snapshot | null = null;
    let b: Snapshot | null = null;
    for (let i = 0; i < this.buffer.length; i++) {
      const snap = this.buffer[i];
      if (snap.serverTime <= renderTime) {
        a = snap;
      } else {
        b = snap;
        break;
      }
    }

    if (a && b) {
      const pa = a.players.find((p) => p.id === playerId);
      const pb = b.players.find((p) => p.id === playerId);
      if (pa && pb) {
        const span = Math.max(1, b.serverTime - a.serverTime);
        const t = Math.max(0, Math.min(1, (renderTime - a.serverTime) / span));
        return {
          state: {
            x: lerp(pa.state.x, pb.state.x, t),
            y: lerp(pa.state.y, pb.state.y, t),
            z: lerp(pa.state.z, pb.state.z, t),
            yaw: lerpAngle(pa.state.yaw, pb.state.yaw, t),
            pitch: lerp(pa.state.pitch, pb.state.pitch, t),
            roll: lerp(pa.state.roll, pb.state.roll, t),
            vx: lerp(pa.state.vx, pb.state.vx, t),
            vy: lerp(pa.state.vy, pb.state.vy, t),
            vz: lerp(pa.state.vz, pb.state.vz, t),
            yawRate: lerp(pa.state.yawRate, pb.state.yawRate, t),
            slopeGradient: lerp(pa.state.slopeGradient, pb.state.slopeGradient, t),
            nitro: lerp(pa.state.nitro, pb.state.nitro, t),
            nitroCooldown: pb.state.nitroCooldown,
            boostTimer: pb.state.boostTimer,
            drifting: pb.state.drifting,
            braking: pb.state.braking,
            reversing: pb.state.reversing,
            steerInput: lerp(pa.state.steerInput, pb.state.steerInput, t),
            gear: pb.state.gear,
            rpm: Math.round(lerp(pa.state.rpm, pb.state.rpm, t)),
            frontGrip: lerp(pa.state.frontGrip, pb.state.frontGrip, t),
            rearGrip: lerp(pa.state.rearGrip, pb.state.rearGrip, t),
            weightTransfer: lerp(pa.state.weightTransfer, pb.state.weightTransfer, t),
            lateralG: lerp(pa.state.lateralG, pb.state.lateralG, t),
            slipAngle: lerp(pa.state.slipAngle, pb.state.slipAngle, t),
            driftFactor: lerp(pa.state.driftFactor, pb.state.driftFactor, t),
            handbrakeActive: pb.state.handbrakeActive,
            stabilizationApplied: lerp(pa.state.stabilizationApplied, pb.state.stabilizationApplied, t),
            slipstream: lerp(pa.state.slipstream, pb.state.slipstream, t),
            inGutter: pb.state.inGutter,
            gutterFactor: lerp(pa.state.gutterFactor, pb.state.gutterFactor, t),
            gutterMode: pb.state.gutterMode ?? 'none',
            gutterSide: pb.state.gutterSide ?? 0,
            gutterWheelMask: pb.state.gutterWheelMask ?? 0,
            gutterSuspensionDrop: lerp(
              pa.state.gutterSuspensionDrop ?? 0,
              pb.state.gutterSuspensionDrop ?? 0,
              t,
            ),
            wheelSurfaces: pb.state.wheelSurfaces ?? ['asphalt', 'asphalt', 'asphalt', 'asphalt'],
            barrierContactSide: pb.state.barrierContactSide ?? 0,
            barrierContactTime: pb.state.barrierContactTime ?? 0,
            barrierNormalVel: pb.state.barrierNormalVel ?? 0,
            barrierTangentVel: pb.state.barrierTangentVel ?? 0,
            lastBarrierSpeedLoss: pb.state.lastBarrierSpeedLoss ?? 0,
            lastBarrierImpactSeverity: pb.state.lastBarrierImpactSeverity ?? 0,
            lastBarrierNormalX: pb.state.lastBarrierNormalX ?? 0,
            lastBarrierNormalZ: pb.state.lastBarrierNormalZ ?? 0,
            trackIndex: pb.state.trackIndex,
          },
          progress: pb.progress,
          place: pb.place,
        };
      }
    }

    // Buffer starvation fallback: bounded extrapolation from latest snapshot
    const latest = a ?? this.buffer[this.buffer.length - 1];
    const pl = latest.players.find((p) => p.id === playerId);
    if (!pl) return null;
    const extraMs = Math.max(0, Math.min(MAX_EXTRAPOLATION_MS, renderTime - latest.serverTime));
    const extraS = extraMs / 1000;
    return {
      state: {
        ...pl.state,
        x: pl.state.x + pl.state.vx * extraS,
        y: pl.state.y + pl.state.vy * extraS,
        z: pl.state.z + pl.state.vz * extraS,
      },
      progress: pl.progress,
      place: pl.place,
    };
  }
}
