import { Button } from '../components/Button';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';

const TEAM = [
  { num: 1, name: 'Frank Lloyd Anthony B. Gutierrez', handle: '@Pururanku', role: 'Project Leader & System Architecture' },
  { num: 2, name: '[Member 2 Full Name]', handle: '[@member2-username]', role: '3D Environment & Rendering' },
  { num: 3, name: '[Member 3 Full Name]', handle: '[@member3-username]', role: 'Vehicle Physics & Gameplay' },
  { num: 4, name: '[Member 4 Full Name]', handle: '[@member4-username]', role: 'Multiplayer Server & Networking' },
  { num: 5, name: '[Member 5 Full Name]', handle: '[@member5-username]', role: 'UI/UX & Frontend' },
  { num: 6, name: '[Member 6 Full Name]', handle: '[@member6-username]', role: 'Testing, Documentation & Deployment' },
];

export function Credits() {
  const setScreen = useAppStore((s) => s.setScreen);

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080B14] p-6">
      <Panel className="w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-[0.25em] text-[#8B5CF6]">
              Lab 4 · In-Browser Graphics &amp; Multiplayer Loop
            </p>
            <h1 className="font-display neon-text-cyan text-3xl font-black text-[#00E5FF]">
              Credits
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
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F5F7FA]/5 px-4 py-2.5"
            >
              <div>
                <span className="font-display mr-2 text-xs text-[#00E5FF]">M{m.num}</span>
                <span className="font-semibold text-[#F5F7FA]">{m.name}</span>
                <span className="ml-2 text-xs text-[#F5F7FA]/55">{m.handle}</span>
              </div>
              <span className="text-xs text-[#8B5CF6]">{m.role}</span>
            </div>
          ))}
        </div>

        <div className="space-y-1 rounded-xl bg-[#F5F7FA]/5 p-4 text-xs text-[#F5F7FA]/75">
          <p><strong className="text-[#F5F7FA]">Assets &amp; Audio:</strong> 100% original procedural 3D geometry, CanvasTexture textures, and Web Audio synthesis.</p>
          <p><strong className="text-[#F5F7FA]">Fonts:</strong> Orbitron &amp; Inter via Fontsource (SIL Open Font License 1.1).</p>
          <p><strong className="text-[#F5F7FA]">License:</strong> MIT — Copyright (c) 2026 Mindanao State University - Iligan Institute of Technology.</p>
        </div>
      </Panel>
    </div>
  );
}
