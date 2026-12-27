import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import type { BuiltTrack, TimeOfDay } from '@turbo-rush/shared';
import { getToonGradient3 } from '../rendering/toonMaterials';
import {
  getAsphaltTexture,
  getRetainingWallTexture,
  getStartLineTexture,
} from './textures';

/**
 * Builds the Kuroyama Mountain Pass road ribbon, seamless concrete shoulders,
 * sloped mountainside cliffs, valley drop-off embankments, and layered distant peaks.
 * The drivable road surface stays strictly at y=0 to match server physics 1:1.
 */
export function TrackMesh({
  track,
  timeOfDay = 'midnight',
}: {
  track: BuiltTrack;
  timeOfDay?: TimeOfDay;
}) {
  const { roadGeo, cliffGeo, valleyGeo, startPos, startYaw } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const halfW = track.halfWidth;

    // 1. Road ribbon (exact y=0 matching physics width + narrow shoulder apron)
    const roadPositions = new Float32Array((count + 1) * 2 * 3);
    const roadUvs = new Float32Array((count + 1) * 2 * 2);
    const roadIndices: number[] = [];

    // 2. Left mountain cliffside slope rising seamlessly from left road shoulder
    const cliffPositions = new Float32Array((count + 1) * 3 * 3);
    const cliffUvs = new Float32Array((count + 1) * 3 * 2);
    const cliffIndices: number[] = [];

    // 3. Right valley embankment dropping smoothly from right shoulder
    const valleyPositions = new Float32Array((count + 1) * 2 * 3);
    const valleyIndices: number[] = [];

    for (let i = 0; i <= count; i++) {
      const smp = samples[i % count];
      const vCoord = (i * track.sampleSpacing) / 14;
      const roadW = halfW + 0.6;

      // Road vertices
      const lx = smp.x + smp.nx * roadW;
      const lz = smp.z + smp.nz * roadW;
      const rx = smp.x - smp.nx * roadW;
      const rz = smp.z - smp.nz * roadW;

      const vi = i * 2;
      roadPositions[vi * 3] = lx;
      roadPositions[vi * 3 + 1] = 0.0;
      roadPositions[vi * 3 + 2] = lz;
      roadPositions[(vi + 1) * 3] = rx;
      roadPositions[(vi + 1) * 3 + 1] = 0.0;
      roadPositions[(vi + 1) * 3 + 2] = rz;

      roadUvs[vi * 2] = 0;
      roadUvs[vi * 2 + 1] = vCoord;
      roadUvs[(vi + 1) * 2] = 1;
      roadUvs[(vi + 1) * 2 + 1] = vCoord;

      // Cliffside strip: base at road shoulder -> mid retaining ridge (+4.5m) -> forested ridge (+24..38m)
      const angle = (i / count) * Math.PI * 2;
      const ridgeH = 22 + Math.sin(angle * 5) * 9 + Math.cos(angle * 9) * 5;
      const ci = i * 3;
      // v0: road left edge
      cliffPositions[ci * 3] = lx;
      cliffPositions[ci * 3 + 1] = -0.05;
      cliffPositions[ci * 3 + 2] = lz;
      cliffUvs[ci * 2] = 0;
      cliffUvs[ci * 2 + 1] = vCoord;
      // v1: retaining wall lip (+2.6m out, +3.6m up)
      cliffPositions[(ci + 1) * 3] = smp.x + smp.nx * (roadW + 2.6);
      cliffPositions[(ci + 1) * 3 + 1] = 3.8;
      cliffPositions[(ci + 1) * 3 + 2] = smp.z + smp.nz * (roadW + 2.6);
      cliffUvs[(ci + 1) * 2] = 0.3;
      cliffUvs[(ci + 1) * 2 + 1] = vCoord;
      // v2: high mountain slope (+30m out, +ridgeH up)
      cliffPositions[(ci + 2) * 3] = smp.x + smp.nx * (roadW + 30);
      cliffPositions[(ci + 2) * 3 + 1] = ridgeH;
      cliffPositions[(ci + 2) * 3 + 2] = smp.z + smp.nz * (roadW + 30);
      cliffUvs[(ci + 2) * 2] = 1;
      cliffUvs[(ci + 2) * 2 + 1] = vCoord;

      // Valley drop-off embankment on right side
      valleyPositions[vi * 3] = rx;
      valleyPositions[vi * 3 + 1] = -0.05;
      valleyPositions[vi * 3 + 2] = rz;
      valleyPositions[(vi + 1) * 3] = smp.x - smp.nx * (roadW + 26);
      valleyPositions[(vi + 1) * 3 + 1] = -14;
      valleyPositions[(vi + 1) * 3 + 2] = smp.z - smp.nz * (roadW + 26);

      if (i < count) {
        roadIndices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);

        const c0 = ci;
        const c1 = ci + 1;
        const c2 = ci + 2;
        const n0 = ci + 3;
        const n1 = ci + 4;
        const n2 = ci + 5;
        cliffIndices.push(c0, n0, c1, c1, n0, n1, c1, n1, c2, c2, n1, n2);

        valleyIndices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      }
    }

    const rGeo = new BufferGeometry();
    rGeo.setAttribute('position', new BufferAttribute(roadPositions, 3));
    rGeo.setAttribute('uv', new BufferAttribute(roadUvs, 2));
    rGeo.setIndex(roadIndices);
    rGeo.computeVertexNormals();

    const cGeo = new BufferGeometry();
    cGeo.setAttribute('position', new BufferAttribute(cliffPositions, 3));
    cGeo.setAttribute('uv', new BufferAttribute(cliffUvs, 2));
    cGeo.setIndex(cliffIndices);
    cGeo.computeVertexNormals();

    const vGeo = new BufferGeometry();
    vGeo.setAttribute('position', new BufferAttribute(valleyPositions, 3));
    vGeo.setIndex(valleyIndices);
    vGeo.computeVertexNormals();

    const s0 = samples[0];
    return {
      roadGeo: rGeo,
      cliffGeo: cGeo,
      valleyGeo: vGeo,
      startPos: [s0.x, 0.02, s0.z] as [number, number, number],
      startYaw: Math.atan2(s0.tx, s0.tz),
    };
  }, [track]);

  const asphalt = useMemo(() => getAsphaltTexture(), []);
  const startTex = useMemo(() => getStartLineTexture(), []);
  const wallTex = useMemo(() => getRetainingWallTexture(), []);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  // Layered distant Kuroyama mountain range peaks encircling the circuit
  const distantPeaks = useMemo(() => {
    const peaks: { x: number; z: number; r: number; h: number; shade: string }[] = [];
    const ringColors =
      timeOfDay === 'twilight'
        ? ['#231F3A', '#1B1A30']
        : timeOfDay === 'overcast'
          ? ['#2B3B3A', '#374847']
          : ['#121D30', '#18253C'];

    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const dist = i % 2 === 0 ? 540 : 680;
      const cx = 0;
      const cz = -150;
      peaks.push({
        x: cx + Math.cos(a) * dist,
        z: cz + Math.sin(a) * dist,
        r: 130 + ((i * 29) % 90),
        h: 115 + ((i * 47) % 130),
        shade: ringColors[i % 2],
      });
    }
    return peaks;
  }, [timeOfDay]);

  const valleyColor =
    timeOfDay === 'overcast' ? '#24352C' : timeOfDay === 'twilight' ? '#1E2926' : '#16231F';
  const groundColor =
    timeOfDay === 'overcast' ? '#1F2D27' : timeOfDay === 'twilight' ? '#171C24' : '#101820';

  return (
    <group>
      {/* Mountain basin ground plane well below road elevation */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -6.5, -150]} receiveShadow>
        <planeGeometry args={[2400, 2400]} />
        <meshToonMaterial color={groundColor} gradientMap={gradient3} />
      </mesh>

      {/* Main Kuroyama Mountain Pass asphalt road */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={asphalt}
          roughness={0.82}
          metalness={0.08}
        />
      </mesh>

      {/* Sloped mountain cliffside with retaining wall base */}
      <mesh geometry={cliffGeo} receiveShadow>
        <meshToonMaterial
          map={wallTex}
          color={timeOfDay === 'overcast' ? '#6D7770' : '#4C5852'}
          gradientMap={gradient3}
          side={DoubleSide}
        />
      </mesh>

      {/* Valley forest embankment */}
      <mesh geometry={valleyGeo} receiveShadow>
        <meshToonMaterial
          color={valleyColor}
          gradientMap={gradient3}
          side={DoubleSide}
        />
      </mesh>

      {/* Checkered start/finish timing line */}
      <mesh position={startPos} rotation={[-Math.PI / 2, 0, startYaw]}>
        <planeGeometry args={[track.halfWidth * 1.96, 5.0]} />
        <meshStandardMaterial map={startTex} roughness={0.78} />
      </mesh>

      {/* Layered distant mountain silhouettes */}
      {distantPeaks.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.h / 2 - 22, p.z]}>
          <coneGeometry args={[p.r, p.h, 6]} />
          <meshToonMaterial color={p.shade} gradientMap={gradient3} />
        </mesh>
      ))}
    </group>
  );
}
