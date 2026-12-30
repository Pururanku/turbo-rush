import type { VehicleId } from '@turbo-rush/shared';
import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import {
  AUDIO_URLS,
  VEHICLE_AUDIO_PROFILES,
  getVehicleEngineBandUrl,
  type CameraAudioState,
  type OpponentAudioTelemetry,
  type SpatialAudioMode,
} from './audioTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export const MAX_AUDIBLE_OPPONENTS = 3;
export const OPPONENT_AUDIBLE_RADIUS_M = 78;

export interface RankedOpponent {
  opponent: OpponentAudioTelemetry;
  distanceM: number;
  dopplerRatio: number;
  distanceGain: number;
  stereoPan: number;
}

/**
 * Pure distance-based audio virtualization & subtle Doppler solver.
 * Filters out disconnected or distant opponents (> 78 m), sorts nearest-first,
 * caps active voices at MAX_AUDIBLE_OPPONENTS (3) to bound Web Audio CPU cost,
 * and calculates realistic distance attenuation, stereo pan, and bounded radial Doppler ratio.
 */
export function selectAudibleOpponents(
  opponents: readonly OpponentAudioTelemetry[],
  listener: CameraAudioState,
  maxVoices = MAX_AUDIBLE_OPPONENTS,
): RankedOpponent[] {
  const ranked: RankedOpponent[] = [];
  // Right unit vector = forward x up
  const rx = listener.fwdY * listener.upZ - listener.fwdZ * listener.upY;
  const ry = listener.fwdZ * listener.upX - listener.fwdX * listener.upZ;
  const rz = listener.fwdX * listener.upY - listener.fwdY * listener.upX;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  const urx = rx / rLen;
  const ury = ry / rLen;
  const urz = rz / rLen;

  for (const opp of opponents) {
    if (opp.disconnected) continue;
    const dx = opp.x - listener.posX;
    const dy = opp.y - listener.posY;
    const dz = opp.z - listener.posZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > OPPONENT_AUDIBLE_RADIUS_M) continue;

    const safeDist = Math.max(2.2, dist);
    // Smooth inverse-distance rolloff tapering cleanly to 0 at OPPONENT_AUDIBLE_RADIUS_M
    const edgeFade = clamp(1 - (dist / OPPONENT_AUDIBLE_RADIUS_M) ** 2, 0, 1);
    const distanceGain = clamp((6.5 / (safeDist + 4.5)) * edgeFade, 0, 1);

    // Subtle bounded physical Doppler shift (c = 343 m/s, damped 0.65x so overtakes sound thrilling, never shrill)
    const invD = 1 / safeDist;
    const dirX = dx * invD;
    const dirY = dy * invD;
    const dirZ = dz * invD;
    const relVx = opp.vx - listener.velX;
    const relVy = opp.vy - listener.velY;
    const relVz = opp.vz - listener.velZ;
    const radialClosingSpeed = -(relVx * dirX + relVy * dirY + relVz * dirZ); // + approaching, - receding
    const dopplerRatio = clamp(1 + (radialClosingSpeed / 343) * 0.65, 0.84, 1.18);

    // Stereo horizontal azimuth projection (-1 left .. +1 right)
    const stereoPan = clamp(dirX * urx + dirY * ury + dirZ * urz, -1, 1);

    ranked.push({
      opponent: opp,
      distanceM: dist,
      dopplerRatio,
      distanceGain,
      stereoPan,
    });
  }

  ranked.sort((a, b) => a.distanceM - b.distanceM);
  return ranked.slice(0, maxVoices);
}

interface OpponentVoiceSlot {
  assignedId: string | null;
  vehicleId: VehicleId | null;
  engineSrc: AudioBufferSourceNode | null;
  engineGain: GainNode;
  driftSrc: AudioBufferSourceNode | null;
  driftGain: GainNode;
  filter: BiquadFilterNode;
  panner3D: PannerNode | null;
  stereoPanner: StereoPannerNode | null;
  outputGain: GainNode;
}

/**
 * 3D Positional Multiplayer Opponent Vehicle Audio Engine:
 * - Virtualized fixed pool (max 3 active voices) preventing CPU spikes in 6-player races
 * - Uses vehicle-specific engine loop buffers per opponent (`vehicleId`)
 * - Supports true Web Audio 3D `PannerNode` (HRTF / equalpower) OR `StereoPannerNode` mode
 * - Subtle Doppler shift & low-pass air distance absorption as opponents approach and overtake
 * - Synchronized 100% from existing telemetry — zero extra Socket.IO traffic!
 */
