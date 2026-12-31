import { useState } from 'react';
import {
  AUTOMOTIVE_PAINT_PRESETS,
  BODY_KIT_PRESETS,
  CUSTOMIZATION_PRESETS,
  DECAL_TYPES,
  DECAL_ZONES,
  EXHAUST_FINISHES,
  EXHAUST_STYLES,
  FRONT_BUMPER_STYLES,
  FRONT_SPLITTER_STYLES,
  HEADLIGHT_STYLES,
  HOOD_STYLES,
  LIVERY_PATTERNS,
  MAX_DECAL_LAYERS,
  MIRROR_STYLES,
  PAINT_FINISHES,
  POPUP_STATES,
  REAR_BUMPER_STYLES,
  REAR_DIFFUSER_STYLES,
  ROLL_CAGE_STYLES,
  SEAT_STYLES,
  SHIFTER_STYLES,
  SIDE_SKIRT_STYLES,
  SPOILER_OPTIONS,
  STEERING_WHEEL_STYLES,
  TACH_STYLES,
  TAILLIGHT_STYLES,
  TEAM_EMBLEMS,
  TIRE_LETTERING_STYLES,
  WHEEL_DESIGNS,
  WHEEL_FINISHES,
  WHEEL_FINISH_HEX,
  createFactoryCustomization,
  getBodyKitPresetConfig,
  type BodyKitPresetId,
  type DecalLayer,
  type DecalType,
  type DecalZone,
  type ExhaustFinish,
  type ExhaustStyle,
  type HeadlightStyle,
  type HoodStyle,
  type LiveryPattern,
  type PaintFinish,
  type PaintZonesConfig,
  type SavedVehicleBuild,
  type SpoilerOption,
  type TaillightStyle,
  type TeamEmblem,
  type TireLetteringStyle,
  type VehicleCustomization,
  type VehicleDefinition,
  type WheelDesign,
  type WheelFinish,
  type ZonePaintValue,
} from '@turbo-rush/shared';
import { soundEngine } from '../../game/systems/audio';
import { CustomColorPicker } from './CustomColorPicker';

export type GarageTabId =
  | 'presets'
  | 'paint'
  | 'wheels'
  | 'bodykit'
  | 'spoilers'
  | 'hood'
  | 'lighting'
  | 'vinyls'
  | 'stance'
  | 'exhaust'
  | 'interior'
  | 'personal';

export const GARAGE_TABS: { id: GarageTabId; label: string }[] = [
  { id: 'presets', label: 'Presets' },
  { id: 'paint', label: 'Paint' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'bodykit', label: 'Body Kit' },
  { id: 'spoilers', label: 'Spoilers' },
  { id: 'hood', label: 'Hood' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'vinyls', label: 'Vinyls' },
  { id: 'stance', label: 'Stance' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'interior', label: 'Interior' },
  { id: 'personal', label: 'Plate' },
];

type PaintZoneKey = 'primary' | keyof PaintZonesConfig;

const PAINT_ZONES: { key: PaintZoneKey; label: string }[] = [
  { key: 'primary', label: 'Primary Body' },
  { key: 'roof', label: 'Roof' },
  { key: 'hood', label: 'Hood' },
  { key: 'frontBumper', label: 'Front Bumper' },
  { key: 'rearBumper', label: 'Rear Bumper' },
  { key: 'sideSkirts', label: 'Side Skirts' },
  { key: 'spoiler', label: 'Spoiler' },
  { key: 'mirrors', label: 'Mirrors' },
];

const FINISH_LABELS: Record<PaintFinish, string> = {
  gloss: 'Gloss',
  metallic: 'Metallic',
  pearlescent: 'Pearlescent',
  matte: 'Matte',
  satin: 'Satin',
  candy: 'Candy',
  iridescent: 'Iridescent',
  'brushed-metal': 'Brushed Metal',
};

const WHEEL_DESIGN_LABELS: Record<WheelDesign, string> = {
  '5-spoke': 'Classic 5-Spoke',
  '6-spoke': '6-Spoke Sport',
  'multi-spoke': 'Multi-Spoke',
  mesh: 'Mesh Racing',
  'deep-dish': 'Deep-Dish',
  forged: 'Forged Split',
  'retro-jdm': 'Retro JDM',
  'rally-gold': 'Rally Gold',
};

const WHEEL_FINISH_LABELS: Record<WheelFinish, string> = {
  bronze: 'Bronze',
  gunmetal: 'Gunmetal',
  'gloss-black': 'Gloss Black',
  'matte-black': 'Matte Black',
  'polished-silver': 'Polished Silver',
  white: 'White',
  gold: 'Gold',
  chrome: 'Chrome',
  custom: 'Custom',
};

const SPOILER_LABELS: Record<SpoilerOption, string> = {
  none: 'No Spoiler',
  stock: 'Factory',
  ducktail: 'Ducktail',
  'low-wing': 'Low Wing',
  'gt-wing': 'GT Wing',
  'carbon-track': 'Carbon Track',
  'high-drift': 'High Drift',
};

const BODY_KIT_LABELS: Record<BodyKitPresetId, string> = {
  factory: 'Factory Clean',
  'street-tuner': 'Street Tuner',
  'touge-spec': 'Touge Spec',
  'drift-spec': 'Drift Spec',
  'time-attack': 'Time Attack',
  widebody: 'Widebody',
};

const HOOD_LABELS: Record<HoodStyle, string> = {
  stock: 'Factory Hood',
  carbon: 'Carbon Fiber',
  vented: 'Vented Louver',
  'lightweight-race': 'Race Bulge + Pins',
  'aftermarket-painted': 'Aftermarket Painted',
};

const HEADLIGHT_LABELS: Record<HeadlightStyle, string> = {
  halogen: 'Warm Halogen',
  'cool-white': 'Cool White',
  projector: 'Projector HID',
  'led-drl': 'LED + DRL',
  'amber-fog': 'Amber Fog',
};

const TAILLIGHT_LABELS: Record<TaillightStyle, string> = {
  stock: 'Factory',
  smoked: 'Smoked Dark',
  'clear-jdm': 'Clear JDM',
  'afterburner-led': 'Afterburner LED',
};

const LIVERY_LABELS: Record<LiveryPattern, string> = {
  clean: 'Clean',
  'two-tone': 'Two-Tone',
  'racing-stripe': 'Racing Stripe',
  'touge-club': 'Touge Club',
  'side-stripe': 'Side Stripe',
  geometric: 'Geometric',
  'carbon-accents': 'Carbon Accents',
};

