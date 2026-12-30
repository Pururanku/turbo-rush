/* global AudioEncoder, AudioData, OfflineAudioContext */
/**
 * RFC 7845 Ogg Opus (.ogg) muxer + Playwright Chromium WebCodecs AudioEncoder bridge.
 * Encodes 48 kHz PCM float buffers to high-efficiency compressed Ogg Opus (.ogg) files
 * and verifies every single encoded file decodes cleanly via AudioContext.decodeAudioData().
 */
import http from 'node:http';
import { chromium } from '@playwright/test';

// Precomputed Ogg CRC32 lookup table (polynomial 0x04c11db7, direct/MSB-first, no reflection)
const OGG_CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let r = i << 24;
  for (let j = 0; j < 8; j++) {
    r = (r & 0x80000000) !== 0 ? ((r << 1) ^ 0x04c11db7) >>> 0 : (r << 1) >>> 0;
  }
  OGG_CRC_TABLE[i] = r >>> 0;
}

function oggCrc32(bytes) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    crc = ((crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  }
  return crc >>> 0;
}

function buildOggPage({ headerType, granulePos, serial, seqNo, packets }) {
  const laces = [];
  let payloadLen = 0;
  for (const pkt of packets) {
    payloadLen += pkt.length;
    let rem = pkt.length;
    while (rem >= 255) {
      laces.push(255);
      rem -= 255;
    }
    laces.push(rem);
  }
  if (laces.length > 255) {
    throw new Error(`Ogg page lace overflow (${laces.length})`);
  }

  const headerLen = 27 + laces.length;
  const page = new Uint8Array(headerLen + payloadLen);
  const view = new DataView(page.buffer);

  // Capture pattern "OggS"
  page[0] = 0x4f;
  page[1] = 0x67;
  page[2] = 0x67;
  page[3] = 0x53;
  page[4] = 0; // version
  page[5] = headerType;

  // 64-bit little-endian granule position
  const gBig = BigInt(granulePos);
  view.setBigUint64(6, gBig, true);
  view.setUint32(14, serial >>> 0, true);
  view.setUint32(18, seqNo >>> 0, true);
  view.setUint32(22, 0, true); // CRC placeholder
  page[26] = laces.length;
  for (let i = 0; i < laces.length; i++) {
    page[27 + i] = laces[i];
  }

  let off = headerLen;
  for (const pkt of packets) {
    page.set(pkt, off);
    off += pkt.length;
  }

  const crc = oggCrc32(page);
  view.setUint32(22, crc, true);
  return page;
}

/**
 * Wraps raw Opus frame packets (each 20 ms = 960 samples at 48 kHz) into a standards-compliant
 * RFC 7845 Ogg Opus (.ogg) binary file.
 */
export function muxOggOpus(packets, { channels = 2, sampleRate = 48000, preSkip = 312, totalPcmSamples, serial = 0x54525553 }) {
  // Page 0: OpusHead (BOS)
  const head = new Uint8Array(19);
  const headView = new DataView(head.buffer);
  head.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0); // "OpusHead"
  head[8] = 1; // version
  head[9] = channels;
  headView.setUint16(10, preSkip, true);
  headView.setUint32(12, sampleRate, true);
  headView.setInt16(16, 0, true); // output gain 0 dB
  head[18] = 0; // channel mapping family 0

  // Page 1: OpusTags
  const vendor = new TextEncoder().encode('TurboRushStudioOpus');
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  const tagsView = new DataView(tags.buffer);
  tags.set([0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], 0); // "OpusTags"
  tagsView.setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  tagsView.setUint32(12 + vendor.length, 0, true); // 0 user comments

  const pages = [];
  let seqNo = 0;
  pages.push(buildOggPage({ headerType: 0x02, granulePos: 0, serial, seqNo: seqNo++, packets: [head] }));
  pages.push(buildOggPage({ headerType: 0x00, granulePos: 0, serial, seqNo: seqNo++, packets: [tags] }));

  // Pack up to 25 packets (0.5 s) per Ogg page so seeking & decode are crisp
  const targetGranuleEnd = totalPcmSamples + preSkip;
  let runningGranule = 0;
  const maxPerPage = 25;

  for (let i = 0; i < packets.length; i += maxPerPage) {
    const slice = packets.slice(i, i + maxPerPage);
    const isLast = i + slice.length >= packets.length;
    for (const item of slice) {
      runningGranule += item.samples;
    }
    const pageGranule = isLast ? Math.min(runningGranule, targetGranuleEnd) : runningGranule;
    pages.push(
      buildOggPage({
        headerType: isLast ? 0x04 : 0x00,
        granulePos: pageGranule,
        serial,
        seqNo: seqNo++,
        packets: slice.map((p) => p.bytes),
      }),
    );
  }

  let totalBytes = 0;
  for (const p of pages) totalBytes += p.length;
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const p of pages) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

/**
 * Persistent headless Chromium WebCodecs Opus worker session (runs ~50x faster than realtime).
 */
export class OpusBatchEncoder {
  constructor() {
    this.server = null;
    this.browser = null;
    this.page = null;
    this.port = 0;
    this.pendingPcm = null;
    this.pendingVerifyOgg = null;
    this.serialCounter = 0x54520001;
  }

