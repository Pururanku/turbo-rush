import type { RacerProgress } from '../types/race';

export interface StandingCandidate {
  id: string;
  progress: RacerProgress;
}

export function compareStandings(a: StandingCandidate, b: StandingCandidate): number {
  const pa = a.progress;
  const pb = b.progress;

  // 1. Finished cars come first, sorted by ascending finishTimeMs
  if (pa.finished && pb.finished) {
    return (pa.finishTimeMs ?? Infinity) - (pb.finishTimeMs ?? Infinity);
  }
  if (pa.finished !== pb.finished) return pa.finished ? -1 : 1;

  // 2. DNF / disconnected cars sort behind active racers
  const aOut = pa.dnf || pa.disconnected;
  const bOut = pb.dnf || pb.disconnected;
  if (aOut !== bOut) return aOut ? 1 : -1;

  // 3. Compare lap count descending
  if (pa.lap !== pb.lap) return pb.lap - pa.lap;

  // 4. Compare checkpoint progress descending (0 after lapStarted is the final gate)
  const cpOrder = (p: RacerProgress) => {
    if (!p.lapStarted) return -1;
    return p.nextCheckpoint === 0 ? 1000 : p.nextCheckpoint;
  };
  const oa = cpOrder(pa);
  const ob = cpOrder(pb);
  if (oa !== ob) return ob - oa;

  // 5. Tie-break by total distance descending
  return pb.distance - pa.distance;
}

export function computePlaces(candidates: readonly StandingCandidate[]): Map<string, number> {
  const sorted = [...candidates].sort(compareStandings);
  const places = new Map<string, number>();
  sorted.forEach((c, idx) => {
    places.set(c.id, idx + 1);
  });
  return places;
}
