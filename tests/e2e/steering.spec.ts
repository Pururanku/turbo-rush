import { expect, test } from '@playwright/test';

test.describe('Progressive Keyboard Steering Settings & Live Gameplay Refinement', () => {
  test('exposes Steering presets/sliders in Settings and Escape Controls, persists across reload, and produces calm brief A/D taps in live racing', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();

    // 1. Open Main Menu -> Settings and verify Steering section & presets
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByTestId('steering-settings-panel')).toBeVisible();
    await expect(page.getByTestId('steering-preset-smooth')).toBeVisible();
    await expect(page.getByTestId('steering-preset-balanced')).toBeVisible();
    await expect(page.getByTestId('steering-preset-responsive')).toBeVisible();

    // Switch to Smooth preset, then adjust Sensitivity slider and confirm persistence across reload
    await page.getByTestId('steering-preset-smooth').click();
    await page.getByTestId('steering-sensitivity-slider').fill('0.84');
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('0.84');

    // Reset to Default -> restores Balanced (1.0)
    await page.getByTestId('steering-reset-btn').click();
    expect(await page.getByTestId('steering-sensitivity-slider').inputValue()).toBe('1');
    await page.getByRole('button', { name: 'Back' }).click();

    // 2. Enter Solo Practice, accelerate, perform a brief A tap, verify progressive steering
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible({ timeout: 20_000 });

    // Wait for countdown to finish
    await expect
      .poll(async () => (await page.getByTestId('hud-timer').textContent()) ?? '00:00.000', {
        timeout: 12_000,
      })
      .not.toBe('00:00.000');

    // Open Escape -> Control Settings mid-race and confirm Steering controls are accessible
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.getByTestId('pause-tab-controls').click();
    await expect(page.getByTestId('steering-settings-panel')).toBeVisible();
    await page.getByTestId('steering-preset-smooth').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeHidden();

    // Accelerate straight for 1.8s, then perform a brief 80ms tap of A
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1800);
    const beforeTap = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
    expect(beforeTap).toBeTruthy();
    expect(beforeTap!.speed).toBeGreaterThan(15);

    await page.keyboard.down('KeyA');
    await page.waitForTimeout(100);
    const duringTap = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
    await page.keyboard.up('KeyA');

    // Brief tap must NOT snap immediately to full lock 1.0, and smoothly returns to neutral after release
    expect(Math.abs(duringTap?.steerInput ?? 0)).toBeLessThan(0.65);
    await expect
      .poll(
        async () => Math.abs((await page.evaluate(() => window.__TURBO_RUSH__?.localState?.steerInput)) ?? 1),
        { timeout: 6_000, intervals: [150] },
      )
      .toBeLessThan(0.05);
    await page.keyboard.up('KeyW');
    expect(pageErrors).toEqual([]);
  });
});
