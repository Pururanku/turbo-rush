import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, ChromaticAberration, EffectComposer } from '@react-three/postprocessing';
import { Vector2 } from 'three';
import type { GameController } from '../systems/GameController';
import { useSettingsStore, type GraphicsPreset } from '../../stores/useSettingsStore';

interface EffectsProps {
  controller: GameController;
  preset: GraphicsPreset;
  onPerfSample?: (fps: number, drawCalls: number, triangles: number) => void;
}

export function Effects({ controller, preset, onPerfSample }: EffectsProps) {
  const { gl } = useThree();
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const frameCount = useRef(0);
  const accumTime = useRef(0);
  const chromaOffset = useRef(new Vector2(0, 0));

  useFrame((_state, delta) => {
    frameCount.current += 1;
    accumTime.current += delta;
    if (accumTime.current >= 0.5) {
      const fps = frameCount.current / accumTime.current;
      onPerfSample?.(Math.round(fps), gl.info.render.calls, gl.info.render.triangles);
      frameCount.current = 0;
      accumTime.current = 0;
    }

    const local = controller.getLocalRenderCar();
    const boosting = local ? local.state.boostTimer > 0 : false;
    const amt = !reducedMotion && preset === 'high' && boosting ? 0.0022 : 0;
    chromaOffset.current.set(amt, amt);
  });

  if (preset === 'low') {
    return null;
  }

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={0.95}
        intensity={preset === 'high' ? 0.65 : 0.45}
      />
      <ChromaticAberration
        offset={chromaOffset.current}
        radialModulation={false}
        modulationOffset={0.15}
      />
    </EffectComposer>
  );
}
