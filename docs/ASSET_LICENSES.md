# Turbo Rush: Midnight Pass — Asset Provenance & License Manifest

All visual, 3D model, texture, audio, and font assets in **Turbo Rush: Midnight Pass** are verified redistributable and compliant with academic and open-source redistribution guidelines. No copyrighted franchise assets, trademarked automotive manufacturer models, or unverified third-party rips are included.

Machine-readable catalog: [`apps/client/public/assets/manifest.json`](../apps/client/public/assets/manifest.json).

---

## 1. Sculpted 3D Vehicle Models (glTF 2.0 Binary `.glb`)

All 7 vehicles (each with a full-detail **Near LOD** `.glb` and lightweight **Distant LOD** `_lod.glb`) are **100% original project-authored parametric sculpted 3D meshes** compiled directly by [`scripts/build-vehicle-glbs.mjs`](../scripts/build-vehicle-glbs.mjs) under the repository's **[MIT License](../LICENSE)**.

Each `.glb` (v3.0 multi-zone & 8-wheel edition) exposes a normalized automotive rig hierarchy (`Chassis`, `Chassis_Paint`, `Zone_Roof`, `Zone_Hood`, `Zone_FrontBumper`, `Zone_RearBumper`, `Zone_SideSkirts`, `Mirrors_Stock`, `Splitter_Stock`, `Diffuser_Stock`, `Exhaust_Stock`, `Plate_Front`, `Plate_Rear`, `Glass_Tinted`, `Headlights`, `BrakeLights`, `ReverseLights`, `Interior`, `SteeringWheel`, `Spoiler_Stock`/`GT`/`Ducktail`, `Vinyl_*`, `Steer_FL/FR`, `Brake_FL/FR/RL/RR`, `Wheel_FL/FR/RL/RR` with all **8 selectable sculpted alloy rim designs** plus separate `Mat_RimLip` and `Mat_RimCap` material slots) verified by automated `GLTFLoader` unit tests (`apps/client/test/vehicleAssets.test.ts`).

| Vehicle ID | Archetype | Hero GLB | Hero Triangles | Hero Size | Distant LOD GLB | LOD Triangles | LOD Size | License |
|---|---|---|---:|---:|---|---:|---:|---|
| `hachiro` | 1980s wedge fastback touge coupe (pop-up lights) | `public/assets/models/vehicles/hachiro.glb` | 21,248 | 975.9 KB | `hachiro_lod.glb` | 8,928 | 480.9 KB | MIT (Original) |
| `kage` | 1990s low-slung turbocharged drift coupe | `public/assets/models/vehicles/kage.glb` | 22,460 | 1,016.1 KB | `kage_lod.glb` | 10,136 | 521.0 KB | MIT (Original) |
| `raijin` | Wide-body GT coupe (quad LED tail rings) | `public/assets/models/vehicles/raijin.glb` | 25,276 | 1,108.0 KB | `raijin_lod.glb` | 12,952 | 613.1 KB | MIT (Original) |
| `kitsune` | Curved rotary teardrop fastback coupe | `public/assets/models/vehicles/kitsune.glb` | 21,352 | 982.1 KB | `kitsune_lod.glb` | 9,020 | 486.7 KB | MIT (Original) |
| `hayate` | 4-door AWD rally turbo sedan (hood scoop, fogs) | `public/assets/models/vehicles/hayate.glb` | 22,764 | 1,034.1 KB | `hayate_lod.glb` | 10,440 | 539.0 KB | MIT (Original) |
| `shiden` | Long-nose wide-hipped twin-turbo GT coupe | `public/assets/models/vehicles/shiden.glb` | 25,508 | 1,122.5 KB | `shiden_lod.glb` | 13,184 | 627.6 KB | MIT (Original) |
| `enso` | Compact open-top roadster (chrome roll hoops) | `public/assets/models/vehicles/enso.glb` | 21,616 | 988.8 KB | `enso_lod.glb` | 10,472 | 545.5 KB | MIT (Original) |

### Why Original Parametric GLBs Were Authored Instead of Branded Third-Party Rips
Real-world branded JDM production cars carry strict manufacturer trade-dress and trademark restrictions and are rarely available under true CC0 / public domain licenses. Authoring an in-repo parametric double-curved automotive `.glb` compiler guarantees:
- **100% original fictional designs** with zero trademark or copyright risk.
- **Exact wheelbase, track width, and ground-contact (`minY ≈ 0.002 m`) alignment** with the authoritative multiplayer physics in `packages/shared`.
- **Full runtime customization support** (8 alloy wheel geometries, multi-zone independent body panels, 7 spoiler configurations, 6 body kits + curved lofted aero parts, 5 hoods, 6 exhaust systems, conformal vinyl liveries + 6-layer fictional decals, dynamic Japanese vanity plates, animated pop-up lights, spinning wheels & sidewall lettering, steering knuckles, stationary brake rotors/calipers, and 8 physically based automotive paint finishes including Midnight Sapphire Metallic).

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
| Runtime Automotive Customization Maps | Procedural in-memory textures (`apps/client/src/game/vehicles/paintMaterials.ts`) | 256×256 – 512×256 | Micro-metallic paint flake normal map, anisotropic brushed-metal normal map, dynamic Japanese vanity license plates, spinning tire sidewall lettering, and original fictional motorsport/kanji decal layers (zero external URLs, zero copyrighted logos) | MIT (Original) |

