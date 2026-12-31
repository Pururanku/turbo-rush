import { AUTOMOTIVE_PAINT_PRESETS, type VehicleColor } from '@turbo-rush/shared';

interface ColorSwatchesProps {
  value: VehicleColor;
  onChange: (color: VehicleColor) => void;
  compact?: boolean;
}

export function ColorSwatches({ value, onChange, compact = false }: ColorSwatchesProps) {
  const normVal = value.toUpperCase();
  return (
    <div className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}>
      {AUTOMOTIVE_PAINT_PRESETS.map((preset) => {
        const selected = preset.hex.toUpperCase() === normVal;
        return (
          <button
            key={preset.id}
            type="button"
            title={`${preset.name} (${preset.hex})`}
            aria-label={`Select ${preset.name} (${preset.hex})`}
            data-testid={`swatch-${preset.id}`}
            onClick={() => onChange(preset.hex)}
            className={`${compact ? 'h-6 w-6' : 'h-7 w-7'} cursor-pointer rounded-sm border-2 transition-transform ${
              selected
                ? 'scale-110 border-[#F4F0E8] ring-2 ring-[#D92C32]'
                : preset.featured
                  ? 'border-[#38BDF8]/80 hover:scale-105'
                  : 'border-[#F4F0E8]/25 hover:scale-105'
            }`}
            style={{ backgroundColor: preset.hex }}
          />
        );
      })}
    </div>
  );
}
