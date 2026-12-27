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
            className={`h-8 w-8 cursor-pointer rounded-full border-2 transition-transform ${
              selected ? 'scale-110 border-[#F5F7FA] ring-2 ring-[#00E5FF]' : 'border-transparent hover:scale-105'
            }`}
            style={{ backgroundColor: hex, boxShadow: selected ? `0 0 14px ${hex}` : undefined }}
          />
        );
      })}
    </div>
  );
}