---

## 3. Studio Audio Assets & Original Japanese Racing Soundtrack (`Ogg Opus`)

All **86 compressed Ogg Opus (`.ogg`, 48 kHz) audio assets** (`3.58 MB` total across all 8 organized subdirectories under `apps/client/public/assets/audio/`) are **100% original project-authored assets** compiled offline by [`scripts/build-audio-assets.mjs`](../scripts/build-audio-assets.mjs) (`scripts/audio/{dsp,engineSynth,fxSynth,musicSynth,oggOpusEncoder}.mjs`) and verified decodable via Chromium `AudioContext.decodeAudioData()` under the repository's **[MIT License](../LICENSE)**.

Machine-readable audio manifest: [`apps/client/public/assets/audio/manifest.json`](../apps/client/public/assets/audio/manifest.json).

| Directory (`apps/client/public/assets/audio/`) | Files | Content & Provenance | License |
|---|---:|---|---|
| `music/` | 7 | Original stereo-mastered Japanese racing soundtrack (NO 8-bit chiptune, NO copyrighted anime songs): `menu_midnight_overlook.ogg` (108 BPM Synthwave), `garage_tuner_workshop.ogg` (104 BPM City-Pop), `lobby_staging.ogg` (126 BPM Electronic), `race_midnight_rush.ogg` (154 BPM Eurobeat), `race_downhill_battle.ogg` (160 BPM Trance/Rock), `results_victory.ogg`, `results_finish.ogg` | MIT (Original) |
| `engines/<vehicleId>/` + starters | 37 | 5 seamless multi-RPM bands (`idle`, `low`, `mid`, `high`, `decel`) for every vehicle (`hachiro` NA I4 ITB, `kage` Turbo I4, `raijin` Turbo I6, `kitsune` Twin-Rotor Rotary, `hayate` Unequal-Length Boxer-4 Rally AWD, `shiden` Twin-Turbo GT, `enso` NA Roadster) + `starter_crank.ogg` & `starter_rotary.ogg` | MIT (Original) |
| `turbochargers/` | 6 | `turbo_spool_loop.ogg`, `bov_whoosh.ogg`, `bov_flutter_rally.ogg`, `exhaust_pop_1..3.ogg` | MIT (Original) |
| `transmissions/` | 3 | `upshift_mech.ogg`, `downshift_blip.ogg`, `gear_whine_loop.ogg` | MIT (Original) |
| `tires/` | 7 | `asphalt_roll_loop.ogg`, `tire_squeal_light_loop.ogg`, `tire_drift_heavy_loop.ogg`, `gravel_roll_loop.ogg`, `grass_roll_loop.ogg`, `wet_spray_loop.ogg`, `gutter_concrete_loop.ogg` | MIT (Original) |
| `collisions/` | 8 | `car_impact_light.ogg`, `car_impact_heavy.ogg`, `guardrail_hit_1..2.ogg`, `guardrail_scrape_loop.ogg`, `concrete_thud_1..2.ogg`, `debris_gravel.ogg` | MIT (Original) |
| `environment/` | 6 | `forest_night_loop.ogg`, `rain_light_loop.ogg`, `rain_heavy_loop.ogg`, `wind_rush_loop.ogg`, `tunnel_ambience_loop.ogg`, and stereo acoustic `tunnel_ir.ogg` (ConvolverNode IR) | MIT (Original) |
| `interface/` | 12 | Refined motorsport UI & telemetry cues (`ui_select`, `ui_confirm`, `ui_vehicle_select`, `ui_room_join`, `ui_ready`, `ui_countdown_tick`, `ui_race_go`, `ui_checkpoint`, `ui_lap`, `ui_turbo_boost`, `ui_race_finish`, `ui_connection_alert`) | MIT (Original) |

### Transparency & Drop-In Replacement Note for Real Recorded Automotive Foley
All 86 audio files above are synthesized offline via physical combustion-order modeling, parallel exhaust/cavity formant resonators, Karplus-Strong plucked guitar synthesis, 7-voice supersaws, and algorithmic reverb/compression (then encoded to RFC 7845 Ogg Opus) so the repository stays **100% copyright-clean and redistributable without external unverified downloads**. They are **not** microphone field recordings of real vehicles. Teams wishing to substitute verified CC0 / CC-BY or self-recorded dyno/exhaust recordings later can drop replacement `.ogg` loops directly into the exact same file paths under `apps/client/public/assets/audio/engines/<vehicleId>/{idle,low,mid,high,decel}.ogg` (matching the RPM anchors in `manifest.json`) without modifying any runtime code, and append the source attribution to this table.

---

## 4. Environment Lighting (HDRI / PMREM) & Typography

| Asset | Source / Implementation | License |
|---|---|---|
| Sky & Workshop HDR Reflection Maps | Runtime GPU-generated floating-point PMREM cubemaps via `@react-three/drei` `<Environment>` + `<Lightformer>` studio & mountain sky domes (`SceneEnvironment.tsx`) — zero external multi-megabyte `.hdr` files required | MIT (Original) |
| Typography (`Orbitron`, `Inter`) | Bundled locally via `@fontsource/orbitron` and `@fontsource/inter` | **SIL Open Font License 1.1** |
