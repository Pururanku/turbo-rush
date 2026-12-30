import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { InstancedMesh, Mesh } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface EffectsProps {
  controller?: GameController;
  enableDof?: boolean;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}

/**
 * Compute real visible 3D scene mesh draw-call & triangle telemetry directly from the scene graph
 * (accurate even when EffectComposer runs a final 1-triangle post-processing pass!).
 */
function measureVisibleSceneStats(scene: import('three').Scene): { drawCalls: number; triangles: number } {
  let drawCalls = 0;
  let triangles = 0;
  scene.traverseVisible((obj) => {
    if (obj instanceof InstancedMesh) {
      drawCalls += 1;
      const geo = obj.geometry;
      const triPerInst = geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
      triangles += triPerInst * obj.count;
    } else if (obj instanceof Mesh) {
      drawCalls += 1;
      const geo = obj.geometry;
      triangles += geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
    }
  });
  return { drawCalls, triangles: Math.round(triangles) };
}

/**
 * Semi-realistic automotive cinematography post-processing:
 * - High-threshold selective mipmap bloom (headlights, LED taillights, streetlamps, turbo flame)
 * - Subtle ACES Filmic tone mapping & natural edge vignette
 * - Optional shallow Depth of Field strictly limited to Replay / Photo Mode (never live racing!)
 */
export function Effects({ enableDof = false, onPerfSample }: EffectsProps) {
  const { scene } = useThree();
  const postEnabled = useSettingsStore((s) => s.postProcessingEnabled);
  const dofEnabled = useSettingsStore((s) => s.dofEnabled);
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const frameCount = useRef(0);
  const accumTime = useRef(0);

  useFrame((_state, delta) => {
    frameCount.current += 1;
    accumTime.current += delta;
    if (accumTime.current >= 0.5) {
      const fps = frameCount.current / accumTime.current;
      const { drawCalls, triangles } = measureVisibleSceneStats(scene);
      onPerfSample?.(Math.round(fps), drawCalls, triangles);
      frameCount.current = 0;
      accumTime.current = 0;
    }
  });

  if (!postEnabled) {
    return null;
  }

  const useDof = enableDof && dofEnabled && (preset === 'high' || preset === 'ultra');

  if (useDof) {
    return (
      <EffectComposer multisampling={preset === 'ultra' ? 4 : 0}>
        <DepthOfField focusDistance={0.014} focalLength={0.045} bokehScale={1.8} />
        <Bloom
          mipmapBlur
          luminanceThreshold={1.15}
          intensity={preset === 'ultra' ? 0.44 : 0.34}
        />
        <Vignette eskil={false} offset={0.28} darkness={0.38} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={preset === 'ultra' ? 4 : 0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.15}
        intensity={preset === 'ultra' ? 0.44 : 0.34}
      />
      <Vignette eskil={false} offset={0.28} darkness={0.38} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
