import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Object3D,
  Vector2,
} from 'three';
import type { BuiltTrack, TimeOfDay } from '@turbo-rush/shared';
import type { GraphicsPreset } from '../../stores/useSettingsStore';
import { getBarkPbrSet, getFoliageTexture } from '../assets/pbrTextures';

interface FoliagePlacement {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  rotY: number;
  tint: string;
}

/**
 * Builds a volumetric 3-plane crossed botanical foliage cluster (0°, 60°, 120°)
 * with outward-tilted canopy normals so every tree catches directional moonlight/sunlight
 * naturally from all 360 degrees without looking flat or cone-like!
 */
function createStarCardGeometry(width = 1, height = 1, planes = 3): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let p = 0; p < planes; p++) {
    const a = (p / planes) * Math.PI;
    const ca = Math.cos(a) * (width * 0.5);
    const sa = Math.sin(a) * (width * 0.5);
    const base = p * 4;

    // Quad from y = 0 (ground/base) to y = height (crown top)
    positions.push(-ca, 0, -sa, ca, 0, sa, -ca, height, -sa, ca, height, sa);
    // Soft upward-biased spherical canopy normals prevent harsh dark plane seams!
    normals.push(-ca * 0.4, 0.78, -sa * 0.4, ca * 0.4, 0.78, sa * 0.4, -ca * 0.25, 0.94, -sa * 0.25, ca * 0.25, 0.94, sa * 0.25);
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Multi-species instanced Japanese mountain forest & roadside undergrowth:
 * - Tall Sugi Japanese Cedar trees (layered botanical bough cards + textured bark trunks)
 * - Japanese Black Pines (Akamatsu / Kuromatsu)
 * - Crimson & amber Autumn Momiji Maple clusters
 * - Mountain Bamboo groves
 * - Roadside ferns & tall woodland grass tufts along shoulders
 * Replaces all primitive cones/dodecahedrons while staying within ~6 instanced draw calls.
 */
export function Forest({
  track,
  preset,
  timeOfDay = 'midnight',
  densityMultiplier = 1.0,
}: {
  track: BuiltTrack;
  preset: GraphicsPreset;
  timeOfDay?: TimeOfDay;
  densityMultiplier?: number;
}) {
  const cedarRef = useRef<InstancedMesh>(null);
  const pineRef = useRef<InstancedMesh>(null);
  const mapleRef = useRef<InstancedMesh>(null);
  const bambooRef = useRef<InstancedMesh>(null);
  const fernRef = useRef<InstancedMesh>(null);
  const trunkRef = useRef<InstancedMesh>(null);

  const barkPbr = useMemo(() => getBarkPbrSet(), []);
  const cedarTex = useMemo(() => getFoliageTexture('cedar'), []);
  const pineTex = useMemo(() => getFoliageTexture('pine'), []);
  const mapleTex = useMemo(() => getFoliageTexture('maple'), []);
  const bambooTex = useMemo(() => getFoliageTexture('bamboo'), []);
  const fernTex = useMemo(() => getFoliageTexture('fern'), []);

  const starTreeGeo = useMemo(() => createStarCardGeometry(1, 1, 3), []);
  const starBushGeo = useMemo(() => createStarCardGeometry(1, 1, 2), []);

  const { cedars, pines, maples, bamboos, ferns, trunks } = useMemo(() => {
    const cedarList: FoliagePlacement[] = [];
    const pineList: FoliagePlacement[] = [];
    const mapleList: FoliagePlacement[] = [];
    const bambooList: FoliagePlacement[] = [];
    const fernList: FoliagePlacement[] = [];
    const trunkList: FoliagePlacement[] = [];

    const samples = track.samples;
    const presetFactor =
      preset === 'low' ? 0.48 : preset === 'medium' ? 0.78 : preset === 'high' ? 1.0 : 1.25;
    const effective = Math.max(0.35, Math.min(1.5, presetFactor * densityMultiplier));
    const step = Math.max(2, Math.round(4 / effective));

    const cedarPalette =
      timeOfDay === 'daylight'
        ? ['#B8D4BA', '#A4C8AA', '#C6DEC2']
        : timeOfDay === 'twilight'
          ? ['#98B2A4', '#86A298', '#A6BAA8']
          : ['#8AB09E', '#7AA292', '#9ABCA8'];
    const maplePalette = ['#F29880', '#E8806A', '#F5B878'];
    const bambooPalette = ['#B4D496', '#9CC482', '#C2DE9E'];
    const fernPalette = ['#98B884', '#84A874', '#AAC68E'];

    let seed = 48271;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let i = 0; i < samples.length; i += step) {
      const smp = samples[i];
      const baseW = track.halfWidth + 0.65;

      // Left cliffside forest (2 depth rows anchored to cliff slope elevation)
      const leftRows = preset === 'low' ? [1] : [1, 2];
      for (const row of leftRows) {
        const extraDist = row === 1 ? 4.8 + rng() * 5.5 : 13.5 + rng() * 14.0;
        const lat = baseW + extraDist;
        const x = smp.x + smp.nx * lat;
        const z = smp.z + smp.nz * lat;
        const slopeRise = row === 1 ? 5.2 + extraDist * 0.56 : 12.2 + extraDist * 0.52;
        const y = smp.y - Math.sin(smp.banking) * baseW + slopeRise - 1.2;

        const r = rng();
        const rotY = rng() * Math.PI * 2;
        if (r < 0.52) {
          const h = 11.5 + rng() * 8.5;
          const w = h * (0.58 + rng() * 0.16);
          cedarList.push({ x, y, z, scaleX: w, scaleY: h, rotY, tint: cedarPalette[Math.floor(rng() * cedarPalette.length)] });
          if (row === 1) {
            trunkList.push({ x, y: y - 0.5, z, scaleX: 0.42 + rng() * 0.2, scaleY: h * 0.62, rotY, tint: '#FFFFFF' });
          }
        } else if (r < 0.78) {
          const h = 8.5 + rng() * 5.5;
          const w = h * (0.88 + rng() * 0.2);
          pineList.push({ x, y, z, scaleX: w, scaleY: h, rotY, tint: cedarPalette[Math.floor(rng() * cedarPalette.length)] });
        } else if (r < 0.91) {
          const h = 7.2 + rng() * 4.5;
          const w = h * (0.92 + rng() * 0.18);
          mapleList.push({ x, y, z, scaleX: w, scaleY: h, rotY, tint: maplePalette[Math.floor(rng() * maplePalette.length)] });
        } else {
          const h = 8.0 + rng() * 4.8;
          const w = h * 0.68;
          bambooList.push({ x, y, z, scaleX: w, scaleY: h, rotY, tint: bambooPalette[Math.floor(rng() * bambooPalette.length)] });
        }
      }

      // Right valley forest (rising above the right guardrail from lower embankment)
      const valleyDist = 4.6 + rng() * 9.5;
      const vx = smp.x - smp.nx * (baseW + valleyDist);
      const vz = smp.z - smp.nz * (baseW + valleyDist);
      const vy = smp.y + Math.sin(smp.banking) * baseW - valleyDist * 0.72 - 1.5;
      const rv = rng();
      const vRot = rng() * Math.PI * 2;
      if (rv < 0.58) {
        const h = 13.0 + rng() * 9.0;
        cedarList.push({ x: vx, y: vy, z: vz, scaleX: h * 0.6, scaleY: h, rotY: vRot, tint: cedarPalette[Math.floor(rng() * cedarPalette.length)] });
      } else if (rv < 0.82) {
        const h = 10.5 + rng() * 5.8;
        pineList.push({ x: vx, y: vy, z: vz, scaleX: h * 0.86, scaleY: h, rotY: vRot, tint: cedarPalette[Math.floor(rng() * cedarPalette.length)] });
      } else {
        const h = 8.8 + rng() * 4.2;
        mapleList.push({ x: vx, y: vy, z: vz, scaleX: h * 0.9, scaleY: h, rotY: vRot, tint: maplePalette[Math.floor(rng() * maplePalette.length)] });
      }

      // Roadside woodland ferns & wild mountain grass tucked along both shoulders
      if (preset !== 'low' && i % (step * 2) === 0) {
        const side = rng() > 0.4 ? 1 : -1;
        const fLat = baseW + 1.05 + rng() * 1.4;
        const fx = smp.x + smp.nx * side * fLat;
        const fz = smp.z + smp.nz * side * fLat;
        const fy = smp.y - Math.sin(smp.banking) * side * baseW + (side > 0 ? 0.1 : -0.4);
        const fs = 1.6 + rng() * 1.5;
        fernList.push({
          x: fx,
          y: fy,
          z: fz,
          scaleX: fs * 1.25,
          scaleY: fs,
          rotY: rng() * Math.PI * 2,
          tint: fernPalette[Math.floor(rng() * fernPalette.length)],
        });
      }
    }

    return {
      cedars: cedarList,
      pines: pineList,
      maples: mapleList,
      bamboos: bambooList,
      ferns: fernList,
      trunks: trunkList,
    };
  }, [track, preset, timeOfDay, densityMultiplier]);

  useEffect(() => {
    const dummy = new Object3D();
    const col = new Color();

    const populate = (mesh: InstancedMesh | null, list: FoliagePlacement[], isTrunk = false) => {
      if (!mesh || list.length === 0) return;
      list.forEach((p, idx) => {
        dummy.position.set(p.x, isTrunk ? p.y + p.scaleY * 0.5 : p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scaleX, p.scaleY, p.scaleX);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        if (!isTrunk) {
          col.set(p.tint);
          mesh.setColorAt(idx, col);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    populate(cedarRef.current, cedars);
    populate(pineRef.current, pines);
    populate(mapleRef.current, maples);
    populate(bambooRef.current, bamboos);
    populate(fernRef.current, ferns);
    populate(trunkRef.current, trunks, true);
  }, [cedars, pines, maples, bamboos, ferns, trunks]);

  // Restrict expensive alpha-tested foliage shadow-map rendering strictly to Ultra preset
  const castTreeShadow = preset === 'ultra';
  const foliageSubsurface =
    timeOfDay === 'daylight' ? 0.32 : timeOfDay === 'overcast' ? 0.22 : timeOfDay === 'twilight' ? 0.14 : 0.08;

  return (
    <group>
      {/* Textured Cedar Bark Trunks */}
      {trunks.length > 0 && (
        <instancedMesh
          key={`trunks-${trunks.length}`}
          ref={trunkRef}
          args={[undefined, undefined, trunks.length]}
          castShadow={castTreeShadow}
          receiveShadow
        >
          <cylinderGeometry args={[0.26, 0.48, 1, 7]} />
          <meshStandardMaterial
            map={barkPbr.map}
            normalMap={barkPbr.normalMap}
            normalScale={new Vector2(1.1, 1.1)}
            roughness={0.94}
            metalness={0.02}
          />
        </instancedMesh>
      )}

      {/* Japanese Sugi Cedar Canopies */}
      {cedars.length > 0 && (
        <instancedMesh
          key={`cedars-${cedars.length}`}
          ref={cedarRef}
          geometry={starTreeGeo}
          args={[undefined, undefined, cedars.length]}
          castShadow={castTreeShadow}
        >
          <meshLambertMaterial
            map={cedarTex}
            alphaTest={0.44}
            emissive="#1C3326"
            emissiveIntensity={foliageSubsurface}
            side={DoubleSide}
          />
        </instancedMesh>
      )}

      {/* Japanese Black Pine Canopies */}
      {pines.length > 0 && (
        <instancedMesh
          key={`pines-${pines.length}`}
          ref={pineRef}
          geometry={starTreeGeo}
          args={[undefined, undefined, pines.length]}
          castShadow={castTreeShadow}
        >
          <meshLambertMaterial
            map={pineTex}
            alphaTest={0.44}
            emissive="#1E3524"
            emissiveIntensity={foliageSubsurface}
            side={DoubleSide}
          />
        </instancedMesh>
      )}

      {/* Autumn Momiji Japanese Maples */}
      {maples.length > 0 && (
        <instancedMesh
          key={`maples-${maples.length}`}
          ref={mapleRef}
          geometry={starTreeGeo}
          args={[undefined, undefined, maples.length]}
          castShadow={castTreeShadow}
        >
          <meshLambertMaterial
            map={mapleTex}
            alphaTest={0.44}
            emissive="#4A1A14"
            emissiveIntensity={foliageSubsurface * 1.1}
            side={DoubleSide}
          />
        </instancedMesh>
      )}

      {/* Japanese Mountain Bamboo Groves */}
      {bamboos.length > 0 && (
        <instancedMesh
          key={`bamboos-${bamboos.length}`}
          ref={bambooRef}
          geometry={starTreeGeo}
          args={[undefined, undefined, bamboos.length]}
        >
          <meshLambertMaterial map={bambooTex} alphaTest={0.42} side={DoubleSide} />
        </instancedMesh>
      )}

      {/* Roadside Woodland Ferns & Tall Grass Tufts */}
      {ferns.length > 0 && (
        <instancedMesh
          key={`ferns-${ferns.length}`}
          ref={fernRef}
          geometry={starBushGeo}
          args={[undefined, undefined, ferns.length]}
        >
          <meshLambertMaterial map={fernTex} alphaTest={0.4} side={DoubleSide} />
        </instancedMesh>
      )}
    </group>
  );
}
