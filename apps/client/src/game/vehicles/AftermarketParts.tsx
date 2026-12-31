import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  type Texture,
} from 'three';
import type {
  DecalLayer,
  VehicleCustomization,
  VehicleId,
} from '@turbo-rush/shared';
import { SCULPTED_CAR_SPECS } from './carBuilder';
import {
  createDecalCanvasTexture,
  getExhaustFinishProps,
} from './paintMaterials';

/** Build a smooth curved 3D airfoil wing blade geometry (shared & cached) */
function buildAirfoilGeo(
  span: number,
  chord: number,
  thickness: number,
  sweepBack = 0.08,
  camber = 0.025,
  archY = 0.028,
): BufferGeometry {
  const nSpan = 16;
  const nProf = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nSpan; i++) {
    const s = (i / nSpan) * 2 - 1;
    const x = s * (span / 2);
    const zShift = Math.abs(s) * sweepBack;
    const yShift = (1 - s * s) * archY;
    for (let j = 0; j <= nProf; j++) {
      const ang = (j / nProf) * Math.PI * 2;
      const cFrac = (1 - Math.cos(ang)) * 0.5;
      const yt = thickness * 0.5 * Math.sin(ang) * (1 - 0.35 * cFrac);
      const yc = Math.sin(cFrac * Math.PI) * camber;
      const z = (0.5 - cFrac) * chord - zShift;
      const y = yt + yc + yShift;
      positions.push(x, y, z);
      uvs.push(i / nSpan, j / nProf);
    }
  }

  const stride = nProf + 1;
  for (let i = 0; i < nSpan; i++) {
    for (let j = 0; j < nProf; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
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

/** Build a sculpted curved front splitter blade following nose planform */
function buildCurvedSplitterGeo(halfW: number, depth: number, thickness: number): BufferGeometry {
  const segs = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = (i / segs) * 2 - 1;
    const x = s * halfW;
    const zLead = depth * (1 - Math.pow(Math.abs(s), 2.1) * 0.58);
    const zTrail = -0.18;
    const ring: [number, number, number][] = [
      [x, 0, zTrail],
      [x, 0, zLead],
      [x, thickness, zLead],
      [x, thickness, zTrail],
    ];
    for (let p = 0; p < 4; p++) {
      positions.push(ring[p][0], ring[p][1], ring[p][2]);
      uvs.push(i / segs, p / 3);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let p = 0; p < 3; p++) {
      const a = i * 4 + p;
      const b = a + 1;
      const c = (i + 1) * 4 + p;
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

/** Build a sculpted curved wraparound front aero chin lip hugging the nose planform */
function buildCurvedFrontLipGeo(
  halfW: number,
  protrusion: number,
  height: number,
  wrapBack: number,
): BufferGeometry {
  const segs = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = (i / segs) * 2 - 1; // -1..+1
    const absS = Math.abs(s);
    const xOuter = s * (halfW + 0.015 * Math.pow(absS, 1.5));
    const xInner = s * Math.max(0.02, halfW - 0.14);
    // Smooth elliptic nose planform matching build-vehicle-glbs.mjs evalBodyMetrics!
    const zCurve = -wrapBack * Math.pow(absS, 2.25);
    const zFront = zCurve + protrusion * (1 - Math.pow(absS, 1.9) * 0.45);
    const zBack = zCurve - 0.16;
    const hLocal = height * (1 - Math.pow(absS, 3) * 0.25);
    const ring: [number, number, number][] = [
      [xInner, 0, zBack],
      [xOuter, 0, zFront],
      [xOuter, hLocal * 0.68, zFront + 0.012],
      [xOuter * 0.985, hLocal, zFront - 0.035],
      [xInner, hLocal, zBack],
    ];
    for (let p = 0; p < 5; p++) {
      positions.push(ring[p][0], ring[p][1], ring[p][2]);
      uvs.push(i / segs, p / 4);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let p = 0; p < 4; p++) {
      const a = i * 5 + p;
      const b = a + 1;
      const c = (i + 1) * 5 + p;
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

/** Build a sculpted curved rear bumper corner spat wrapping smoothly around the rear quarter */
function buildCurvedRearSpatGeo(
  side: 1 | -1,
  halfW: number,
  height: number,
  depth: number,
): BufferGeometry {
  const segs = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = rear inner corner near diffuser -> 1 = side quarter ahead of corner
    const ang = t * (Math.PI * 0.5);
    const xOut = side * (halfW - 0.24 + Math.sin(ang) * 0.265);
    const zOut = -depth * Math.cos(ang) + t * 0.26;
    const xIn = side * (halfW - 0.3);
    const zIn = zOut + 0.14;
    const h = height * (0.72 + 0.28 * Math.sin(t * Math.PI));
    const ring: [number, number, number][] = [
      [xIn, 0, zIn],
      [xOut, 0, zOut],
      [xOut, h * 0.72, zOut],
      [xOut - side * 0.015, h, zOut + 0.025],
      [xIn, h, zIn],
    ];
    for (let p = 0; p < 5; p++) {
      positions.push(ring[p][0], ring[p][1], ring[p][2]);
      uvs.push(t, p / 4);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let p = 0; p < 4; p++) {
      const a = i * 5 + p;
      const b = a + 1;
      const c = (i + 1) * 5 + p;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const geoCache = new Map<string, BufferGeometry>();
function cachedGeo(key: string, build: () => BufferGeometry): BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = build();
    geoCache.set(key, g);
  }
  return g;
}

function DecalQuad({
  layer,
  racingNumber,
  vehicleId,
}: {
  layer: DecalLayer;
  racingNumber: string;
  vehicleId: VehicleId;
}) {
  const spec = SCULPTED_CAR_SPECS[vehicleId];
  const tex = useMemo(
    () => createDecalCanvasTexture(layer, racingNumber),
    [layer, racingNumber],
  );
  useEffect(() => () => tex?.dispose(), [tex]);

  if (!tex) return null;

  const w = 0.72 * layer.scale;
  const h = 0.36 * layer.scale;
  const rotRad = (layer.rotation * Math.PI) / 180;

  if (layer.zone === 'hood') {
    const zPos = spec.length * 0.25 + layer.y * 0.42;
    const xPos = layer.x * (spec.width * 0.26);
    const yPos = spec.hoodY + 0.056;
    return (
      <mesh
        position={[xPos, yPos, zPos]}
        rotation={[-Math.PI / 2 + 0.06, 0, rotRad]}
        renderOrder={3}
      >
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          map={tex}
          transparent
          roughness={0.32}
          metalness={0.12}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
    );
  }

  if (layer.zone === 'roof') {
    if (spec.isOpenTop) return null;
    const zPos = -0.35 + layer.y * 0.35;
    const xPos = layer.x * (spec.width * 0.22);
    const yPos = spec.roofY + 0.065;
    return (
      <mesh position={[xPos, yPos, zPos]} rotation={[-Math.PI / 2, 0, rotRad]} renderOrder={3}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          map={tex}
          transparent
          roughness={0.3}
          metalness={0.1}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
    );
  }

  // Side doors (+X left, -X right)
  const sides = layer.mirrored ? [1, -1] : [1];
  const zPos = -0.05 + layer.x * 0.72;
  const yPos = 0.56 + layer.y * 0.14;
  const xOff = spec.width * 0.514;
  return (
    <>
      {sides.map((side) => (
        <mesh
          key={side}
          position={[side * xOff, yPos, zPos]}
          rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, side * rotRad]}
          renderOrder={3}
        >
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial
            map={tex}
            transparent
            roughness={0.3}
            metalness={0.12}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      ))}
    </>
  );
}

/**
 * Sculpted 3D Interchangeable JDM Aftermarket Parts mounted directly to the vehicle's Chassis group.
 * Shares exact vehicle blueprint coordinates so parts align flush with zero floating or intersection,
 * while moving naturally with chassis body roll, pitch, and suspension animations!
 */
export function AftermarketParts({
  vehicleId,
  custom,
  lightsOn,
  bodyPaintMat,
  spoilerMat,
  frontBumperMat,
  rearBumperMat,
  sideSkirtMat,
  hoodMat,
  mirrorMat,
  carbonMat,
  darkTrimMat,
}: {
  vehicleId: VehicleId;
  custom: VehicleCustomization;
  lightsOn: boolean;
  bodyPaintMat: MeshPhysicalMaterial | MeshStandardMaterial;
  spoilerMat: MeshPhysicalMaterial | MeshStandardMaterial;
  frontBumperMat: MeshPhysicalMaterial | MeshStandardMaterial;
  rearBumperMat: MeshPhysicalMaterial | MeshStandardMaterial;
  sideSkirtMat: MeshPhysicalMaterial | MeshStandardMaterial;
  hoodMat: MeshPhysicalMaterial | MeshStandardMaterial;
  mirrorMat: MeshPhysicalMaterial | MeshStandardMaterial;
  carbonMat: MeshPhysicalMaterial | MeshStandardMaterial;
  darkTrimMat: MeshStandardMaterial;
}) {
  const spec = SCULPTED_CAR_SPECS[vehicleId];
  const halfW = spec.width * 0.5;
  const halfL = spec.length * 0.5;

  // Cached sculpted curved geometries keyed by vehicleId
  const geos = useMemo(() => {
    const sw = spec.spoilerWidth;
    return {
      lowWing: cachedGeo(`lowWing_${vehicleId}`, () =>
        buildAirfoilGeo(sw * 0.96, 0.22, 0.04, 0.05, 0.018, 0.022),
      ),
      trackWingMain: cachedGeo(`trackMain_${vehicleId}`, () =>
        buildAirfoilGeo(sw + 0.26, 0.36, 0.048, 0.1, 0.036, 0.028),
      ),
      trackWingFlap: cachedGeo(`trackFlap_${vehicleId}`, () =>
        buildAirfoilGeo(sw + 0.24, 0.14, 0.024, 0.08, 0.02, 0.024),
      ),
      driftWing: cachedGeo(`driftWing_${vehicleId}`, () =>
        buildAirfoilGeo(sw + 0.32, 0.34, 0.045, 0.12, 0.032, 0.034),
      ),
      streetSplitter: cachedGeo(`splitStreet_${vehicleId}`, () =>
        buildCurvedSplitterGeo(halfW + 0.055, 0.16, 0.038),
      ),
      trackSplitter: cachedGeo(`splitTrack_${vehicleId}`, () =>
        buildCurvedSplitterGeo(halfW + 0.1, 0.24, 0.042),
      ),
      frontLipStreet: cachedGeo(`frontLipStreet_${vehicleId}`, () =>
        buildCurvedFrontLipGeo(halfW * 0.96, 0.065, 0.075, 0.26),
      ),
      frontLipAero: cachedGeo(`frontLipAero_${vehicleId}`, () =>
        buildCurvedFrontLipGeo(halfW * 0.99, 0.105, 0.105, 0.30),
      ),
      frontLipDrift: cachedGeo(`frontLipDrift_${vehicleId}`, () =>
        buildCurvedFrontLipGeo(halfW * 1.01, 0.085, 0.115, 0.32),
      ),
      rearSpatL: cachedGeo(`rearSpatL_${vehicleId}`, () =>
        buildCurvedRearSpatGeo(1, halfW, 0.125, 0.075),
      ),
      rearSpatR: cachedGeo(`rearSpatR_${vehicleId}`, () =>
        buildCurvedRearSpatGeo(-1, halfW, 0.125, 0.075),
      ),
      fenderFlareF: cachedGeo(`flareF_${vehicleId}`, () => {
        const g = new TorusGeometry(spec.wheelRadius + 0.085, 0.058, 10, 22, Math.PI);
        g.rotateY(Math.PI / 2);
        return g;
      }),
      fenderFlareR: cachedGeo(`flareR_${vehicleId}`, () => {
        const g = new TorusGeometry(spec.wheelRadius + 0.09, 0.064, 10, 22, Math.PI);
        g.rotateY(Math.PI / 2);
        return g;
      }),
    };
  }, [vehicleId, spec, halfW]);

  const exFinish = getExhaustFinishProps(custom.exhaust.finish);
  const { bodyKit, spoiler, hood, lighting, exhaust, livery, interior, personalization } = custom;

  const exhaustPositions = useMemo(() => {
    switch (exhaust.style) {
      case 'single-perf':
        return [{ x: 0.56, r: 0.068, yaw: 0.14 }];
      case 'dual':
        return [
          { x: -0.54, r: 0.064, yaw: -0.08 },
          { x: 0.54, r: 0.064, yaw: 0.08 },
        ];
      case 'titanium':
        return [
          { x: -0.56, r: 0.072, yaw: -0.1 },
          { x: 0.56, r: 0.072, yaw: 0.1 },
        ];
      case 'large-bore':
        return [{ x: 0.55, r: 0.095, yaw: 0.18 }];
      case 'track-quad':
        return [
          { x: -0.64, r: 0.056, yaw: -0.05 },
          { x: -0.47, r: 0.056, yaw: -0.03 },
          { x: 0.47, r: 0.056, yaw: 0.03 },
          { x: 0.64, r: 0.056, yaw: 0.05 },
        ];
      case 'stock':
      default:
        return [];
    }
  }, [exhaust.style]);

  const skirtLength = Math.max(1.2, spec.frontAxleZ - spec.rearAxleZ - spec.wheelRadius * 2 - 0.1);
  const skirtCenterZ = (spec.frontAxleZ + spec.rearAxleZ) * 0.5;
  const mirZ = spec.length * 0.14;

  return (
    <group name="Aftermarket_Parts">
      {/* ══════════════════ 1. EXTENDED REAR SPOILERS (Low-Wing / Carbon-Track / High-Drift) ══════════════════ */}
      {spoiler === 'low-wing' && (
        <group position={[0, spec.trunkY + 0.12, spec.spoilerZ + 0.03]}>
          <mesh geometry={geos.lowWing} material={spoilerMat} castShadow />
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * spec.spoilerWidth * 0.42, -0.06, 0.02]}
              material={spoilerMat}
            >
              <boxGeometry args={[0.045, 0.12, 0.18]} />
            </mesh>
          ))}
        </group>
      )}

      {spoiler === 'carbon-track' && (
        <group position={[0, spec.spoilerY + 0.19, spec.spoilerZ - 0.05]}>
          <mesh geometry={geos.trackWingMain} material={carbonMat} rotation={[-0.08, 0, 0]} castShadow />
          <mesh
            geometry={geos.trackWingFlap}
            material={spoilerMat}
            position={[0, 0.09, -0.14]}
            rotation={[-0.22, 0, 0]}
            castShadow
          />
          {[-1, 1].map((side) => (
            <group key={side}>
              {/* Billet swan-neck uprights */}
              <mesh
                position={[side * spec.spoilerWidth * 0.27, -0.18, 0.05]}
                rotation={[0.2, 0, 0]}
                material={darkTrimMat}
              >
                <boxGeometry args={[0.028, 0.4, 0.15]} />
              </mesh>
              {/* Sculpted tall time-attack endplates */}
              <mesh
                position={[side * (spec.spoilerWidth * 0.5 + 0.13), 0.03, -0.06]}
                material={spoilerMat}
                castShadow
              >
                <boxGeometry args={[0.022, 0.3, 0.48]} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {spoiler === 'high-drift' && (
        <group position={[0, spec.spoilerY + 0.34, spec.spoilerZ - 0.08]}>
          <mesh geometry={geos.driftWing} material={spoilerMat} rotation={[-0.09, 0, 0]} castShadow />
          {[-1, 1].map((side) => (
            <group key={side}>
              {/* Tall chassis-mount drift uprights */}
              <mesh
                position={[side * spec.spoilerWidth * 0.34, -0.27, 0.08]}
                rotation={[0.26, 0, 0]}
                material={darkTrimMat}
              >
                <boxGeometry args={[0.026, 0.58, 0.14]} />
              </mesh>
              {/* Swept drift endplates */}
              <mesh
                position={[side * (spec.spoilerWidth * 0.5 + 0.16), 0, -0.06]}
                rotation={[0.14, 0, 0]}
                material={carbonMat}
                castShadow
              >
                <boxGeometry args={[0.024, 0.28, 0.44]} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* ══════════════════ 2. BODY KIT: SPLITTERS, BUMPERS, SKIRTS, DIFFUSERS, WIDEBODY, CANARDS, VENTS, MIRRORS ══════════════════ */}
      {bodyKit.frontSplitter === 'street' && (
        <mesh
          geometry={geos.streetSplitter}
          material={carbonMat}
          position={[0, 0.16, halfL - 0.02]}
          castShadow
        />
      )}
      {bodyKit.frontSplitter === 'track-carbon' && (
        <group position={[0, 0.15, halfL - 0.01]}>
          <mesh geometry={geos.trackSplitter} material={carbonMat} castShadow />
          {/* Stainless steel splitter tie-rods */}
          {[-0.44, 0.44].map((sx) => (
            <mesh key={sx} position={[sx, 0.14, 0.1]} rotation={[-0.35, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.26, 8]} />
              <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.14} />
            </mesh>
          ))}
        </group>
      )}

      {/* Contoured Curved Front Bumper Chin Lip / Aero Valance (hugs exact nose planform!) */}
      {bodyKit.frontBumper !== 'stock' && (
        <group position={[0, 0.175, halfL - 0.02]}>
          <mesh
            geometry={
              bodyKit.frontBumper === 'street'
                ? geos.frontLipStreet
                : bodyKit.frontBumper === 'drift'
                  ? geos.frontLipDrift
                  : geos.frontLipAero
            }
            material={frontBumperMat}
            castShadow
          />
          {bodyKit.frontBumper === 'drift' &&
            [-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * (halfW * 0.78), 0.13, -0.14]}
                rotation={[0, side * -0.42, 0]}
                material={darkTrimMat}
              >
                <boxGeometry args={[0.2, 0.11, 0.03]} />
              </mesh>
            ))}
        </group>
      )}

      {/* Sculpted Curved Rear Bumper Wraparound Corner Spats (no protruding cubes!) */}
      {bodyKit.rearBumper !== 'stock' && (
        <group position={[0, 0.18, -halfL + 0.05]}>
          <mesh geometry={geos.rearSpatL} material={rearBumperMat} castShadow />
          <mesh geometry={geos.rearSpatR} material={rearBumperMat} castShadow />
        </group>
      )}

      {/* Side Skirts & Aero Side Blades */}
      {bodyKit.sideSkirts !== 'stock' &&
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh
              position={[side * (halfW + 0.032), 0.19, skirtCenterZ]}
              material={bodyKit.sideSkirts === 'aero-blade' ? carbonMat : sideSkirtMat}
              castShadow
            >
              <boxGeometry
                args={[bodyKit.sideSkirts === 'aero-blade' ? 0.11 : 0.075, 0.055, skirtLength]}
              />
            </mesh>
            {bodyKit.sideSkirts === 'aero-blade' && (
              <mesh
                position={[side * (halfW + 0.078), 0.25, spec.rearAxleZ + spec.wheelRadius + 0.15]}
                material={carbonMat}
              >
                <boxGeometry args={[0.025, 0.14, 0.22]} />
              </mesh>
            )}
          </group>
        ))}

      {/* Aftermarket Carbon Fin / Track Tunnel Rear Diffuser */}
      {bodyKit.rearDiffuser !== 'stock' && (
        <group position={[0, 0.22, -halfL - 0.01]}>
          <mesh material={carbonMat}>
            <boxGeometry
              args={[
                spec.width * 0.82,
                bodyKit.rearDiffuser === 'track-tunnel' ? 0.18 : 0.14,
                bodyKit.rearDiffuser === 'track-tunnel' ? 0.28 : 0.2,
              ]}
            />
          </mesh>
          {(bodyKit.rearDiffuser === 'track-tunnel'
            ? [-0.58, -0.35, -0.12, 0.12, 0.35, 0.58]
            : [-0.46, -0.16, 0.16, 0.46]
          ).map((fx) => (
            <mesh key={fx} position={[fx, -0.02, -0.06]} rotation={[0.18, 0, 0]} material={carbonMat}>
              <boxGeometry
                args={[0.026, bodyKit.rearDiffuser === 'track-tunnel' ? 0.2 : 0.15, 0.28]}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Wide-Body Sculpted Overfender Arches (bolted flush around all 4 wheel wells!) */}
      {bodyKit.widebodyFenders &&
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh
              geometry={geos.fenderFlareF}
              material={bodyPaintMat}
              position={[side * (halfW + 0.024), spec.wheelRadius, spec.frontAxleZ]}
              scale={[1.15, 1.0, 1.0]}
              castShadow
            />
            <mesh
              geometry={geos.fenderFlareR}
              material={bodyPaintMat}
              position={[side * (halfW + 0.032), spec.wheelRadius, spec.rearAxleZ]}
              scale={[1.25, 1.0, 1.0]}
              castShadow
            />
          </group>
        ))}

      {/* Front Bumper Aero Dive-Plane Canards (tucked flush into curved bumper corners) */}
      {bodyKit.frontCanards &&
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh
              position={[side * (halfW - 0.015), 0.33, halfL - 0.25]}
              rotation={[0.22, side * -0.44, side * -0.22]}
              material={carbonMat}
            >
              <boxGeometry args={[0.11, 0.016, 0.24]} />
            </mesh>
            <mesh
              position={[side * (halfW - 0.025), 0.43, halfL - 0.29]}
              rotation={[0.18, side * -0.40, side * -0.18]}
              material={carbonMat}
            >
              <boxGeometry args={[0.09, 0.015, 0.19]} />
            </mesh>
          </group>
        ))}

      {/* Vented Front Fenders with Angled Cooling Gill Louvers */}
      {bodyKit.ventedFenders &&
        [-1, 1].map((side) => (
          <group key={side} position={[side * (halfW + 0.012), 0.54, spec.frontAxleZ - 0.52]}>
            <mesh material={darkTrimMat}>
              <boxGeometry args={[0.024, 0.2, 0.26]} />
            </mesh>
            {[-0.06, 0, 0.06].map((vz) => (
              <mesh
                key={vz}
                position={[side * 0.012, 0, vz]}
                rotation={[0, side * 0.35, 0]}
                material={carbonMat}
              >
                <boxGeometry args={[0.018, 0.17, 0.022]} />
              </mesh>
            ))}
          </group>
        ))}

      {/* Aftermarket Side Mirrors (Aero Bullet / GT Carbon — stock mirrors hidden in CarModel!) */}
      {bodyKit.mirrorStyle !== 'stock' &&
        [-1, 1].map((side) => (
          <group key={side} position={[side * (halfW * 0.99), spec.hoodY + 0.08, mirZ]}>
            <mesh
              position={[side * -0.05, -0.04, 0]}
              rotation={[0, 0, side * -0.78]}
              material={darkTrimMat}
            >
              <cylinderGeometry args={[0.012, 0.016, 0.12, 8]} />
            </mesh>
            {bodyKit.mirrorStyle === 'aero-bullet' ? (
              <mesh
                position={[side * 0.04, 0.01, -0.01]}
                rotation={[Math.PI / 2, 0, side * -0.14]}
                material={mirrorMat}
              >
                <capsuleGeometry args={[0.042, 0.1, 6, 12]} />
              </mesh>
            ) : (
              <mesh
                position={[side * 0.05, 0.02, -0.02]}
                rotation={[0, side * -0.18, 0]}
                material={carbonMat}
              >
                <boxGeometry args={[0.16, 0.068, 0.11]} />
              </mesh>
            )}
          </group>
        ))}

      {/* ══════════════════ 3. HOOD CUSTOMIZATION (Vented / Lightweight-Race / Aftermarket Sculpt) ══════════════════ */}
      {(hood === 'vented' || hood === 'lightweight-race' || hood === 'aftermarket-painted') && (
        <group position={[0, spec.hoodY + 0.035, spec.frontAxleZ - 0.12]}>
          {/* Center power-bulge or heat extractor shroud */}
          {(hood === 'lightweight-race' || hood === 'aftermarket-painted') && (
            <mesh position={[0, 0.026, -0.04]} rotation={[0.05, 0, 0]} material={hoodMat}>
              <boxGeometry args={[0.58, 0.044, 0.96]} />
            </mesh>
          )}
          {/* Recessed angled heat-extractor louver vents */}
          {[-0.36, 0.36].map((vx) => (
            <group key={vx} position={[vx, 0.015, 0.02]} rotation={[0.08, 0, 0]}>
              <mesh material={darkTrimMat}>
                <boxGeometry args={[0.24, 0.018, 0.42]} />
              </mesh>
              {[-0.12, -0.04, 0.04, 0.12].map((lz) => (
                <mesh key={lz} position={[0, 0.012, lz]} rotation={[0.28, 0, 0]} material={carbonMat}>
                  <boxGeometry args={[0.22, 0.01, 0.042]} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Center hood vent + motorsport flush aluminum hood pins on lightweight-race */}
          {hood === 'lightweight-race' && (
            <>
              <mesh position={[0, 0.052, 0.12]} rotation={[0.08, 0, 0]} material={darkTrimMat}>
                <boxGeometry args={[0.38, 0.016, 0.28]} />
              </mesh>
              {[-0.46, 0.46].map((px) => (
                <mesh key={px} position={[px, -0.012, 0.56]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.012, 12]} />
                  <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.14} />
                </mesh>
              ))}
            </>
          )}
        </group>
      )}

      {/* ══════════════════ 4. LIGHTING UPGRADES (Fog Lamps, LED DRL Eyebrows, Afterburner Halo Rings) ══════════════════ */}
      {lighting.fogLights && (
        <group position={[0, 0.32, halfL + 0.015]}>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * (halfW * 0.62), 0, -0.02]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={darkTrimMat}>
                <cylinderGeometry args={[0.072, 0.076, 0.05, 14]} />
              </mesh>
              <mesh position={[0, 0, 0.024]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.058, 0.058, 0.02, 14]} />
                <meshStandardMaterial
                  color="#FBBF24"
                  emissive="#F59E0B"
                  emissiveIntensity={lightsOn ? 3.2 : 0.35}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {lighting.headlightStyle === 'led-drl' && !spec.hasPopUpLights && (
        <group position={[0, Math.max(0.56, spec.hoodY - 0.09), halfL + 0.015]}>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (halfW * 0.54), 0, -0.01]}
              rotation={[0, side * -0.18, 0]}
            >
              <boxGeometry args={[0.42, 0.022, 0.026]} />
              <meshStandardMaterial
                color="#E6F4FF"
                emissive="#BAE6FD"
                emissiveIntensity={lightsOn ? 4.0 : 1.6}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      )}

      {lighting.taillightStyle === 'afterburner-led' && (
        <group position={[0, spec.trunkY - 0.18, -halfL - 0.052]}>
          {[-0.64, -0.34, 0.34, 0.64].map((tx) => (
            <mesh key={tx} position={[tx, 0, 0]}>
              <torusGeometry args={[0.068, 0.015, 8, 18]} />
              <meshStandardMaterial
                color="#FF2A32"
                emissive="#FF1E2D"
                emissiveIntensity={lightsOn ? 3.6 : 1.1}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* ══════════════════ 5. AFTERMARKET EXHAUST SYSTEMS (Single Perf / Dual / Titanium / Large-Bore / Track Quad) ══════════════════ */}
      {exhaustPositions.length > 0 && (
        <group position={[0, 0.22, -halfL - 0.04]}>
          {exhaustPositions.map((ex, i) => (
            <group key={i} position={[ex.x, 0, 0]} rotation={[0, ex.yaw, 0]}>
              {/* Canister muffler body */}
              <mesh position={[0, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[ex.r * 1.12, ex.r * 1.18, 0.24, 16]} />
                <meshStandardMaterial
                  color={exFinish.color}
                  metalness={exFinish.metalness}
                  roughness={exFinish.roughness}
                />
              </mesh>
              {/* Outer exhaust tip ring (heat-blued titanium / black-chrome / carbon / stainless) */}
              <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[ex.r, ex.r * 1.05, 0.12, 16]} />
                <meshStandardMaterial
                  color={exFinish.tipColor}
                  metalness={exFinish.metalness}
                  roughness={exFinish.roughness}
                />
              </mesh>
              {/* Recessed dark soot inner bore */}
              <mesh position={[0, 0, -0.118]} rotation={[Math.PI / 2, 0, 0]} material={darkTrimMat}>
                <cylinderGeometry args={[ex.r * 0.78, ex.r * 0.78, 0.025, 14]} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* ══════════════════ 6. EXTERIOR-VISIBLE ROLL CAGE & RACING HARNESS BELTS ══════════════════ */}
      {interior.rollCage !== 'none' && (() => {
        const cageHalfX = spec.width * 0.195;
        const cageTopY = spec.isOpenTop ? spec.hoodY + 0.32 : spec.roofY - 0.16;
        const hoopH = 0.52;
        const diagLen = Math.hypot(cageHalfX * 2, hoopH);
        const diagAngle = Math.atan2(cageHalfX * 2, hoopH);
        return (
          <group name="Interior_RollCage">
            {/* Main B-pillar hoop + diagonal cross brace cleanly tucked inside greenhouse */}
            {[-cageHalfX, cageHalfX].map((rx) => (
              <mesh key={rx} position={[rx, cageTopY - hoopH * 0.5, -0.58]}>
                <cylinderGeometry args={[0.02, 0.02, hoopH, 10]} />
                <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
              </mesh>
            ))}
            <mesh position={[0, cageTopY, -0.58]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.02, 0.02, cageHalfX * 2, 10]} />
              <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
            </mesh>
            <mesh position={[0, cageTopY - hoopH * 0.5, -0.58]} rotation={[0, 0, diagAngle]}>
              <cylinderGeometry args={[0.017, 0.017, diagLen, 10]} />
              <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
            </mesh>
            {/* Rear strut-tower kickers safely below fastback glass */}
            {[-cageHalfX * 0.9, cageHalfX * 0.9].map((rx) => (
              <mesh key={`k_${rx}`} position={[rx, cageTopY - 0.19, -0.78]} rotation={[0.88, 0, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.52, 10]} />
                <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
              </mesh>
            ))}
            {/* Full-cage front roof bars & A-pillar downbars (closed-roof coupes/sedans only!) */}
            {interior.rollCage === 'full-cage' &&
              !spec.isOpenTop &&
              [-cageHalfX * 0.92, cageHalfX * 0.92].map((rx) => (
                <group key={`f_${rx}`}>
                  <mesh position={[rx, cageTopY - 0.02, -0.24]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.017, 0.017, 0.68, 10]} />
                    <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
                  </mesh>
                  <mesh position={[rx * 1.04, cageTopY - 0.25, 0.30]} rotation={[-0.68, 0, 0]}>
                    <cylinderGeometry args={[0.017, 0.017, 0.56, 10]} />
                    <meshStandardMaterial color={interior.rollCageColor} metalness={0.55} roughness={0.28} />
                  </mesh>
                </group>
              ))}
          </group>
        );
      })()}

      {/* Racing 4-point harness straps visible across twin bucket seats */}
      {interior.seats !== 'stock' &&
        [-0.35, 0.35].map((sx) =>
          [-0.08, 0.08].map((bx) => (
            <mesh
              key={`${sx}_${bx}`}
              position={[sx + bx, 0.77, -0.49]}
              rotation={[-0.22, 0, 0]}
            >
              <boxGeometry args={[0.042, 0.42, 0.02]} />
              <meshStandardMaterial color={interior.seatbeltColor} roughness={0.78} metalness={0.05} />
            </mesh>
          )),
        )}

      {/* ══════════════════ 7. EXTENDED LIVERY PATTERNS & EDITABLE DECAL LAYERS ══════════════════ */}
      {livery.pattern === 'side-stripe' &&
        [-1, 1].map((side) => (
          <mesh
            key={`ss_${side}`}
            position={[side * (halfW + 0.013), 0.50, -0.05]}
            rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            renderOrder={2}
          >
            <planeGeometry args={[spec.length * 0.62, 0.14]} />
            <meshStandardMaterial
              color={livery.primaryColor}
              roughness={0.28}
              metalness={0.18}
              side={DoubleSide}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
        ))}

      {livery.pattern === 'geometric' &&
        [-1, 1].map((side) =>
          [-0.45, 0.05, 0.55].map((dz, idx) => (
            <mesh
              key={`geo_${side}_${idx}`}
              position={[side * (halfW + 0.013), 0.52, dz]}
              rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, side * 0.35]}
              renderOrder={2}
            >
              <planeGeometry args={[0.24, 0.44]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? livery.primaryColor : livery.secondaryColor}
                roughness={0.26}
                metalness={0.2}
                side={DoubleSide}
                polygonOffset
                polygonOffsetFactor={-1}
              />
            </mesh>
          )),
        )}

      {livery.pattern === 'carbon-accents' &&
        [-1, 1].map((side) => (
          <mesh
            key={`ca_${side}`}
            position={[side * (halfW + 0.012), 0.38, -0.05]}
            rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            material={carbonMat}
            renderOrder={2}
          >
            <planeGeometry args={[spec.length * 0.54, 0.16]} />
          </mesh>
        ))}

      {/* User-positioned decal layers (max 6, zero remote URLs!) */}
      {livery.decals.map((layer) => (
        <DecalQuad
          key={layer.id}
          layer={layer}
          racingNumber={personalization.racingNumber}
          vehicleId={vehicleId}
        />
      ))}
    </group>
  );
}

/** Mounted inside each Wheel_FL..RR node when tire sidewall lettering is selected */
export function TireSidewallRing({
  radius,
  halfWidth,
  sideSign,
  texture,
}: {
  radius: number;
  halfWidth: number;
  sideSign: 1 | -1;
  texture: Texture;
}) {
  return (
    <mesh
      position={[sideSign * (halfWidth * 1.035), 0, 0]}
      rotation={[0, sideSign > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
      renderOrder={2}
    >
      <ringGeometry args={[radius * 0.68, radius * 0.96, 28]} />
      <meshStandardMaterial
        map={texture}
        transparent
        roughness={0.82}
        metalness={0.04}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}
