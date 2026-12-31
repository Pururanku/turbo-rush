import type {
  BuiltTrack,
  CarState,
  HeadlightTint,
  RaceResults,
  RacerProgress,
  SpoilerStyle,
  VehicleCustomization,
  VehicleId,
  VinylStyle,
  WeatherType,
  WheelStyle,
} from '@turbo-rush/shared';
import type { RaceHudState } from '../../stores/useRaceStore';
import type { RecordedReplay } from '../replay/replayTypes';

export interface RenderCarState {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: string;
  vinyl: VinylStyle;
  wheelStyle: WheelStyle;
  spoilerStyle: SpoilerStyle;
  headlightTint: HeadlightTint;
  customization?: VehicleCustomization;
  isLocal: boolean;
  state: CarState;
  progress: RacerProgress;
  place: number;
  steerAngle: number;
  wheelSpin: number;
  disconnected: boolean;
}

export interface GameController {
  readonly track: BuiltTrack;
  readonly localPlayerId: string;
  readonly laps: number;
  readonly weather: WeatherType;
  readonly isSpectating?: boolean;
  start(): void;
  dispose(): void;
  updateRender(dt: number): void;
  getRenderCars(): readonly RenderCarState[];
  getLocalRenderCar(): RenderCarState | undefined;
  getHudState(targetCarId?: string): Partial<RaceHudState>;
  getResults(): RaceResults | null;
  requestReset(): void;
  setPaused?(paused: boolean): void;
  getCountdownProgress?(): number | null;
  getReplay?(): RecordedReplay | null;
}
