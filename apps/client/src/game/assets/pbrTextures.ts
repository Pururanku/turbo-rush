import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';

export interface PbrTextureSet {
  map: Texture;
  normalMap?: Texture;
  roughnessMap?: Texture;
  wetRoughnessMap?: Texture;
  aoMap?: Texture;
}

const loader = new TextureLoader();
const texCache = new Map<string, Texture>();

interface TexLoadOpts {
  srgb?: boolean;
  repeat?: [number, number];
  clamp?: boolean;
  anisotropy?: number;
}

export function loadPbrTexture(filename: string, opts: TexLoadOpts = {}): Texture {
  const key = `${filename}|${opts.srgb ? 's' : 'l'}|${opts.repeat?.join(',') ?? '1,1'}|${opts.clamp ? 'c' : 'r'}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const url = `/assets/textures/${filename}`;
  const tex = loader.load(
    url,
    () => {
      tex.needsUpdate = true;
    },
    undefined,
    () => {
      // Keep valid blank Three.js Texture fallback on network error so rendering never crashes
    },
  );
  tex.colorSpace = opts.srgb ? SRGBColorSpace : NoColorSpace;
  tex.wrapS = opts.clamp ? ClampToEdgeWrapping : RepeatWrapping;
  tex.wrapT = opts.clamp ? ClampToEdgeWrapping : RepeatWrapping;
  if (opts.repeat) {
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.anisotropy = opts.anisotropy ?? 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;

  texCache.set(key, tex);
  return tex;
}

export function getAsphaltPbrSet(anisotropy = 8): PbrTextureSet {
  return {
    map: loadPbrTexture('asphalt_albedo.png', { srgb: true, anisotropy }),
    normalMap: loadPbrTexture('asphalt_normal.png', { srgb: false, anisotropy }),
    roughnessMap: loadPbrTexture('asphalt_roughness.png', { srgb: false, anisotropy }),
    wetRoughnessMap: loadPbrTexture('asphalt_wet_roughness.png', { srgb: false, anisotropy }),
    aoMap: loadPbrTexture('asphalt_ao.png', { srgb: false, anisotropy }),
  };
}

export function getCliffPbrSet(anisotropy = 4): PbrTextureSet {
  return {
    map: loadPbrTexture('cliff_rock_albedo.png', { srgb: true, anisotropy }),
    normalMap: loadPbrTexture('cliff_rock_normal.png', { srgb: false, anisotropy }),
    roughnessMap: loadPbrTexture('cliff_rock_roughness.png', { srgb: false, anisotropy }),
  };
}

export function getForestTerrainPbrSet(repeat: [number, number] = [28, 28]): PbrTextureSet {
  return {
    map: loadPbrTexture('terrain_forest_albedo.png', { srgb: true, repeat, anisotropy: 4 }),
    normalMap: loadPbrTexture('terrain_forest_normal.png', { srgb: false, repeat, anisotropy: 4 }),
    roughnessMap: loadPbrTexture('terrain_forest_roughness.png', { srgb: false, repeat, anisotropy: 4 }),
  };
}

export function getGuardrailPbrSet(): PbrTextureSet {
  return {
    map: loadPbrTexture('guardrail_albedo.png', { srgb: true, repeat: [2, 1], anisotropy: 4 }),
    normalMap: loadPbrTexture('guardrail_normal.png', { srgb: false, repeat: [2, 1], anisotropy: 4 }),
    roughnessMap: loadPbrTexture('guardrail_roughness.png', { srgb: false, repeat: [2, 1], anisotropy: 4 }),
  };
}

export function getTirePbrSet(): PbrTextureSet {
  return {
    map: loadPbrTexture('tire_tread_albedo.png', { srgb: true, repeat: [1, 4], anisotropy: 4 }),
    normalMap: loadPbrTexture('tire_tread_normal.png', { srgb: false, repeat: [1, 4], anisotropy: 4 }),
  };
}

export function getCarbonPbrSet(): PbrTextureSet {
  return {
    map: loadPbrTexture('carbon_albedo.png', { srgb: true, repeat: [4, 4], anisotropy: 4 }),
    normalMap: loadPbrTexture('carbon_normal.png', { srgb: false, repeat: [4, 4], anisotropy: 4 }),
  };
}

export function getWorkshopFloorPbrSet(): PbrTextureSet {
  return {
    map: loadPbrTexture('workshop_floor_albedo.png', { srgb: true, anisotropy: 8 }),
    normalMap: loadPbrTexture('workshop_floor_normal.png', { srgb: false, anisotropy: 8 }),
    roughnessMap: loadPbrTexture('workshop_floor_roughness.png', { srgb: false, anisotropy: 8 }),
  };
}

export function getBarkPbrSet(): PbrTextureSet {
  return {
    map: loadPbrTexture('bark_albedo.png', { srgb: true, repeat: [1, 3], anisotropy: 4 }),
    normalMap: loadPbrTexture('bark_normal.png', { srgb: false, repeat: [1, 3], anisotropy: 4 }),
  };
}

export function getFoliageTexture(species: 'cedar' | 'pine' | 'maple' | 'bamboo' | 'fern'): Texture {
  return loadPbrTexture(`foliage_${species}.png`, { srgb: true, clamp: true, anisotropy: 4 });
}

export function getSmokePuffTexture(): Texture {
  return loadPbrTexture('smoke_puff.png', { srgb: true, clamp: true, anisotropy: 2 });
}

export function getHeadlightProjectionTexture(): Texture {
  return loadPbrTexture('headlight_projection.png', { srgb: true, clamp: true, anisotropy: 4 });
}

export function getCarContactShadowTexture(): Texture {
  return loadPbrTexture('car_contact_shadow.png', { srgb: true, clamp: true, anisotropy: 2 });
}
