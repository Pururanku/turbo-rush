import { expect, test } from '@playwright/test';

test('full 10-step multiplayer race flow across two isolated browser contexts', async ({
  browser,
}) => {
  test.setTimeout(240_000);

  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    // Load both clients with autopilot enabled (dev test hook only sends inputs)
    await pageA.goto('/?autopilot=1');
    await pageB.goto('/?autopilot=1');

    // 1. Player A creates a room
    await pageA.getByTestId('menu-multiplayer').click();
    await pageA.getByTestId('nickname-input').fill('Alpha');
    await pageA.getByTestId('create-room-btn').click();
    await expect(pageA.getByTestId('lobby-room-code')).toBeVisible();
    const roomCode = (await pageA.getByTestId('lobby-room-code').textContent())!.trim();
    expect(roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    // 2. Player B joins using room code
    await pageB.getByTestId('menu-multiplayer').click();
    await pageB.getByTestId('nickname-input').fill('Bravo');
    await pageB.getByTestId('room-code-input').fill(roomCode);
    await pageB.getByTestId('join-room-btn').click();
    await expect(pageB.getByTestId('lobby-room-code')).toHaveText(roomCode);

    // Host sets race length to 1 lap for fast E2E verification
    await pageA.getByTestId('laps-btn-1').click();

    // 3. Both players mark themselves ready
    await pageA.getByTestId('ready-btn').click();
    await pageB.getByTestId('ready-btn').click();
    await expect(pageA.getByTestId('lobby-phase')).toHaveText('lobby-ready');

    // 4. Host starts the race
    await pageA.getByTestId('start-race-btn').click();

    // 5. Both players enter race screen & receive countdown
    await expect(pageA.getByTestId('hud-timer')).toBeVisible();
    await expect(pageB.getByTestId('hud-timer')).toBeVisible();

    // Wait for race countdown + initial acceleration
    await pageA.waitForTimeout(5500);

    // 6. Verify each player sees the other moving in real time
    const beforeA = await pageA.evaluate(() => window.__TURBO_RUSH__?.remotes[0]);
    const beforeB = await pageB.evaluate(() => window.__TURBO_RUSH__?.remotes[0]);
    expect(beforeA).toBeTruthy();
    expect(beforeB).toBeTruthy();

    await pageA.waitForTimeout(2500);

    const afterA = await pageA.evaluate(() => window.__TURBO_RUSH__?.remotes[0]);
    const afterB = await pageB.evaluate(() => window.__TURBO_RUSH__?.remotes[0]);
    const distA = Math.hypot(afterA!.x - beforeA!.x, afterA!.z - beforeA!.z);
    const distB = Math.hypot(afterB!.x - beforeB!.x, afterB!.z - beforeB!.z);
    expect(distA).toBeGreaterThan(5);
    expect(distB).toBeGreaterThan(5);

    // 7 & 8. Both players complete 1 lap; server determines final rankings
    await expect(pageA.getByTestId('results-screen')).toBeVisible({ timeout: 150_000 });
    await expect(pageB.getByTestId('results-screen')).toBeVisible({ timeout: 150_000 });

    // 9. Both players receive consistent match results
    const row1A = await pageA.getByTestId('result-row-1').textContent();
    const row2A = await pageA.getByTestId('result-row-2').textContent();
    const row1B = await pageB.getByTestId('result-row-1').textContent();
    const row2B = await pageB.getByTestId('result-row-2').textContent();
    expect(row1A).toBe(row1B);
    expect(row2A).toBe(row2B);

    // 10. Both players can return to the lobby
    await pageA.getByTestId('results-return').click();
    await expect(pageA.getByTestId('lobby-room-code')).toHaveText(roomCode);
    await expect(pageB.getByTestId('lobby-room-code')).toHaveText(roomCode);
    await expect(pageA.getByTestId('lobby-phase')).toHaveText('waiting');
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
