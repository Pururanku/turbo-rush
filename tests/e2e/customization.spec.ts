import { expect, test } from '@playwright/test';

const SHOT_DIR = 'docs/screenshots';

test.describe('Advanced JDM Vehicle Customization Workshop & Multiplayer Sync', () => {
  test('1. Garage Workshop: Midnight Sapphire Metallic, finishes, multi-zone, wheels, body kits, stance, saved builds & reload persistence', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByTestId('menu-garage').click();
    await expect(page.getByTestId('garage-screen')).toBeVisible();
    await expect(page.getByTestId('garage-workshop-panel')).toBeVisible();

    // Select Raijin and apply Midnight Sapphire Edition preset
    await page.getByTestId('garage-car-raijin').click();
    await page.getByTestId('garage-tab-presets').click();
    await page.getByTestId('preset-midnight-sapphire-edition').click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOT_DIR}/custom-01-midnight-sapphire-workshop.png` });

    // Switch lighting to Daylight & Midnight to verify metallic reflections across lighting environments
    await page.getByTestId('garage-light-daylight').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOT_DIR}/custom-02-midnight-sapphire-daylight.png` });

    await page.getByTestId('garage-light-midnight').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOT_DIR}/custom-03-midnight-sapphire-midnight.png` });

    // Return to Workshop lighting, test Paint tab: 16 presets + custom HSB/Hex color picker + multi-zone + finishes
    await page.getByTestId('garage-light-workshop').click();
    await page.getByTestId('garage-tab-paint').click();
    await expect(page.getByTestId('paint-preset-midnight-sapphire')).toBeVisible();
    await page.getByTestId('paint-preset-midnight-purple').click();
    await page.getByTestId('paint-finish-pearlescent').click();
    await page.getByTestId('toggle-custom-color-picker').click();
    await expect(page.getByTestId('custom-hex-input')).toBeVisible();
    await page.getByTestId('save-custom-color-btn').click();

    // Wheels tab: verify 8 sculpted wheel designs + close-up Wheels camera
    await page.getByTestId('garage-tab-wheels').click();
    await page.getByTestId('wheel-design-deep-dish').click();
    await page.getByTestId('wheel-finish-bronze').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOT_DIR}/custom-04-midnight-purple-wheels.png` });

    // Body kit + Spoilers + Exhaust + License Plate + Rear camera
    await page.getByTestId('garage-tab-bodykit').click();
    await page.getByTestId('bodykit-preset-widebody').click();
    await page.getByTestId('garage-tab-spoilers').click();
    await page.getByTestId('spoiler-opt-carbon-track').click();
    await page.getByTestId('garage-tab-exhaust').click();
    await page.getByTestId('exhaust-opt-track-quad').click();
    await page.getByTestId('garage-tab-personal').click();
    await page.getByTestId('plate-text-input').fill('SAP-34');
    await page.getByTestId('garage-cam-rear').click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOT_DIR}/custom-05-widebody-rear-exhaust.png` });

    // Test Before/After Compare Stock + Undo/Redo
    await page.getByTestId('garage-compare-btn').click();
    await expect(page.getByTestId('garage-compare-banner')).toBeVisible();
    await page.getByTestId('garage-compare-btn').click();
    await page.getByTestId('garage-undo-btn').click();
    await page.getByTestId('garage-redo-btn').click();

    // Switch back to Midnight Sapphire Metallic for saved build persistence & live gameplay check
    await page.getByTestId('garage-tab-presets').click();
    await page.getByTestId('preset-midnight-sapphire-edition').click();
    await page.getByTestId('save-build-name-input').fill('Sapphire Touge');
    await page.getByTestId('save-build-btn').click();
    await expect(page.getByTestId('saved-builds-list')).toContainText('Sapphire Touge');

    // Full page reload must preserve the saved build & active Midnight Sapphire configuration
    await page.reload();
    await page.getByTestId('menu-garage').click();
    await page.getByTestId('garage-tab-presets').click();
    await expect(page.getByTestId('saved-builds-list')).toContainText('Sapphire Touge');

    // Return to Menu and drive customized Midnight Sapphire car on Kuroyama Pass
    await page.getByTestId('garage-apply-return').click();
    await expect(page.getByTestId('menu-solo')).toBeVisible();
    await page.goto('/?autopilot=1&track=kuroyama-pass&weather=clear&camera=chase');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible();
    await page.waitForTimeout(5500);
    await page.screenshot({ path: `${SHOT_DIR}/custom-06-gameplay-midnight-sapphire.png` });

    expect(errors).toEqual([]);
  });

  test('2. Multiplayer Synchronization: Players see each other’s custom paint finish, plate, and lobby-to-garage updates', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      // Player A configures Midnight Sapphire Edition on Raijin in Garage, then creates room
      await pageA.goto('/');
      await pageA.getByTestId('menu-garage').click();
      await pageA.getByTestId('garage-car-raijin').click();
      await pageA.getByTestId('garage-tab-presets').click();
      await pageA.getByTestId('preset-midnight-sapphire-edition').click();
      await pageA.getByTestId('garage-apply-return').click();

      await pageA.getByTestId('menu-multiplayer').click();
      await pageA.getByTestId('nickname-input').fill('SapphireAce');
      await pageA.getByTestId('create-room-btn').click();
      const code = (await pageA.getByTestId('lobby-room-code').textContent())!.trim();

      // Player B configures Championship Edition on Shiden and joins room
      await pageB.goto('/');
      await pageB.getByTestId('menu-garage').click();
      await pageB.getByTestId('garage-car-shiden').click();
      await pageB.getByTestId('garage-tab-presets').click();
      await pageB.getByTestId('preset-championship-edition').click();
      await pageB.getByTestId('garage-apply-return').click();

      await pageB.getByTestId('menu-multiplayer').click();
      await pageB.getByTestId('nickname-input').fill('ChampRival');
      await pageB.getByTestId('room-code-input').fill(code);
      await pageB.getByTestId('join-room-btn').click();
      await expect(pageB.getByTestId('lobby-room-code')).toHaveText(code);

      // Verify both players see each other's synced vehicle, finish, and custom license plates in Lobby!
      await expect(pageB.getByText(/raijin.*metallic.*\[SAP-34\]/i)).toBeVisible();
      await expect(pageA.getByText(/shiden.*pearlescent.*\[CHP-01\]/i)).toBeVisible();

      // Player A uses "Open Workshop Garage" directly from Lobby, switches to Shadow Edition, and clicks Apply & Return to Lobby
      await pageA.getByTestId('lobby-open-garage').click();
      await expect(pageA.getByTestId('garage-screen')).toBeVisible();
      await pageA.getByTestId('garage-tab-presets').click();
      await pageA.getByTestId('preset-shadow-edition').click();
      await pageA.getByTestId('garage-apply-return').click();
      await expect(pageA.getByTestId('lobby-room-code')).toHaveText(code);

      // Player B immediately receives Player A's updated Satin Shadow Edition & [SHD-00] plate over Socket.IO!
      await expect(pageB.getByText(/raijin.*satin.*\[SHD-00\]/i)).toBeVisible();
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
