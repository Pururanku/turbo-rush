import type { VehicleId } from '@turbo-rush/shared';

export interface VehicleDimensions {
  width: number;
  bodyHeight: number;
  length: number;
  canopyWidth: number;
  canopyHeight: number;
  canopyLength: number;
  canopyZ: number;
  wheelRadius: number;
  wheelWidth: number;
  hasFin: boolean;
  spoilerWidth: number;
  spoilerHeight: number;
}

export const VEHICLE_DIMENSIONS: Record<VehicleId, VehicleDimensions> = {
  velocity: {
    width: 2.05,
    bodyHeight: 0.56,
    length: 4.5,
    canopyWidth: 1.55,
    canopyHeight: 0.48,
    canopyLength: 1.9,
    canopyZ: -0.15,
    wheelRadius: 0.42,
    wheelWidth: 0.36,
    hasFin: false,
    spoilerWidth: 1.95,
    spoilerHeight: 0.42,
  },
  phantom: {
    width: 1.95,
    bodyHeight: 0.44,
    length: 4.95,
    canopyWidth: 1.38,
    canopyHeight: 0.42,
    canopyLength: 2.05,
    canopyZ: -0.25,
    wheelRadius: 0.4,
    wheelWidth: 0.34,
    hasFin: true,
    spoilerWidth: 2.15,
    spoilerHeight: 0.52,
  },
  titan: {
    width: 2.32,
    bodyHeight: 0.72,
    length: 4.35,
    canopyWidth: 1.82,
    canopyHeight: 0.56,
    canopyLength: 1.85,
    canopyZ: -0.1,
    wheelRadius: 0.48,
    wheelWidth: 0.46,
    hasFin: false,
    spoilerWidth: 2.0,
    spoilerHeight: 0.34,
  },
};
