/**
 * Turbo Rush: Midnight Pass — Studio Audio & Soundtrack Asset Compiler
 *
 * Synthesizes 100% original 48 kHz studio automotive, foley, acoustic IR, interface,
 * and Japanese racing soundtrack assets, encodes every file to compressed Ogg Opus (.ogg)
 * via Chromium WebCodecs AudioEncoder, verifies every file decodes cleanly via Web Audio
 * decodeAudioData(), and writes apps/client/public/assets/audio/manifest.json.
 *
 * Run: node scripts/build-audio-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllEngineAndMechAssets, VEHICLE_ACOUSTIC_SPECS } from './audio/engineSynth.mjs';
import { buildAllFxAssets } from './audio/fxSynth.mjs';
import { buildAllMusicAssets } from './audio/musicSynth.mjs';
import { OpusBatchEncoder } from './audio/oggOpusEncoder.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const AUDIO_OUT_DIR = path.join(ROOT, 'apps', 'client', 'public', 'assets', 'audio');

async function main() {
  const t0 = Date.now();
  console.log('[audio-build] Starting Turbo Rush studio audio asset compilation...');

  const encoder = new OpusBatchEncoder();
  await encoder.start();

  const manifestEntries = [];
  let totalBytes = 0;

  try {
    const groups = [
      { label: 'Engines, Turbochargers & Transmissions', build: buildAllEngineAndMechAssets },
      { label: 'Tires, Collisions, Environment & Interface', build: buildAllFxAssets },
      { label: 'Original Japanese Racing Soundtrack', build: buildAllMusicAssets },
    ];

    for (const group of groups) {
      console.log(`\n[audio-build] Rendering group: ${group.label}...`);
      const items = group.build();
      for (const item of items) {
        const { oggBytes, verify } = await encoder.encodeAndVerify(item.channels, {
          bitrate: item.bitrate ?? 96000,
        });
        const outPath = path.join(AUDIO_OUT_DIR, item.relPath);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, oggBytes);
        totalBytes += oggBytes.length;

        const kb = (oggBytes.length / 1024).toFixed(1);
        console.log(
          `  ✓ ${item.relPath.padEnd(42)} ${kb.padStart(7)} KB | ${verify.durationS.toFixed(2)}s | ${verify.channels}ch | rms=${verify.rms} peak=${verify.peak}`,
        );

        manifestEntries.push({
          path: `/assets/audio/${item.relPath.replace(/\\/g, '/')}`,
          category: item.category,
          vehicleId: item.vehicleId,
          band: item.band,
          anchorRpm: item.anchorRpm,
          title: item.title,
          bpm: item.bpm,
          loop: Boolean(item.loop),
          bytes: oggBytes.length,
          durationS: verify.durationS,
          channels: verify.channels,
          sampleRate: verify.sampleRate,
          rms: verify.rms,
          peak: verify.peak,
          format: 'audio/ogg; codecs=opus',
          license: 'MIT (Original project-authored studio DSP asset)',
          provenance: 'Offline 48 kHz studio DSP synthesis encoded to RFC 7845 Ogg Opus',
          description: item.description,
        });
      }
    }
  } finally {
    await encoder.stop();
  }

  const manifest = {
    version: '3.0.0',
    generatedAt: new Date().toISOString(),
    format: 'Ogg Opus (.ogg, 48 kHz)',
    license: 'MIT',
    provenanceNote:
      'All audio assets are 100% original project-authored offline 48 kHz studio DSP productions encoded to compressed Ogg Opus (.ogg). No copyrighted music, anime recordings, or third-party game rips are included. Real recorded vehicle foley stems can be dropped into the identical directory paths under apps/client/public/assets/audio/ without code changes.',
    totalFiles: manifestEntries.length,
    totalBytes,
    vehicleAnchors: Object.fromEntries(
      Object.entries(VEHICLE_ACOUSTIC_SPECS).map(([id, spec]) => [id, spec.anchors]),
    ),
    assets: manifestEntries,
  };

  const manifestPath = path.join(AUDIO_OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const elapsedS = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `\n[audio-build] Complete! ${manifestEntries.length} verified Ogg Opus files (${(totalBytes / 1024 / 1024).toFixed(2)} MB total) in ${elapsedS}s.`,
  );
  console.log(`[audio-build] Manifest written to ${manifestPath}`);
}

main().catch((err) => {
  console.error('[audio-build] FAILED:', err);
  process.exit(1);
});