export class SpatialOpponentsAudio {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private running = false;
  private mode: SpatialAudioMode = 'spatial';
  private slots: OpponentVoiceSlot[] = [];

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  start(mode: SpatialAudioMode = 'spatial', opponentVehicleIds: readonly VehicleId[] = []): void {
    const ctx = this.mixer.ensureContext();
    const bus = this.mixer.getBus('opponentEngines');
    if (!ctx || !bus) return;

    this.mode = mode;
    if (this.running) return;
    this.running = true;

    // Preload mid-band engine loops for present opponent vehicles + shared drift squeal
    const urls = new Set<string>([AUDIO_URLS.tires.squealLight]);
    for (const vid of opponentVehicleIds) {
      urls.add(getVehicleEngineBandUrl(vid, 'mid'));
    }
    void this.assets.loadMany(Array.from(urls));

    for (let i = 0; i < MAX_AUDIBLE_OPPONENTS; i++) {
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const driftGain = ctx.createGain();
      driftGain.gain.value = 0;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 4200;

      const outputGain = ctx.createGain();
      outputGain.gain.value = 0;

      let panner3D: PannerNode | null = null;
      let stereoPanner: StereoPannerNode | null = null;

      if (typeof ctx.createPanner === 'function') {
        panner3D = ctx.createPanner();
        panner3D.panningModel = 'HRTF';
        panner3D.distanceModel = 'inverse';
        panner3D.refDistance = 6.5;
        panner3D.maxDistance = OPPONENT_AUDIBLE_RADIUS_M;
        panner3D.rolloffFactor = 1.15;
      }
      if (typeof ctx.createStereoPanner === 'function') {
        stereoPanner = ctx.createStereoPanner();
      }

      engineGain.connect(filter);
      driftGain.connect(filter);
      if (panner3D && mode === 'spatial') {
        filter.connect(panner3D);
        panner3D.connect(outputGain);
      } else if (stereoPanner) {
        filter.connect(stereoPanner);
        stereoPanner.connect(outputGain);
      } else {
        filter.connect(outputGain);
      }
      outputGain.connect(bus);

      this.slots.push({
        assignedId: null,
        vehicleId: null,
        engineSrc: null,
        engineGain,
        driftSrc: null,
        driftGain,
        filter,
        panner3D,
        stereoPanner,
        outputGain,
      });
    }
  }

  setMode(mode: SpatialAudioMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (!this.running) return;
    const bus = this.mixer.getBus('opponentEngines');
    if (!bus) return;
    for (const slot of this.slots) {
      try {
        slot.filter.disconnect();
        slot.panner3D?.disconnect();
        slot.stereoPanner?.disconnect();
        if (slot.panner3D && mode === 'spatial') {
          slot.filter.connect(slot.panner3D);
          slot.panner3D.connect(slot.outputGain);
        } else if (slot.stereoPanner) {
          slot.filter.connect(slot.stereoPanner);
          slot.stereoPanner.connect(slot.outputGain);
        } else {
          slot.filter.connect(slot.outputGain);
        }
      } catch {
        // ignore reconnect errors
      }
    }
  }

