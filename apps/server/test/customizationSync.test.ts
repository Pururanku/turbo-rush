import { describe, expect, it } from 'vitest';
import { CUSTOMIZATION_PRESETS } from '@turbo-rush/shared';
import { RoomManager } from '../src/rooms/RoomManager';
import { parsePlayerUpdate, parseRoomCreate } from '../src/validation/payloads';

describe('Multiplayer Vehicle Customization Validation & Synchronization', () => {
  it('validates, sanitizes, and synchronizes compact VehicleCustomization across room creation, join, and player:update', () => {
    const sap = CUSTOMIZATION_PRESETS[0].build('raijin');
    sap.personalization.plateText = '<SAP-34>';
    sap.stance.rideHeight = -9.9; // hostile out-of-range value must be clamped

    const parsedCreate = parseRoomCreate({
      nickname: 'SapphireHost',
      vehicleId: 'raijin',
      color: '#0754A6',
      customization: sap,
      visibility: 'private',
    });
    expect(parsedCreate.ok).toBe(true);
    if (!parsedCreate.ok) return;

    // Server strictly sanitized plate text and clamped cosmetic stance
    expect(parsedCreate.data.customization.personalization.plateText).toBe('SAP-34');
    expect(parsedCreate.data.customization.stance.rideHeight).toBe(-0.045);
    expect(parsedCreate.data.customization.paint.primaryColor).toBe('#0754A6');
    expect(parsedCreate.data.customization.paint.finish).toBe('metallic');

    const rm = new RoomManager(30);
    const { room } = rm.createRoom({
      socketId: 'sock_host',
      playerToken: 'a'.repeat(32),
      ...parsedCreate.data,
    });

    const purple = CUSTOMIZATION_PRESETS[1].build('kage');
    const joined = rm.joinRoom(room.code, {
      socketId: 'sock_guest',
      playerToken: 'b'.repeat(32),
      nickname: 'PurpleGuest',
      vehicleId: 'kage',
      color: purple.paint.primaryColor,
      vinyl: purple.livery.pattern,
      wheelStyle: purple.wheels.design,
      spoilerStyle: purple.spoiler,
      headlightTint: 'xenon',
      customization: purple,
    });
    expect(joined.ok).toBe(true);

    // RoomState broadcast exposes both players' distinct sanitized customizations
    const state = room.toState();
    expect(state.players).toHaveLength(2);
    expect(state.players[0].customization?.paint.primaryColor).toBe('#0754A6');
    expect(state.players[0].customization?.wheels.design).toBe('6-spoke');
    expect(state.players[1].customization?.paint.primaryColor).toBe('#382451');
    expect(state.players[1].customization?.paint.finish).toBe('pearlescent');

    // Validate player:update with custom hex color & body kit update
    const upd = parsePlayerUpdate({
      vehicleId: 'shiden',
      color: '#1E88E5',
      customization: CUSTOMIZATION_PRESETS[2].build('shiden'),
    });
    expect(upd.ok).toBe(true);
    if (upd.ok) {
      expect(upd.data.customization.paint.primaryColor).toBe('#F2F1E9');
      expect(upd.data.customization.bodyKit.preset).toBe('time-attack');
    }

    // Invalid hex color rejected cleanly
    const bad = parsePlayerUpdate({
      vehicleId: 'hachiro',
      color: 'not-a-hex-color',
    });
    expect(bad.ok).toBe(false);
  });
});
