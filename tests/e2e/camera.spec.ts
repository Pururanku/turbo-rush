import { expect, test } from '@playwright/test';

test('chase camera settings are exposed and live high-speed + drift gameplay stays smooth', async ({
  page,
}) => {
  test.setTimeout(90_000);

  await page.goto('/');

  // 1. Verify configurable camera controls in Settings
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText(/Chase Camera Tuning/i)).toBeVisible();
  await expect(page.getByText(/Distance \(/i)).toBeVisible();
  await expect(page.getByText(/Height \(/i)).toBeVisible();
  await expect(page.getByText(/Stiffness \(/i)).toBeVisible();
  await expect(page.getByText(/Damping \(/i)).toBeVisible();
  const shakeCheckbox = page.locator('label', { hasText: 'Camera Shake' }).locator('input');
  await expect(shakeCheckbox).toBeVisible();
  await expect(shakeCheckbox).not.toBeChecked();

  await page.getByRole('button', { name: 'Back' }).click();

  // 2. Launch solo race with manual keyboard inputs
  await page.getByTestId('menu-solo').click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByTestId('hud-speed')).toBeVisible();

  // Wait for 3-second countdown to finish
  await page.waitForTimeout(3400);

  // Full-throttle + boost straight-line acceleration
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(3400);
  await page.keyboard.up('ShiftLeft');

  const straightMetrics = await page.evaluate(() => {
    const samples = window.__TURBO_RUSH__?.cameraSamples ?? [];
    const fast = samples.filter((s) => s.speed > 25);
    let maxDistStep = 0;
    let maxDistRate = 0;
    let maxFovRate = 0;
    let maxSpeed = 0;
    let jitterFlips = 0;
    let prevDelta = 0;
    for (let i = 0; i < fast.length; i++) {
      maxSpeed = Math.max(maxSpeed, fast[i].speed);
      if (i > 0) {
        const dt = Math.max(1 / 120, Math.min(0.1, fast[i].dt));
        const dDist = fast[i].dist - fast[i - 1].dist;
        maxDistStep = Math.max(maxDistStep, Math.abs(dDist));
        maxDistRate = Math.max(maxDistRate, Math.abs(dDist) / dt);
        maxFovRate = Math.max(maxFovRate, Math.abs(fast[i].fov - fast[i - 1].fov) / dt);
        if (Math.abs(dDist) > 0.02 && Math.abs(prevDelta) > 0.02 && dDist * prevDelta < 0) {
          jitterFlips += 1;
        }
        prevDelta = dDist;
      }
    }
    return {
      count: fast.length,
      maxSpeed,
      maxDistStep,
      maxDistRate,
      maxFovRate,
      jitterFlips,
      minFov: fast.length ? Math.min(...fast.map((s) => s.fov)) : 0,
      maxFov: fast.length ? Math.max(...fast.map((s) => s.fov)) : 0,
    };
  });

  console.log('[camera-e2e:straight]', straightMetrics);
  expect(straightMetrics.count).toBeGreaterThan(5);
  expect(straightMetrics.maxSpeed).toBeGreaterThan(28);
  expect(straightMetrics.jitterFlips).toBeLessThanOrEqual(1);
  expect(straightMetrics.maxDistRate).toBeLessThan(4.0);
  expect(straightMetrics.maxFovRate).toBeLessThan(30);

  // 3. Initiate sharp turn + handbrake drift, then countersteer and brake
  await page.keyboard.down('KeyD');
  await page.keyboard.down('Space');
  await page.waitForTimeout(900);
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');

  const maneuverMetrics = await page.evaluate(() => {
    const samples = window.__TURBO_RUSH__?.cameraSamples ?? [];
    const tail = samples.slice(-45);
    let maxDistRate = 0;
    let hasNaN = false;
    for (let i = 0; i < tail.length; i++) {
      const s = tail[i];
      if (!Number.isFinite(s.dist) || !Number.isFinite(s.fov) || !Number.isFinite(s.camY)) {
        hasNaN = true;
      }
      if (i > 0) {
        const dt = Math.max(1 / 120, Math.min(0.1, s.dt));
        maxDistRate = Math.max(maxDistRate, Math.abs(s.dist - tail[i - 1].dist) / dt);
      }
    }
    return { count: tail.length, maxDistRate, hasNaN };
  });

  console.log('[camera-e2e:maneuver]', maneuverMetrics);
  expect(maneuverMetrics.count).toBeGreaterThan(5);
  expect(maneuverMetrics.hasNaN).toBe(false);
  expect(maneuverMetrics.maxDistRate).toBeLessThan(6.0);
});
