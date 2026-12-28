import { expect, test } from '@playwright/test';

test.describe('Escape Key & In-Game Settings Accessibility Across All Race Lifecycle States', () => {
  test('1. Solo Practice: Escape & HUD Settings button work during starting-grid intro, countdown, and active racing (pausing gameplay)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.getByTestId('menu-solo').click();

    // Immediately during starting-grid cinematic & countdown, press Escape (without clicking canvas first!)
    await expect(page.getByTestId('countdown-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await expect(page.getByTestId('pause-mode-badge')).toContainText('SOLO PAUSED');

    // Verify all accessible tabs & options exist and stay responsive
    await expect(page.getByTestId('pause-tab-graphics')).toBeVisible();
    await expect(page.getByTestId('pause-tab-audio')).toBeVisible();
    await expect(page.getByTestId('pause-tab-controls')).toBeVisible();
    await expect(page.getByTestId('pause-tab-camera')).toBeVisible();
    await expect(page.getByTestId('pause-resume-btn')).toBeVisible();
    await expect(page.getByTestId('pause-leave-btn')).toBeVisible();

    // Interact with a focused checkbox & slider inside Audio / Camera tabs, then close via Escape!
    await page.getByTestId('pause-tab-audio').click();
    await expect(page.getByTestId('pause-panel-audio')).toBeVisible();
    const musicCheckbox = page.getByTestId('pause-panel-audio').locator('input[type="checkbox"]').first();
    await musicCheckbox.focus();
    await musicCheckbox.click();

    await page.getByTestId('pause-tab-controls').click();
    await expect(page.getByTestId('pause-panel-controls')).toBeVisible();

    await page.getByTestId('pause-tab-camera').click();
    await expect(page.getByTestId('pause-panel-camera')).toBeVisible();
    const firstRange = page.getByTestId('pause-panel-camera').locator('input[type="range"]').first();
    await firstRange.focus();

    // Verify countdown stayed paused in Solo mode while menu was open for >1.2s
    await page.waitForTimeout(1200);
    const phaseWhilePaused = await page.evaluate(() => window.__TURBO_RUSH__?.phase);
    expect(phaseWhilePaused).toBe('countdown');

    // Pressing Escape while an <input type="range"> has focus MUST close the settings menu
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);

    // Wait for countdown to finish & enter active solo race
    await expect
      .poll(async () => page.evaluate(() => window.__TURBO_RUSH__?.phase), { timeout: 12_000 })
      .toBe('racing');

    // Accelerate briefly, then open menu using clickable HUD Settings button
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1000);
    await page.getByTestId('hud-settings-btn').click();
    await page.keyboard.up('KeyW');
    await expect(page.getByTestId('pause-menu')).toBeVisible();

    // Wait one 100ms HUD telemetry tick after pausing so posAtPause reads the frozen state
    await page.waitForTimeout(180);
    const posAtPause = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
    await page.waitForTimeout(800);
    const posAfterWait = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
    expect(Math.hypot(posAfterWait!.x - posAtPause!.x, posAfterWait!.z - posAtPause!.z)).toBeLessThan(0.05);

    // Resume via Resume button & verify driving resumes cleanly
    await page.getByTestId('pause-resume-btn').click();
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyW');
    const posAfterResume = await page.evaluate(() => window.__TURBO_RUSH__?.localState);
    expect(Math.hypot(posAfterResume!.x - posAtPause!.x, posAfterResume!.z - posAtPause!.z)).toBeGreaterThan(3);

    // Capture verification screenshot of the upgraded in-game Settings menu
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.screenshot({ path: 'docs/screenshots/exp-15-ingame-settings-menu.png' });
  });

  test('2. Multiplayer & Spectator: Escape works during countdown, active race (non-pausing, zero stuck inputs, leave confirmation), and spectator mode', async ({
    browser,
  }) => {
    test.setTimeout(150_000);

    const ctxHost = await browser.newContext();
    const ctxRacer = await browser.newContext();
    const ctxSpec = await browser.newContext();
    const pageHost = await ctxHost.newPage();
    const pageRacer = await ctxRacer.newPage();
    const pageSpec = await ctxSpec.newPage();

    try {
      // Host creates a room (autopilot drives Host so opponent continuously advances)
      await pageHost.goto('/?autopilot=1');
      await pageHost.getByTestId('menu-multiplayer').click();
      await pageHost.getByTestId('nickname-input').fill('HostDriver');
      await pageHost.getByTestId('create-room-btn').click();
      await expect(pageHost.getByTestId('lobby-room-code')).toBeVisible();
      const code = (await pageHost.getByTestId('lobby-room-code').textContent())!.trim();

      // Racer joins manually (no autopilot — we test real keyboard driving & stuck-input prevention!)
      await pageRacer.goto('/');
      await pageRacer.getByTestId('menu-multiplayer').click();
      await pageRacer.getByTestId('nickname-input').fill('ManualRacer');
      await pageRacer.getByTestId('room-code-input').fill(code);
      await pageRacer.getByTestId('join-room-btn').click();
      await expect(pageRacer.getByTestId('lobby-room-code')).toHaveText(code);

      // Spectator joins the same room
      await pageSpec.goto('/');
      await pageSpec.getByTestId('menu-multiplayer').click();
      await pageSpec.getByTestId('nickname-input').fill('LiveSpec');
      await pageSpec.getByTestId('room-code-input').fill(code);
      await pageSpec.getByTestId('spectate-code-btn').click();
      await expect(pageSpec.getByTestId('spectator-lobby-banner')).toBeVisible();

      // Ready up & start race
      await pageHost.getByTestId('ready-btn').click();
      await pageRacer.getByTestId('ready-btn').click();
      await expect(pageHost.getByTestId('lobby-phase')).toHaveText('lobby-ready');
      await pageHost.getByTestId('start-race-btn').click();

      // A) Press Escape IMMEDIATELY during Multiplayer starting-grid / countdown
      await expect(pageRacer.getByTestId('hud-timer')).toBeVisible({ timeout: 15_000 });
      await pageRacer.keyboard.press('Escape');
      await expect(pageRacer.getByTestId('pause-menu')).toBeVisible();
      await expect(pageRacer.getByTestId('pause-mode-badge')).toContainText('MULTIPLAYER');

      // Press Escape again to close and return control before/at GO
      await pageRacer.keyboard.press('Escape');
      await expect(pageRacer.getByTestId('pause-menu')).toHaveCount(0);

      // Wait until live racing begins
      await expect
        .poll(async () => pageHost.evaluate(() => window.__TURBO_RUSH__?.phase), { timeout: 15_000 })
        .toBe('racing');

      // B) Spectator presses Escape during live multiplayer race -> menu opens & closes cleanly
      await expect(pageSpec.getByTestId('spectator-hud')).toBeVisible({ timeout: 15_000 });
      await pageSpec.keyboard.press('Escape');
      await expect(pageSpec.getByTestId('pause-menu')).toBeVisible();
      await expect(pageSpec.getByTestId('pause-mode-badge')).toContainText('SPECTATOR');
      await pageSpec.keyboard.press('Escape');
      await expect(pageSpec.getByTestId('pause-menu')).toHaveCount(0);

      // C) Active MP racer holds W + D, then presses Escape WHILE STILL HOLDING KEYS!
      await pageRacer.keyboard.down('KeyW');
      await pageRacer.keyboard.down('KeyD');
      await pageRacer.waitForTimeout(900);

      const speedBeforeMenu = await pageRacer.evaluate(
        () => window.__TURBO_RUSH__?.localState?.speed ?? 0,
      );
      expect(speedBeforeMenu).toBeGreaterThan(5);

      await pageRacer.keyboard.press('Escape');
      await expect(pageRacer.getByTestId('pause-menu')).toBeVisible();

      // Verify input is suppressed and steering returns to 0 (no stuck steering/throttle!)
      const hostPos1 = await pageHost.evaluate(() => window.__TURBO_RUSH__?.localState);
      await pageRacer.waitForTimeout(1200);
      await pageRacer.keyboard.up('KeyW');
      await pageRacer.keyboard.up('KeyD');

      const racerSnap = await pageRacer.evaluate(() => ({
        suppressed: window.__TURBO_RUSH__?.inputSuppressed,
        steer: window.__TURBO_RUSH__?.localState?.steerInput ?? 99,
        speed: window.__TURBO_RUSH__?.localState?.speed ?? 99,
      }));
      expect(racerSnap.suppressed).toBe(true);
      expect(Math.abs(racerSnap.steer)).toBeLessThan(0.15);

      // Verify authoritative server & HostDriver were NOT paused while ManualRacer had menu open!
      const hostPos2 = await pageHost.evaluate(() => window.__TURBO_RUSH__?.localState);
      expect(Math.hypot(hostPos2!.x - hostPos1!.x, hostPos2!.z - hostPos1!.z)).toBeGreaterThan(5);

      // D) Require confirmation before leaving an active multiplayer race
      await pageRacer.getByTestId('pause-leave-btn').click();
      await expect(pageRacer.getByTestId('leave-confirm-dialog')).toBeVisible();
      // Cancel keeps racer in the race
      await pageRacer.getByTestId('leave-cancel-btn').click();
      await expect(pageRacer.getByTestId('leave-confirm-dialog')).toHaveCount(0);
      await expect(pageRacer.getByTestId('pause-menu')).toBeVisible();
      // Confirm leaves cleanly back to main menu
      await pageRacer.getByTestId('pause-leave-btn').click();
      await pageRacer.getByTestId('leave-confirm-btn').click();
      await expect(pageRacer.getByTestId('menu-multiplayer')).toBeVisible();
    } finally {
      await ctxHost.close();
      await ctxRacer.close();
      await ctxSpec.close();
    }
  });
});
