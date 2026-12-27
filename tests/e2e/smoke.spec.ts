import { expect, test } from '@playwright/test';

test('main menu renders WebGL canvas and solo autopilot race advances timer', async ({
  page,
}) => {
  await page.goto('/?autopilot=1');

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  await page.getByTestId('menu-solo').click();
  await expect(page.getByTestId('hud-speed')).toBeVisible();

  // Wait past 3s countdown + driving time
  await page.waitForTimeout(5500);

  const timerText = await page.getByTestId('hud-timer').textContent();
  expect(timerText).toBeTruthy();
  expect(timerText).not.toBe('00:00.000');

  const hook = await page.evaluate(() => window.__TURBO_RUSH__);
  expect(hook?.localState).toBeTruthy();
  expect(hook!.localState!.speed).toBeGreaterThan(5);

  // Verify chase camera tracks smoothly at speed without high-frequency distance jitter
  const highSpeedSamples = (hook?.cameraSamples ?? []).filter((s) => s.speed > 15);
  expect(highSpeedSamples.length).toBeGreaterThan(5);
  let jitterFlips = 0;
  let prevDelta = 0;
  for (let i = 1; i < highSpeedSamples.length; i++) {
    const dDist = highSpeedSamples[i].dist - highSpeedSamples[i - 1].dist;
    if (Math.abs(dDist) > 0.025 && Math.abs(prevDelta) > 0.025 && dDist * prevDelta < 0) {
      jitterFlips += 1;
    }
    prevDelta = dDist;
  }
  expect(jitterFlips).toBeLessThanOrEqual(1);
});

test('multiplayer menu shows clear error for nonexistent room code', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-multiplayer').click();
  await page.getByTestId('nickname-input').fill('Tester');
  await page.getByTestId('room-code-input').fill('ZZZZZZ');
  await page.getByTestId('join-room-btn').click();
  await expect(page.getByTestId('mp-error')).toContainText(/Room not found/i);
});
