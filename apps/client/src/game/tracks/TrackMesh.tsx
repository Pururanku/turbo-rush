import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Euler } from 'three';
import type { BuiltTrack, TimeOfDay, WeatherType } from '@turbo-rush/shared';
import { getToonGradient3 } from '../rendering/toonMaterials';
import {
  getAsphaltTexture,
  getRetainingWallTexture,
  getStartLineTexture,
} from './textures';

/**
 * Builds the 3D elevated mountain road ribbon (with cross-slope banking),
 * seamless retaining walls, forested cliffside slopes, valley embankments,
 * sloped checkered start/finish timing lines, and panoramic mountain silhouettes.
 * Matches the authoritative shared 3D road profile 1:1.
 */
export function TrackMesh({
  track,
  timeOfDay = 'midnight',
  weather = 'clear',
}: {
  track: BuiltTrack;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
}) {
  const {
    roadGeo,
    cliffGeo,
    valleyGeo,
    startMarker,
    finishMarker,
    bounds,
  } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const halfW = track.halfWidth;
    const ringVerts = track.isClosed ? count + 1 : count;
    const segCount = track.isClosed ? count : count - 1;

    // 1. 3D Road ribbon matching exact physics elevation + banking
    const roadPositions = new Float32Array(ringVerts * 2 * 3);
    const roadUvs = new Float32Array(ringVerts * 2 * 2);
    const roadIndices: number[] = [];

    // 2. Left mountain cliffside slope rising seamlessly from left road shoulder
    const cliffPositions = new Float32Array(ringVerts * 3 * 3);
    const cliffUvs = new Float32Array(ringVerts * 3 * 2);
    const cliffIndices: number[] = [];

    // 3. Right valley embankment dropping smoothly from right shoulder
    const valleyPositions = new Float32Array(ringVerts * 2 * 3);
    const valleyIndices: number[] = [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < ringVerts; i++) {
      const smp = samples[i % count];
      if (smp.x < minX) minX = smp.x;
      if (smp.x > maxX) maxX = smp.x;
      if (smp.y < minY) minY = smp.y;
      if (smp.y > maxY) maxY = smp.y;
      if (smp.z < minZ) minZ = smp.z;
      if (smp.z > maxZ) maxZ = smp.z;

      const vCoord = (i * track.sampleSpacing) / 14;
      const roadW = halfW + 0.6;
      const bankDrop = Math.sin(smp.banking) * roadW;

      // Exact physics surface height at left (+roadW) and right (-roadW) edges
      const lx = smp.x + smp.nx * roadW;
      const ly = smp.y - bankDrop;
      const lz = smp.z + smp.nz * roadW;

      const rx = smp.x - smp.nx * roadW;
      const ry = smp.y + bankDrop;
      const rz = smp.z - smp.nz * roadW;

      const vi = i * 2;
      roadPositions[vi * 3] = lx;
      roadPositions[vi * 3 + 1] = ly;
      roadPositions[vi * 3 + 2] = lz;
      roadPositions[(vi + 1) * 3] = rx;
      roadPositions[(vi + 1) * 3 + 1] = ry;
      roadPositions[(vi + 1) * 3 + 2] = rz;

      roadUvs[vi * 2] = 0;
      roadUvs[vi * 2 + 1] = vCoord;
      roadUvs[(vi + 1) * 2] = 1;
      roadUvs[(vi + 1) * 2 + 1] = vCoord;

      // Left cliffside strip anchored to exact road elevation ly
      const phase = (i / Math.max(1, count)) * Math.PI * 2;
      const ridgeH = 20 + Math.sin(phase * 5) * 7 + Math.cos(phase * 9) * 4;
      const ci = i * 3;
      cliffPositions[ci * 3] = lx;
      cliffPositions[ci * 3 + 1] = ly - 0.06;
      cliffPositions[ci * 3 + 2] = lz;
      cliffUvs[ci * 2] = 0;
      cliffUvs[ci * 2 + 1] = vCoord;

      cliffPositions[(ci + 1) * 3] = smp.x + smp.nx * (roadW + 2.6);
      cliffPositions[(ci + 1) * 3 + 1] = ly + 3.8;
      cliffPositions[(ci + 1) * 3 + 2] = smp.z + smp.nz * (roadW + 2.6);
      cliffUvs[(ci + 1) * 2] = 0.3;
      cliffUvs[(ci + 1) * 2 + 1] = vCoord;

      cliffPositions[(ci + 2) * 3] = smp.x + smp.nx * (roadW + 24);
      cliffPositions[(ci + 2) * 3 + 1] = ly + ridgeH;
      cliffPositions[(ci + 2) * 3 + 2] = smp.z + smp.nz * (roadW + 24);
      cliffUvs[(ci + 2) * 2] = 1;
      cliffUvs[(ci + 2) * 2 + 1] = vCoord;

      // Right valley embankment anchored to exact road elevation ry
      valleyPositions[vi * 3] = rx;
      valleyPositions[vi * 3 + 1] = ry - 0.06;
      valleyPositions[vi * 3 + 2] = rz;
      valleyPositions[(vi + 1) * 3] = smp.x - smp.nx * (roadW + 28);
      valleyPositions[(vi + 1) * 3 + 1] = ry - 24;
      valleyPositions[(vi + 1) * 3 + 2] = smp.z - smp.nz * (roadW + 28);

      if (i < segCount) {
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

    const g0 = track.checkpoints[0];
    const startRot = new Euler(-g0.pitch, Math.atan2(g0.htx, g0.htz), 0, 'YXZ');

    const gEnd = track.checkpoints[track.checkpoints.length - 1];
    const finishRot = !track.isClosed
      ? new Euler(-gEnd.pitch, Math.atan2(gEnd.htx, gEnd.htz), 0, 'YXZ')
      : null;

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const radius = Math.max(420, Math.hypot(maxX - minX, maxZ - minZ) * 0.62);

    return {
      roadGeo: rGeo,
      cliffGeo: cGeo,
      valleyGeo: vGeo,
      startMarker: {
        pos: [g0.x, g0.y + 0.04, g0.z] as [number, number, number],
        rot: startRot,
      },
      finishMarker:
        finishRot && !track.isClosed
          ? {
              pos: [gEnd.x, gEnd.y + 0.04, gEnd.z] as [number, number, number],
              rot: finishRot,
            }
          : null,
      bounds: { cx, cz, minY, maxY, radius },
    };
  }, [track]);

  const asphalt = useMemo(() => getAsphaltTexture(), []);
  const startTex = useMemo(() => getStartLineTexture(), []);
  const wallTex = useMemo(() => getRetainingWallTexture(), []);
  const gradient3 = useMemo(() => getToonGradient3(), []);

  // Layered distant Kuroyama mountain range peaks encircling the entire course
  const distantPeaks = useMemo(() => {
    const peaks: { x: number; y: number; z: number; r: number; h: number; shade: string }[] = [];
    const ringColors =
      timeOfDay === 'twilight'
        ? ['#231F3A', '#1B1A30']
        : timeOfDay === 'overcast'
          ? ['#2B3B3A', '#374847']
          : ['#121D30', '#18253C'];

    const baseFloor = bounds.minY - 55;
    const peakMinH = Math.max(150, bounds.maxY - bounds.minY + 140);

    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const dist = bounds.radius + (i % 2 === 0 ? 220 : 380);
      const h = peakMinH + ((i * 53) % 180);
      peaks.push({
        x: bounds.cx + Math.cos(a) * dist,
        y: baseFloor + h / 2,
        z: bounds.cz + Math.sin(a) * dist,
        r: 180 + ((i * 37) % 130),
        h,
        shade: ringColors[i % 2],
      });
    }
    return peaks;
  }, [timeOfDay, bounds]);

  const isWet = weather === 'light-rain' || weather === 'heavy-rain';
  const isSnow = weather === 'snow';
  const roadRoughness =
    weather === 'heavy-rain' ? 0.24 : weather === 'light-rain' ? 0.38 : isSnow ? 0.68 : 0.82;
  const roadMetalness =
    weather === 'heavy-rain' ? 0.42 : weather === 'light-rain' ? 0.28 : isSnow ? 0.14 : 0.08;
  const roadTint =
    weather === 'heavy-rain'
      ? '#AEBCD2'
      : weather === 'light-rain'
        ? '#C5D0E0'
        : isSnow
          ? '#DCE5F2'
          : '#FFFFFF';

  const valleyColor = isSnow
    ? '#42525E'
    : timeOfDay === 'overcast'
      ? '#24352C'
      : timeOfDay === 'twilight'
        ? '#1E2926'
        : '#16231F';
  const groundColor = isSnow
    ? '#2C3844'
    : timeOfDay === 'overcast'
      ? '#1F2D27'
      : timeOfDay === 'twilight'
        ? '#171C24'
        : '#101820';

  return (
    <group>
      {/* Mountain basin floor safely below the lowest road elevation */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[bounds.cx, bounds.minY - 42, bounds.cz]}
        receiveShadow
      >
        <planeGeometry args={[bounds.radius * 5.2, bounds.radius * 5.2]} />
        <meshToonMaterial color={groundColor} gradientMap={gradient3} />
      </mesh>

      {/* Main 3D elevated asphalt road */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={asphalt}
          color={roadTint}
          roughness={roadRoughness}
          metalness={roadMetalness}
        />
      </mesh>

      {/* Sloped mountain cliffside with retaining wall base */}
      <mesh geometry={cliffGeo} receiveShadow>
        <meshToonMaterial
          map={wallTex}
          color={
            isSnow
              ? '#8596A8'
              : isWet
                ? '#3C4748'
                : timeOfDay === 'overcast'
                  ? '#6D7770'
                  : '#4C5852'
          }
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

      {/* Checkered Start (or Start/Finish on circuit) timing strip aligned to road slope */}
      <group position={startMarker.pos} rotation={startMarker.rot}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[track.halfWidth * 1.96, 5.0]} />
          <meshStandardMaterial map={startTex} roughness={0.78} />
        </mesh>
      </group>

      {/* Point-to-point Finish timing strip */}
      {finishMarker && (
        <group position={finishMarker.pos} rotation={finishMarker.rot}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[track.halfWidth * 1.96, 5.5]} />
            <meshStandardMaterial map={startTex} roughness={0.78} />
          </mesh>
        </group>
      )}

      {/* Layered distant mountain silhouettes */}
      {distantPeaks.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y, p.z]}>
          <coneGeometry args={[p.r, p.h, 6]} />
          <meshToonMaterial color={p.shade} gradientMap={gradient3} />
        </mesh>
      ))}
    </group>
  );
}
