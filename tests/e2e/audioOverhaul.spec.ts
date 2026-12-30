import { expect, test } from '@playwright/test';

const CLIENT_URL = 'http://127.0.0.1:5173';

test.describe('Turbo Rush Realistic Audio & Soundtrack Overhaul', () => {
  test('serves and decodes Ogg Opus audio assets cleanly in Chromium Web Audio API', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(CLIENT_URL);

    // Fetch & decode representative Ogg Opus assets across every category inside real Chromium!
    const decodeReport = await page.evaluate(async () => {
      const urls = [
        '/assets/audio/music/menu_midnight_overlook.ogg',
        '/assets/audio/music/garage_tuner_workshop.ogg',
        '/assets/audio/music/race_midnight_rush.ogg',
        '/assets/audio/music/race_downhill_battle.ogg',
        '/assets/audio/engines/hachiro/mid.ogg',
        '/assets/audio/engines/kitsune/high.ogg',
        '/assets/audio/engines/hayate/low.ogg',
        '/assets/audio/turbochargers/bov_flutter_rally.ogg',
        '/assets/audio/transmissions/downshift_blip.ogg',
        '/assets/audio/tires/tire_drift_heavy_loop.ogg',
        '/assets/audio/collisions/guardrail_hit_1.ogg',
        '/assets/audio/environment/tunnel_ir.ogg',
        '/assets/audio/interface/ui_race_go.ogg',
      ];
      const ctx = new OfflineAudioContext(2, 48000, 48000);
      const results: { url: string; ok: boolean; duration: number; channels: number }[] = [];
      for (const url of urls) {
        const res = await fetch(url);
        if (!res.ok) {
          results.push({ url, ok: false, duration: 0, channels: 0 });
          continue;
        }
        const ab = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab);
        results.push({
          url,
          ok: decoded.length > 100 && decoded.duration > 0.1,
          duration: Number(decoded.duration.toFixed(2)),
          channels: decoded.numberOfChannels,
        });
      }
      return results;
    });

    for (const item of decodeReport) {
      expect(item.ok, `Failed decoding ${item.url}`).toBe(true);
    }
    expect(errors).toEqual([]);
  });

  test('persists expanded audio settings and keeps Escape audio tab accessible mid-race with clean teardown', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${CLIENT_URL}/?test=1`);
    await page.getByRole('button', { name: 'Settings' }).click();

    await expect(page.getByTestId('audio-settings-panel')).toBeVisible();
    await expect(page.getByTestId('slider-master-volume')).toBeVisible();
    await expect(page.getByTestId('slider-music-volume')).toBeVisible();
    await expect(page.getByTestId('slider-engine-volume')).toBeVisible();
    await expect(page.getByTestId('slider-opponent-volume')).toBeVisible();
    await expect(page.getByTestId('slider-environment-volume')).toBeVisible();
    await expect(page.getByTestId('slider-sfx-volume')).toBeVisible();
    await expect(page.getByTestId('slider-interface-volume')).toBeVisible();

    // Update Dynamic Range, Spatial Mode & Playlist and verify localStorage persistence
    await page.getByTestId('dynamic-range-night').click();
    await page.getByTestId('spatial-mode-stereo').click();
    await page.getByTestId('select-music-playlist').selectOption('downhill-battle');

    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByTestId('select-music-playlist')).toHaveValue('downhill-battle');

    // Return to auto playlist & spatial mode, enter Solo Race, verify Escape opens Audio Settings live
    await page.getByTestId('select-music-playlist').selectOption('auto');
    await page.getByTestId('spatial-mode-spatial').click();
    await page.getByRole('button', { name: 'Back' }).click();

    await page.getByTestId('menu-solo').click();
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 });

    // Open in-game Pause Menu via Escape during countdown/intro & verify expanded Audio tab works
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.getByTestId('pause-tab-audio').click();
    await expect(page.getByTestId('pause-panel-audio')).toBeVisible();
    await expect(page.getByTestId('audio-mute-all')).toBeVisible();

    // Leave race cleanly and confirm menu returns with zero runtime errors
    await page.getByTestId('pause-leave-btn').click();
    await expect(page.getByTestId('menu-solo')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
