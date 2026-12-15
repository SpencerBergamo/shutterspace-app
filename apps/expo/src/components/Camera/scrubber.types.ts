export interface ScrubberProps {
  /** Playback position, 0 → 1. */
  fraction: number;
  /** Clip length in seconds, for accessibility. */
  duration: number;
  onScrubStart: () => void;
  /** New position, 0 → 1. */
  onScrub: (fraction: number) => void;
  onScrubEnd: () => void;
}
