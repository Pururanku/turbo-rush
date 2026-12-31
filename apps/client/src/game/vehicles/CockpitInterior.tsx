import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace, Vector2, type Group } from 'three';
import {
  getVehicleDef,
  type VehicleCustomization,
  type VehicleId,
} from '@turbo-rush/shared';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getCarbonPbrSet } from '../assets/pbrTextures';
import { computeAutomotivePaintParams } from './paintMaterials';

export function CockpitInterior({
  controller,
  vehicleId,
  color,
  customization,
  cockpitEnabled,
  isLocalCar,
}: {
  controller: GameController;
  vehicleId: VehicleId;
  color: string;
  customization?: VehicleCustomization;
  cockpitEnabled: boolean;
  isLocalCar: boolean;
}) {
  const rootRef = useRef<Group>(null);
  const wheelRef = useRef<Group>(null);
  const mirrorsEnabled = useSettingsStore((s) => s.mirrorsEnabled);
  const carbonPbr = useMemo(() => getCarbonPbrSet(), []);
  const def = getVehicleDef(vehicleId);
  const style = def.interiorStyle;
  const intCfg = customization?.interior;
  const trimAccent = intCfg?.trimColor ?? style.accentColor;
  const tachTheme = intCfg?.tachStyle ?? 'classic-amber';
  const hoodIsCarbon =
    customization?.hood === 'carbon' || customization?.paint.zones.hood === 'carbon';
  const hoodColor =
    customization?.paint.zones.hood &&
    customization.paint.zones.hood !== 'match' &&
    customization.paint.zones.hood !== 'carbon'
      ? customization.paint.zones.hood
      : (customization?.paint.primaryColor ?? color);
  const hoodPbr = useMemo(
    () =>
      customization
        ? computeAutomotivePaintParams(customization.paint, hoodColor)
        : null,
    [customization, hoodColor],
  );

  const { clusterCanvas, clusterTex, mirrorCanvas, mirrorTex } = useMemo(() => {
    const cc = document.createElement('canvas');
    cc.width = 640;
    cc.height = 240;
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
    if (wheelRef.current) {
      wheelRef.current.rotation.z = st.steerInput * 2.1;
    }

    if (clock.elapsedTime - lastDraw.current < 0.06) return;
    lastDraw.current = clock.elapsedTime;

    const speedKmh = Math.round(Math.hypot(st.vx, st.vz) * 3.6);
    const rpmFrac = Math.max(0, Math.min(1, st.rpm / def.soundProfile.redlineRpm));
    const gearStr = st.gear === 0 ? 'R' : String(st.gear);

    const ctx = clusterCanvas.getContext('2d');
    if (ctx) {
      // Matte carbon instrument backing
      const bg = ctx.createLinearGradient(0, 0, 0, 240);
      bg.addColorStop(0, '#0B0E14');
      bg.addColorStop(1, '#121620');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 640, 240);

      // Left Analog Motorsport Tachometer Dial with tick marks & glowing needle
      const cx = 165;
      const cy = 132;
      const rad = 84;
      // Tachometer dial theme colors (classic-amber / jdm-crimson / cyber-cyan / white-face)
      const isWhiteFace = tachTheme === 'white-face';
      const dialBg = isWhiteFace ? '#EDEBE2' : '#0D1017';
      const dialStroke =
        tachTheme === 'cyber-cyan'
          ? '#38BDF8'
          : tachTheme === 'jdm-crimson'
            ? '#EF4444'
            : tachTheme === 'white-face'
              ? '#D92C32'
              : '#E9AA54';
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 6, 0, Math.PI * 2);
      ctx.fillStyle = dialBg;
      ctx.fill();
      ctx.strokeStyle = '#384152';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Tick marks 0..9k RPM (redline ticks above 80%)
      for (let t = 0; t <= 9; t++) {
        const a = Math.PI * 0.78 + (t / 9) * Math.PI * 1.44;
        ctx.strokeStyle = t >= 7 ? '#EF4444' : isWhiteFace ? '#1E2430' : '#D1D5DB';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (rad - 12), cy + Math.sin(a) * (rad - 12));
        ctx.lineTo(cx + Math.cos(a) * (rad - 2), cy + Math.sin(a) * (rad - 2));
        ctx.stroke();
      }

      // Illuminated RPM sweep arc
      ctx.strokeStyle = rpmFrac > 0.84 ? '#EF4444' : dialStroke;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, rad - 18, Math.PI * 0.78, Math.PI * (0.78 + rpmFrac * 1.44));
      ctx.stroke();

      // Crisp analog tachometer needle
      const needleAng = Math.PI * 0.78 + rpmFrac * Math.PI * 1.44;
      ctx.strokeStyle = '#FF3B30';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(needleAng) * 14, cy - Math.sin(needleAng) * 14);
      ctx.lineTo(cx + Math.cos(needleAng) * (rad - 10), cy + Math.sin(needleAng) * (rad - 10));
      ctx.stroke();

      ctx.fillStyle = isWhiteFace ? '#14171E' : '#F4F0E8';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(gearStr, cx, cy + 44);
      ctx.font = '13px sans-serif';
      ctx.fillStyle = isWhiteFace ? '#475569' : '#9CA3AF';
      ctx.fillText(`${Math.round(st.rpm)} RPM`, cx, cy + 68);

      // Center Digital Speedometer Readout
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'italic bold 72px monospace';
      ctx.fillText(String(speedKmh).padStart(3, '0'), 378, 134);
      ctx.fillStyle = dialStroke;
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('KM/H', 378, 166);

      // Right Boost Gauge & Telemetry Warning Lamps
      ctx.fillStyle = '#1E2430';
      ctx.fillRect(500, 62, 114, 22);
      ctx.fillStyle = st.boostTimer > 0 ? '#F5B84A' : '#D92C32';
      ctx.fillRect(500, 62, 114 * Math.min(1, st.nitro / def.nitroCapacity), 22);
      ctx.fillStyle = '#E5E7EB';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('TURBO BAR', 557, 50);

      if (st.drifting) {
        ctx.fillStyle = '#EF4444';
        ctx.fillText('SLIP / DRIFT', 557, 126);
      }
      if (st.slipstream > 0.2) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillText('SLIPSTREAM', 557, 154);
      }
      if (st.inGutter) {
        ctx.fillStyle = '#F5B84A';
        ctx.fillText('GUTTER HOOK', 557, 182);
      }

      clusterTex.needsUpdate = true;
    }

    if (mirrorsEnabled) {
      const mctx = mirrorCanvas.getContext('2d');
      if (mctx) {
        const grad = mctx.createLinearGradient(0, 0, 0, 72);
        grad.addColorStop(0, '#101B2E');
        grad.addColorStop(0.52, '#222834');
        grad.addColorStop(1, '#2D313A');
        mctx.fillStyle = grad;
        mctx.fillRect(0, 0, 256, 72);

        mctx.strokeStyle = 'rgba(233,170,84,0.65)';
        mctx.lineWidth = 3;
        mctx.beginPath();
        mctx.moveTo(128, 38);
        mctx.lineTo(128, 72);
        mctx.stroke();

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
      {/* Clearcoat metallic or carbon sculpted hood visible outside windshield */}
      <mesh position={[0, 0.77, 1.36]} rotation={[0.04, 0, 0]}>
        <boxGeometry args={[1.56, 0.08, 1.52]} />
        <meshPhysicalMaterial
          color={hoodIsCarbon ? '#222730' : hoodColor}
          map={hoodIsCarbon ? carbonPbr.map : null}
          normalMap={hoodIsCarbon ? carbonPbr.normalMap : null}
          metalness={hoodIsCarbon ? 0.24 : (hoodPbr?.metalness ?? 0.48)}
          roughness={hoodIsCarbon ? 0.3 : (hoodPbr?.roughness ?? 0.24)}
          clearcoat={hoodIsCarbon ? 0.85 : (hoodPbr?.clearcoat ?? 1.0)}
          clearcoatRoughness={hoodIsCarbon ? 0.14 : (hoodPbr?.clearcoatRoughness ?? 0.09)}
        />
      </mesh>
      <mesh position={[0, 0.81, 1.28]} rotation={[0.05, 0, 0]}>
        <boxGeometry args={[0.72, 0.04, 1.28]} />
        <meshPhysicalMaterial
          color={hoodIsCarbon ? '#222730' : hoodColor}
          map={hoodIsCarbon ? carbonPbr.map : null}
          normalMap={hoodIsCarbon ? carbonPbr.normalMap : null}
          metalness={hoodIsCarbon ? 0.24 : (hoodPbr?.metalness ?? 0.48)}
          roughness={hoodIsCarbon ? 0.3 : (hoodPbr?.roughness ?? 0.24)}
          clearcoat={hoodIsCarbon ? 0.85 : (hoodPbr?.clearcoat ?? 1.0)}
          clearcoatRoughness={hoodIsCarbon ? 0.14 : (hoodPbr?.clearcoatRoughness ?? 0.09)}
        />
      </mesh>

      {/* Soft-touch Alcantara/Leather Contoured Upper Dashboard Pad */}
      <mesh position={[0, 0.92, 0.56]} rotation={[0.08, 0, 0]}>
        <boxGeometry args={[1.6, 0.14, 0.56]} />
        <meshStandardMaterial color={style.dashColor} roughness={0.88} metalness={0.04} />
      </mesh>
      {/* Rounded front lip of upper dashboard */}
      <mesh position={[0, 0.91, 0.3]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.055, 1.6, 14]} />
        <meshStandardMaterial color={style.dashColor} roughness={0.82} metalness={0.06} />
      </mesh>

      {/* Mid-Dashboard Fascia Strip (Carbon Fiber or Soft-Touch Trim) */}
      <mesh position={[0, 0.78, 0.36]}>
        <boxGeometry args={[1.56, 0.18, 0.28]} />
        <meshPhysicalMaterial
          map={intCfg?.carbonTrim === false ? null : carbonPbr.map}
          normalMap={intCfg?.carbonTrim === false ? null : carbonPbr.normalMap}
          normalScale={new Vector2(0.5, 0.5)}
          color={intCfg?.carbonTrim === false ? '#1A1E26' : '#242933'}
          roughness={intCfg?.carbonTrim === false ? 0.72 : 0.34}
          metalness={intCfg?.carbonTrim === false ? 0.1 : 0.25}
          clearcoat={intCfg?.carbonTrim === false ? 0.15 : 0.7}
        />
      </mesh>
      {/* Customizable Anodized Interior Accent Pinstripe */}
      <mesh position={[0, 0.86, 0.215]}>
        <boxGeometry args={[1.5, 0.014, 0.018]} />
        <meshStandardMaterial
          color={trimAccent}
          emissive={trimAccent}
          emissiveIntensity={0.85}
          roughness={0.25}
        />
      </mesh>

      {/* Customizable Center Console Shifter (Stock / Weighted Ball / Sequential Tall / Katana JDM) */}
      <group position={[0.14, 0.76, 0.14]}>
        <mesh
          position={[0, intCfg?.shifter === 'sequential-tall' ? 0.16 : 0.08, 0]}
          rotation={[0.12, 0, 0]}
        >
          <cylinderGeometry
            args={[0.011, 0.014, intCfg?.shifter === 'sequential-tall' ? 0.32 : 0.16, 10]}
          />
          <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.18} />
        </mesh>
        {intCfg?.shifter === 'katana-jdm' ? (
          <mesh position={[0, 0.21, 0.02]} rotation={[0.12, 0, 0]}>
            <cylinderGeometry args={[0.024, 0.022, 0.18, 12]} />
            <meshStandardMaterial color={trimAccent} roughness={0.65} metalness={0.15} />
          </mesh>
        ) : intCfg?.shifter === 'sequential-tall' ? (
          <mesh position={[0, 0.34, 0.03]}>
            <cylinderGeometry args={[0.02, 0.022, 0.08, 12]} />
            <meshStandardMaterial color="#181C24" roughness={0.45} metalness={0.5} />
          </mesh>
        ) : (
          <mesh position={[0, 0.17, 0.015]}>
            <sphereGeometry args={[intCfg?.shifter === 'weighted-ball' ? 0.034 : 0.026, 14, 14]} />
            <meshStandardMaterial
              color={intCfg?.shifter === 'weighted-ball' ? '#E2E8F0' : '#1E222B'}
              metalness={intCfg?.shifter === 'weighted-ball' ? 0.94 : 0.35}
              roughness={intCfg?.shifter === 'weighted-ball' ? 0.14 : 0.55}
            />
          </mesh>
        )}
      </group>

      {/* Lower firewall, center console & metallic manual gear shifter */}
      <mesh position={[0, 0.45, 0.46]}>
        <boxGeometry args={[1.66, 0.56, 0.36]} />
        <meshStandardMaterial color="#111319" roughness={0.9} />
      </mesh>
      <mesh position={[0.14, 0.62, 0.16]} rotation={[-0.22, 0, 0]}>
        <boxGeometry args={[0.32, 0.38, 0.52]} />
        <meshStandardMaterial color="#181C24" roughness={0.78} />
      </mesh>
      {/* Passenger-side recessed climate vent & boost gauge pod */}
      <mesh position={[0.42, 0.8, 0.21]}>
        <boxGeometry args={[0.3, 0.08, 0.025]} />
        <meshStandardMaterial color="#0D0F14" roughness={0.7} metalness={0.3} />
      </mesh>
      <mesh position={[0.12, 0.99, 0.36]} rotation={[0.18, -0.25, 0]}>
        <cylinderGeometry args={[0.048, 0.052, 0.09, 16]} />
        <meshStandardMaterial color="#1B1F27" roughness={0.45} metalness={0.65} />
      </mesh>

      {/* Sculpted Open-Front Instrument Cluster Binnacle & Unobstructed High-DPI Gauges */}
      <mesh position={[-0.3, 1.175, 0.44]}>
        <boxGeometry args={[0.58, 0.032, 0.28]} />
        <meshStandardMaterial color="#151820" roughness={0.82} metalness={0.08} />
      </mesh>
      {[-0.58, -0.02].map((bx) => (
        <mesh key={bx} position={[bx, 1.07, 0.44]}>
          <boxGeometry args={[0.035, 0.21, 0.28]} />
          <meshStandardMaterial color="#151820" roughness={0.82} metalness={0.08} />
        </mesh>
      ))}
      <mesh position={[-0.3, 1.07, 0.315]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.52, 0.195]} />
        <meshBasicMaterial map={clusterTex} toneMapped={false} />
      </mesh>

      {/* Steering column & Suede/Brushed-Alloy 3-Spoke Motorsport Steering Wheel */}
      <mesh position={[-0.3, 0.89, 0.28]} rotation={[Math.PI / 2 + 0.24, 0, 0]}>
        <cylinderGeometry args={[0.048, 0.056, 0.26, 12]} />
        <meshStandardMaterial color="#1A1D24" roughness={0.75} />
      </mesh>
      {/* Customizable Steering Wheel (Stock / Deep-Dish / GT-Flat / Wood-Classic) */}
      <group
        ref={wheelRef}
        position={[-0.3, 0.9, intCfg?.steeringWheel === 'deep-dish' ? 0.11 : 0.15]}
        rotation={[0.24, 0, 0]}
      >
        <mesh scale={intCfg?.steeringWheel === 'gt-flat' ? [1.05, 0.88, 1] : [1, 1, 1]}>
          <torusGeometry args={[0.165, 0.022, 14, 32]} />
          <meshStandardMaterial
            color={intCfg?.steeringWheel === 'wood-classic' ? '#7C4A22' : '#191C22'}
            roughness={intCfg?.steeringWheel === 'wood-classic' ? 0.24 : 0.88}
            metalness={intCfg?.steeringWheel === 'wood-classic' ? 0.12 : 0.04}
          />
        </mesh>
        {/* Top dead-center racing stripe */}
        <mesh position={[0, intCfg?.steeringWheel === 'gt-flat' ? 0.145 : 0.165, 0]}>
          <boxGeometry args={[0.022, 0.047, 0.047]} />
          <meshStandardMaterial color={trimAccent} roughness={0.45} />
        </mesh>
        {/* Center horn boss */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.044, 0.048, 0.036, 16]} />
          <meshStandardMaterial color="#20242D" metalness={0.65} roughness={0.32} />
        </mesh>
        {/* 3 spokes */}
        <mesh position={[-0.08, 0, 0]}>
          <boxGeometry args={[0.135, 0.026, 0.016]} />
          <meshStandardMaterial
            color={intCfg?.steeringWheel === 'deep-dish' ? '#242934' : '#B4BDCB'}
            metalness={0.88}
            roughness={0.22}
          />
        </mesh>
        <mesh position={[0.08, 0, 0]}>
          <boxGeometry args={[0.135, 0.026, 0.016]} />
          <meshStandardMaterial
            color={intCfg?.steeringWheel === 'deep-dish' ? '#242934' : '#B4BDCB'}
            metalness={0.88}
            roughness={0.22}
          />
        </mesh>
        <mesh position={[0, -0.08, 0]}>
          <boxGeometry args={[0.028, 0.135, 0.016]} />
          <meshStandardMaterial
            color={intCfg?.steeringWheel === 'deep-dish' ? '#242934' : '#B4BDCB'}
            metalness={0.88}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* Interior Full-Cage A-Pillar Tubular Bars */}
      {intCfg?.rollCage === 'full-cage' &&
        [-0.65, 0.65].map((rx) => (
          <mesh key={`cage_${rx}`} position={[rx, 1.22, 0.36]} rotation={[-0.58, 0, rx > 0 ? 0.08 : -0.08]}>
            <cylinderGeometry args={[0.024, 0.024, 0.72, 10]} />
            <meshStandardMaterial color={intCfg.rollCageColor} metalness={0.6} roughness={0.26} />
          </mesh>
        ))}

      {/* Side Door Upper Bolsters */}
      {[-0.79, 0.79].map((dx) => (
        <mesh key={dx} position={[dx, 0.78, -0.05]}>
          <boxGeometry args={[0.08, 0.24, 1.05]} />
          <meshStandardMaterial color="#191D26" roughness={0.85} />
        </mesh>
      ))}

      {/* Tapered Sculpted Windshield A-Pillars & Top Roof Header */}
      {[-0.72, 0.72].map((px) => (
        <mesh key={px} position={[px, 1.24, 0.42]} rotation={[-0.58, 0, px > 0 ? 0.08 : -0.08]}>
          <cylinderGeometry args={[0.038, 0.048, 0.76, 10]} />
          <meshStandardMaterial color="#1A1E27" roughness={0.78} metalness={0.1} />
        </mesh>
      ))}
      <mesh position={[0, 1.54, 0.22]}>
        <boxGeometry args={[1.44, 0.075, 0.12]} />
        <meshStandardMaterial color="#1A1E27" roughness={0.82} />
      </mesh>
      {!style.openTop && (
        <mesh position={[0, 1.56, -0.35]}>
          <boxGeometry args={[1.44, 0.05, 1.15]} />
          <meshStandardMaterial color="#181B22" roughness={0.92} />
        </mesh>
      )}

      {/* Stalk-Mounted Anti-Glare Rearview Mirror */}
      {mirrorsEnabled && (
        <group position={[0, 1.43, 0.25]}>
          <mesh position={[0, 0.08, 0.02]}>
            <cylinderGeometry args={[0.012, 0.014, 0.12, 8]} />
            <meshStandardMaterial color="#1C2028" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.37, 0.105, 0.032]} />
            <meshStandardMaterial color="#14171E" roughness={0.42} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0, -0.018]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.34, 0.084]} />
            <meshBasicMaterial map={mirrorTex} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}
