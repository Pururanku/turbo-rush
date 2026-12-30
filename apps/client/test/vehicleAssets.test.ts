import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, beforeEach } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3, Vector3 } from 'three';
import { VEHICLE_LIST } from '@turbo-rush/shared';
import {
  getVehicleGlbUrl,
  isVehicleAssetFailed,
  loadVehicleGlb,
  preloadVehicleAssets,
  resetVehicleAssetCache,
} from '../src/game/assets/vehicleAssets';
import { PRESET_CONFIGS, useSettingsStore } from '../src/stores/useSettingsStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_ASSETS = path.resolve(__dirname, '../public/assets');

describe('PBR Asset Pipeline & Sculpted Vehicle GLBs', () => {
  beforeEach(() => {
    resetVehicleAssetCache();
  });

  it('compiles and stores valid glTF 2.0 binary (.glb) models for all 7 vehicles + LODs', async () => {
    const loader = new GLTFLoader();
    for (const v of VEHICLE_LIST) {
      for (const lod of [false, true]) {
        const filePath = path.join(
          PUBLIC_ASSETS,
          'models',
          'vehicles',
          `${v.id}${lod ? '_lod' : ''}.glb`,
        );
        expect(fs.existsSync(filePath), `Missing ${filePath}`).toBe(true);
        const buf = fs.readFileSync(filePath);
        // glTF 2.0 magic header "glTF"
        expect(buf.readUInt32LE(0)).toBe(0x46546c67);
        expect(buf.readUInt32LE(4)).toBe(2);

        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        const gltf = await new Promise<{ scene: import('three').Group }>((resolve, reject) => {
          loader.parse(ab, '', resolve, reject);
        });

        const box = new Box3().setFromObject(gltf.scene);
        const size = new Vector3();
        box.getSize(size);
        // Authentic vehicle footprint & zero ground clipping (tires touch y ~= 0)
        expect(size.x).toBeGreaterThan(1.7);
        expect(size.x).toBeLessThan(2.6);
        expect(size.z).toBeGreaterThan(3.9);
        expect(size.z).toBeLessThan(5.3);
        expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
        expect(box.min.y).toBeLessThan(0.05);

        // Required named rig hierarchy for animation & customization
        expect(gltf.scene.getObjectByName('Chassis')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Wheel_FL')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Wheel_FR')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Wheel_RL')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Wheel_RR')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Headlights')).toBeTruthy();
        expect(gltf.scene.getObjectByName('BrakeLights')).toBeTruthy();
        expect(gltf.scene.getObjectByName('Interior')).toBeTruthy();
      }
    }
  });

  it('publishes an accurate asset manifest covering all GLB models and PBR texture sets', () => {
    const manifestPath = path.join(PUBLIC_ASSETS, 'manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      vehicles: { id: string; heroTriangles: number; lodTriangles: number; license: string }[];
      textures: { file: string; bytes: number; license: string }[];
    };
    expect(manifest.vehicles).toHaveLength(VEHICLE_LIST.length);
    for (const entry of manifest.vehicles) {
      expect(entry.heroTriangles).toBeGreaterThan(10000);
      expect(entry.lodTriangles).toBeLessThan(entry.heroTriangles);
      expect(entry.license).toContain('MIT');
    }
    const textureNames = new Set(manifest.textures.map((t) => t.file));
    for (const required of [
      'asphalt_albedo.png',
      'asphalt_normal.png',
      'asphalt_roughness.png',
      'asphalt_wet_roughness.png',
      'cliff_rock_albedo.png',
      'cliff_rock_normal.png',
      'guardrail_albedo.png',
      'tire_tread_normal.png',
      'carbon_normal.png',
      'workshop_floor_albedo.png',
      'foliage_cedar.png',
      'foliage_pine.png',
      'foliage_maple.png',
      'foliage_bamboo.png',
      'foliage_fern.png',
      'headlight_projection.png',
      'car_contact_shadow.png',
    ]) {
      expect(textureNames.has(required), `Missing required PBR map ${required}`).toBe(true);
    }
  });

  it('handles missing/unreachable GLB fetch gracefully with fallback error reporting', async () => {
    expect(getVehicleGlbUrl('hachiro', false)).toBe('/assets/models/vehicles/hachiro.glb');
    expect(getVehicleGlbUrl('hachiro', true)).toBe('/assets/models/vehicles/hachiro_lod.glb');

    await expect(
      loadVehicleGlb('hachiro', false, 'http://127.0.0.1:1/nonexistent.glb'),
    ).rejects.toThrow();

    const progressUpdates: number[] = [];
    const result = await preloadVehicleAssets(['hachiro', 'kage'], false, (p) => {
      progressUpdates.push(p.ratio);
    });
    // In Node without an HTTP server, preload catches failures cleanly and completes with ratio=1
    expect(result.total).toBe(2);
    expect(result.loaded).toBe(2);
    expect(result.ratio).toBe(1);
    expect(progressUpdates[0]).toBe(0);
    expect(progressUpdates[progressUpdates.length - 1]).toBe(1);
    expect(isVehicleAssetFailed('hachiro', false)).toBe(true);
  });

  it('scales shadow resolution, reflections, vegetation, and render style cleanly across presets', () => {
    expect(PRESET_CONFIGS.low.shadowsEnabled).toBe(false);
    expect(PRESET_CONFIGS.low.reflectionQuality).toBe('low');
    expect(PRESET_CONFIGS.medium.shadowMapSize).toBe(512);
    expect(PRESET_CONFIGS.high.shadowMapSize).toBe(1024);
    expect(PRESET_CONFIGS.ultra.shadowMapSize).toBe(2048);
    expect(PRESET_CONFIGS.ultra.reflectionQuality).toBe('high');

    const store = useSettingsStore.getState();
    store.setRenderStyle('classic-anime');
    expect(useSettingsStore.getState().renderStyle).toBe('classic-anime');
    expect(useSettingsStore.getState().toonOutlines).toBe(true);

    store.setRenderStyle('semi-realistic');
    expect(useSettingsStore.getState().renderStyle).toBe('semi-realistic');
    expect(useSettingsStore.getState().toonOutlines).toBe(false);

    store.applyPreset('low');
    expect(useSettingsStore.getState().graphicsPreset).toBe('low');
    expect(useSettingsStore.getState().shadowsEnabled).toBe(false);

    store.applyPreset('high');
    expect(useSettingsStore.getState().graphicsPreset).toBe('high');
    expect(useSettingsStore.getState().shadowsEnabled).toBe(true);
  });
});