  async start() {
    this.server = http.createServer((req, res) => {
      if (req.url === '/pcm') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(this.pendingPcm ?? Buffer.alloc(0));
        return;
      }
      if (req.url === '/verify.ogg') {
        res.writeHead(200, { 'Content-Type': 'audio/ogg' });
        res.end(this.pendingVerifyOgg ?? Buffer.alloc(0));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><html><body>Opus Worker</body></html>');
    });

    await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.port = this.server.address().port;
    this.browser = await chromium.launch();
    this.page = await this.browser.newPage();
    await this.page.goto(`http://127.0.0.1:${this.port}/`);
  }

  /**
   * Encodes float32 planar channels `[L]` (mono) or `[L, R]` (stereo) at 48 kHz into a verified `.ogg` Uint8Array.
   */
  async encodeAndVerify(channelsArr, { bitrate = 128000, preSkip = 312 } = {}) {
    const numChannels = channelsArr.length;
    const totalSamples = channelsArr[0].length;
    const sampleRate = 48000;

    // Pad tail by 960 + preSkip samples so Opus lookahead never truncates the final samples
    const padTail = 960 + preSkip;
    const paddedSamples = totalSamples + padTail;

    // Interleave into Float32 planar buffer sent via binary HTTP GET (avoids JSON overhead!)
    const planar = new Float32Array(numChannels * paddedSamples);
    for (let ch = 0; ch < numChannels; ch++) {
      planar.set(channelsArr[ch], ch * paddedSamples);
      // Wrap tail gently for loop-friendly Opus padding
      for (let i = 0; i < padTail; i++) {
        planar[ch * paddedSamples + totalSamples + i] = channelsArr[ch][i % totalSamples] * 0.5;
      }
    }
    this.pendingPcm = Buffer.from(planar.buffer);

    const encodedPackets = await this.page.evaluate(
      async ({ numChannels: ch, paddedSamples: nSamp, bitrate: br, sampleRate: sr }) => {
        const resp = await fetch('/pcm');
        const arrBuf = await resp.arrayBuffer();
        const planarF32 = new Float32Array(arrBuf);

        const packets = [];
        let encError = null;
        const encoder = new AudioEncoder({
          output: (chunk) => {
            const buf = new Uint8Array(chunk.byteLength);
            chunk.copyTo(buf);
            // Duration in microseconds -> 48kHz samples (standard Opus frame = 960 samples = 20000 us)
            const samples = Math.max(120, Math.round(((chunk.duration ?? 20000) * sr) / 1_000_000));
            let bin = '';
            for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
            packets.push({ b64: btoa(bin), samples });
          },
          error: (e) => {
            encError = String(e);
          },
        });

        encoder.configure({
          codec: 'opus',
          sampleRate: sr,
          numberOfChannels: ch,
          bitrate: br,
          opus: { frameDuration: 20000, complexity: 9 },
        });

        // Feed in 960-sample (20 ms) planar chunks
        const chunkFrames = 960;
        for (let offset = 0; offset < nSamp; offset += chunkFrames) {
          const frames = Math.min(chunkFrames, nSamp - offset);
          const data = new Float32Array(ch * frames);
          for (let c = 0; c < ch; c++) {
            data.set(planarF32.subarray(c * nSamp + offset, c * nSamp + offset + frames), c * frames);
          }
          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: sr,
            numberOfFrames: frames,
            numberOfChannels: ch,
            timestamp: Math.round((offset / sr) * 1_000_000),
            data,
          });
          encoder.encode(audioData);
          audioData.close();
        }

        await encoder.flush();
        encoder.close();
        if (encError) throw new Error(encError);
        return packets;
      },
      { numChannels, paddedSamples, bitrate, sampleRate },
    );

    const decodedPackets = encodedPackets.map((p) => ({
      bytes: Uint8Array.from(Buffer.from(p.b64, 'base64')),
      samples: p.samples,
    }));

    const oggBytes = muxOggOpus(decodedPackets, {
      channels: numChannels,
      sampleRate,
      preSkip,
      totalPcmSamples: totalSamples,
      serial: this.serialCounter++,
    });

    // Verify real browser decodeAudioData() decodes this exact .ogg file cleanly!
    this.pendingVerifyOgg = Buffer.from(oggBytes);
    const verify = await this.page.evaluate(async () => {
      const resp = await fetch('/verify.ogg');
      const ab = await resp.arrayBuffer();
      const ctx = new OfflineAudioContext(2, 48000, 48000);
      const decoded = await ctx.decodeAudioData(ab);
      const ch0 = decoded.getChannelData(0);
      let sumSq = 0;
      let peak = 0;
      let hasNaN = false;
      for (let i = 0; i < ch0.length; i++) {
        const v = ch0[i];
        if (!Number.isFinite(v)) hasNaN = true;
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sumSq += v * v;
      }
      return {
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        length: decoded.length,
        durationS: Number(decoded.duration.toFixed(3)),
        rms: Number(Math.sqrt(sumSq / Math.max(1, ch0.length)).toFixed(4)),
        peak: Number(peak.toFixed(4)),
        hasNaN,
      };
    });

    if (verify.hasNaN || verify.length < 100 || verify.rms < 0.0005) {
      throw new Error(`Encoded Ogg Opus verification failed: ${JSON.stringify(verify)}`);
    }

    return { oggBytes, verify };
  }

  async stop() {
    this.pendingPcm = null;
    this.pendingVerifyOgg = null;
    if (this.browser) await this.browser.close();
    if (this.server) await new Promise((resolve) => this.server.close(resolve));
  }
}
