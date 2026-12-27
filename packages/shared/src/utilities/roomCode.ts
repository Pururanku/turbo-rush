import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../constants/game';

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx] ?? ROOM_CODE_ALPHABET[0];
  }
  return code;
}

export function generateUniqueRoomCode(
  existing: ReadonlySet<string>,
  rng: () => number = Math.random,
): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const code = generateRoomCode(rng);
    if (!existing.has(code)) return code;
  }
  throw new Error('Unable to generate unique room code');
}
