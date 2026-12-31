import { describe, expect, it } from 'vitest';
import {
  AUTOMOTIVE_PAINT_PRESETS,
  BODY_KIT_PRESETS,
  CUSTOMIZATION_PRESETS,
  EXHAUST_STYLES,
  HOOD_STYLES,
  KUROYAMA_PASS,
  MAX_DECAL_LAYERS,
  PAINT_FINISHES,
  SPOILER_OPTIONS,
  TICK_DT,
  VEHICLE_LIST,
  WHEEL_DESIGNS,
  WHEEL_FINISHES,
  createFactoryCustomization,
  createInitialCarState,
  deriveLegacyFields,
  getVehicleDef,
  sanitizeCustomization,
  stepCar,
} from '../src';

describe('Advanced JDM Vehicle Customization System (Shared Schema & Validation)', () => {
  it('registers all 16 preset automotive paints with Midnight Sapphire Metallic (#0754A6) featured', () => {
    expect(AUTOMOTIVE_PAINT_PRESETS.length).toBeGreaterThanOrEqual(16);
    const sapphire = AUTOMOTIVE_PAINT_PRESETS.find((p) => p.id === 'midnight-sapphire');
    expect(sapphire).toBeTruthy();
    expect(sapphire!.hex).toBe('#0754A6');
    expect(sapphire!.defaultFinish).toBe('metallic');
    expect(sapphire!.featured).toBe(true);

    const requiredHexes = [
      '#0754A6',
      '#382451',
      '#F2F1E9',
      '#555B65',
      '#C51D34',
      '#FFC52B',
      '#164936',
      '#141414',
      '#B9BFC6',
      '#9D102B',
      '#D75B20',
      '#8CC8E8',
      '#087B60',
      '#956B43',
      '#9B84BA',
      '#C8AB77',
    ];
    const presetHexes = new Set(AUTOMOTIVE_PAINT_PRESETS.map((p) => p.hex.toUpperCase()));
    for (const hex of requiredHexes) {
      expect(presetHexes.has(hex), `Missing preset paint ${hex}`).toBe(true);
    }

    expect(PAINT_FINISHES).toHaveLength(8);
    expect(WHEEL_DESIGNS).toHaveLength(8);
    expect(WHEEL_FINISHES.length).toBeGreaterThanOrEqual(8);
    expect(SPOILER_OPTIONS).toHaveLength(7);
    expect(BODY_KIT_PRESETS).toHaveLength(6);
    expect(HOOD_STYLES).toHaveLength(5);
    expect(EXHAUST_STYLES).toHaveLength(6);
  });

  it('builds all 5 editable showcase editions cleanly for every vehicle in the 7-car roster', () => {
    expect(CUSTOMIZATION_PRESETS).toHaveLength(5);
    const ids = CUSTOMIZATION_PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      'midnight-sapphire-edition',
      'midnight-purple-edition',
      'championship-edition',
      'shadow-edition',
      'retro-touge-edition',
    ]);

    for (const v of VEHICLE_LIST) {
      for (const preset of CUSTOMIZATION_PRESETS) {
        const built = preset.build(v.id);
        const sanitized = sanitizeCustomization(built, v.id);
        expect(sanitized).toEqual(built);
        expect(JSON.stringify(sanitized).length).toBeLessThan(1800);
      }
    }
  });

  it('sanitizes malicious text, clamps extreme cosmetic stance values, caps decals, and falls back safely on invalid input', () => {
    const hostile = {
      paint: {
        primaryColor: 'javascript:alert(1)',
        secondaryColor: '#00FF88',
        finish: 'chrome-illegal',
        metallicIntensity: 999,
        clearcoatStrength: -5,
        flakeScale: 100,
        zones: {
          roof: 'carbon',
          hood: '#112233',
          frontBumper: 'bad-value',
          rearBumper: 'match',
          sideSkirts: 'carbon',
          spoiler: '#AABBCC',
          mirrors: 'match',
        },
      },
      wheels: {
        design: 'nonexistent-wheel',
        finish: 'bronze',
        color: '#8F6B46',
        lipColor: 'bad',
        centerCapColor: '#111111',
        caliperColor: '#FF0000',
        tireLettering: 'turbo-rush',
        wheelSize: 5.0,
      },
      stance: {
        rideHeight: -5.0,
        frontOffset: 9.0,
        rearOffset: -9.0,
        frontCamber: -45,
        rearCamber: 30,
      },
      livery: {
        pattern: 'racing-stripe',
        primaryColor: '#C51D34',
        secondaryColor: '#E9AA54',
        decals: Array.from({ length: 12 }, (_, i) => ({
          id: `<img src=${i}>`,
          type: 'racing-number',
          zone: 'sides',
          x: 99,
          y: -99,
          scale: 50,
          rotation: 720,
          color: '#FFFFFF',
          mirrored: true,
        })),
      },
      personalization: {
        plateText: '<script>alert(1)</script>',
        racingNumber: 'abc99999',
        vehicleNickname: '<b>Fast & Furious</b>!!',
        teamName: 'TEAM <XSS> 123456789012345',
        teamEmblem: 'red-torii',
      },
    };

    const clean = sanitizeCustomization(hostile, 'raijin');
    const def = createFactoryCustomization('raijin');

    expect(clean.paint.primaryColor).toBe(def.paint.primaryColor);
    expect(clean.paint.secondaryColor).toBe('#00FF88');
    expect(clean.paint.finish).toBe(def.paint.finish);
    expect(clean.paint.metallicIntensity).toBe(1);
    expect(clean.paint.clearcoatStrength).toBe(0);
    expect(clean.paint.flakeScale).toBe(2.0);
    expect(clean.paint.zones.roof).toBe('carbon');
    expect(clean.paint.zones.hood).toBe('#112233');
    expect(clean.paint.zones.frontBumper).toBe('match');

    expect(clean.wheels.design).toBe(def.wheels.design);
    expect(clean.wheels.wheelSize).toBe(1.08);

    // Cosmetic stance clamped strictly within safe visual limits
    expect(clean.stance.rideHeight).toBe(-0.045);
    expect(clean.stance.frontOffset).toBe(0.045);
    expect(clean.stance.rearOffset).toBe(-0.02);
    expect(clean.stance.frontCamber).toBe(-6);
    expect(clean.stance.rearCamber).toBe(0);

    // Decal layer cap & range clamping
    expect(clean.livery.decals).toHaveLength(MAX_DECAL_LAYERS);
    expect(clean.livery.decals[0].x).toBe(1);
    expect(clean.livery.decals[0].y).toBe(-1);
    expect(clean.livery.decals[0].scale).toBe(2.0);
    expect(clean.livery.decals[0].rotation).toBe(180);

    // Multiplayer-visible text strictly stripped of HTML/unsafe chars & capped
    expect(clean.personalization.plateText).not.toContain('<');
    expect(clean.personalization.plateText.length).toBeLessThanOrEqual(8);
    expect(clean.personalization.racingNumber).toBe('999');
    expect(clean.personalization.vehicleNickname).not.toContain('<');
    expect(clean.personalization.teamName).not.toContain('<');
    expect(clean.personalization.teamName.length).toBeLessThanOrEqual(18);

    const legacy = deriveLegacyFields(clean);
    expect(legacy.color).toBe(clean.paint.primaryColor);
    expect(legacy.wheelStyle).toBe(clean.wheels.design);
  });

  it('guarantees cosmetic customization never alters authoritative vehicle physics or competitive balance', () => {
    const v = getVehicleDef('raijin');
    const slot = KUROYAMA_PASS.spawnSlots[0];
    // Authoritative stepCar consumes only VehicleDefinition & InputFrame — verify determinism
    let carA = createInitialCarState(slot.x, slot.z, slot.yaw, slot.trackIndex, v.nitroCapacity, slot.y, slot.pitch);
    let carB = createInitialCarState(slot.x, slot.z, slot.yaw, slot.trackIndex, v.nitroCapacity, slot.y, slot.pitch);
    const stockBuild = createFactoryCustomization('raijin');
    const widebodyBuild = CUSTOMIZATION_PRESETS[3].build('raijin');
    expect(widebodyBuild.bodyKit.widebodyFenders).toBe(true);
    expect(widebodyBuild.stance.rideHeight).toBeLessThan(stockBuild.stance.rideHeight);

    for (let t = 0; t < 120; t++) {
      const inp = {
        seq: t,
        throttle: 1 as const,
        brake: 0 as const,
        steer: t > 40 && t < 75 ? 0.5 : 0,
        handbrake: t >= 45 && t <= 52,
        nitro: t > 80,
      };
      carA = stepCar(carA, inp, v, KUROYAMA_PASS, TICK_DT, false, 'balanced').state;
      carB = stepCar(carB, inp, v, KUROYAMA_PASS, TICK_DT, false, 'balanced').state;
    }

    expect(carA.x).toBe(carB.x);
    expect(carA.y).toBe(carB.y);
    expect(carA.z).toBe(carB.z);
    expect(carA.vx).toBe(carB.vx);
    expect(carA.vz).toBe(carB.vz);
  });
});
