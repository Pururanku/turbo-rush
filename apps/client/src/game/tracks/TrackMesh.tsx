import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Euler, Vector2 } from 'three';
import type { BuiltTrack, TimeOfDay, WeatherType } from '@turbo-rush/shared';
import {
  getAsphaltPbrSet,
  getCliffPbrSet,
  getForestTerrainPbrSet,
} from '../assets/pbrTextures';
import { getStartLineTexture } from './textures';

/** Deterministic layered ridge-noise for natural organic Japanese mountain silhouettes */
function mountainRidgeHeight(angle: number, seed: number): number {
  const s1 = Math.sin(angle * 3 + seed) * 0.42;
  const s2 = Math.sin(angle * 7 - seed * 1.7) * 0.28;
  const s3 = Math.cos(angle * 13 + seed * 2.3) * 0.16;
  const s4 = Math.sin(angle * 23 - seed * 0.9) * 0.08;
  const s5 = Math.cos(angle * 37 + seed * 3.1) * 0.04;
  // Sharpen ridges softly like volcanic mountain ranges (e.g. Mt. Haruna / Akagi)
  const raw = 0.5 + (s1 + s2 + s3 + s4 + s5) * 0.58;
  return Math.max(0.08, Math.pow(Math.max(0.05, raw), 1.18));
}

