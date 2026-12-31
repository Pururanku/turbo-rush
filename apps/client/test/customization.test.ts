import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  AUTOMOTIVE_PAINT_PRESETS,
  CUSTOMIZATION_PRESETS,
  PAINT_FINISHES,
  VEHICLE_LIST,
  createFactoryCustomization,
} from '@turbo-rush/shared';
import { computeAutomotivePaintParams } from '../src/game/vehicles/paintMaterials';
import { useAppStore } from '../src/stores/useAppStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(__dirname, '../public/assets/models/vehicles');

describe('JDM Customization PBR Materials, Multi-Zone GLBs & Saved Builds', () => {
  it('tunes Midnight Sapphire Metallic (#0754A6) and all 8 paint finishes within automotive PBR targets', () => {
    const sapphirePreset = AUTOMOTIVE_PAINT_PRESETS.find((p) => p.id === 'midnight-sapphire')!;
    const base = createFactoryCustomization('raijin');
    const sapphirePaint = {
      ...base.paint,
      primaryColor: sapphirePreset.hex,
      secondaryColor: sapphirePreset.secondaryHex,
      finish: 'metallic' as const,
      metallicIntensity: sapphirePreset.metallicIntensity,
      clearcoatStrength: sapphirePreset.clearcoatStrength,
      flakeScale: sapphirePreset.flakeScale,
    };

    const p = computeAutomotivePaintParams(sapphirePaint);
    expect(p.color).toBe('#0754A6');
    expect(p.metalness).toBeGreaterThanOrEqual(0.65);
    expect(p.metalness).toBeLessThanOrEqual(0.85);
    expect(p.roughness).toBeGreaterThanOrEqual(0.20);
    expect(p.roughness).toBeLessThanOrEqual(0.30);
    expect(p.clearcoat).toBeGreaterThanOrEqual(0.9);
    expect(p.clearcoatRoughness).toBeGreaterThanOrEqual(0.08);
    expect(p.clearcoatRoughness).toBeLessThanOrEqual(0.18);
    expect(p.useFlakes).toBe(true);

    // Verify all 8 finishes produce distinct physical lighting responses
    const byFinish = Object.fromEntries(
      PAINT_FINISHES.map((fin) => [
        fin,
        computeAutomotivePaintParams({ ...sapphirePaint, finish: fin }),
      ]),
    );
    expect(byFinish.matte.clearcoat).toBe(0);
    expect(byFinish.matte.roughness).toBeGreaterThan(0.7);
    expect(byFinish.satin.roughness).toBeGreaterThan(byFinish.gloss.roughness);
    expect(byFinish.satin.roughness).toBeLessThan(byFinish.matte.roughness);
    expect(byFinish.pearlescent.iridescence).toBeGreaterThan(0.6);
    expect(byFinish.iridescent.iridescence).toBe(1.0);
    expect(byFinish['brushed-metal'].useBrushed).toBe(true);
    expect(byFinish['brushed-metal'].metalness).toBeGreaterThanOrEqual(0.88);
    expect(byFinish.candy.clearcoat).toBe(1.0);
  });

  it('embeds multi-zone body panels and all 8 sculpted alloy wheel nodes in every hero GLB', async () => {
    const loader = new GLTFLoader();
    const requiredZones = [
      'Chassis_Paint',
      'Zone_Hood',
      'Zone_FrontBumper',
      'Zone_RearBumper',
      'Zone_SideSkirts',
      'Mirrors_Stock',
      'Plate_Front',
      'Plate_Rear',
      'Exhaust_Stock',
    ];
    const requiredWheelPrefixes = [
      'Rim_5Spoke',
      'Rim_6Spoke',
      'Rim_MultiSpoke',
      'Rim_Mesh',
      'Rim_DeepDish',
      'Rim_Forged',
      'Rim_RetroJdm',
      'Rim_RallyGold',
    ];

    for (const v of VEHICLE_LIST) {
      const buf = fs.readFileSync(path.join(MODELS_DIR, `${v.id}.glb`));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const gltf = await new Promise<{ scene: import('three').Group }>((resolve, reject) => {
        loader.parse(ab, '', resolve, reject);
      });

      for (const nodeName of requiredZones) {
        expect(gltf.scene.getObjectByName(nodeName), `${v.id} missing ${nodeName}`).toBeTruthy();
      }
      if (v.id !== 'enso') {
        expect(gltf.scene.getObjectByName('Zone_Roof'), `${v.id} missing Zone_Roof`).toBeTruthy();
      }
      for (const prefix of requiredWheelPrefixes) {
        expect(
          gltf.scene.getObjectByName(`${prefix}_FL`),
          `${v.id} missing ${prefix}_FL`,
        ).toBeTruthy();
      }
    }
  });

  it('supports saving, loading, renaming, duplicating, deleting builds and custom colors in store', () => {
    const store = useAppStore.getState();
    store.setVehicleId('raijin');
    const sap = CUSTOMIZATION_PRESETS[0].build('raijin');
    store.setCustomization(sap);

    expect(useAppStore.getState().color).toBe('#0754A6');
    expect(useAppStore.getState().customization.paint.finish).toBe('metallic');
    expect(useAppStore.getState().customization.wheels.design).toBe('6-spoke');

    // Save custom color
    store.addCustomColor('#1A73E8');
    expect(useAppStore.getState().customColors).toContain('#1A73E8');

    // Save, rename, duplicate, switch away, load back, and delete build
    const saved = store.saveBuild('Sapphire Spec');
    expect(useAppStore.getState().savedBuilds.some((b) => b.id === saved.id)).toBe(true);

    store.renameBuild(saved.id, 'Wangan Sapphire');
    expect(useAppStore.getState().savedBuilds.find((b) => b.id === saved.id)?.name).toBe(
      'Wangan Sapphire',
    );

    const dup = store.duplicateBuild(saved.id);
    expect(dup).toBeTruthy();

    // Switch car & reset to factory, then load saved build back
    store.setVehicleId('hachiro');
    expect(useAppStore.getState().vehicleId).toBe('hachiro');
    expect(store.loadBuild(saved.id)).toBe(true);
    expect(useAppStore.getState().vehicleId).toBe('raijin');
    expect(useAppStore.getState().customization.paint.primaryColor).toBe('#0754A6');

    store.deleteBuild(saved.id);
    if (dup) store.deleteBuild(dup.id);
    store.removeCustomColor('#1A73E8');
  });
});