  private ensureSlotVehicleSource(slot: OpponentVoiceSlot, vehicleId: VehicleId): void {
    const ctx = this.mixer.getContext();
    if (!ctx) return;

    if (slot.vehicleId === vehicleId && slot.engineSrc) return;

    const url = getVehicleEngineBandUrl(vehicleId, 'mid');
    const buf = this.assets.getCached(url);
    if (!buf) {
      // Lazy-load on demand without blocking the render frame
      void this.assets.load(url);
      return;
    }

    if (slot.engineSrc) {
      try {
        slot.engineSrc.stop();
        slot.engineSrc.disconnect();
      } catch {
        // ignore
      }
      slot.engineSrc = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(slot.engineGain);
    src.start(0, Math.random() * Math.min(0.5, buf.duration * 0.3));
    slot.engineSrc = src;
    slot.vehicleId = vehicleId;

    if (!slot.driftSrc) {
      const dBuf = this.assets.getCached(AUDIO_URLS.tires.squealLight);
      if (dBuf) {
        const dSrc = ctx.createBufferSource();
        dSrc.buffer = dBuf;
        dSrc.loop = true;
        dSrc.connect(slot.driftGain);
        dSrc.start(0, Math.random() * 0.4);
        slot.driftSrc = dSrc;
      }
    }
  }

  update(opponents: readonly OpponentAudioTelemetry[], listener: CameraAudioState, frozen: boolean): void {
    const ctx = this.mixer.getContext();
    if (!ctx || !this.running || this.slots.length === 0) return;
    const now = ctx.currentTime;

    if (frozen || opponents.length === 0) {
      for (const slot of this.slots) {
        slot.outputGain.gain.setTargetAtTime(0, now, 0.06);
      }
      return;
    }

    const audible = selectAudibleOpponents(opponents, listener, this.slots.length);
    const assignedSlotIndices = new Set<number>();
    const assignedOppIds = new Set<string>();

    // First pass: keep existing slot assignments stable to prevent audio popping during overtakes
    for (const item of audible) {
      const idx = this.slots.findIndex((s) => s.assignedId === item.opponent.id);
      if (idx !== -1) {
        assignedSlotIndices.add(idx);
        assignedOppIds.add(item.opponent.id);
        this.applyToSlot(this.slots[idx], item, now);
      }
    }

    // Second pass: assign newly approaching audible opponents to free slots
    for (const item of audible) {
      if (assignedOppIds.has(item.opponent.id)) continue;
      let freeIdx = -1;
      for (let i = 0; i < this.slots.length; i++) {
        if (!assignedSlotIndices.has(i)) {
          freeIdx = i;
          break;
        }
      }
      if (freeIdx === -1) break;
      assignedSlotIndices.add(freeIdx);
      assignedOppIds.add(item.opponent.id);
      this.slots[freeIdx].assignedId = item.opponent.id;
      this.applyToSlot(this.slots[freeIdx], item, now);
    }

    // Silence unassigned / culled distant slots smoothly
    for (let i = 0; i < this.slots.length; i++) {
      if (!assignedSlotIndices.has(i)) {
        this.slots[i].assignedId = null;
        this.slots[i].outputGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  private applyToSlot(slot: OpponentVoiceSlot, item: RankedOpponent, now: number): void {
    const opp = item.opponent;
    this.ensureSlotVehicleSource(slot, opp.vehicleId);

    const profile = VEHICLE_AUDIO_PROFILES[opp.vehicleId] ?? VEHICLE_AUDIO_PROFILES.hachiro;
    const baseRate = clamp(opp.rpm / profile.anchors.mid, 0.45, 1.62);
    const finalRate = clamp(baseRate * item.dopplerRatio, 0.42, 1.85);

    if (slot.engineSrc) {
      slot.engineSrc.playbackRate.setTargetAtTime(finalRate, now, 0.045);
    }
    const loadScale = 0.45 + clamp(opp.speedMs / 45, 0, 1) * 0.55;
    slot.engineGain.gain.setTargetAtTime(0.62 * loadScale, now, 0.05);

    const driftVol = opp.drifting && opp.speedMs > 10 ? 0.28 : 0;
    slot.driftGain.gain.setTargetAtTime(driftVol, now, 0.06);

    // Distance air-absorption lowpass (distant cars sound warmer/deeper, passing cars bite crisply!)
    const cutoff = clamp(7600 - item.distanceM * 78, 1250, 7600);
    slot.filter.frequency.setTargetAtTime(cutoff, now, 0.06);

    if (this.mode === 'spatial' && slot.panner3D) {
      slot.panner3D.positionX.setTargetAtTime(opp.x, now, 0.025);
      slot.panner3D.positionY.setTargetAtTime(opp.y + 0.7, now, 0.025);
      slot.panner3D.positionZ.setTargetAtTime(opp.z, now, 0.025);
      // Let PannerNode handle distance attenuation cleanly + edge fade at 78 m
      const edgeFade = clamp(1 - (item.distanceM / OPPONENT_AUDIBLE_RADIUS_M) ** 2, 0, 1);
      slot.outputGain.gain.setTargetAtTime(0.75 * edgeFade, now, 0.06);
    } else {
      if (slot.stereoPanner) {
        slot.stereoPanner.pan.setTargetAtTime(item.stereoPan, now, 0.04);
      }
      slot.outputGain.gain.setTargetAtTime(item.distanceGain * 0.75, now, 0.06);
    }
  }

  stop(): void {
    this.running = false;
    for (const slot of this.slots) {
      try {
        slot.engineSrc?.stop();
        slot.driftSrc?.stop();
        slot.engineSrc?.disconnect();
        slot.driftSrc?.disconnect();
        slot.engineGain.disconnect();
        slot.driftGain.disconnect();
        slot.filter.disconnect();
        slot.panner3D?.disconnect();
        slot.stereoPanner?.disconnect();
        slot.outputGain.disconnect();
      } catch {
        // ignore
      }
    }
    this.slots = [];
  }
}
