import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';

const TEAM = [
  { num: 1, name: 'Frank Lloyd Anthony B. Gutierrez', handle: '@Pururanku', role: 'Project Leader & System Architecture' },
  { num: 2, name: '[Member 2 Full Name]', handle: '[@member2-username]', role: '3D Environment & Cel-Shaded Rendering' },
  { num: 3, name: '[Member 3 Full Name]', handle: '[@member3-username]', role: 'Vehicle Physics & Touge Gameplay' },
  { num: 4, name: '[Member 4 Full Name]', handle: '[@member4-username]', role: 'Multiplayer Server & Networking' },
  { num: 5, name: '[Member 5 Full Name]', handle: '[@member5-username]', role: 'UI/UX & Retro Motorsport Frontend' },
  { num: 6, name: '[Member 6 Full Name]', handle: '[@member6-username]', role: 'Testing, Documentation & Deployment' },
];

export function Credits() {
  const setScreen = useAppStore((s) => s.setScreen);

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#15171B] p-6">
      <Panel className="touge-accent-bar w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-[11px] uppercase tracking-[0.25em] text-[#E9AA54]">
              Lab 4 · In-Browser Graphics &amp; Multiplayer Loop
            </p>
            <h1 className="font-display text-3xl font-black italic text-[#F4F0E8]">
              CREDITS
            </h1>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
            Back
          </Button>
        </div>

        <div className="space-y-2 text-sm">
          {TEAM.map((m) => (
            <div
              key={m.num}
              className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-[#F4F0E8]/6 px-4 py-2.5"
            >
              <div>
                <span className="font-display mr-2 text-xs text-[#D92C32]">M{m.num}</span>
                <span className="font-semibold text-[#F4F0E8]">{m.name}</span>
                <span className="ml-2 text-xs text-[#F4F0E8]/55">{m.handle}</span>
              </div>
              <span className="text-xs text-[#E9AA54]">{m.role}</span>
            </div>
          ))}
        </div>

        <div className="space-y-1 rounded-sm bg-[#F4F0E8]/6 p-4 text-xs text-[#F4F0E8]/75">
          <p><strong className="text-[#F4F0E8]">Assets &amp; Audio:</strong> 100% original procedural 3D JDM vehicles, Kuroyama Pass environment, cel-shading textures, and Web Audio synthesis.</p>
          <p><strong className="text-[#F4F0E8]">Fonts:</strong> Orbitron &amp; Inter via Fontsource (SIL Open Font License 1.1).</p>
          <p><strong className="text-[#F4F0E8]">License:</strong> MIT — Copyright (c) 2026 Mindanao State University - Iligan Institute of Technology.</p>
        </div>
      </Panel>
    </div>
  );
}
