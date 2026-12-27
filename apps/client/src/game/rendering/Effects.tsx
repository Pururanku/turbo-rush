import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type { GameController } from '../systems/GameController';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface EffectsProps {
  controller: GameController;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}

/**
 * Controlled anime film post-processing:
 * - High-threshold selective bloom so only headlights, taillights, streetlamps & flames glow softly
 * - Subtle cinematic vignette for nighttime mountain depth
 */
export function Effects({ onPerfSample }: EffectsProps) {
  const { gl } = useThree();
  const postEnabled = useSettingsStore((s) => s.postProcessingEnabled);
  const preset = useSettingsStore((s) => s.graphicsPreset);
  const frameCount = useRef(0);
  const accumTime = useRef(0);

  useFrame((_state, delta) => {
    frameCount.current += 1;
    accumTime.current += delta;
    if (accumTime.current >= 0.5) {
      const fps = frameCount.current / accumTime.current;
      onPerfSample?.(Math.round(fps), gl.info.render.calls, gl.info.render.triangles);
      frameCount.current = 0;
      accumTime.current = 0;
    }
  });

  if (!postEnabled) {
    return null;
  }

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.02}
        intensity={preset === 'ultra' ? 0.48 : 0.36}
      />
      <Vignette eskil={false} offset={0.25} darkness={0.42} />
    </EffectComposer>
  );
}
