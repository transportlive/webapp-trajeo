const WINDOW_FRAMES = 20;
/** Under about 33 images per second the movement of the map starts to stutter. */
const SLOW_FRAME_MS = 30;
const FAST_FRAME_MS = 20;
const GOOD_WINDOWS = 6;
const MAX_INTERVAL_MS = 500;
/** A longer pause means that the app was in the background, not that it is slow. */
const PAUSE_MS = 1_000;

/**
 * Time between two updates of the bodies. Fewer updates when the images get
 * slow, more again, by small steps, once they have been fast for a while.
 */
export class UpdatePacer {
  private factor = 1;
  private frames = 0;
  private total = 0;
  private good = 0;

  frame(elapsedMs: number) {
    if (elapsedMs <= 0 || elapsedMs > PAUSE_MS) return;
    this.total += elapsedMs;
    if (++this.frames < WINDOW_FRAMES) return;
    const average = this.total / this.frames;
    this.frames = 0;
    this.total = 0;
    if (average > SLOW_FRAME_MS) {
      this.good = 0;
      this.factor = Math.min(16, this.factor * 1.6);
    } else if (average < FAST_FRAME_MS && this.factor > 1 && ++this.good >= GOOD_WINDOWS) {
      this.good = 0;
      this.factor = Math.max(1, this.factor / 1.3);
    }
  }

  interval(baseMs: number) {
    return Math.max(baseMs, Math.min(MAX_INTERVAL_MS, baseMs * this.factor));
  }
}
