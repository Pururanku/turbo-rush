import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import { nearestSample, type BuiltTrack, type TimeOfDay } from '@turbo-rush/shared';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getToonGradient3 } from '../rendering/toonMaterials';

interface TreeSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: string;
}

/**
 * Dense 3D elevation-anchored instanced Japanese mountain forest:
 * cedar/pine conifers, maple pockets, and roadside bushes planted directly
 * along each track's 3D hillside contour while staying clear of all asphalt tiers.
 */
export function Forest({
  track,
  preset,
  timeOfDay = 'midnight',
  densityMultiplier = 1,
}: {
  track: BuiltTrack;
  preset: GraphicsPreset;
  timeOfDay?: TimeOfDay;
  densityMultiplier?: number;
}) {
  const lengthScale = Math.min(2.0, Math.max(1.0, track.length / 1800));
  const baseCount =
    preset === 'low' ? 170 : preset === 'medium' ? 340 : preset === 'high' ? 540 : 740;
  const targetCount = Math.max(90, Math.round(baseCount * lengthScale * densityMultiplier));

  const trunkRef = useRef<InstancedMesh>(null);
  const tier1Ref = useRef<InstancedMesh>(null);
  const tier2Ref = useRef<InstancedMesh>(null);
  const bushRef = useRef<InstancedMesh>(null);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  const { trees, bushes } = useMemo(() => {
    const outTrees: TreeSpec[] = [];
    const outBushes: TreeSpec[] = [];
    const foliagePalette =
      timeOfDay === 'twilight'
        ? ['#243A32', '#2E4739', '#1D302A', '#6D372B', '#874D32']
        : timeOfDay === 'overcast'
          ? ['#2E4A3E', '#3A5848', '#253D34', '#7C3E32']
          : ['#1A3028', '#223C32', '#142621', '#2B4238', '#4F2826'];

    let seed = 1998;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const samples = track.samples;
    const count = samples.length;
    const minClearSq = (track.halfWidth + 5.5) ** 2;

    // Ribbon-anchored tree scattering follows any 3D elevation profile cleanly!
    let attempts = 0;
    while (outTrees.length < targetCount && attempts < targetCount * 6) {
      attempts++;
      const idx = Math.floor(rng() * count);
      const smp = samples[idx];
      const side = rng() > 0.42 ? 1 : -1; // slightly denser on uphill cliffside
      const lateralMag = track.halfWidth + 6.5 + Math.pow(rng(), 1.35) * 44;
      const x = smp.x + smp.nx * side * lateralMag;
      const z = smp.z + smp.nz * side * lateralMag;

      // Ensure tree never clips into an adjacent road segment horizontally
      const near = nearestSample(track, x, z);
      if (near.distSq < minClearSq) continue;

      const distFromEdge = Math.max(0, lateralMag - track.halfWidth);
      const slopeOffset =
        side > 0
          ? Math.min(20, 1.4 + distFromEdge * 0.45)
          : Math.max(-24, -1.0 - distFromEdge * 0.65);
      const scale = 0.78 + rng() * 1.15;

      outTrees.push({
        x,
        y: smp.y + slopeOffset - 2.6,
        z,
        scale,
        rotY: rng() * Math.PI * 2,
        tint: foliagePalette[Math.floor(rng() * foliagePalette.length)],
      });
    }

    // Roadside foliage bushes hugging just outside guardrails at exact road elevation
    const bushStep = Math.max(
      6,
      Math.round((preset === 'low' ? 24 : 13) / track.sampleSpacing),
    );
    for (let i = 0; i < count; i += bushStep) {
      const smp = samples[i];
      const side = i % 2 === 0 ? 1 : -1;
      const lat = side * (track.halfWidth + 2.4 + rng() * 2.2);
      outBushes.push({
        x: smp.x + smp.nx * lat,
        y: smp.y - Math.sin(smp.banking) * lat + (side > 0 ? 0.55 : -0.45),
        z: smp.z + smp.nz * lat,
        scale: 0.75 + rng() * 0.85,
        rotY: rng() * Math.PI * 2,
        tint: foliagePalette[Math.floor(rng() * 3)],
      });
    }

    return { trees: outTrees, bushes: outBushes };
  }, [track, targetCount, preset, timeOfDay]);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();

    trees.forEach((t, i) => {
      dummy.position.set(t.x, t.y + 4.0 * t.scale, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 8.0 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.15, t.scale * 1.1, t.scale * 1.15);
      dummy.updateMatrix();
      tier1Ref.current?.setMatrixAt(i, dummy.matrix);
      color.set(t.tint);
      tier1Ref.current?.setColorAt(i, color);

      dummy.position.set(t.x, t.y + 12.2 * t.scale, t.z);
      dummy.scale.set(t.scale * 0.82, t.scale * 0.95, t.scale * 0.82);
      dummy.updateMatrix();
      tier2Ref.current?.setMatrixAt(i, dummy.matrix);
      color.set(t.tint).multiplyScalar(1.12);
      tier2Ref.current?.setColorAt(i, color);
    });

    bushes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.scale * 1.3, b.scale * 0.85, b.scale * 1.3);
      dummy.updateMatrix();
      bushRef.current?.setMatrixAt(i, dummy.matrix);
      color.set(b.tint);
      bushRef.current?.setColorAt(i, color);
    });

    [trunkRef, tier1Ref, tier2Ref, bushRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      }
    });
  }, [trees, bushes]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.32, 0.55, 8.6, 6]} />
        <meshToonMaterial color="#3A2D25" gradientMap={gradient3} />
      </instancedMesh>
      <instancedMesh ref={tier1Ref} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[3.4, 7.6, 7]} />
        <meshToonMaterial gradientMap={gradient3} />
      </instancedMesh>
      <instancedMesh ref={tier2Ref} args={[undefined, undefined, trees.length]}>
        <coneGeometry args={[2.5, 6.8, 7]} />
        <meshToonMaterial gradientMap={gradient3} />
      </instancedMesh>
      <instancedMesh ref={bushRef} args={[undefined, undefined, bushes.length]}>
        <dodecahedronGeometry args={[1.15, 0]} />
        <meshToonMaterial gradientMap={gradient3} />
      </instancedMesh>
    </group>
  );
}
