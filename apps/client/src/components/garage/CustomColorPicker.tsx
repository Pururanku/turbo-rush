import { useEffect, useState } from 'react';
import { isHexColor, normalizeHexColor } from '@turbo-rush/shared';

function hexToHsb(hex: string): { h: number; s: number; b: number } {
  const clean = normalizeHexColor(hex, '#0754A6').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const bl = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, bl);
  const min = Math.min(r, g, bl);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === r) h = ((g - bl) / d) % 6;
    else if (max === g) h = (bl - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: Math.round(h), s: Math.round(s * 100), b: Math.round(max * 100) };
}

function hsbToHex(h: number, sPct: number, bPct: number): string {
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const v = Math.max(0, Math.min(100, bPct)) / 100;
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function CustomColorPicker({
  value,
  onChange,
  savedColors,
  onSaveColor,
  onRemoveColor,
  factoryColor,
  label = 'Custom Color',
}: {
  value: string;
  onChange: (hex: string) => void;
  savedColors?: string[];
  onSaveColor?: (hex: string) => void;
  onRemoveColor?: (hex: string) => void;
  factoryColor?: string;
  label?: string;
}) {
  const hsb = hexToHsb(value);
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());

  useEffect(() => {
    setHexDraft(value.toUpperCase());
  }, [value]);

  const updateHsb = (patch: Partial<{ h: number; s: number; b: number }>) => {
    const next = { ...hsb, ...patch };
    onChange(hsbToHex(next.h, next.s, next.b));
  };

  return (
    <div className="space-y-2 rounded-sm border border-[#F4F0E8]/15 bg-[#0D1016]/90 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#E9AA54]">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="h-4 w-6 rounded-sm border border-[#F4F0E8]/40"
            style={{ backgroundColor: value }}
          />
          <input
            type="text"
            aria-label="Hexadecimal color"
            data-testid="custom-hex-input"
            value={hexDraft}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value.toUpperCase();
              setHexDraft(v);
              if (isHexColor(v)) onChange(v);
            }}
            onBlur={() => setHexDraft(value.toUpperCase())}
            className="w-20 rounded-sm border border-[#F4F0E8]/25 bg-[#15171B] px-1.5 py-0.5 font-mono text-[11px] text-[#F4F0E8]"
          />
        </div>
      </div>

      {/* Hue / Saturation / Brightness sliders */}
      <div className="space-y-1.5 text-[10px]">
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[#F4F0E8]/70">
            <span>Hue</span>
            <span className="font-mono">{hsb.h}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={359}
            value={hsb.h}
            onChange={(e) => updateHsb({ h: Number(e.target.value) })}
            className="h-2 w-full cursor-pointer appearance-none rounded-sm"
            style={{
              background:
                'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
            }}
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[#F4F0E8]/70">
            <span>Saturation</span>
            <span className="font-mono">{hsb.s}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={hsb.s}
            onChange={(e) => updateHsb({ s: Number(e.target.value) })}
            className="w-full cursor-pointer accent-[#E9AA54]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[#F4F0E8]/70">
            <span>Brightness</span>
            <span className="font-mono">{hsb.b}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            value={hsb.b}
            onChange={(e) => updateHsb({ b: Number(e.target.value) })}
            className="w-full cursor-pointer accent-[#E9AA54]"
          />
        </label>
      </div>

      {/* Save / Factory Reset Actions */}
      <div className="flex flex-wrap gap-1.5">
        {onSaveColor && (
          <button
            type="button"
            data-testid="save-custom-color-btn"
            onClick={() => onSaveColor(value)}
            className="font-display cursor-pointer rounded-sm border border-[#E9AA54]/50 bg-[#E9AA54]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E9AA54] hover:bg-[#E9AA54]/25"
          >
            + Save Color
          </button>
        )}
        {factoryColor && (
          <button
            type="button"
            onClick={() => onChange(factoryColor)}
            className="font-display cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#15171B] px-2 py-0.5 text-[10px] uppercase text-[#F4F0E8]/75 hover:border-[#F4F0E8]/45"
          >
            Factory Color
          </button>
        )}
      </div>

      {/* Saved Custom Colors Tray */}
      {savedColors && savedColors.length > 0 && (
        <div className="space-y-1 border-t border-[#F4F0E8]/10 pt-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#F4F0E8]/55">
            Saved Custom Colors
          </div>
          <div className="flex flex-wrap gap-1.5">
            {savedColors.map((hex) => (
              <div key={hex} className="group relative">
                <button
                  type="button"
                  title={hex}
                  onClick={() => onChange(hex)}
                  className={`h-6 w-6 cursor-pointer rounded-sm border ${
                    hex.toUpperCase() === value.toUpperCase()
                      ? 'border-[#F4F0E8] ring-1 ring-[#D92C32]'
                      : 'border-[#F4F0E8]/30'
                  }`}
                  style={{ backgroundColor: hex }}
                />
                {onRemoveColor && (
                  <button
                    type="button"
                    aria-label={`Remove ${hex}`}
                    onClick={() => onRemoveColor(hex)}
                    className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 cursor-pointer items-center justify-center rounded-full bg-[#D92C32] text-[8px] font-bold text-white group-hover:flex"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
