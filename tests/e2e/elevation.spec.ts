import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOTS_DIR = path.resolve(process.cwd(), 'docs/screenshots');

test('lobby displays elevation telemetry and switches between Circuit, Downhill, and Uphill modes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('menu-multiplayer').click();
  await page.getByTestId('nickname-input').fill('TakumiTest');
  await page.getByTestId('create-room-btn').click();
  await expect(page.getByTestId('lobby-room-code')).toBeVisible();

  // Switch to Downhill Sprint and verify real calculated telemetry
  await page.getByTestId('track-btn-kuroyama-peak-downhill').click();
  await expect(page.getByText(/850m → 500m/).first()).toBeVisible();
  await expect(page.getByText(/-350m/).first()).toBeVisible();
  await expect(page.getByText(/Point-to-Point Sprint/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS_DIR, '10-lobby-elevation-modes.png') });

  // Switch to Uphill Sprint and verify mirrored ascent telemetry
  await page.getByTestId('track-btn-kuroyama-peak-uphill').click();
  await expect(page.getByText(/500m → 850m/).first()).toBeVisible();
  await expect(page.getByText(/\+350m/).first()).toBeVisible();
});

test('Downhill Sprint, Uphill Sprint, and elevated Circuit produce genuine 3D elevation travel', async ({
  page,
}) => {
  test.setTimeout(120_000);

  // 1. Downhill Sprint (850m -> 500m ASL)
  await page.goto('/?autopilot=1&track=kuroyama-peak-downhill');
  await page.getByTestId('menu-solo').click();
  await expect(page.getByTestId('hud-elevation')).toBeVisible();

  await page.waitForTimeout(800);
  const downStart = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(downStart).toBeTruthy();
  expect(downStart!.y).toBeGreaterThan(340);

  await page.waitForTimeout(10_500);
  const downMid = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(downMid).toBeTruthy();
  expect(downMid!.y).toBeLessThan(downStart!.y - 12);
  expect(downMid!.progressPct).toBeGreaterThan(4);
  expect(await page.getByTestId('hud-lap').textContent()).toContain('%');
  console.log('[e2e:downhill]', {
    startY: Number(downStart!.y.toFixed(1)),
    midY: Number(downMid!.y.toFixed(1)),
    gradePct: downMid!.gradePct,
    progressPct: Number(downMid!.progressPct.toFixed(1)),
  });
  await page.screenshot({ path: path.join(SHOTS_DIR, '11-downhill-sprint-descent.png') });

  // 2. Uphill Sprint (500m -> 850m ASL)
  await page.goto('/?autopilot=1&track=kuroyama-peak-uphill');
  await page.getByTestId('menu-solo').click();
  await expect(page.getByTestId('hud-elevation')).toBeVisible();

  await page.waitForTimeout(800);
  const upStart = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(upStart).toBeTruthy();
  expect(upStart!.y).toBeLessThan(10);

  await expect
    .poll(
      async () => (await page.evaluate(() => window.__TURBO_RUSH__?.localState?.y)) ?? -999,
      { timeout: 18_000, intervals: [500] },
    )
    .toBeGreaterThan(upStart!.y + 8);
  const upMid = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(upMid).toBeTruthy();
  expect(upMid!.y).toBeGreaterThan(upStart!.y + 8);
  expect(upMid!.progressPct).toBeGreaterThan(3);
  console.log('[e2e:uphill]', {
    startY: Number(upStart!.y.toFixed(1)),
    midY: Number(upMid!.y.toFixed(1)),
    gradePct: upMid!.gradePct,
    progressPct: Number(upMid!.progressPct.toFixed(1)),
  });
  await page.screenshot({ path: path.join(SHOTS_DIR, '12-uphill-sprint-climb.png') });

  // 3. Upgraded Kuroyama Mountain Pass Circuit (climb out of valley straight)
  await page.goto('/?autopilot=1&track=kuroyama-pass');
  await page.getByTestId('menu-solo').click();
  await expect(page.getByTestId('hud-elevation')).toBeVisible();

  await page.waitForTimeout(800);
  const circStart = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(circStart).toBeTruthy();

  await page.waitForTimeout(11_000);
  const circMid = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
  expect(circMid).toBeTruthy();
  expect(circMid!.y).toBeGreaterThan(circStart!.y + 12);
  console.log('[e2e:circuit]', {
    startY: Number(circStart!.y.toFixed(1)),
    midY: Number(circMid!.y.toFixed(1)),
    gradePct: circMid!.gradePct,
  });
  await page.screenshot({ path: path.join(SHOTS_DIR, '13-circuit-hill-climb.png') });
});
