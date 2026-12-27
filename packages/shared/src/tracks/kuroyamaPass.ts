import { TRACK_HALF_WIDTH, type TrackId } from '../constants/game';
import { buildTrack, type BuiltTrack, type TrackDefinition } from './buildTrack';

/**
 * Kuroyama Mountain Pass (黒山峠)
 * Original closed-loop Japanese mountain touge circuit featuring a long overlook
 * straight, sweeping cedar switchbacks, technical twin hairpins, and ridge return.
 */
export const KUROYAMA_PASS_DEF: TrackDefinition = {
  id: 'kuroyama-pass',
  name: 'Kuroyama Mountain Pass',
  halfWidth: TRACK_HALF_WIDTH,
  sampleSpacing: 2,
  startHint: { x: 0, z: 0 },
  controlPoints: [
    { x: -180, z: 0 },
    { x: 0, z: 0 },
    { x: 180, z: 0 },
    { x: 295, z: -30 },
    { x: 345, z: -120 },
    { x: 290, z: -210 },
    { x: 175, z: -205 },
    { x: 120, z: -265 },
    { x: 25, z: -325 },
    { x: -95, z: -310 },
    { x: -165, z: -235 },
    { x: -265, z: -265 },
    { x: -335, z: -185 },
    { x: -315, z: -75 },
    { x: -255, z: -15 },
  ],
  boostFractions: [
    { fraction: 0.07, lateral: 0 },
    { fraction: 0.54, lateral: -2.0 },
    { fraction: 0.87, lateral: 2.0 },
  ],
};

export const KUROYAMA_PASS: BuiltTrack = buildTrack(KUROYAMA_PASS_DEF);

export function getTrack(id: TrackId = 'kuroyama-pass'): BuiltTrack {
  switch (id) {
    case 'kuroyama-pass':
    default:
      return KUROYAMA_PASS;
  }
}