const DECAL_LABELS: Record<DecalType, string> = {
  'racing-number': 'Racing Number',
  'sponsor-kanji': 'Kanji 黒山峠',
  'sponsor-apex': 'Apex Works',
  'sponsor-kuroyama': 'Kuroyama Div.',
  'sponsor-touge': 'Turbo Rush',
  'stripe-band': 'Stripe Band',
  'chevron-geo': 'Chevron Geo',
  'carbon-panel': 'Carbon Panel',
};

const EXHAUST_LABELS: Record<ExhaustStyle, string> = {
  stock: 'Factory',
  'single-perf': 'Single N1',
  dual: 'Dual Sport',
  titanium: 'Titanium Twin',
  'large-bore': 'Large-Bore',
  'track-quad': 'Track Quad',
};

const EXHAUST_FINISH_LABELS: Record<ExhaustFinish, string> = {
  stainless: 'Stainless',
  'titanium-burnt': 'Burnt Ti',
  'black-chrome': 'Black Chrome',
  'carbon-tip': 'Carbon Tip',
};

const TIRE_LETTER_LABELS: Record<TireLetteringStyle, string> = {
  none: 'Clean',
  'turbo-rush': 'Turbo Rush',
  'touge-pro': 'Touge Pro',
  redline: 'Redline',
};

const EMBLEM_LABELS: Record<TeamEmblem, string> = {
  none: 'None',
  'kuroyama-crest': 'Kuroyama Crest',
  'midnight-sun': 'Midnight Sun',
  'red-torii': 'Red Torii',
  'touge-wing': 'Touge Wing',
  'apex-star': 'Apex Star',
};

const QUICK_ACCENT_COLORS = [
  '#C51D34',
  '#E9AA54',
  '#0754A6',
  '#F2F1E9',
  '#141414',
  '#FFC52B',
  '#087B60',
  '#9B84BA',
  '#D75B20',
  '#8CC8E8',
];

function ChipBtn({
  active,
  onClick,
  children,
  testId,
  accent = 'amber',
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
  accent?: 'amber' | 'crimson' | 'sky';
}) {
  const activeStyle =
    accent === 'crimson'
      ? 'border-[#D92C32] bg-[#D92C32] font-bold text-[#F4F0E8]'
      : accent === 'sky'
        ? 'border-[#38BDF8] bg-[#38BDF8] font-bold text-[#0F1115]'
        : 'border-[#E9AA54] bg-[#E9AA54] font-bold text-[#15171B]';

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        soundEngine.playMenuSelect();
        onClick();
      }}
      className={`font-display cursor-pointer rounded-sm border px-2 py-1 text-[10px] uppercase transition-colors ${
        active
          ? activeStyle
          : 'border-[#F4F0E8]/20 bg-[#14171D] text-[#F4F0E8]/80 hover:border-[#E9AA54]/55'
      }`}
    >
      {children}
    </button>
  );
}

