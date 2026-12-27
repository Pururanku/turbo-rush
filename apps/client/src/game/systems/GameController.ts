import type {
  BuiltTrack,
  CarState,
  RaceResults,
  RacerProgress,
  VehicleId,
  VinylStyle,
} from '@turbo-rush/shared';
import type { RaceHudState } from '../../stores/useRaceStore';

export interface RenderCarState {
  id: string;
  nickname: string;
  vehicleId: VehicleId;
  color: string;
  vinyl: VinylStyle;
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
  start(): void;
  dispose(): void;
  updateRender(dt: number): void;
  getRenderCars(): readonly RenderCarState[];
  getLocalRenderCar(): RenderCarState | undefined;
  getHudState(): Partial<RaceHudState>;
  getResults(): RaceResults | null;
  requestReset(): void;
}
