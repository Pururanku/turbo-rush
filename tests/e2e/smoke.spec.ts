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
});

test('multiplayer menu shows clear error for nonexistent room code', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-multiplayer').click();
  await page.getByTestId('nickname-input').fill('Tester');
  await page.getByTestId('room-code-input').fill('ZZZZZZ');
  await page.getByTestId('join-room-btn').click();
  await expect(page.getByTestId('mp-error')).toContainText(/Room not found/i);
});
