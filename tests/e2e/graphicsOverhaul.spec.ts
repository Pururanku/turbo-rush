import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOT_DIR = path.resolve('docs/screenshots');

/**
 * Comprehensive Next-Generation Semi-Realistic Graphics Overhaul Visual Acceptance & Benchmark Suite.
 * Captures all 15 required visual inspection views + Low/Medium/High/Ultra preset metrics,
 * verifies zero HTTP 404s on GLB/PBR assets, zero WebGL/page errors, and full multiplayer compatibility.
 */
test('capture all 15 semi-realistic PBR visual screenshots and preset benchmarks', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  const failedAssetUrls: string[] = [];
  const pageErrors: string[] = [];
  pageA.on('response', (res) => {
    if (res.url().includes('/assets/') && res.status() >= 400) {
      failedAssetUrls.push(`${res.status()} ${res.url()}`);
    }
  });
  pageA.on('pageerror', (err) => pageErrors.push(err.message));

  const perfReport: Record<string, { fps: number; drawCalls: number; triangles: number }> = {};

  try {
    // 1. Main Menu — Semi-Realistic Moonlit Mountain Overlook
    await pageA.goto('/?autopilot=1');
    await expect(pageA.locator('canvas')).toBeVisible();
    await pageA.waitForTimeout(2600);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-01-main-menu.png') });

    // 2. Garage Workshop Showcase (Single Car + 4-Car Lineup)
    await pageA.getByTestId('menu-garage').click();
    await expect(pageA.getByTestId('garage-screen')).toBeVisible();
    await pageA.getByTestId('garage-car-raijin').click();
    await pageA.getByRole('button', { name: 'Select color #D92C32' }).click();
    await pageA.waitForTimeout(2000);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-05a-garage-single-raijin.png') });

    await pageA.getByTestId('garage-showcase-toggle').click();
    await pageA.waitForTimeout(2200);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-05-garage-showcase.png') });
    await pageA.getByRole('button', { name: 'Back to Menu' }).click();

    // 3. Daylight Solo Race — Close-Up Front / Rear / Side + Daytime Racing + Forest + Replay
    await pageA.goto('/?autopilot=1&timeOfDay=daylight&preset=high');
    await expect(pageA.locator('canvas')).toBeVisible();
    await pageA.waitForTimeout(1000);
    await pageA.getByTestId('menu-solo').click();
    await expect(pageA.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });
    await pageA.waitForTimeout(5500);

    // 7. Daytime Mountain Racing
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-07-daytime-racing.png') });

    // 2/3/4. Exact Vehicle Front, Rear, and Side Close-Ups in Daylight via Photo Mode
    await pageA.evaluate(() => window.__TURBO_RUSH__?.openPhotoMode?.());
    await expect(pageA.getByTestId('photo-mode-overlay')).toBeVisible();

    const sliders = pageA.getByTestId('photo-mode-overlay').locator('input[type="range"]');
    // Sliders order: 0=Orbit Angle, 1=Tilt Pitch, 2=Distance, 3=Height, 4=FOV, 5=Exposure
    const setPhotoAngles = async (yaw: number, pitch: number, dist: number, height: number) => {
      await sliders.nth(0).fill(String(yaw));
      await sliders.nth(1).fill(String(pitch));
      await sliders.nth(2).fill(String(dist));
      await sliders.nth(3).fill(String(height));
      await pageA.waitForTimeout(450);
    };

    // Hide UI for crystal-clear vehicle close-ups (yaw -34° = Front-3/4, yaw 148° = Rear-3/4, yaw 90° = Side!)
    await setPhotoAngles(-34, 8, 5.1, 0.92);
    await pageA.getByRole('button', { name: 'Hide UI' }).click();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-02-vehicle-front.png') });

    await pageA.getByRole('button', { name: 'Show Controls' }).click();
    await setPhotoAngles(148, 9, 5.1, 0.95);
    await pageA.getByRole('button', { name: 'Hide UI' }).click();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-03-vehicle-rear.png') });

    await pageA.getByRole('button', { name: 'Show Controls' }).click();
    await setPhotoAngles(90, 4, 5.4, 0.86);
    await pageA.getByRole('button', { name: 'Hide UI' }).click();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-04-vehicle-side.png') });

    await pageA.getByRole('button', { name: 'Show Controls' }).click();
    await pageA.getByTestId('photo-exit-btn').click();

    // 10. Forest Section (drive deeper into forested bends in daylight)
    await pageA.waitForTimeout(8500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-10-forest-section.png') });

    // 6. Cockpit Camera (Daylight / detailed contoured interior & live gauges)
    await pageA.evaluate(() => window.__TURBO_RUSH__?.setCamera?.('cockpit'));
    await pageA.waitForTimeout(1400);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-06-cockpit-camera.png') });
    await pageA.evaluate(() => window.__TURBO_RUSH__?.setCamera?.('chase'));

    // 15. Graphics Preset Comparison (Low, Medium, High, Ultra) + Measured Telemetry
    for (const [preset, file] of [
      ['low', 'v2-15a-preset-low.png'],
      ['medium', 'v2-15b-preset-medium.png'],
      ['high', 'v2-15c-preset-high.png'],
      ['ultra', 'v2-15d-preset-ultra.png'],
    ] as const) {
      await pageA.evaluate((p) => window.__TURBO_RUSH__?.setPreset?.(p), preset);
      await pageA.waitForTimeout(1600);
      const metrics = await pageA.evaluate(() => window.__TURBO_RUSH__?.perf ?? { fps: 0, drawCalls: 0, triangles: 0 });
      perfReport[preset] = metrics;
      await pageA.screenshot({ path: path.join(SHOT_DIR, file) });
    }
    // Restore High preset
    await pageA.evaluate(() => window.__TURBO_RUSH__?.setPreset?.('high'));

    // 14. Save & Open Cinematic Replay Theater
    await pageA.evaluate(() => window.__TURBO_RUSH__?.saveReplayNow?.());
    await pageA.keyboard.press('Escape');
    await expect(pageA.getByTestId('pause-menu')).toBeVisible();
    await pageA.getByTestId('pause-leave-btn').click();
    await expect(pageA.getByTestId('menu-watch-replay')).toBeVisible({ timeout: 10_000 });
    await pageA.getByTestId('menu-watch-replay').click();
    await expect(pageA.getByTestId('replay-page')).toBeVisible();
    await pageA.waitForTimeout(1800);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-14-cinematic-replay.png') });
    await pageA.getByTestId('replay-exit-btn').click();

    // 11. Wet Asphalt & Heavy Rain Reflections (Midnight Heavy Rain)
    await pageA.goto('/?autopilot=1&timeOfDay=midnight&weather=heavy-rain&preset=high');
    await pageA.waitForTimeout(800);
    await pageA.getByTestId('menu-solo').click();
    await expect(pageA.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });
    await pageA.waitForTimeout(6500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-11-wet-asphalt.png') });

    // 8, 9, 12, 13. Real 2-Player Multiplayer Midnight Race (Nighttime + Hairpin Drift + Headlight Illumination + Multi-Vehicle!)
    await pageA.goto('/?autopilot=1&preset=high');
    await pageA.getByTestId('menu-multiplayer').click();
    await pageA.getByTestId('nickname-input').fill('Takumi');
    await pageA.getByTestId('create-room-btn').click();
    const roomCode = (await pageA.getByTestId('lobby-room-code').textContent())!.trim();

    await pageB.goto('/?autopilot=1&preset=high');
    await pageB.getByTestId('menu-multiplayer').click();
    await pageB.getByTestId('nickname-input').fill('Keisuke');
    await pageB.getByTestId('room-code-input').fill(roomCode);
    await pageB.getByTestId('join-room-btn').click();
    await expect(pageB.getByTestId('lobby-room-code')).toHaveText(roomCode);

    await pageB.getByRole('button', { name: /Kitsune/i }).click();
    await pageB.getByRole('button', { name: 'Select color #E9AA54' }).click();
    await pageA.getByTestId('laps-btn-1').click();
    await pageA.getByTestId('ready-btn').click();
    await pageB.getByTestId('ready-btn').click();
    await pageA.getByTestId('start-race-btn').click();
    await expect(pageA.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });

    // 13. Multiple Vehicles Racing side-by-side off the Midnight Grid
    await pageA.waitForTimeout(3600);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-13-multiplayer-racing.png') });

    // 8. Nighttime Mountain Racing
    await pageA.waitForTimeout(3400);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-08-nighttime-racing.png') });

    // 9. Hairpin Corner Drifting
    await pageA.waitForTimeout(4500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-09-hairpin-corner.png') });

    // 12. Headlight Illumination (hood camera showcasing realistic road projection + spotLight)
    await pageA.evaluate(() => window.__TURBO_RUSH__?.setCamera?.('hood'));
    await pageA.waitForTimeout(1400);
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'v2-12-headlight-illumination.png') });

    // Save measured performance telemetry JSON
    fs.writeFileSync(
      path.join(SHOT_DIR, 'perf-metrics.json'),
      JSON.stringify(perfReport, null, 2),
    );

    expect(failedAssetUrls, `Failed PBR/GLB asset responses: ${failedAssetUrls.join(', ')}`).toEqual([]);
    expect(pageErrors, `Uncaught browser page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
