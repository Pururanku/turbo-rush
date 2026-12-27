import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOT_DIR = path.resolve('docs/screenshots');

/**
 * Captures all 9 required Japanese touge visual acceptance screenshots:
 * 1. Main menu mountain overlook
 * 2. Garage workshop showcase
 * 3. Multiplayer lobby
 * 4. Race starting grid (countdown)
 * 5. Nighttime mountain driving
 * 6. Hairpin corner drifting
 * 7. Forest section
 * 8. Headlight illumination
 * 9. Server-confirmed race results
 */
test('capture all 9 Japanese touge visual acceptance screenshots', async ({ browser }) => {
  test.setTimeout(220_000);
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    // 1. Main menu mountain overlook
    await pageA.goto('/?autopilot=1');
    await expect(pageA.locator('canvas')).toBeVisible();
    await pageA.waitForTimeout(1600);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '01-main-menu-overlook.png') });

    // 2. Garage workshop showcase
    await pageA.getByTestId('menu-garage').click();
    await pageA.waitForTimeout(1600);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '02-garage-workshop.png') });
    await pageA.getByRole('button', { name: 'Back to Menu' }).click();

    // 3. Multiplayer lobby (2 drivers with distinct JDM machines & colors)
    await pageA.getByTestId('menu-multiplayer').click();
    await pageA.getByTestId('nickname-input').fill('Alpha');
    await pageA.getByTestId('create-room-btn').click();
    const roomCode = (await pageA.getByTestId('lobby-room-code').textContent())!.trim();

    await pageB.goto('/?autopilot=1');
    await pageB.getByTestId('menu-multiplayer').click();
    await pageB.getByTestId('nickname-input').fill('Bravo');
    await pageB.getByTestId('room-code-input').fill(roomCode);
    await pageB.getByTestId('join-room-btn').click();
    await expect(pageB.getByTestId('lobby-room-code')).toHaveText(roomCode);

    await pageB.getByRole('button', { name: 'Kage' }).click();
    await pageB.getByRole('button', { name: 'Select color #D92C32' }).click();
    await pageA.getByTestId('laps-btn-1').click();
    await pageA.getByTestId('ready-btn').click();
    await pageB.getByTestId('ready-btn').click();
    await pageA.waitForTimeout(500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '03-multiplayer-lobby.png') });

    // 4. Race starting grid (during synchronized countdown)
    await pageA.getByTestId('start-race-btn').click();
    await expect(pageA.getByTestId('hud-timer')).toBeVisible();
    await pageA.waitForTimeout(900);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '04-race-starting-grid.png') });

    // 5. Nighttime mountain driving (shortly after launch)
    await pageA.waitForTimeout(5200);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '05-nighttime-mountain.png') });

    // 6. Hairpin corner drifting (entering Turn 1 / cedar switchbacks)
    await pageA.waitForTimeout(4800);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '06-hairpin-drifting.png') });

    // 7. Forest section (deep forested Kuroyama Pass bends)
    await pageA.waitForTimeout(6500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '07-forest-section.png') });

    // 8. Headlight illumination (hood camera to showcase headlight beams on mountain asphalt)
    await pageA.keyboard.press('KeyC');
    await pageA.waitForTimeout(1200);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '08-headlight-illumination.png') });
    await pageA.keyboard.press('KeyC');
    await pageA.keyboard.press('KeyC');

    // 9. Server-confirmed race results
    await expect(pageA.getByTestId('results-screen')).toBeVisible({ timeout: 140_000 });
    await pageA.waitForTimeout(500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '09-race-results.png') });
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
