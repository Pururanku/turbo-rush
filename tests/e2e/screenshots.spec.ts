import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOT_DIR = path.resolve('docs/screenshots');

test('capture genuine UI screenshots for documentation', async ({ browser }) => {
  test.setTimeout(180_000);
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    // 1. Main menu
    await pageA.goto('/?autopilot=1');
    await expect(pageA.locator('canvas')).toBeVisible();
    await pageA.waitForTimeout(1500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '01-main-menu.png') });

    // 2. Garage
    await pageA.getByTestId('menu-garage').click();
    await pageA.waitForTimeout(1500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '02-garage.png') });
    await pageA.getByRole('button', { name: 'Back to Menu' }).click();

    // 3. Multiplayer lobby with 2 players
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
    await pageB.getByRole('button', { name: 'Phantom' }).click();
    await pageB.getByRole('button', { name: 'Select color #FF6B35' }).click();
    await pageA.getByTestId('laps-btn-1').click();
    await pageA.getByTestId('ready-btn').click();
    await pageB.getByTestId('ready-btn').click();
    await pageA.waitForTimeout(500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '03-lobby.png') });

    // 4. Live race HUD
    await pageA.getByTestId('start-race-btn').click();
    await expect(pageA.getByTestId('hud-timer')).toBeVisible();
    await pageA.waitForTimeout(6500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '04-race-hud.png') });

    // 5. Results screen
    await expect(pageA.getByTestId('results-screen')).toBeVisible({ timeout: 140_000 });
    await pageA.waitForTimeout(500);
    await pageA.screenshot({ path: path.join(SHOT_DIR, '05-results.png') });
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
