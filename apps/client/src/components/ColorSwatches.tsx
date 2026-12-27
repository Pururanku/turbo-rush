import { VEHICLE_COLORS, type VehicleColor } from '@turbo-rush/shared';

interface ColorSwatchesProps {
  value: VehicleColor;
  onChange: (color: VehicleColor) => void;
}

export function ColorSwatches({ value, onChange }: ColorSwatchesProps) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {VEHICLE_COLORS.map((hex) => {
        const selected = hex === value;
        return (
          <button
            key={hex}
            type="button"
            aria-label={`Select color ${hex}`}
            onClick={() => onChange(hex)}
            className={`h-8 w-8 cursor-pointer rounded-sm border-2 transition-transform ${
              selected
                ? 'scale-110 border-[#F4F0E8] ring-2 ring-[#D92C32]'
                : 'border-[#F4F0E8]/25 hover:scale-105'
            }`}
            style={{ backgroundColor: hex }}
          />
        );
      })}
    </div>
  );
}
