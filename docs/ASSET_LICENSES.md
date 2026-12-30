# Turbo Rush: Midnight Pass — Asset Provenance & License Manifest

All visual, 3D model, texture, audio, and font assets in **Turbo Rush: Midnight Pass** are verified redistributable and compliant with academic and open-source redistribution guidelines. No copyrighted franchise assets, trademarked automotive manufacturer models, or unverified third-party rips are included.

Machine-readable catalog: [`apps/client/public/assets/manifest.json`](../apps/client/public/assets/manifest.json).

---

## 1. Sculpted 3D Vehicle Models (glTF 2.0 Binary `.glb`)

All 7 vehicles (each with a full-detail **Near LOD** `.glb` and lightweight **Distant LOD** `_lod.glb`) are **100% original project-authored parametric sculpted 3D meshes** compiled directly by [`scripts/build-vehicle-glbs.mjs`](../scripts/build-vehicle-glbs.mjs) under the repository's **[MIT License](../LICENSE)**.

Each `.glb` exposes a normalized automotive rig hierarchy (`Chassis`, `Chassis_Paint`, `Glass_Tinted`, `Headlights`, `BrakeLights`, `ReverseLights`, `Interior`, `SteeringWheel`, `Spoiler_Stock`/`GT`/`Ducktail`, `Vinyl_*`, `Steer_FL/FR`, `Brake_FL/FR/RL/RR`, `Wheel_FL/FR/RL/RR` with 4 selectable alloy rim geometries) verified by automated `GLTFLoader` unit tests (`apps/client/test/vehicleAssets.test.ts`).

| Vehicle ID | Archetype | Hero GLB | Hero Triangles | Hero Size | Distant LOD GLB | LOD Triangles | LOD Size | License |
|---|---|---|---:|---:|---|---:|---:|---|
| `hachiro` | 1980s wedge fastback touge coupe (pop-up lights) | `public/assets/models/vehicles/hachiro.glb` | 16,392 | 711.5 KB | `hachiro_lod.glb` | 7,848 | 372.9 KB | MIT (Original) |
| `kage` | 1990s low-slung turbocharged drift coupe | `public/assets/models/vehicles/kage.glb` | 17,604 | 751.6 KB | `kage_lod.glb` | 9,056 | 412.8 KB | MIT (Original) |
| `raijin` | Wide-body GT coupe (quad LED tail rings) | `public/assets/models/vehicles/raijin.glb` | 20,420 | 843.4 KB | `raijin_lod.glb` | 11,872 | 504.7 KB | MIT (Original) |
| `kitsune` | Curved rotary teardrop fastback coupe | `public/assets/models/vehicles/kitsune.glb` | 16,496 | 717.5 KB | `kitsune_lod.glb` | 7,940 | 378.4 KB | MIT (Original) |
| `hayate` | 4-door AWD rally turbo sedan (hood scoop, fogs) | `public/assets/models/vehicles/hayate.glb` | 17,908 | 769.7 KB | `hayate_lod.glb` | 9,360 | 430.8 KB | MIT (Original) |
| `shiden` | Long-nose wide-hipped twin-turbo GT coupe | `public/assets/models/vehicles/shiden.glb` | 20,652 | 857.9 KB | `shiden_lod.glb` | 12,104 | 519.2 KB | MIT (Original) |
| `enso` | Compact open-top roadster (chrome roll hoops) | `public/assets/models/vehicles/enso.glb` | 16,760 | 725.0 KB | `enso_lod.glb` | 9,392 | 438.1 KB | MIT (Original) |

### Why Original Parametric GLBs Were Authored Instead of Branded Third-Party Rips
Real-world branded JDM production cars carry strict manufacturer trade-dress and trademark restrictions and are rarely available under true CC0 / public domain licenses. Authoring an in-repo parametric double-curved automotive `.glb` compiler guarantees:
- **100% original fictional designs** with zero trademark or copyright risk.
- **Exact wheelbase, track width, and ground-contact (`minY ≈ 0.002 m`) alignment** with the authoritative multiplayer physics in `packages/shared`.
- **Full runtime customization support** (4 alloy wheel geometries, 4 spoiler configurations, 4 conformal vinyl liveries, animated pop-up lights, spinning wheels, steering knuckles, stationary brake rotors/calipers, and clearcoat metallic paint).