/** Build a continuous sculpted 360-degree mountain horizon ring (replaces 6-sided cone peaks!) */
function buildMountainRingGeo(
  cx: number,
  cz: number,
  baseY: number,
  innerRadius: number,
  outerRadius: number,
  maxHeight: number,
  seed: number,
): BufferGeometry {
  const segs = 128;
  const rings = 4; // 0: inner foot, 1: mid-slope, 2: crest, 3: outer back-slope
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const rt = r / (rings - 1);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const hPeak = mountainRidgeHeight(a, seed) * maxHeight;
      const jitter = Math.sin(a * 19 + r * 2.1 + seed) * 14;
      const radius =
        r === 0
          ? innerRadius + jitter * 0.4
          : r === 1
            ? innerRadius + (outerRadius - innerRadius) * 0.34 + jitter * 0.5
            : r === 2
              ? innerRadius + (outerRadius - innerRadius) * 0.62 + jitter * 0.3
              : outerRadius;

      const y =
        r === 0
          ? baseY - 18
          : r === 1
            ? baseY + hPeak * 0.52 + Math.cos(a * 11 + seed) * 14
            : r === 2
              ? baseY + hPeak
              : baseY - 26;

      positions.push(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius);
      uvs.push((i / segs) * 24, rt * 3);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < segs; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-detail semi-realistic PBR 3D mountain road, stratified retaining-wall rock cliffs,
 * forested valley slopes, wet-puddle asphalt reflections, and organic layered mountain ranges.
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
    nearRangeGeo,
    farRangeGeo,
    startMarker,
    finishMarker,
    bounds,
  } = useMemo(() => {
    const samples = track.samples;
    const count = samples.length;
    const halfW = track.halfWidth;
    const ringVerts = track.isClosed ? count + 1 : count;
    const segCount = track.isClosed ? count : count - 1;

    // 1. 3D PBR Road ribbon matching exact physics elevation + banking
    const roadPositions = new Float32Array(ringVerts * 2 * 3);
    const roadUvs = new Float32Array(ringVerts * 2 * 2);
    const roadIndices: number[] = [];

    // 2. Sculpted 5-tier left mountain cliffside (retaining wall -> rock shelf -> craggy slope -> forested ridge)
    const cliffCols = 5;
    const cliffPositions = new Float32Array(ringVerts * cliffCols * 3);
    const cliffUvs = new Float32Array(ringVerts * cliffCols * 2);
    const cliffIndices: number[] = [];

    // 3. Sculpted 4-tier right valley forest embankment dropping organically down the mountain
    const valleyCols = 4;
    const valleyPositions = new Float32Array(ringVerts * valleyCols * 3);
    const valleyUvs = new Float32Array(ringVerts * valleyCols * 2);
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
      const roadW = halfW + 0.65;
      const bankDrop = Math.sin(smp.banking) * roadW;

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

      // Multi-frequency organic mountain cliff height undulations
      const phase = (i / Math.max(1, count)) * Math.PI * 2;
      const crag1 = Math.sin(phase * 7) * 3.8 + Math.cos(phase * 15) * 1.9;
      const crag2 = Math.cos(phase * 11) * 6.5 + Math.sin(phase * 23) * 2.8;
      const ridgeH = 26 + crag2 + Math.sin(phase * 4) * 8;

      const ci = i * cliffCols;
      const cliffStations: [number, number, number][] = [
        [roadW - 0.05, ly - 0.08, 0.0], // anchored flush to road shoulder
        [roadW + 1.35, ly + 3.4 + Math.sin(phase * 19) * 0.35, 0.28], // retaining wall crown
        [roadW + 5.8, ly + 9.2 + crag1 * 0.6, 0.52], // rocky mid-cliff crag
        [roadW + 14.5, ly + 17.5 + crag1 + crag2 * 0.35, 0.76], // upper mossy slope
        [roadW + 32.0, ly + ridgeH, 1.0], // forested mountainside crest
      ];
      for (let c = 0; c < cliffCols; c++) {
        const [lat, yPos, uVal] = cliffStations[c];
        cliffPositions[(ci + c) * 3] = smp.x + smp.nx * lat;
        cliffPositions[(ci + c) * 3 + 1] = yPos;
        cliffPositions[(ci + c) * 3 + 2] = smp.z + smp.nz * lat;
        cliffUvs[(ci + c) * 2] = uVal;
        cliffUvs[(ci + c) * 2 + 1] = vCoord * 0.65;
      }

      // Organic 4-tier right valley drop-off with shoulder berm & forested slopes
      const vi4 = i * valleyCols;
      const valleyStations: [number, number, number][] = [
        [roadW - 0.05, ry - 0.06, 0.0],
        [roadW + 2.4, ry - 1.15 - Math.abs(Math.sin(phase * 13)) * 0.45, 0.16],
        [roadW + 11.5, ry - 9.8 + Math.sin(phase * 9) * 2.2, 0.52],
        [roadW + 36.0, ry - 32.0 + Math.cos(phase * 6) * 4.5, 1.0],
      ];
      for (let k = 0; k < valleyCols; k++) {
        const [lat, yPos, uVal] = valleyStations[k];
        valleyPositions[(vi4 + k) * 3] = smp.x - smp.nx * lat;
        valleyPositions[(vi4 + k) * 3 + 1] = yPos;
        valleyPositions[(vi4 + k) * 3 + 2] = smp.z - smp.nz * lat;
        valleyUvs[(vi4 + k) * 2] = uVal * 3.0;
        valleyUvs[(vi4 + k) * 2 + 1] = vCoord * 0.85;
      }

      if (i < segCount) {
        roadIndices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);

        for (let c = 0; c < cliffCols - 1; c++) {
          const a = ci + c;
          const b = a + 1;
          const nA = ci + cliffCols + c;
          const nB = nA + 1;
          cliffIndices.push(a, nA, b, b, nA, nB);
        }

        for (let k = 0; k < valleyCols - 1; k++) {
          const a = vi4 + k;
          const b = a + 1;
          const nA = vi4 + valleyCols + k;
          const nB = nA + 1;
          valleyIndices.push(a, b, nA, b, nB, nA);
        }
      }
    }

    const rGeo = new BufferGeometry();
    rGeo.setAttribute('position', new BufferAttribute(roadPositions, 3));
    rGeo.setAttribute('uv', new BufferAttribute(roadUvs, 2));
    rGeo.setAttribute('uv2', new BufferAttribute(roadUvs.slice(), 2));
    rGeo.setIndex(roadIndices);
    rGeo.computeVertexNormals();

    const cGeo = new BufferGeometry();
    cGeo.setAttribute('position', new BufferAttribute(cliffPositions, 3));
    cGeo.setAttribute('uv', new BufferAttribute(cliffUvs, 2));
    cGeo.setIndex(cliffIndices);
    cGeo.computeVertexNormals();

    const vGeo = new BufferGeometry();
    vGeo.setAttribute('position', new BufferAttribute(valleyPositions, 3));
    vGeo.setAttribute('uv', new BufferAttribute(valleyUvs, 2));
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
    const baseFloor = minY - 58;
    const elevSpan = Math.max(180, maxY - minY + 145);

    const nearRange = buildMountainRingGeo(
      cx,
      cz,
      baseFloor,
      radius + 110,
      radius + 380,
      elevSpan * 1.12,
      1.3,
    );
    const farRange = buildMountainRingGeo(
      cx,
      cz,
      baseFloor - 15,
      radius + 340,
      radius + 780,
      elevSpan * 1.72,
      4.1,
    );

    return {
      roadGeo: rGeo,
      cliffGeo: cGeo,
      valleyGeo: vGeo,
      nearRangeGeo: nearRange,
      farRangeGeo: farRange,
      startMarker: {
        pos: [g0.x, g0.y + 0.045, g0.z] as [number, number, number],
        rot: startRot,
      },
      finishMarker:
        finishRot && !track.isClosed
          ? {
              pos: [gEnd.x, gEnd.y + 0.045, gEnd.z] as [number, number, number],
              rot: finishRot,
            }
          : null,
      bounds: { cx, cz, minY, maxY, radius },
    };
  }, [track]);

  const asphaltPbr = useMemo(() => getAsphaltPbrSet(8), []);
  const cliffPbr = useMemo(() => getCliffPbrSet(4), []);
  const valleyPbr = useMemo(() => getForestTerrainPbrSet([4, 4]), []);
  const basinPbr = useMemo(() => getForestTerrainPbrSet([36, 36]), []);
  const startTex = useMemo(() => getStartLineTexture(), []);

  const isWet = weather === 'light-rain' || weather === 'heavy-rain';
  const isSnow = weather === 'snow';

  // Wet asphalt dynamically swaps to puddle-masked roughness map so puddles mirror headlights & sky!
  const roadRoughnessMap = isWet ? asphaltPbr.wetRoughnessMap : asphaltPbr.roughnessMap;
  const roadRoughness =
    weather === 'heavy-rain' ? 0.55 : weather === 'light-rain' ? 0.72 : isSnow ? 0.88 : 0.96;
  const roadMetalness =
    weather === 'heavy-rain' ? 0.24 : weather === 'light-rain' ? 0.16 : isSnow ? 0.06 : 0.04;
  const roadEnvIntensity =
    weather === 'heavy-rain' ? 1.85 : weather === 'light-rain' ? 1.35 : 0.65;
  const roadTint =
    weather === 'heavy-rain'
      ? '#9BAEC8'
      : weather === 'light-rain'
        ? '#B8C6D8'
        : isSnow
          ? '#D6E2F0'
          : '#FFFFFF';

  const cliffTint = isSnow
    ? '#A6B6C6'
    : isWet
      ? '#6D7A7E'
      : timeOfDay === 'daylight'
        ? '#C2C8C2'
        : timeOfDay === 'twilight'
          ? '#B2A8B0'
          : timeOfDay === 'overcast'
            ? '#A6B0AC'
            : '#808E92';

  const valleyTint = isSnow
    ? '#92A4B4'
    : timeOfDay === 'daylight'
      ? '#A8BA9C'
      : timeOfDay === 'twilight'
        ? '#7D828A'
        : timeOfDay === 'overcast'
          ? '#829486'
          : '#5C7068';

  const nearRangeColor = isSnow
    ? '#4E6074'
    : timeOfDay === 'daylight'
      ? '#3B5748'
      : timeOfDay === 'twilight'
        ? '#2C2844'
        : timeOfDay === 'overcast'
          ? '#3C4D4B'
          : '#162436';

  const farRangeColor = isSnow
    ? '#64798E'
    : timeOfDay === 'daylight'
      ? '#5B7C96'
      : timeOfDay === 'twilight'
        ? '#3E3354'
        : timeOfDay === 'overcast'
          ? '#52636A'
          : '#1C2D45';

  return (
    <group>
      {/* Textured mountain valley basin floor safely below lowest road point */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[bounds.cx, bounds.minY - 42, bounds.cz]}
        receiveShadow
      >
        <planeGeometry args={[bounds.radius * 5.2, bounds.radius * 5.2]} />
        <meshLambertMaterial map={basinPbr.map} color={valleyTint} />
      </mesh>

      {/* Main 3D PBR Elevated Mountain Asphalt Road */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={new Vector2(isWet ? 0.55 : 0.95, isWet ? 0.55 : 0.95)}
          roughnessMap={roadRoughnessMap}
          aoMap={asphaltPbr.aoMap}
          aoMapIntensity={0.65}
          color={roadTint}
          roughness={roadRoughness}
          metalness={roadMetalness}
          envMapIntensity={roadEnvIntensity}
        />
      </mesh>

      {/* Sculpted PBR Mountain Cliffside with Weathered Concrete Retaining Wall Base */}
      <mesh geometry={cliffGeo} receiveShadow>
        <meshStandardMaterial
          map={cliffPbr.map}
          normalMap={cliffPbr.normalMap}
          normalScale={new Vector2(1.25, 1.25)}
          roughnessMap={cliffPbr.roughnessMap}
          color={cliffTint}
          roughness={isWet ? 0.62 : 0.92}
          metalness={0.04}
          envMapIntensity={isWet ? 0.35 : 0}
          side={DoubleSide}
        />
      </mesh>

      {/* Sculpted PBR Valley Forest Embankment */}
      <mesh geometry={valleyGeo} receiveShadow>
        <meshLambertMaterial
          map={valleyPbr.map}
          color={valleyTint}
          side={DoubleSide}
        />
      </mesh>

      {/* Checkered Start (or Start/Finish on circuit) timing strip aligned to road slope */}
      <group position={startMarker.pos} rotation={startMarker.rot}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[track.halfWidth * 1.96, 5.0]} />
          <meshStandardMaterial map={startTex} roughness={0.78} metalness={0.05} />
        </mesh>
      </group>

      {/* Point-to-point Finish timing strip */}
      {finishMarker && (
        <group position={finishMarker.pos} rotation={finishMarker.rot}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[track.halfWidth * 1.96, 5.5]} />
            <meshStandardMaterial map={startTex} roughness={0.78} metalness={0.05} />
          </mesh>
        </group>
      )}

      {/* Organic Continuous Layered Japanese Mountain Range Horizon Silhouettes (2 draw calls!) */}
      <mesh geometry={nearRangeGeo}>
        <meshLambertMaterial map={basinPbr.map} color={nearRangeColor} side={DoubleSide} />
      </mesh>
      <mesh geometry={farRangeGeo}>
        <meshLambertMaterial color={farRangeColor} side={DoubleSide} />
      </mesh>
    </group>
  );
}
