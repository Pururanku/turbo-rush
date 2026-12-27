export interface InputFrame {
  seq: number;
  throttle: 0 | 1;
  brake: 0 | 1;
  steer: number; // -1..1
  handbrake: boolean;
  nitro: boolean;
}