Teams wishing to replace any vehicle later with an externally commissioned or CC-BY artist `.glb` can drop the normalized `.glb` into `apps/client/public/assets/models/vehicles/<id>.glb` matching the named rig hierarchy documented above and append attribution to this file.

---

## 2. Physically Based Rendering (PBR) Texture Maps & Foliage Atlases

All 31 PBR textures in `apps/client/public/assets/textures/` (total ~9.37 MB uncompressed PNGs across all maps; cached individually per browser session) are **100% original assets** synthesized offline by [`scripts/build-pbr-textures.mjs`](../scripts/build-pbr-textures.mjs) using deterministic multi-octave fBM synthesis, Sobel tangent-space normal baking, and botanical rasterization (**MIT License**).

| Surface / Category | Files (`apps/client/public/assets/textures/`) | Resolution | Channels | License |
|---|---|---|---|---|
| Mountain Touge Asphalt | `asphalt_albedo.png`, `asphalt_normal.png`, `asphalt_roughness.png`, `asphalt_wet_roughness.png`, `asphalt_ao.png` | 1024×1024 (albedo) / 512×512 (maps) | Albedo, Normal, Dry Roughness, Wet Puddle Roughness, AO | MIT (Original) |
| Stratified Cliff & Retaining Wall | `cliff_rock_albedo.png`, `cliff_rock_normal.png`, `cliff_rock_roughness.png` | 1024×1024 / 512×512 | Albedo, Normal, Roughness | MIT (Original) |
| Forest Floor & Valley Terrain | `terrain_forest_albedo.png`, `terrain_forest_normal.png`, `terrain_forest_roughness.png` | 512×512 | Albedo, Normal, Roughness | MIT (Original) |
| Galvanized W-Beam Steel Guardrail | `guardrail_albedo.png`, `guardrail_normal.png`, `guardrail_roughness.png` | 512×512 | Albedo, Normal, Roughness | MIT (Original) |
| Semi-Slick Sport Tire Tread | `tire_tread_albedo.png`, `tire_tread_normal.png` | 512×512 | Albedo, Normal | MIT (Original) |
| 2×2 Twill Carbon Fiber | `carbon_albedo.png`, `carbon_normal.png` | 512×512 | Albedo, Normal | MIT (Original) |
| Tuner Workshop Epoxy Floor | `workshop_floor_albedo.png`, `workshop_floor_normal.png`, `workshop_floor_roughness.png` | 1024×1024 / 512×512 | Albedo, Normal, Roughness | MIT (Original) |
| Japanese Sugi Cedar Bark | `bark_albedo.png`, `bark_normal.png` | 512×512 | Albedo, Normal | MIT (Original) |
| Botanical Japanese Foliage Atlases | `foliage_cedar.png`, `foliage_pine.png`, `foliage_maple.png`, `foliage_bamboo.png`, `foliage_fern.png` | 512×512 RGBA | Alpha-tested Color + Opacity | MIT (Original) |
| Lighting, AO & Particle Sprites | `smoke_puff.png`, `headlight_projection.png`, `car_contact_shadow.png` | 256×256 – 512×512 RGBA | Soft radial smoke/spray, asymmetric low-beam pool, chassis contact AO | MIT (Original) |

---

## 3. Environment Lighting (HDRI / PMREM), Audio & Typography

| Asset | Source / Implementation | License |
|---|---|---|
| Sky & Workshop HDR Reflection Maps | Runtime GPU-generated floating-point PMREM cubemaps via `@react-three/drei` `<Environment>` + `<Lightformer>` studio & mountain sky domes (`SceneEnvironment.tsx`) — zero external multi-megabyte `.hdr` files required | MIT (Original) |
| Audio (Engines, SFX, Rain, Eurobeat Synth) | 100% original procedural Web Audio API synthesis (`apps/client/src/game/systems/audio.ts`) | MIT (Original) |
| Typography (`Orbitron`, `Inter`) | Bundled locally via `@fontsource/orbitron` and `@fontsource/inter` | **SIL Open Font License 1.1** |
