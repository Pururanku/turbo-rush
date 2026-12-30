import type { AudioAssetManager } from './AudioAssetManager';
import type { AudioMixer } from './AudioMixer';
import { AUDIO_URLS, type MusicCategory, type PlaylistSelection } from './audioTypes';

export interface ResolvedTrack {
  category: MusicCategory;
  url: string;
  loop: boolean;
}

/**
 * Resolves the active music track from current game context + user playlist selection.
 * Results one-shot fanfares always play on the Results screen unless user manually pinned a track.
 */
export function resolveMusicTrack(
  contextCategory: MusicCategory,
  playlist: PlaylistSelection,
): ResolvedTrack {
  if (playlist !== 'auto') {
    const map: Record<Exclude<PlaylistSelection, 'auto'>, MusicCategory> = {
      'midnight-rush': 'race-circuit',
      'downhill-battle': 'race-downhill',
      'midnight-overlook': 'menu',
      'tuner-workshop': 'garage',
      'lobby-staging': 'lobby',
    };
    const pinned = map[playlist];
    return {
      category: pinned,
      url: AUDIO_URLS.music[pinned],
      loop: true,
    };
  }

  const isResults = contextCategory === 'results-victory' || contextCategory === 'results-finish';
  return {
    category: contextCategory,
    url: AUDIO_URLS.music[contextCategory],
    loop: !isResults,
  };
}

interface ActiveTrackNode {
  url: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Adaptive Japanese Racing Music Director:
 * - Lazy-loads Ogg Opus soundtrack files on demand via AudioAssetManager
 * - Smoothly crossfades (1.1s) between Main Menu, Garage, Lobby, Racing, Downhill Battle, and Results
 * - Supports configurable playlist selection while respecting autoplay unlock & clean disposal
 */
export class MusicDirector {
  private mixer: AudioMixer;
  private assets: AudioAssetManager;
  private current: ActiveTrackNode | null = null;
  private desiredContext: MusicCategory = 'menu';
  private playlist: PlaylistSelection = 'auto';
  private enabled = true;
  private transitionSeq = 0;

  constructor(mixer: AudioMixer, assets: AudioAssetManager) {
    this.mixer = mixer;
    this.assets = assets;
  }

  getActiveUrl(): string | null {
    return this.current?.url ?? null;
  }

  getDesiredContext(): MusicCategory {
    return this.desiredContext;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.fadeOutCurrent(0.35);
    } else {
      this.syncPlayback();
    }
  }

  setPlaylist(playlist: PlaylistSelection): void {
    if (this.playlist === playlist) return;
    this.playlist = playlist;
    this.syncPlayback();
  }

  setContext(category: MusicCategory): void {
    const isResults = category === 'results-victory' || category === 'results-finish';
    if (this.desiredContext === category && !isResults && this.current) return;
    this.desiredContext = category;
    this.syncPlayback(isResults ? 0.45 : 1.05);
  }

  /** Called right after user gesture unlocks AudioContext so menu/race music starts seamlessly */
  onUnlocked(): void {
    if (this.enabled && !this.current) {
      this.syncPlayback(0.8);
    }
  }

  private syncPlayback(crossfadeS = 1.0): void {
    if (!this.enabled) return;
    const ctx = this.mixer.getContext();
    const bus = this.mixer.getBus('music');
    if (!ctx || !bus) return;

    const resolved = resolveMusicTrack(this.desiredContext, this.playlist);
    if (this.current && this.current.url === resolved.url && resolved.loop) {
      return;
    }

    const seq = ++this.transitionSeq;
    void this.assets.load(resolved.url).then((buf) => {
      if (!buf || !this.enabled || seq !== this.transitionSeq) return;
      const liveCtx = this.mixer.getContext();
      const liveBus = this.mixer.getBus('music');
      if (!liveCtx || !liveBus) return;

      const now = liveCtx.currentTime;
      this.fadeOutCurrent(crossfadeS);

      const src = liveCtx.createBufferSource();
      src.buffer = buf;
      src.loop = resolved.loop;

      const gain = liveCtx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(1.0, now + Math.max(0.15, crossfadeS));

      src.connect(gain);
      gain.connect(liveBus);
      src.start(now);

      const trackNode: ActiveTrackNode = { url: resolved.url, src, gain };
      this.current = trackNode;

      src.onended = () => {
        if (this.current === trackNode) {
          this.current = null;
        }
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    });
  }

  private fadeOutCurrent(fadeS: number): void {
    const prev = this.current;
    this.current = null;
    if (!prev) return;
    const ctx = this.mixer.getContext();
    if (!ctx) {
      try {
        prev.src.stop();
      } catch {
        // ignore
      }
      return;
    }
    const now = ctx.currentTime;
    const dur = Math.max(0.08, fadeS);
    try {
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
      prev.gain.gain.linearRampToValueAtTime(0.0001, now + dur);
      prev.src.stop(now + dur + 0.05);
    } catch {
      // ignore if already stopped
    }
  }

  stop(): void {
    this.transitionSeq++;
    this.fadeOutCurrent(0.25);
  }
}
