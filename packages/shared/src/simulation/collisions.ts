import { CAR_RADIUS } from '../constants/game';
import type { CarState } from '../types/race';

export interface CollidableCar {
  id: string;
  state: CarState;
  mass: number;
  active: boolean;
}

const CAR_COLLISION_RESTITUTION = 0.3;
const MIN_DIST = CAR_RADIUS * 2;

export function resolveCarCollisions(cars: CollidableCar[]): string[] {
  const collided = new Set<string>();
  const n = cars.length;

  for (let i = 0; i < n; i++) {
    const a = cars[i];
    if (!a.active) continue;
    for (let j = i + 1; j < n; j++) {
      const b = cars[j];
      if (!b.active) continue;

      const dy = Math.abs(b.state.y - a.state.y);
      if (dy > 2.6) continue;

      const dx = b.state.x - a.state.x;
      const dz = b.state.z - a.state.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= MIN_DIST * MIN_DIST) continue;

      const dist = Math.sqrt(distSq);
      let nx = 1;
      let nz = 0;
      if (dist > 1e-4) {
        nx = dx / dist;
        nz = dz / dist;
      }

      const overlap = MIN_DIST - dist;
      const invMassA = 1 / a.mass;
      const invMassB = 1 / b.mass;
      const totalInvMass = invMassA + invMassB;

      // Mass-weighted positional separation
      const sepA = overlap * (invMassA / totalInvMass);
      const sepB = overlap * (invMassB / totalInvMass);
      a.state.x -= nx * sepA;
      a.state.z -= nz * sepA;
      b.state.x += nx * sepB;
      b.state.z += nz * sepB;

      // Relative velocity along collision normal
      const rvx = b.state.vx - a.state.vx;
      const rvz = b.state.vz - a.state.vz;
      const velAlongNormal = rvx * nx + rvz * nz;

      if (velAlongNormal < 0) {
        const jImpulse =
          (-(1 + CAR_COLLISION_RESTITUTION) * velAlongNormal) / totalInvMass;
        const ix = jImpulse * nx;
        const iz = jImpulse * nz;
        a.state.vx -= ix * invMassA;
        a.state.vz -= iz * invMassA;
        b.state.vx += ix * invMassB;
        b.state.vz += iz * invMassB;
      }

      collided.add(a.id);
      collided.add(b.id);
    }
  }

  return Array.from(collided);
}
