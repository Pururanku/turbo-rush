import { expect, test } from '@playwright/test';

test.describe('Restored Original Steering, Personal Sensitivity Preference & Dev Diagnostics', () => {
  test('defaults to 100% original steering, persists optional personal sensitivity, and displays F4 steering/multiplayer diagnostics', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();

    // 1. Main Menu -> Settings: verify default is 100% (Original Default)
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByTestId('steering-settings-panel')).toBeVisible();
    await expect(page.getByTestId('steering-preset-original')).toBeVisible();
    await expect(page.getByTestId('steering-preset-gentle')).toBeVisible();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('1');

    // Adjust optional personal sensitivity to Gentle (60%) and verify persistence across reload
    await page.getByTestId('steering-preset-gentle').click();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('0.6');
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('0.6');

    // Reset to Default -> restores 100% Original
    await page.getByTestId('steering-reset-btn').click();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('1');
    await page.getByRole('button', { name: 'Back' }).click();

    // 2. Enter Solo Practice, open F4 Dev Diagnostics overlay, verify all steering metrics render
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => (await page.getByTestId('hud-timer').textContent()) ?? '00:00.000', {
        timeout: 12_000,
      })
      .not.toBe('00:00.000');

    // Toggle F4 dev diagnostics overlay
    await page.keyboard.press('F4');
    const debugOverlay = page.getByTestId('physics-debug-overlay');
    await expect(debugOverlay).toBeVisible();
    await expect(debugOverlay).toContainText('FPS / Frame Time:');
    await expect(debugOverlay).toContainText('Network RTT:');
    await expect(debugOverlay).toContainText('Physics Timestep:');
    await expect(debugOverlay).toContainText('Reconcile Freq:');
    await expect(debugOverlay).toContainText('Raw Steer Key:');
    await expect(debugOverlay).toContainText('Processed Steer:');
    await expect(debugOverlay).toContainText('Eff. Steer Angle:');
    await expect(debugOverlay).toContainText('Yaw Angular Vel:');
    await expect(debugOverlay).toContainText('Control Settings:');

    // Open Escape -> Control Settings mid-race and confirm sensitivity panel is accessible
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.getByTestId('pause-tab-controls').click();
    await expect(page.getByTestId('steering-settings-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeHidden();

    // Brief drive + steering input check at original 100% default
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1600);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(100);
    await page.keyboard.up('KeyA');
    await expect
      .poll(
        async () =>
          Math.abs((await page.evaluate(() => window.__TURBO_RUSH__?.localState?.steerInput)) ?? 1),
        { timeout: 6_000, intervals: [150] },
      )
      .toBeLessThan(0.05);
    await page.keyboard.up('KeyW');
    expect(pageErrors).toEqual([]);
  });
});
