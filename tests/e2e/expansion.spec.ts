import { expect, test } from '@playwright/test';

const SHOT_DIR = 'docs/screenshots';

test.describe('Turbo Rush Expansion — Multiplayer QoL, Cinematics, 7-Car Roster, Weather, Slipstream & Gutter', () => {
  test('1. Expanded 7-car Garage lineup & 4-car new vehicles showcase', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.getByTestId('menu-garage').click();
    await expect(page.getByTestId('garage-screen')).toBeVisible();

    // Verify all 7 original vehicles exist
    for (const id of ['hachiro', 'kage', 'raijin', 'kitsune', 'hayate', 'shiden', 'enso']) {
      await expect(page.getByTestId(`garage-car-${id}`)).toBeVisible();
    }

    // Select Hayate (AWD Turbo Rally Sedan) and customize wheels/headlights via workshop tabs
    await page.getByTestId('garage-car-hayate').click();
    await page.getByTestId('garage-tab-wheels').click();
    await page.getByRole('button', { name: 'Rally Gold' }).click();
    await page.getByTestId('garage-tab-lighting').click();
    await page.getByRole('button', { name: 'Amber Fog' }).click();
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `${SHOT_DIR}/exp-03-garage-lineup.png` });

    // Switch to 4-Car New Vehicles Showcase (Kitsune, Hayate, Shiden, Enso)
    await page.getByTestId('garage-showcase-toggle').click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOT_DIR}/exp-04-new-vehicles-showcase.png` });
  });

  test('2. Public/Private Room Browser, Invite Links, Voting, Quick Chat, Spectator, Intro, Results & Replay', async ({
    browser,
  }) => {
    test.setTimeout(240_000);

    const ctxPriv = await browser.newContext();
    const ctxHost = await browser.newContext();
    const ctxRacer = await browser.newContext();
    const ctxSpec = await browser.newContext();

    const pagePriv = await ctxPriv.newPage();
    const pageHost = await ctxHost.newPage();
    const pageRacer = await ctxRacer.newPage();
    const pageSpec = await ctxSpec.newPage();

    try {
      // Create a PRIVATE room that MUST stay invisible in the Public Room Browser
      await pagePriv.goto('/');
      await pagePriv.getByTestId('menu-multiplayer').click();
      await pagePriv.getByTestId('nickname-input').fill('HiddenHost');
      await pagePriv.getByTestId('create-room-btn').click();
      await expect(pagePriv.getByTestId('lobby-room-code')).toBeVisible();
      const privateCode = (await pagePriv.getByTestId('lobby-room-code').textContent())!.trim();

      // Host creates a PUBLIC room
      await pageHost.goto('/?autopilot=1');
      await pageHost.getByTestId('menu-multiplayer').click();
      await pageHost.getByTestId('nickname-input').fill('Keisuke');
      await pageHost.getByTestId('visibility-public').click();
      await pageHost.getByTestId('room-name-input').fill('Kuroyama Midnight Open');
      await pageHost.getByTestId('create-room-btn').click();
      await expect(pageHost.getByTestId('lobby-room-code')).toBeVisible();
      const publicCode = (await pageHost.getByTestId('lobby-room-code').textContent())!.trim();

      // Spectator opens Multiplayer -> verify Public Room Browser shows public room & hides private room
      await pageSpec.goto('/');
      await pageSpec.getByTestId('menu-multiplayer').click();
      await pageSpec.getByTestId('nickname-input').fill('CameraCrew');
      await pageSpec.getByTestId('refresh-rooms-btn').click();
      await expect(pageSpec.getByTestId(`public-room-card-${publicCode}`)).toBeVisible();
      await expect(pageSpec.getByTestId(`public-room-card-${privateCode}`)).toHaveCount(0);
      await pageSpec.screenshot({ path: `${SHOT_DIR}/exp-01-public-room-browser.png` });

      await ctxPriv.close();

      // Spectator joins via Public Room Browser as Spectator
      await pageSpec.getByTestId(`browser-spectate-${publicCode}`).click();
      await expect(pageSpec.getByTestId('spectator-lobby-banner')).toBeVisible();
      await expect(pageHost.getByTestId('lobby-spectator-list')).toContainText('CameraCrew');

      // Racer joins via shareable Invitation Link (?join=CODE — zero secret tokens in URL!)
      await pageRacer.goto(`/?join=${publicCode}&autopilot=1`);
      await expect(pageRacer.getByTestId('invite-banner')).toBeVisible();
      await expect(pageRacer.getByTestId('room-code-input')).toHaveValue(publicCode);
      await pageRacer.getByTestId('nickname-input').fill('Takumi');
      await pageRacer.getByTestId('join-room-btn').click();
      await expect(pageRacer.getByTestId('lobby-room-code')).toHaveText(publicCode);

      // Verify Copy Invite Link, Lobby Voting & Quick Chat
      await pageHost.getByTestId('copy-invite-btn').click();
      await pageHost.getByTestId('start-vote-btn').click();
      await expect(pageRacer.getByTestId('vote-option-opt_0')).toBeVisible();
      await pageHost.getByTestId('vote-option-opt_0').click();
      await pageRacer.getByTestId('vote-option-opt_1').click();
      await pageHost.getByTestId('quick-chat-btn-lets-race').click();
      await expect(pageRacer.getByTestId('quick-chat-feed')).toContainText("Let's race!");

      // Set 1 lap after voting closes so the multiplayer E2E finishes quickly
      await pageHost.getByTestId('laps-btn-1').click();
      await pageHost.evaluate(() => {
        const scroller = document.querySelector('.overflow-y-auto');
        if (scroller) scroller.scrollTop = 0;
      });
      await pageHost.waitForTimeout(200);
      await pageHost.screenshot({ path: `${SHOT_DIR}/exp-02-multiplayer-lobby.png` });

      // Ready up & launch synchronized race
      await pageHost.getByTestId('ready-btn').click();
      await pageRacer.getByTestId('ready-btn').click();
      await expect(pageHost.getByTestId('lobby-phase')).toHaveText('lobby-ready');
      await pageHost.getByTestId('start-race-btn').click();

      // Wait until Spectator enters live race & switch to Side Track camera
      await expect(pageSpec.getByTestId('spectator-hud')).toBeVisible({ timeout: 20_000 });
      await pageHost.waitForTimeout(4500);
      await pageSpec.getByTestId('spectate-cam-side-track').click();
      await pageSpec.waitForTimeout(900);
      await pageSpec.screenshot({ path: `${SHOT_DIR}/exp-05-spectator-interface.png` });

      // Wait for server-authoritative 1-lap finish & Podium Results
      await expect(pageHost.getByTestId('results-screen')).toBeVisible({ timeout: 150_000 });
      await expect(pageRacer.getByTestId('results-screen')).toBeVisible({ timeout: 150_000 });
      await expect(pageHost.getByTestId('results-podium')).toBeVisible();
      await pageHost.waitForTimeout(300);
      await pageHost.screenshot({ path: `${SHOT_DIR}/exp-14-final-race-results.png` });

      // Open Cinematic Replay Theater directly from Results & seek to mid-race cornering action
      await expect(pageHost.getByTestId('results-watch-replay')).toBeVisible();
      await pageHost.getByTestId('results-watch-replay').click();
      await expect(pageHost.getByTestId('replay-page')).toBeVisible();
      await pageHost.getByTestId('replay-cam-side-track').click();
      await pageHost.getByTestId('replay-speed-0.5').click();
      await pageHost.getByTestId('replay-scrubber').fill('9000');
      await pageHost.getByTestId('replay-scrubber').dispatchEvent('input');
      await pageHost.waitForTimeout(900);
      await pageHost.screenshot({ path: `${SHOT_DIR}/exp-06-cinematic-replay.png` });
    } finally {
      await ctxHost.close();
      await ctxRacer.close();
      await ctxSpec.close();
    }
  });

  test('3. Race Intro, Cockpit Camera, Photo Mode, Heavy Rain, Fog, Slipstream & Gutter Cornering', async ({
    page,
  }) => {
    test.setTimeout(200_000);

    // A) Race Introduction Cinematic + Cockpit Camera + Photo Mode on Kuroyama Peak Downhill
    await page.goto('/?autopilot=1&track=kuroyama-peak-downhill&camera=cockpit');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('race-intro-banner')).toBeVisible();
    // Wait briefly so WebGL renders the mountain grid intro scene cleanly during countdown 2/1
    await page.waitForTimeout(1350);
    await page.screenshot({ path: `${SHOT_DIR}/exp-13-race-introduction.png` });

    // Wait past countdown into active downhill driving so RHD cockpit interior + live gauges show
    await page.waitForTimeout(4400);
    await page.screenshot({ path: `${SHOT_DIR}/exp-08-cockpit-camera.png` });

    // Open Photo Mode while solo racing (freezes simulation cleanly)
    await page.evaluate(() => window.__TURBO_RUSH__?.openPhotoMode?.());
    await expect(page.getByTestId('photo-mode-overlay')).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOT_DIR}/exp-07-photo-mode.png` });

    // B) Heavy Rain Driving on Kuroyama Pass
    await page.goto('/?autopilot=1&track=kuroyama-pass&weather=heavy-rain&camera=chase');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-weather-badge')).toContainText('heavy rain');
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${SHOT_DIR}/exp-09-rain-driving.png` });

    // C) Mountain Fog Driving on Kuroyama Peak Downhill
    await page.goto('/?autopilot=1&track=kuroyama-peak-downhill&weather=fog&camera=chase');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-weather-badge')).toContainText('fog');
    await page.waitForTimeout(6200);
    await page.screenshot({ path: `${SHOT_DIR}/exp-10-mountain-fog.png` });

    // D) Genuine Aerodynamic Slipstream Activation behind rival on Kuroyama Pass
    await page.goto('/?autopilot=1&track=kuroyama-pass&weather=clear&draft=1&camera=chase');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible();

    let slipstreamCaptured = false;
    for (let i = 0; i < 80; i++) {
      const slip = await page.evaluate(
        () => window.__TURBO_RUSH__?.localState?.slipstream ?? 0,
      );
      if (slip > 0.2) {
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${SHOT_DIR}/exp-11-slipstream-activation.png` });
        slipstreamCaptured = true;
        break;
      }
      await page.waitForTimeout(200);
    }
    expect(slipstreamCaptured).toBe(true);

    // E) Designated Inner-Hairpin Gutter Cornering on Kuroyama Pass
    await page.goto('/?autopilot=1&track=kuroyama-pass&weather=clear&gutter=1&camera=chase');
    await page.getByTestId('menu-solo').click();
    await expect(page.getByTestId('hud-timer')).toBeVisible();

    let gutterCaptured = false;
    for (let i = 0; i < 120; i++) {
      const inGutter = await page.evaluate(
        () => window.__TURBO_RUSH__?.localState?.inGutter ?? false,
      );
      if (inGutter) {
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${SHOT_DIR}/exp-12-gutter-cornering.png` });
        gutterCaptured = true;
        break;
      }
      await page.waitForTimeout(200);
    }
    expect(gutterCaptured).toBe(true);
  });
});