function MiniColorRow({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
        <span>{label}</span>
        <span className="font-mono text-[10px] text-[#E9AA54]">{value}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_ACCENT_COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className={`h-5 w-5 cursor-pointer rounded-sm border ${
              hex.toUpperCase() === value.toUpperCase()
                ? 'scale-110 border-[#F4F0E8] ring-1 ring-[#D92C32]'
                : 'border-[#F4F0E8]/25'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
}

export function GaragePanel({
  activeTab,
  onTabChange,
  vehicle,
  custom,
  onChange,
  customColors,
  onAddCustomColor,
  onRemoveCustomColor,
  savedBuilds,
  onSaveBuild,
  onLoadBuild,
  onRenameBuild,
  onDuplicateBuild,
  onDeleteBuild,
}: {
  activeTab: GarageTabId;
  onTabChange: (tab: GarageTabId) => void;
  vehicle: VehicleDefinition;
  custom: VehicleCustomization;
  onChange: (next: VehicleCustomization) => void;
  customColors: string[];
  onAddCustomColor: (hex: string) => void;
  onRemoveCustomColor: (hex: string) => void;
  savedBuilds: SavedVehicleBuild[];
  onSaveBuild: (name: string) => void;
  onLoadBuild: (id: string) => void;
  onRenameBuild: (id: string, name: string) => void;
  onDuplicateBuild: (id: string) => void;
  onDeleteBuild: (id: string) => void;
}) {
  const [paintZone, setPaintZone] = useState<PaintZoneKey>('primary');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [buildNameInput, setBuildNameInput] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedDecalId, setSelectedDecalId] = useState<string | null>(null);

  const factory = createFactoryCustomization(vehicle.id);

  // Active zone color helper
  const activeZoneVal: ZonePaintValue =
    paintZone === 'primary' ? custom.paint.primaryColor : custom.paint.zones[paintZone];
  const activeZoneHex =
    activeZoneVal === 'match' || activeZoneVal === 'carbon'
      ? custom.paint.primaryColor
      : activeZoneVal;

  const setZoneColor = (val: ZonePaintValue) => {
    if (paintZone === 'primary') {
      const hex = val === 'match' || val === 'carbon' ? custom.paint.primaryColor : val;
      onChange({ ...custom, paint: { ...custom.paint, primaryColor: hex } });
    } else {
      onChange({
        ...custom,
        paint: {
          ...custom.paint,
          zones: { ...custom.paint.zones, [paintZone]: val },
        },
      });
    }
  };

  const applyPaintPreset = (presetId: string) => {
    const p = AUTOMOTIVE_PAINT_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    if (paintZone === 'primary') {
      onChange({
        ...custom,
        paint: {
          ...custom.paint,
          primaryColor: p.hex,
          secondaryColor: p.secondaryHex,
          finish: p.defaultFinish,
          metallicIntensity: p.metallicIntensity,
          clearcoatStrength: p.clearcoatStrength,
          flakeScale: p.flakeScale,
        },
      });
    } else {
      setZoneColor(p.hex);
    }
  };

  const selectedDecal =
    custom.livery.decals.find((d) => d.id === selectedDecalId) ?? custom.livery.decals[0] ?? null;

  const updateDecal = (id: string, patch: Partial<DecalLayer>) => {
    onChange({
      ...custom,
      livery: {
        ...custom.livery,
        decals: custom.livery.decals.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      },
    });
  };

  const addDecal = (type: DecalType) => {
    if (custom.livery.decals.length >= MAX_DECAL_LAYERS) return;
    const layer: DecalLayer = {
      id: `dec_${Date.now().toString(36).slice(-4)}_${custom.livery.decals.length}`,
      type,
      zone: type === 'sponsor-apex' ? 'hood' : 'sides',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      color: '#F2F1E9',
      mirrored: true,
    };
    onChange({
      ...custom,
      livery: { ...custom.livery, decals: [...custom.livery.decals, layer] },
    });
    setSelectedDecalId(layer.id);
  };

  const removeDecal = (id: string) => {
    onChange({
      ...custom,
      livery: {
        ...custom.livery,
        decals: custom.livery.decals.filter((d) => d.id !== id),
      },
    });
  };

  return (
    <div
      className="pointer-events-auto flex h-full max-h-full w-full max-w-[385px] flex-col overflow-hidden rounded-sm border border-[#F4F0E8]/18 bg-[#12151B]/92 shadow-2xl backdrop-blur-md"
      data-testid="garage-workshop-panel"
    >
      {/* Category Navigation Grid (12 organized categories) */}
      <div className="grid grid-cols-4 gap-1 border-b border-[#F4F0E8]/12 bg-[#0D1016] p-2">
        {GARAGE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-testid={`garage-tab-${tab.id}`}
            onClick={() => {
              soundEngine.playMenuSelect();
              onTabChange(tab.id);
            }}
            className={`font-display cursor-pointer rounded-sm px-1.5 py-1 text-[10px] uppercase tracking-wide transition-all ${
              activeTab === tab.id
                ? 'bg-[#D92C32] font-bold text-[#F4F0E8]'
                : 'bg-[#181C24] text-[#F4F0E8]/70 hover:bg-[#232936] hover:text-[#F4F0E8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Category Controls */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        {/* ═══════════════ PRESETS & SAVED BUILDS ═══════════════ */}
        {activeTab === 'presets' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#E9AA54]">
                Featured JDM Editions (Fully Editable)
              </div>
              <div className="space-y-1.5">
                {CUSTOMIZATION_PRESETS.map((ed) => (
                  <button
                    key={ed.id}
                    type="button"
                    data-testid={`preset-${ed.id}`}
                    onClick={() => {
                      soundEngine.playMenuConfirm();
                      onChange(ed.build(vehicle.id));
                    }}
                    className="w-full cursor-pointer rounded-sm border border-[#F4F0E8]/15 bg-[#171B24] px-3 py-2 text-left transition-all hover:border-[#E9AA54]"
                  >
                    <div className="font-display text-xs font-black italic text-[#F4F0E8]">
                      {ed.name}
                    </div>
                    <div className="text-[10px] text-[#F4F0E8]/65">{ed.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#F4F0E8]/12 pt-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#E9AA54]">
                Save Current Build ({savedBuilds.length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  data-testid="save-build-name-input"
                  value={buildNameInput}
                  maxLength={24}
                  placeholder={`${vehicle.name} Touge Spec`}
                  onChange={(e) => setBuildNameInput(e.target.value)}
                  className="flex-1 rounded-sm border border-[#F4F0E8]/20 bg-[#0D1016] px-2.5 py-1.5 text-xs text-[#F4F0E8]"
                />
                <button
                  type="button"
                  data-testid="save-build-btn"
                  onClick={() => {
                    soundEngine.playMenuConfirm();
                    onSaveBuild(buildNameInput.trim() || `${vehicle.name} Custom`);
                    setBuildNameInput('');
                  }}
                  className="font-display cursor-pointer rounded-sm bg-[#D92C32] px-3 py-1.5 text-[10px] font-bold uppercase text-[#F4F0E8] hover:bg-[#E83A40]"
                >
                  Save
                </button>
              </div>

              {savedBuilds.length === 0 ? (
                <p className="text-[11px] text-[#F4F0E8]/50">
                  No saved builds yet. Save your customized machine to load it anytime.
                </p>
              ) : (
                <div className="space-y-1.5" data-testid="saved-builds-list">
                  {savedBuilds.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-sm border border-[#F4F0E8]/15 bg-[#0E1117] p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-4 w-4 shrink-0 rounded-sm border border-[#F4F0E8]/40"
                            style={{ backgroundColor: b.customization.paint.primaryColor }}
                          />
                          {renamingId === b.id ? (
                            <input
                              type="text"
                              value={renameDraft}
                              maxLength={24}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  onRenameBuild(b.id, renameDraft);
                                  setRenamingId(null);
                                }
                              }}
                              className="w-32 rounded-sm border border-[#E9AA54] bg-[#15171B] px-1.5 py-0.5 text-xs text-[#F4F0E8]"
                            />
                          ) : (
                            <div className="truncate">
                              <div className="truncate font-semibold text-[#F4F0E8]">{b.name}</div>
                              <div className="text-[9px] uppercase text-[#F4F0E8]/55">
                                {b.vehicleId} · {b.customization.paint.finish}
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            data-testid={`load-build-${b.id}`}
                            onClick={() => {
                              soundEngine.playVehicleSelect();
                              onLoadBuild(b.id);
                            }}
                            className="cursor-pointer rounded-sm bg-[#263E34] px-2 py-0.5 text-[10px] font-bold text-[#F4F0E8]"
                          >
                            Load
                          </button>
                          {renamingId === b.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onRenameBuild(b.id, renameDraft);
                                setRenamingId(null);
                              }}
                              className="cursor-pointer rounded-sm bg-[#E9AA54] px-1.5 py-0.5 text-[10px] font-bold text-[#15171B]"
                            >
                              OK
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(b.id);
                                setRenameDraft(b.name);
                              }}
                              className="cursor-pointer rounded-sm border border-[#F4F0E8]/20 px-1.5 py-0.5 text-[10px] text-[#F4F0E8]/75"
                            >
                              Ren
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicateBuild(b.id)}
                            className="cursor-pointer rounded-sm border border-[#F4F0E8]/20 px-1.5 py-0.5 text-[10px] text-[#F4F0E8]/75"
                          >
                            Dup
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBuild(b.id)}
                            className="cursor-pointer rounded-sm bg-[#D92C32]/30 px-1.5 py-0.5 text-[10px] text-rose-300"
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════ PAINT, FINISHES & MULTI-ZONE ═══════════════ */}
        {activeTab === 'paint' && (
          <div className="space-y-3">
            {/* Paint Zone Selector */}
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Paint Zone (Independent Panels)
              </div>
              <div className="grid grid-cols-4 gap-1">
                {PAINT_ZONES.map((z) => (
                  <ChipBtn
                    key={z.key}
                    active={paintZone === z.key}
                    onClick={() => setPaintZone(z.key)}
                    testId={`paint-zone-${z.key}`}
                    accent="crimson"
                  >
                    {z.label}
                  </ChipBtn>
                ))}
              </div>
              {paintZone !== 'primary' && (
                <div className="flex gap-1.5 pt-1">
                  <ChipBtn
                    active={activeZoneVal === 'match'}
                    onClick={() => setZoneColor('match')}
                    testId="zone-match-btn"
                  >
                    Match Body
                  </ChipBtn>
                  <ChipBtn
                    active={activeZoneVal === 'carbon'}
                    onClick={() => setZoneColor('carbon')}
                    testId="zone-carbon-btn"
                    accent="sky"
                  >
                    Carbon Fiber
                  </ChipBtn>
                </div>
              )}
            </div>

            {/* 16 Preset Automotive Paints */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                <span>16 Automotive Paints</span>
                <span className="font-mono text-[#38BDF8]">
                  {AUTOMOTIVE_PAINT_PRESETS.find(
                    (p) => p.hex.toUpperCase() === activeZoneHex.toUpperCase(),
                  )?.name ?? activeZoneHex}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {AUTOMOTIVE_PAINT_PRESETS.map((p) => {
                  const selected =
                    activeZoneVal !== 'carbon' &&
                    activeZoneVal !== 'match' &&
                    p.hex.toUpperCase() === activeZoneHex.toUpperCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={`${p.name} (${p.hex})`}
                      data-testid={`paint-preset-${p.id}`}
                      onClick={() => {
                        soundEngine.playMenuSelect();
                        applyPaintPreset(p.id);
                      }}
                      className={`relative h-8 w-full cursor-pointer rounded-sm border-2 transition-transform ${
                        selected
                          ? 'scale-110 border-[#F4F0E8] ring-2 ring-[#D92C32]'
                          : p.featured
                            ? 'border-[#38BDF8] hover:scale-105'
                            : 'border-[#F4F0E8]/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    >
                      {p.featured && (
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#38BDF8]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Toggleable HSB + Hex Custom Color Picker */}
            <button
              type="button"
              data-testid="toggle-custom-color-picker"
              onClick={() => setShowCustomPicker((v) => !v)}
              className="font-display w-full cursor-pointer rounded-sm border border-[#E9AA54]/45 bg-[#17243B]/60 py-1 text-[10px] font-bold uppercase text-[#E9AA54]"
            >
              {showCustomPicker ? 'Hide Custom HSB / Hex Picker' : 'Open Custom HSB / Hex Color Picker'}
            </button>

            {showCustomPicker && (
              <CustomColorPicker
                value={activeZoneHex}
                onChange={(hex) => setZoneColor(hex)}
                savedColors={customColors}
                onSaveColor={onAddCustomColor}
                onRemoveColor={onRemoveCustomColor}
                factoryColor={factory.paint.primaryColor}
                label={`Custom ${PAINT_ZONES.find((z) => z.key === paintZone)?.label ?? 'Paint'}`}
              />
            )}

            {/* 8 Automotive Paint Finishes */}
            <div className="space-y-1.5 border-t border-[#F4F0E8]/12 pt-2.5">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Automotive Paint Finish
              </div>
              <div className="grid grid-cols-4 gap-1">
                {PAINT_FINISHES.map((fin) => (
                  <ChipBtn
                    key={fin}
                    active={custom.paint.finish === fin}
                    testId={`paint-finish-${fin}`}
                    onClick={() =>
                      onChange({
                        ...custom,
                        paint: { ...custom.paint, finish: fin },
                      })
                    }
                  >
                    {FINISH_LABELS[fin]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            {/* Pearl / Iridescent Secondary Shift Color */}
            {(custom.paint.finish === 'pearlescent' ||
              custom.paint.finish === 'iridescent' ||
              custom.paint.finish === 'metallic') && (
              <MiniColorRow
                label="Highlight / Shift Secondary Tone"
                value={custom.paint.secondaryColor}
                onChange={(hex) =>
                  onChange({
                    ...custom,
                    paint: { ...custom.paint, secondaryColor: hex },
                  })
                }
              />
            )}

            {/* Fine Paint Properties */}
            <div className="space-y-1.5 text-[10px]">
              <label className="block">
                <div className="flex justify-between text-[#F4F0E8]/70">
                  <span>Metallic Depth</span>
                  <span className="font-mono">{Math.round(custom.paint.metallicIntensity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(custom.paint.metallicIntensity * 100)}
                  onChange={(e) =>
                    onChange({
                      ...custom,
                      paint: { ...custom.paint, metallicIntensity: Number(e.target.value) / 100 },
                    })
                  }
                  className="w-full cursor-pointer accent-[#38BDF8]"
                />
              </label>
              <label className="block">
                <div className="flex justify-between text-[#F4F0E8]/70">
                  <span>Clearcoat Gloss</span>
                  <span className="font-mono">{Math.round(custom.paint.clearcoatStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(custom.paint.clearcoatStrength * 100)}
                  onChange={(e) =>
                    onChange({
                      ...custom,
                      paint: { ...custom.paint, clearcoatStrength: Number(e.target.value) / 100 },
                    })
                  }
                  className="w-full cursor-pointer accent-[#E9AA54]"
                />
              </label>
              <label className="block">
                <div className="flex justify-between text-[#F4F0E8]/70">
                  <span>Flake Density</span>
                  <span className="font-mono">{custom.paint.flakeScale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  value={Math.round(custom.paint.flakeScale * 100)}
                  onChange={(e) =>
                    onChange({
                      ...custom,
                      paint: { ...custom.paint, flakeScale: Number(e.target.value) / 100 },
                    })
                  }
                  className="w-full cursor-pointer accent-[#E9AA54]"
                />
              </label>
            </div>
          </div>
        )}

        {/* ═══════════════ WHEELS, RIMS, CALIPERS & TIRES ═══════════════ */}
        {activeTab === 'wheels' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Wheel Design (8 Sculpted Alloys)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WHEEL_DESIGNS.map((wd) => (
                  <ChipBtn
                    key={wd}
                    active={custom.wheels.design === wd}
                    testId={`wheel-design-${wd}`}
                    onClick={() =>
                      onChange({ ...custom, wheels: { ...custom.wheels, design: wd } })
                    }
                  >
                    {WHEEL_DESIGN_LABELS[wd]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Rim Finish
              </div>
              <div className="grid grid-cols-3 gap-1">
                {WHEEL_FINISHES.map((wf) => (
                  <ChipBtn
                    key={wf}
                    active={custom.wheels.finish === wf}
                    testId={`wheel-finish-${wf}`}
                    onClick={() =>
                      onChange({
                        ...custom,
                        wheels: {
                          ...custom.wheels,
                          finish: wf,
                          color: wf === 'custom' ? custom.wheels.color : WHEEL_FINISH_HEX[wf],
                        },
                      })
                    }
                  >
                    {WHEEL_FINISH_LABELS[wf]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            {custom.wheels.finish === 'custom' && (
              <MiniColorRow
                label="Custom Spoke Color"
                value={custom.wheels.color}
                onChange={(hex) =>
                  onChange({ ...custom, wheels: { ...custom.wheels, color: hex } })
                }
              />
            )}

            <MiniColorRow
              label="Rim Lip Color"
              value={custom.wheels.lipColor}
              onChange={(hex) =>
                onChange({ ...custom, wheels: { ...custom.wheels, lipColor: hex } })
              }
            />
            <MiniColorRow
              label="Center Cap Color"
              value={custom.wheels.centerCapColor}
              onChange={(hex) =>
                onChange({ ...custom, wheels: { ...custom.wheels, centerCapColor: hex } })
              }
            />
            <MiniColorRow
              label="Brake Caliper Color"
              value={custom.wheels.caliperColor}
              onChange={(hex) =>
                onChange({ ...custom, wheels: { ...custom.wheels, caliperColor: hex } })
              }
            />

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Tire Sidewall Lettering
              </div>
              <div className="grid grid-cols-4 gap-1">
                {TIRE_LETTERING_STYLES.map((tl) => (
                  <ChipBtn
                    key={tl}
                    active={custom.wheels.tireLettering === tl}
                    onClick={() =>
                      onChange({ ...custom, wheels: { ...custom.wheels, tireLettering: tl } })
                    }
                  >
                    {TIRE_LETTER_LABELS[tl]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            <label className="block text-[10px]">
              <div className="flex justify-between text-[#F4F0E8]/70">
                <span>Visual Wheel Size</span>
                <span className="font-mono">{Math.round(custom.wheels.wheelSize * 100)}%</span>
              </div>
              <input
                type="range"
                min={94}
                max={108}
                value={Math.round(custom.wheels.wheelSize * 100)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    wheels: { ...custom.wheels, wheelSize: Number(e.target.value) / 100 },
                  })
                }
                className="w-full cursor-pointer accent-[#E9AA54]"
              />
            </label>
          </div>
        )}

        {/* ═══════════════ BODY KITS & AERO PARTS ═══════════════ */}
        {activeTab === 'bodykit' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#E9AA54]">
                Complete Body-Kit Presets
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BODY_KIT_PRESETS.map((bk) => (
                  <ChipBtn
                    key={bk}
                    active={custom.bodyKit.preset === bk}
                    testId={`bodykit-preset-${bk}`}
                    accent="crimson"
                    onClick={() =>
                      onChange({ ...custom, bodyKit: getBodyKitPresetConfig(bk) })
                    }
                  >
                    {BODY_KIT_LABELS[bk]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#F4F0E8]/12 pt-2">
              <div className="space-y-1">
                <div className="text-[10px] uppercase text-[#F4F0E8]/70">Front Bumper</div>
                <div className="grid grid-cols-4 gap-1">
                  {FRONT_BUMPER_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.frontBumper === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, frontBumper: s } })
                      }
                    >
                      {s}
                    </ChipBtn>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase text-[#F4F0E8]/70">Front Splitter</div>
                <div className="grid grid-cols-3 gap-1">
                  {FRONT_SPLITTER_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.frontSplitter === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, frontSplitter: s } })
                      }
                    >
                      {s.replace('-', ' ')}
                    </ChipBtn>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase text-[#F4F0E8]/70">Side Skirts</div>
                <div className="grid grid-cols-3 gap-1">
                  {SIDE_SKIRT_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.sideSkirts === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, sideSkirts: s } })
                      }
                    >
                      {s.replace('-', ' ')}
                    </ChipBtn>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase text-[#F4F0E8]/70">Rear Bumper &amp; Diffuser</div>
                <div className="grid grid-cols-3 gap-1">
                  {REAR_BUMPER_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.rearBumper === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, rearBumper: s } })
                      }
                    >
                      Bumper: {s}
                    </ChipBtn>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {REAR_DIFFUSER_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.rearDiffuser === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, rearDiffuser: s } })
                      }
                    >
                      {s.replace('-', ' ')}
                    </ChipBtn>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase text-[#F4F0E8]/70">Side Mirrors</div>
                <div className="grid grid-cols-3 gap-1">
                  {MIRROR_STYLES.map((s) => (
                    <ChipBtn
                      key={s}
                      active={custom.bodyKit.mirrorStyle === s}
                      onClick={() =>
                        onChange({ ...custom, bodyKit: { ...custom.bodyKit, mirrorStyle: s } })
                      }
                    >
                      {s.replace('-', ' ')}
                    </ChipBtn>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 text-[11px]">
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Wide-Body Overfenders</span>
                  <input
                    type="checkbox"
                    data-testid="toggle-widebody"
                    checked={custom.bodyKit.widebodyFenders}
                    onChange={(e) =>
                      onChange({
                        ...custom,
                        bodyKit: { ...custom.bodyKit, widebodyFenders: e.target.checked },
                      })
                    }
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Front Aero Canards</span>
                  <input
                    type="checkbox"
                    checked={custom.bodyKit.frontCanards}
                    onChange={(e) =>
                      onChange({
                        ...custom,
                        bodyKit: { ...custom.bodyKit, frontCanards: e.target.checked },
                      })
                    }
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Vented Front Fenders</span>
                  <input
                    type="checkbox"
                    checked={custom.bodyKit.ventedFenders}
                    onChange={(e) =>
                      onChange({
                        ...custom,
                        bodyKit: { ...custom.bodyKit, ventedFenders: e.target.checked },
                      })
                    }
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ SPOILERS ═══════════════ */}
        {activeTab === 'spoilers' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Rear Wing &amp; Spoiler Style
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SPOILER_OPTIONS.map((sp) => (
                  <ChipBtn
                    key={sp}
                    active={custom.spoiler === sp}
                    testId={`spoiler-opt-${sp}`}
                    accent="crimson"
                    onClick={() => onChange({ ...custom, spoiler: sp })}
                  >
                    {SPOILER_LABELS[sp]}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 border-t border-[#F4F0E8]/12 pt-2">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Spoiler Material / Paint
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <ChipBtn
                  active={custom.paint.zones.spoiler === 'match'}
                  onClick={() =>
                    onChange({
                      ...custom,
                      paint: {
                        ...custom.paint,
                        zones: { ...custom.paint.zones, spoiler: 'match' },
                      },
                    })
                  }
                >
                  Body Match
                </ChipBtn>
                <ChipBtn
                  active={custom.paint.zones.spoiler === 'carbon'}
                  accent="sky"
                  onClick={() =>
                    onChange({
                      ...custom,
                      paint: {
                        ...custom.paint,
                        zones: { ...custom.paint.zones, spoiler: 'carbon' },
                      },
                    })
                  }
                >
                  Carbon Fiber
                </ChipBtn>
              </div>
              <MiniColorRow
                label="Custom Spoiler Paint"
                value={
                  custom.paint.zones.spoiler === 'match' || custom.paint.zones.spoiler === 'carbon'
                    ? custom.paint.primaryColor
                    : custom.paint.zones.spoiler
                }
                onChange={(hex) =>
                  onChange({
                    ...custom,
                    paint: {
                      ...custom.paint,
                      zones: { ...custom.paint.zones, spoiler: hex },
                    },
                  })
                }
              />
            </div>
          </div>
        )}

        {/* ═══════════════ HOOD ═══════════════ */}
        {activeTab === 'hood' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Hood Construction &amp; Vents
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {HOOD_STYLES.map((h) => (
                  <ChipBtn
                    key={h}
                    active={custom.hood === h}
                    testId={`hood-opt-${h}`}
                    onClick={() =>
                      onChange({
                        ...custom,
                        hood: h,
                        paint: {
                          ...custom.paint,
                          zones: {
                            ...custom.paint.zones,
                            hood: h === 'carbon' ? 'carbon' : custom.paint.zones.hood === 'carbon' ? 'match' : custom.paint.zones.hood,
                          },
                        },
                      })
                    }
                  >
                    {HOOD_LABELS[h]}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <ChipBtn
                active={custom.paint.zones.hood === 'match'}
                onClick={() =>
                  onChange({
                    ...custom,
                    paint: { ...custom.paint, zones: { ...custom.paint.zones, hood: 'match' } },
                  })
                }
              >
                Match Body Paint
              </ChipBtn>
              <ChipBtn
                active={custom.paint.zones.hood === 'carbon'}
                accent="sky"
                onClick={() =>
                  onChange({
                    ...custom,
                    paint: { ...custom.paint, zones: { ...custom.paint.zones, hood: 'carbon' } },
                  })
                }
              >
                Carbon Weave
              </ChipBtn>
            </div>
          </div>
        )}

        {/* ═══════════════ LIGHTING ═══════════════ */}
        {activeTab === 'lighting' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Headlight Style (Cosmetic Tone Only)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {HEADLIGHT_STYLES.map((hs) => (
                  <ChipBtn
                    key={hs}
                    active={custom.lighting.headlightStyle === hs}
                    accent="sky"
                    onClick={() =>
                      onChange({
                        ...custom,
                        lighting: { ...custom.lighting, headlightStyle: hs },
                      })
                    }
                  >
                    {HEADLIGHT_LABELS[hs]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between text-xs">
              <span>Bumper Yellow Fog Lamps</span>
              <input
                type="checkbox"
                checked={custom.lighting.fogLights}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    lighting: { ...custom.lighting, fogLights: e.target.checked },
                  })
                }
              />
            </label>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Taillight Style
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TAILLIGHT_STYLES.map((ts) => (
                  <ChipBtn
                    key={ts}
                    active={custom.lighting.taillightStyle === ts}
                    accent="crimson"
                    onClick={() =>
                      onChange({
                        ...custom,
                        lighting: { ...custom.lighting, taillightStyle: ts },
                      })
                    }
                  >
                    {TAILLIGHT_LABELS[ts]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            {vehicle.hasPopUpLights && (
              <div className="space-y-1 border-t border-[#F4F0E8]/12 pt-2">
                <div className="text-[10px] uppercase tracking-wider text-[#E9AA54]">
                  Retractable Pop-Up Headlights
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {POPUP_STATES.map((ps) => (
                    <ChipBtn
                      key={ps}
                      active={custom.lighting.popUpState === ps}
                      onClick={() =>
                        onChange({
                          ...custom,
                          lighting: { ...custom.lighting, popUpState: ps },
                        })
                      }
                    >
                      {ps === 'sleepy' ? 'Sleepy Eye' : ps}
                    </ChipBtn>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════ VINYLS & DECAL EDITOR ═══════════════ */}
        {activeTab === 'vinyls' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Base Livery Pattern
              </div>
              <div className="grid grid-cols-2 gap-1">
                {LIVERY_PATTERNS.map((pat) => (
                  <ChipBtn
                    key={pat}
                    active={custom.livery.pattern === pat}
                    onClick={() =>
                      onChange({ ...custom, livery: { ...custom.livery, pattern: pat } })
                    }
                  >
                    {LIVERY_LABELS[pat]}
                  </ChipBtn>
                ))}
              </div>
            </div>

            <MiniColorRow
              label="Livery Primary Color"
              value={custom.livery.primaryColor}
              onChange={(hex) =>
                onChange({ ...custom, livery: { ...custom.livery, primaryColor: hex } })
              }
            />
            <MiniColorRow
              label="Livery Secondary Color"
              value={custom.livery.secondaryColor}
              onChange={(hex) =>
                onChange({ ...custom, livery: { ...custom.livery, secondaryColor: hex } })
              }
            />

            {/* Add Decal Layers */}
            <div className="space-y-1.5 border-t border-[#F4F0E8]/12 pt-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#E9AA54]">
                <span>Decal Layers ({custom.livery.decals.length}/{MAX_DECAL_LAYERS})</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {DECAL_TYPES.map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    disabled={custom.livery.decals.length >= MAX_DECAL_LAYERS}
                    onClick={() => addDecal(dt)}
                    className="font-display cursor-pointer rounded-sm border border-[#F4F0E8]/20 bg-[#171B24] px-2 py-1 text-[9px] uppercase text-[#F4F0E8]/85 hover:border-[#E9AA54] disabled:opacity-40"
                  >
                    + {DECAL_LABELS[dt]}
                  </button>
                ))}
              </div>

              {custom.livery.decals.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap gap-1">
                    {custom.livery.decals.map((d, idx) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDecalId(d.id)}
                        className={`cursor-pointer rounded-sm border px-2 py-0.5 text-[10px] ${
                          selectedDecal?.id === d.id
                            ? 'border-[#E9AA54] bg-[#E9AA54]/20 text-[#E9AA54]'
                            : 'border-[#F4F0E8]/20 text-[#F4F0E8]/70'
                        }`}
                      >
                        #{idx + 1} {DECAL_LABELS[d.type]}
                      </button>
                    ))}
                  </div>

                  {selectedDecal && (
                    <div className="space-y-2 rounded-sm border border-[#F4F0E8]/15 bg-[#0D1016] p-2.5 text-[10px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase text-[#E9AA54]">
                          Edit: {DECAL_LABELS[selectedDecal.type]}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeDecal(selectedDecal.id)}
                          className="cursor-pointer rounded-sm bg-[#D92C32]/30 px-2 py-0.5 text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {DECAL_ZONES.map((z: DecalZone) => (
                          <ChipBtn
                            key={z}
                            active={selectedDecal.zone === z}
                            onClick={() => updateDecal(selectedDecal.id, { zone: z })}
                          >
                            {z}
                          </ChipBtn>
                        ))}
                      </div>
                      <label className="block">
                        <div className="flex justify-between text-[#F4F0E8]/70">
                          <span>Position X</span>
                          <span className="font-mono">{selectedDecal.x.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={Math.round(selectedDecal.x * 100)}
                          onChange={(e) =>
                            updateDecal(selectedDecal.id, { x: Number(e.target.value) / 100 })
                          }
                          className="w-full cursor-pointer accent-[#E9AA54]"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between text-[#F4F0E8]/70">
                          <span>Position Y</span>
                          <span className="font-mono">{selectedDecal.y.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={Math.round(selectedDecal.y * 100)}
                          onChange={(e) =>
                            updateDecal(selectedDecal.id, { y: Number(e.target.value) / 100 })
                          }
                          className="w-full cursor-pointer accent-[#E9AA54]"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between text-[#F4F0E8]/70">
                          <span>Scale</span>
                          <span className="font-mono">{selectedDecal.scale.toFixed(2)}×</span>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={200}
                          value={Math.round(selectedDecal.scale * 100)}
                          onChange={(e) =>
                            updateDecal(selectedDecal.id, { scale: Number(e.target.value) / 100 })
                          }
                          className="w-full cursor-pointer accent-[#E9AA54]"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between text-[#F4F0E8]/70">
                          <span>Rotation</span>
                          <span className="font-mono">{Math.round(selectedDecal.rotation)}°</span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={Math.round(selectedDecal.rotation)}
                          onChange={(e) =>
                            updateDecal(selectedDecal.id, { rotation: Number(e.target.value) })
                          }
                          className="w-full cursor-pointer accent-[#E9AA54]"
                        />
                      </label>
                      <label className="flex cursor-pointer items-center justify-between">
                        <span>Mirror Both Sides</span>
                        <input
                          type="checkbox"
                          checked={selectedDecal.mirrored}
                          onChange={(e) =>
                            updateDecal(selectedDecal.id, { mirrored: e.target.checked })
                          }
                        />
                      </label>
                      <MiniColorRow
                        label="Decal Color"
                        value={selectedDecal.color}
                        onChange={(hex) => updateDecal(selectedDecal.id, { color: hex })}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════ VISUAL STANCE (COSMETIC ONLY) ═══════════════ */}
        {activeTab === 'stance' && (
          <div className="space-y-3 text-[11px]">
            <div className="rounded-sm border border-sky-400/30 bg-[#17243B]/60 px-2.5 py-1.5 text-[10px] text-sky-200">
              Visual stance adjustments are <strong>strictly cosmetic</strong> — tire grip,
              collision bounds, and competitive handling remain fair and unchanged.
            </div>
            <label className="block">
              <div className="flex justify-between text-[#F4F0E8]/75">
                <span>Ride Height</span>
                <span className="font-mono">{Math.round(custom.stance.rideHeight * 1000)} mm</span>
              </div>
              <input
                type="range"
                min={-45}
                max={20}
                value={Math.round(custom.stance.rideHeight * 1000)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    stance: { ...custom.stance, rideHeight: Number(e.target.value) / 1000 },
                  })
                }
                className="w-full cursor-pointer accent-[#E9AA54]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[#F4F0E8]/75">
                <span>Front Wheel Offset</span>
                <span className="font-mono">{Math.round(custom.stance.frontOffset * 1000)} mm</span>
              </div>
              <input
                type="range"
                min={-20}
                max={45}
                value={Math.round(custom.stance.frontOffset * 1000)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    stance: { ...custom.stance, frontOffset: Number(e.target.value) / 1000 },
                  })
                }
                className="w-full cursor-pointer accent-[#E9AA54]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[#F4F0E8]/75">
                <span>Rear Wheel Offset</span>
                <span className="font-mono">{Math.round(custom.stance.rearOffset * 1000)} mm</span>
              </div>
              <input
                type="range"
                min={-20}
                max={45}
                value={Math.round(custom.stance.rearOffset * 1000)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    stance: { ...custom.stance, rearOffset: Number(e.target.value) / 1000 },
                  })
                }
                className="w-full cursor-pointer accent-[#E9AA54]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[#F4F0E8]/75">
                <span>Front Camber</span>
                <span className="font-mono">{custom.stance.frontCamber.toFixed(1)}°</span>
              </div>
              <input
                type="range"
                min={-60}
                max={0}
                value={Math.round(custom.stance.frontCamber * 10)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    stance: { ...custom.stance, frontCamber: Number(e.target.value) / 10 },
                  })
                }
                className="w-full cursor-pointer accent-[#D92C32]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[#F4F0E8]/75">
                <span>Rear Camber</span>
                <span className="font-mono">{custom.stance.rearCamber.toFixed(1)}°</span>
              </div>
              <input
                type="range"
                min={-60}
                max={0}
                value={Math.round(custom.stance.rearCamber * 10)}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    stance: { ...custom.stance, rearCamber: Number(e.target.value) / 10 },
                  })
                }
                className="w-full cursor-pointer accent-[#D92C32]"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...custom,
                  stance: {
                    rideHeight: 0,
                    frontOffset: 0,
                    rearOffset: 0,
                    frontCamber: 0,
                    rearCamber: 0,
                  },
                })
              }
              className="font-display w-full cursor-pointer rounded-sm border border-[#F4F0E8]/20 py-1 text-[10px] uppercase text-[#F4F0E8]/75 hover:border-[#E9AA54]"
            >
              Reset Stance to Factory
            </button>
          </div>
        )}

        {/* ═══════════════ EXHAUST ═══════════════ */}
        {activeTab === 'exhaust' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Exhaust System (Cosmetic)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EXHAUST_STYLES.map((ex) => (
                  <ChipBtn
                    key={ex}
                    active={custom.exhaust.style === ex}
                    testId={`exhaust-opt-${ex}`}
                    onClick={() =>
                      onChange({ ...custom, exhaust: { ...custom.exhaust, style: ex } })
                    }
                  >
                    {EXHAUST_LABELS[ex]}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Tip Material Finish
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EXHAUST_FINISHES.map((ef) => (
                  <ChipBtn
                    key={ef}
                    active={custom.exhaust.finish === ef}
                    accent="sky"
                    onClick={() =>
                      onChange({ ...custom, exhaust: { ...custom.exhaust, finish: ef } })
                    }
                  >
                    {EXHAUST_FINISH_LABELS[ef]}
                  </ChipBtn>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ INTERIOR & COCKPIT ═══════════════ */}
        {activeTab === 'interior' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] uppercase text-[#F4F0E8]/70">Steering Wheel</div>
              <div className="grid grid-cols-2 gap-1">
                {STEERING_WHEEL_STYLES.map((sw) => (
                  <ChipBtn
                    key={sw}
                    active={custom.interior.steeringWheel === sw}
                    onClick={() =>
                      onChange({
                        ...custom,
                        interior: { ...custom.interior, steeringWheel: sw },
                      })
                    }
                  >
                    {sw.replace('-', ' ')}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase text-[#F4F0E8]/70">Racing Seats</div>
              <div className="grid grid-cols-3 gap-1">
                {SEAT_STYLES.map((st) => (
                  <ChipBtn
                    key={st}
                    active={custom.interior.seats === st}
                    onClick={() =>
                      onChange({ ...custom, interior: { ...custom.interior, seats: st } })
                    }
                  >
                    {st.replace('-', ' ')}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase text-[#F4F0E8]/70">Gear Shifter</div>
              <div className="grid grid-cols-2 gap-1">
                {SHIFTER_STYLES.map((sh) => (
                  <ChipBtn
                    key={sh}
                    active={custom.interior.shifter === sh}
                    onClick={() =>
                      onChange({ ...custom, interior: { ...custom.interior, shifter: sh } })
                    }
                  >
                    {sh.replace('-', ' ')}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase text-[#F4F0E8]/70">Tachometer Style</div>
              <div className="grid grid-cols-2 gap-1">
                {TACH_STYLES.map((tc) => (
                  <ChipBtn
                    key={tc}
                    active={custom.interior.tachStyle === tc}
                    accent="sky"
                    onClick={() =>
                      onChange({ ...custom, interior: { ...custom.interior, tachStyle: tc } })
                    }
                  >
                    {tc.replace('-', ' ')}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase text-[#F4F0E8]/70">Roll Cage</div>
              <div className="grid grid-cols-3 gap-1">
                {ROLL_CAGE_STYLES.map((rc) => (
                  <ChipBtn
                    key={rc}
                    active={custom.interior.rollCage === rc}
                    accent="crimson"
                    onClick={() =>
                      onChange({ ...custom, interior: { ...custom.interior, rollCage: rc } })
                    }
                  >
                    {rc.replace('-', ' ')}
                  </ChipBtn>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-xs">
              <span>Carbon-Fiber Dashboard Trim</span>
              <input
                type="checkbox"
                checked={custom.interior.carbonTrim}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    interior: { ...custom.interior, carbonTrim: e.target.checked },
                  })
                }
              />
            </label>
            <MiniColorRow
              label="Interior Accent Trim"
              value={custom.interior.trimColor}
              onChange={(hex) =>
                onChange({ ...custom, interior: { ...custom.interior, trimColor: hex } })
              }
            />
            {custom.interior.rollCage !== 'none' && (
              <MiniColorRow
                label="Roll Cage Paint"
                value={custom.interior.rollCageColor}
                onChange={(hex) =>
                  onChange({ ...custom, interior: { ...custom.interior, rollCageColor: hex } })
                }
              />
            )}
            <MiniColorRow
              label="Harness Seatbelt Color"
              value={custom.interior.seatbeltColor}
              onChange={(hex) =>
                onChange({ ...custom, interior: { ...custom.interior, seatbeltColor: hex } })
              }
            />
          </div>
        )}

        {/* ═══════════════ PERSONALIZATION (PLATE, NUMBER, TEAM) ═══════════════ */}
        {activeTab === 'personal' && (
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                License Plate Text (Max 8)
              </span>
              <input
                type="text"
                data-testid="plate-text-input"
                maxLength={8}
                value={custom.personalization.plateText}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    personalization: { ...custom.personalization, plateText: e.target.value },
                  })
                }
                className="w-full rounded-sm border border-[#F4F0E8]/25 bg-[#0D1016] px-2.5 py-1.5 font-mono uppercase text-[#F4F0E8]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Racing Number (0–999)
              </span>
              <input
                type="text"
                maxLength={3}
                value={custom.personalization.racingNumber}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    personalization: { ...custom.personalization, racingNumber: e.target.value },
                  })
                }
                className="w-full rounded-sm border border-[#F4F0E8]/25 bg-[#0D1016] px-2.5 py-1.5 font-mono text-[#F4F0E8]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Vehicle Nickname
              </span>
              <input
                type="text"
                maxLength={20}
                placeholder="Blue Comet"
                value={custom.personalization.vehicleNickname}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    personalization: { ...custom.personalization, vehicleNickname: e.target.value },
                  })
                }
                className="w-full rounded-sm border border-[#F4F0E8]/25 bg-[#0D1016] px-2.5 py-1.5 text-[#F4F0E8]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Team Name (Plate Header)
              </span>
              <input
                type="text"
                maxLength={18}
                placeholder="MIDNIGHT PASS"
                value={custom.personalization.teamName}
                onChange={(e) =>
                  onChange({
                    ...custom,
                    personalization: { ...custom.personalization, teamName: e.target.value },
                  })
                }
                className="w-full rounded-sm border border-[#F4F0E8]/25 bg-[#0D1016] px-2.5 py-1.5 uppercase text-[#F4F0E8]"
              />
            </label>
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#F4F0E8]/70">
                Team Emblem Preset
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TEAM_EMBLEMS.map((em) => (
                  <ChipBtn
                    key={em}
                    active={custom.personalization.teamEmblem === em}
                    onClick={() =>
                      onChange({
                        ...custom,
                        personalization: { ...custom.personalization, teamEmblem: em },
                      })
                    }
                  >
                    {EMBLEM_LABELS[em]}
                  </ChipBtn>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
