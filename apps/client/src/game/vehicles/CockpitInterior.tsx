import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace, type Group } from 'three';
import { getVehicleDef, type VehicleId } from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getToonGradient3 } from '../rendering/toonMaterials';

/**
 * Functional 3D Cockpit Interior rendered directly in car-local space when Cockpit camera is active:
 * - Vehicle-specific dashboard styling & open-top frame for Enso Roadster
 * - Steering wheel rotating smoothly with live steering input
 * - Live CanvasTexture instrument cluster (tachometer, digital speed, gear, turbo boost)
 * - Optimized rearview mirror with rear rival radar strip (disabled on Low graphics preset)
 */
export function CockpitInterior({
  controller,
  vehicleId,
  color,
  cockpitEnabled,
  isLocalCar,
}: {
  controller: GameController;
  vehicleId: VehicleId;
  color: string;
  cockpitEnabled: boolean;
  isLocalCar: boolean;
}) {
  const rootRef = useRef<Group>(null);
  const wheelRef = useRef<Group>(null);
  const gradient3 = useMemo(() => getToonGradient3(), []);
  const mirrorsEnabled = useSettingsStore((s) => s.mirrorsEnabled);
  const def = getVehicleDef(vehicleId);
  const style = def.interiorStyle;

  // Dynamic instrument cluster CanvasTexture (updated ~15 Hz for crisp telemetry with tiny overhead)
  const { clusterCanvas, clusterTex, mirrorCanvas, mirrorTex } = useMemo(() => {
    const cc = document.createElement('canvas');
    cc.width = 512;
    cc.height = 192;
    const ct = new CanvasTexture(cc);
    ct.colorSpace = SRGBColorSpace;

    const mc = document.createElement('canvas');
    mc.width = 256;
    mc.height = 72;
    const mt = new CanvasTexture(mc);
    mt.colorSpace = SRGBColorSpace;

    return { clusterCanvas: cc, clusterTex: ct, mirrorCanvas: mc, mirrorTex: mt };
  }, []);

  const lastDraw = useRef(0);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    const isLiveCockpit =
      isLocalCar &&
      cockpitEnabled &&
      (controller.getCountdownProgress?.() ?? null) === null;
    rootRef.current.visible = isLiveCockpit;
    if (!isLiveCockpit) return;
    const local = controller.getLocalRenderCar();
    if (!local) return;

    const st = local.state;
    // Transform is inherited with ZERO frame lag from the parent car <group>

    if (wheelRef.current) {
      // Steering wheel turns up to ±135 degrees matching live steerInput
      wheelRef.current.rotation.z = st.steerInput * 2.1;
    }

    // Throttle instrument canvas redraw to ~15 Hz
    if (clock.elapsedTime - lastDraw.current < 0.065) return;
    lastDraw.current = clock.elapsedTime;

    const speedKmh = Math.round(Math.hypot(st.vx, st.vz) * 3.6);
    const rpmFrac = Math.max(0, Math.min(1, st.rpm / def.soundProfile.redlineRpm));
    const gearStr = st.gear === 0 ? 'R' : String(st.gear);

    const ctx = clusterCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0D1016';
      ctx.fillRect(0, 0, 512, 192);

      // Tachometer arc (left gauge)
      ctx.strokeStyle = '#252B36';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(135, 118, 66, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();

      ctx.strokeStyle = rpmFrac > 0.84 ? '#D92C32' : style.accentColor;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(135, 118, 66, Math.PI * 0.85, Math.PI * (0.85 + rpmFrac * 1.3));
      ctx.stroke();

      ctx.fillStyle = '#F4F0E8';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(gearStr, 135, 128);
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#9CA3AF';
      ctx.fillText(`${Math.round(st.rpm)} RPM`, 135, 160);

      // Digital Speedometer (center)
      ctx.fillStyle = '#F4F0E8';
      ctx.font = 'italic bold 56px monospace';
      ctx.fillText(String(speedKmh).padStart(3, '0'), 295, 116);
      ctx.fillStyle = style.accentColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('KM/H', 295, 144);

      // Boost & Status bars (right)
      ctx.fillStyle = '#1E2430';
      ctx.fillRect(390, 54, 96, 18);
      ctx.fillStyle = st.boostTimer > 0 ? '#E9AA54' : '#D92C32';
      ctx.fillRect(390, 54, 96 * Math.min(1, st.nitro / def.nitroCapacity), 18);
      ctx.fillStyle = '#F4F0E8';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('TURBO', 438, 46);

      if (st.drifting) {
        ctx.fillStyle = '#D92C32';
        ctx.fillText('DRIFT', 438, 108);
      }
      if (st.slipstream > 0.2) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillText('DRAFT', 438, 132);
      }
      if (st.inGutter) {
        ctx.fillStyle = '#E9AA54';
        ctx.fillText('GUTTER', 438, 154);
      }

      clusterTex.needsUpdate = true;
    }

    // Rearview mirror display (rear road horizon + live approaching rival indicator)
    if (mirrorsEnabled) {
      const mctx = mirrorCanvas.getContext('2d');
      if (mctx) {
        // Night/road gradient reflection
        const grad = mctx.createLinearGradient(0, 0, 0, 72);
        grad.addColorStop(0, '#131E34');
        grad.addColorStop(0.52, '#222834');
        grad.addColorStop(1, '#2D313A');
        mctx.fillStyle = grad;
        mctx.fillRect(0, 0, 256, 72);

        // Rear lane centerline stripes
        mctx.strokeStyle = 'rgba(233,170,84,0.6)';
        mctx.lineWidth = 3;
        mctx.beginPath();
        mctx.moveTo(128, 38);
        mctx.lineTo(128, 72);
        mctx.stroke();

        // Draw any opponent behind us within 55m
        const fx = Math.sin(st.yaw);
        const fz = Math.cos(st.yaw);
        const rx = -fz;
        const rz = fx;
        for (const other of controller.getRenderCars()) {
          if (other.isLocal) continue;
          const dx = other.state.x - st.x;
          const dz = other.state.z - st.z;
          const fwdDist = dx * fx + dz * fz;
          if (fwdDist > -1.5 || fwdDist < -55) continue;
          const latDist = dx * rx + dz * rz;
          const prox = Math.max(0.25, 1 + fwdDist / 55);
          const mx = 128 - (latDist / 10) * 90;
          const my = 40 + prox * 20;
          // Opponent headlight pair in mirror
          mctx.fillStyle = other.color;
          mctx.fillRect(mx - 12 * prox, my - 7 * prox, 24 * prox, 11 * prox);
          mctx.fillStyle = '#FFF4D6';
          mctx.fillRect(mx - 9 * prox, my - 2 * prox, 5 * prox, 4 * prox);
          mctx.fillRect(mx + 4 * prox, my - 2 * prox, 5 * prox, 4 * prox);
        }

        mirrorTex.needsUpdate = true;
      }
    }
  });

  if (!isLocalCar || !cockpitEnabled) return null;

  return (
    <group ref={rootRef} visible={false}>
      {/* Sculpted hood visible through windshield */}
      <mesh position={[0, 0.78, 1.32]}>
        <boxGeometry args={[1.54, 0.08, 1.45]} />
        <meshToonMaterial color={color} gradientMap={gradient3} />
      </mesh>

      {/* Main dashboard cowl & lower firewall skirt */}
      <mesh position={[0, 0.88, 0.56]}>
        <boxGeometry args={[1.56, 0.32, 0.52]} />
        <meshToonMaterial color={style.dashColor} gradientMap={gradient3} />
      </mesh>
      <mesh position={[0, 0.45, 0.48]}>
        <boxGeometry args={[1.64, 0.58, 0.36]} />
        <meshToonMaterial color="#0D0F14" gradientMap={gradient3} />
      </mesh>
      {/* Accent motorsport trim strip across dash */}
      <mesh position={[0, 0.94, 0.3]}>
        <boxGeometry args={[1.52, 0.03, 0.04]} />
        <meshBasicMaterial color={style.accentColor} />
      </mesh>

      {/* Instrument cluster hood & live telemetry screen (right-hand drive JDM layout!) */}
      <mesh position={[-0.3, 1.02, 0.44]}>
        <boxGeometry args={[0.56, 0.24, 0.28]} />
        <meshToonMaterial color="#111318" gradientMap={gradient3} />
      </mesh>
      <mesh position={[-0.3, 1.01, 0.295]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.48, 0.18]} />
        <meshBasicMaterial map={clusterTex} toneMapped={false} />
      </mesh>

      {/* Responsive 3-Spoke Steering Wheel (RHD position x = -0.3) */}
      <group ref={wheelRef} position={[-0.3, 0.95, 0.16]} rotation={[0.24, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.165, 0.022, 10, 24]} />
          <meshStandardMaterial color="#16181E" roughness={0.6} />
        </mesh>
        {/* Top dead-center racing marker */}
        <mesh position={[0, 0.165, 0]}>
          <boxGeometry args={[0.026, 0.046, 0.046]} />
          <meshBasicMaterial color="#D92C32" />
        </mesh>
        {/* 3 spokes + center horn button */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.03, 14]} />
          <meshStandardMaterial color="#252932" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-0.08, 0, 0]}>
          <boxGeometry args={[0.14, 0.024, 0.02]} />
          <meshStandardMaterial color="#9CA3AF" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0.08, 0, 0]}>
          <boxGeometry args={[0.14, 0.024, 0.02]} />
          <meshStandardMaterial color="#9CA3AF" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.08, 0]}>
          <boxGeometry args={[0.028, 0.14, 0.02]} />
          <meshStandardMaterial color="#9CA3AF" metalness={0.75} roughness={0.3} />
        </mesh>
      </group>

      {/* Windshield A-Pillars & top header (open roof behind header on Enso!) */}
      {[-0.72, 0.72].map((px) => (
        <mesh key={px} position={[px, 1.24, 0.42]} rotation={[-0.58, 0, px > 0 ? 0.08 : -0.08]}>
          <boxGeometry args={[0.075, 0.74, 0.075]} />
          <meshToonMaterial color="#16181F" gradientMap={gradient3} />
        </mesh>
      ))}
      <mesh position={[0, 1.54, 0.22]}>
        <boxGeometry args={[1.44, 0.08, 0.12]} />
        <meshToonMaterial color="#16181F" gradientMap={gradient3} />
      </mesh>
      {!style.openTop && (
        <mesh position={[0, 1.56, -0.35]}>
          <boxGeometry args={[1.44, 0.05, 1.15]} />
          <meshToonMaterial color="#14161C" gradientMap={gradient3} />
        </mesh>
      )}

      {/* Optimized Rearview Mirror (disabled on Low graphics preset) */}
      {mirrorsEnabled && (
        <group position={[0, 1.44, 0.25]}>
          <mesh>
            <boxGeometry args={[0.38, 0.11, 0.035]} />
            <meshToonMaterial color="#12141A" gradientMap={gradient3} />
          </mesh>
          <mesh position={[0, 0, -0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.35, 0.088]} />
            <meshBasicMaterial map={mirrorTex} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}
