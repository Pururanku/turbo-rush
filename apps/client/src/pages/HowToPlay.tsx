import { Button } from '../components/Button';
import { ControlsTable } from '../components/ControlsTable';
import { Panel } from '../components/Panel';
import { useAppStore } from '../stores/useAppStore';

export function HowToPlay() {
  const setScreen = useAppStore((s) => s.setScreen);

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#15171B] p-6">
      <Panel className="touge-accent-bar w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-3xl font-black italic text-[#F4F0E8]">
            HOW TO <span className="text-[#D92C32]">DRIVE</span>
          </h1>
          <Button variant="ghost" size="sm" onClick={() => setScreen('menu')}>
            Back
          </Button>
        </div>

        <ControlsTable />

        <div className="grid gap-3 text-sm text-[#F4F0E8]/80 sm:grid-cols-2">
          <div className="rounded-sm bg-[#F4F0E8]/6 p-4">
            <h2 className="font-display text-xs uppercase tracking-wider text-[#E9AA54]">
              Mountain Sectors &amp; Laps
            </h2>
            <p className="mt-2">
              Clear all 8 timing sectors along Kuroyama Mountain Pass in sequence. Follow the amber
              compass arrow and corner chevron signs through tight hairpins.
            </p>
          </div>
          <div className="rounded-sm bg-[#F4F0E8]/6 p-4">
            <h2 className="font-display text-xs uppercase tracking-wider text-[#D92C32]">
              Touge Drifting &amp; Turbo Boost
            </h2>
            <p className="mt-2">
              Tap <strong className="text-[#F4F0E8]">Space</strong> entering hairpins to kick the
              tail out, countersteer smoothly, and build turbo boost reserve twice as fast.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
