import { useRaceStore } from '../../stores/useRaceStore';

/**
 * Retro Japanese motorsport hybrid instrument cluster:
 * - Analog sweeping RPM tachometer (0..8.5k RPM with crimson redline zone)
 * - Gear indicator (R, 1..5)
 * - Crisp digital KM/H readout & DRIFT / BOOST tags
 */
export function Speedometer() {
  const speedKmh = useRaceStore((s) => s.speedKmh);
  const rpm = useRaceStore((s) => s.rpm);
  const gear = useRaceStore((s) => s.gear);
  const boosting = useRaceStore((s) => s.boosting);
  const drifting = useRaceStore((s) => s.drifting);
  const slipstream = useRaceStore((s) => s.slipstream);
  const inGutter = useRaceStore((s) => s.inGutter);
  const gutterMode = useRaceStore((s) => s.gutterMode);
  const gutterFactor = useRaceStore((s) => s.gutterFactor);

  const maxRpm = 8500;
  const clampedRpm = Math.max(800, Math.min(maxRpm, rpm));
  // Sweep from -130deg (left) to +110deg (right)
  const needleDeg = -130 + (clampedRpm / maxRpm) * 240;
  const gearText = gear === 0 ? 'R' : String(gear);

  return (
    <div className="touge-panel flex items-center gap-4 rounded-md px-4 py-3">
      {/* Analog Tachometer Dial */}
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          {/* Outer bezel */}
          <circle cx="50" cy="50" r="46" fill="#0F1115" stroke="#F4F0E8" strokeOpacity="0.2" strokeWidth="2" />
          {/* RPM arc background */}
          <path
            d="M 18 74 A 38 38 0 1 1 82 74"
            fill="none"
            stroke="#F4F0E8"
            strokeOpacity="0.16"
            strokeWidth="6"
          />
          {/* Crimson redline zone (7k..8.5k) */}
          <path
            d="M 79 25 A 38 38 0 0 1 82 74"
            fill="none"
            stroke="#D92C32"
            strokeWidth="6"
          />
          {/* Tick marks */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
            const deg = -130 + (n / 8.5) * 240;
            const rad = ((deg - 90) * Math.PI) / 180;
            const x1 = 50 + Math.cos(rad) * 33;
            const y1 = 50 + Math.sin(rad) * 33;
            const x2 = 50 + Math.cos(rad) * 40;
            const y2 = 50 + Math.sin(rad) * 40;
            return (
              <line
                key={n}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={n >= 7 ? '#D92C32' : '#F4F0E8'}
                strokeWidth="2"
              />
            );
          })}
          {/* Sweeping tachometer needle */}
          <g transform={`rotate(${needleDeg.toFixed(1)} 50 50)`}>
            <line x1="50" y1="54" x2="50" y2="14" stroke="#D92C32" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="50" cy="50" r="4.5" fill="#F4F0E8" />
          </g>
        </svg>
        {/* Gear readout nestled inside tachometer */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center">
          <span className="font-display text-sm font-black text-[#E9AA54]">{gearText}</span>
        </div>
      </div>

      {/* Digital Speedometer */}
      <div className="min-w-[116px] text-right">
        <div
          className={`font-display text-4xl font-black italic leading-none tracking-tight ${
            boosting ? 'text-[#E9AA54]' : 'text-[#F4F0E8]'
          }`}
          data-testid="hud-speed"
        >
          {String(speedKmh).padStart(3, '0')}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#F4F0E8]/65">
          {slipstream > 0.18 && (
            <span
              className="rounded-sm bg-sky-500/90 px-1.5 py-0.5 text-[#0F1115]"
              data-testid="hud-slipstream-badge"
            >
              DRAFT {Math.round(slipstream * 100)}%
            </span>
          )}
          {inGutter && (
            <span
              className="rounded-sm bg-[#E9AA54] px-1.5 py-0.5 text-[#15171B]"
              data-testid="hud-gutter-badge"
            >
              GUTTER{' '}
              {gutterMode === 'both-inside'
                ? 'LOCK'
                : gutterMode === 'front-only'
                  ? 'FRONT'
                  : 'REAR'}{' '}
              {Math.round(gutterFactor * 100)}%
            </span>
          )}
          {drifting && <span className="rounded-sm bg-[#D92C32] px-1.5 py-0.5 text-[#F4F0E8]">DRIFT</span>}
          {boosting && <span className="rounded-sm bg-[#E9AA54] px-1.5 py-0.5 text-[#15171B]">TURBO</span>}
          <span>KM/H</span>
        </div>
        <div className="mt-1 font-mono text-[10px] text-[#F4F0E8]/50">
          {Math.round(rpm)} RPM
        </div>
      </div>
    </div>
  );
}
