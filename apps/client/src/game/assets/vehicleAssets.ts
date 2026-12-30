import { useEffect, useState } from 'react';
import type { Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { VehicleId } from '@turbo-rush/shared';

export interface LoadedVehicleAsset {
  id: VehicleId;
  lod: boolean;
  template: Group;
  url: string;
}

export interface VehicleLoadProgress {
  loaded: number;
  total: number;
  ratio: number;
  errors: string[];
}

const gltfLoader = new GLTFLoader();
const templateCache = new Map<string, Group>();
const inflightCache = new Map<string, Promise<Group>>();
const failedKeys = new Set<string>();

export function getVehicleGlbUrl(id: VehicleId, lod = false): string {
  return `/assets/models/vehicles/${id}${lod ? '_lod' : ''}.glb`;
}

export function getCachedVehicleTemplate(id: VehicleId, lod = false): Group | null {
  return templateCache.get(getVehicleGlbUrl(id, lod)) ?? null;
}

export function isVehicleAssetFailed(id: VehicleId, lod = false): boolean {
  return failedKeys.has(getVehicleGlbUrl(id, lod));
}

export function resetVehicleAssetCache(): void {
  templateCache.clear();
  inflightCache.clear();
  failedKeys.clear();
}

export function loadVehicleGlb(
  id: VehicleId,
  lod = false,
  customUrl?: string,
): Promise<Group> {
  const url = customUrl ?? getVehicleGlbUrl(id, lod);
  const cached = templateCache.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = inflightCache.get(url);
  if (pending) return pending;

  const promise = new Promise<Group>((resolve, reject) => {
    const handleFailure = (err: unknown) => {
      failedKeys.add(url);
      inflightCache.delete(url);
      reject(err instanceof Error ? err : new Error(`Failed to load ${url}`));
    };
    try {
      gltfLoader.load(
        url,
        (gltf) => {
          const scene = gltf.scene;
          scene.updateMatrixWorld(true);
          templateCache.set(url, scene);
          failedKeys.delete(url);
          inflightCache.delete(url);
          resolve(scene);
        },
        undefined,
        handleFailure,
      );
    } catch (err) {
      handleFailure(err);
    }
  });

  inflightCache.set(url, promise);
  return promise;
}

/**
 * Preload a list of vehicle GLB models cleanly before race start with progress callbacks.
 * Errors on individual models are caught gracefully so fallback geometry keeps the match playable.
 */
export async function preloadVehicleAssets(
  ids: readonly VehicleId[],
  lod = false,
  onProgress?: (progress: VehicleLoadProgress) => void,
): Promise<VehicleLoadProgress> {
  const uniqueIds = Array.from(new Set(ids));
  const total = uniqueIds.length;
  let loaded = 0;
  const errors: string[] = [];

  if (total === 0) {
    const done: VehicleLoadProgress = { loaded: 0, total: 0, ratio: 1, errors };
    onProgress?.(done);
    return done;
  }

  onProgress?.({ loaded: 0, total, ratio: 0, errors: [] });

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        await loadVehicleGlb(id, lod);
      } catch (err) {
        errors.push(`${id}: ${err instanceof Error ? err.message : 'load error'}`);
      } finally {
        loaded += 1;
        onProgress?.({
          loaded,
          total,
          ratio: loaded / total,
          errors: [...errors],
        });
      }
    }),
  );

  return { loaded, total, ratio: 1, errors };
}

/**
 * React hook returning the cached GLB template for a vehicle (or null while loading / on fallback).
 */
export function useVehicleGlb(
  id: VehicleId,
  lod = false,
): { template: Group | null; error: boolean } {
  const url = getVehicleGlbUrl(id, lod);
  const [state, setState] = useState<{ template: Group | null; error: boolean }>(() => ({
    template: templateCache.get(url) ?? null,
    error: failedKeys.has(url),
  }));

  useEffect(() => {
    const cached = templateCache.get(url);
    if (cached) {
      setState({ template: cached, error: false });
      return;
    }
    let active = true;
    loadVehicleGlb(id, lod)
      .then((scene) => {
        if (active) setState({ template: scene, error: false });
      })
      .catch(() => {
        if (active) setState({ template: null, error: true });
      });
    return () => {
      active = false;
    };
  }, [id, lod, url]);

  return state;
}
