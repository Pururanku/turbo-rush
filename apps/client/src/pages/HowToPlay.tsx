import { Button } from '../components/Button';
import { ControlsTable } from '../components/ControlsTable';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';

export function HowToPlay() {
  const setScreen = useAppStore((s) => s.setScreen);

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080B14] p-6">
      <Panel className="w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display neon-text-cyan text-3xl font-black text-[#00E5FF]">
            How to Play
          </h1>
          <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
            Back
          </Button>
        </div>

        <ControlsTable />

        <div className="grid gap-3 text-sm text-[#F5F7FA]/80 sm:grid-cols-2">
          <div className="rounded-xl bg-[#F5F7FA]/5 p-4">
            <h2 className="font-display text-xs uppercase tracking-wider text-[#00E5FF]">
              Checkpoints &amp; Laps
            </h2>
            <p className="mt-2">
              Pass all 8 glowing gates in sequence. The next active gate pulses bright cyan.
              Skipping gates or crossing backward will not count.
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F7FA]/5 p-4">
            <h2 className="font-display text-xs uppercase tracking-wider text-[#FF6B35]">
              Nitro &amp; Drift
            </h2>
            <p className="mt-2">
              Hold <strong className="text-[#F5F7FA]">Space</strong> while turning to drift and
              recharge nitro twice as fast. Hit orange chevron boost pads for instant speed.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
