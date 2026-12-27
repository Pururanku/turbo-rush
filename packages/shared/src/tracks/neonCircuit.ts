import { TRACK_HALF_WIDTH, type TrackId } from '../constants/game';
import { buildTrack, type BuiltTrack, type TrackDefinition } from './buildTrack';

export const NEON_CIRCUIT_DEF: TrackDefinition = {
  id: 'neon-circuit',
  name: 'Neon Circuit',
  halfWidth: TRACK_HALF_WIDTH,
  sampleSpacing: 2,
  startHint: { x: 0, z: 0 },
  controlPoints: [
    { x: -200, z: 0 },
    { x: 0, z: 0 },
    { x: 200, z: 0 },
    { x: 300, z: -40 },
    { x: 340, z: -140 },
    { x: 300, z: -240 },
    { x: 200, z: -270 },
    { x: 120, z: -230 },
    { x: 40, z: -260 },
    { x: -40, z: -300 },
    { x: -160, z: -300 },
    { x: -260, z: -260 },
    { x: -320, z: -170 },
    { x: -300, z: -80 },
    { x: -260, z: -20 },
  ],
  boostFractions: [
    { fraction: 0.08, lateral: 0 },
    { fraction: 0.56, lateral: -2.5 },
    { fraction: 0.88, lateral: 2.5 },
  ],
};

export const NEON_CIRCUIT: BuiltTrack = buildTrack(NEON_CIRCUIT_DEF);

export function getTrack(id: TrackId = 'neon-circuit'): BuiltTrack {
  switch (id) {
    case 'neon-circuit':
    default:
      return NEON_CIRCUIT;
  }
}
