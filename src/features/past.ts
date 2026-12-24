import { api } from '@/api';
import { patiently } from '@/api/retry';
import type { HistoryRange } from '@/models/history';
import type { ZoneRequest } from '@/models/zone';
import { mapDriver } from '@/features/mapDriver';
import type { Bbox } from '@/lib/geo';
import { bboxArea, bboxContains, padBbox } from '@/lib/geo';
import { createStore } from '@/lib/store';
import type { LiveFrame } from '@/live/frame';
import { decodeHistory } from '@/live/frame';

const CHUNK_SECONDS = 600;
/** One frame of the next block, to know where the vehicles of the last one are going. */
const OVERLAP_SECONDS = 30;
const MAX_CHUNKS = 12;
/** A frame further than this from the clock is a gap, not the state of the network. */
const GAP_SECONDS = 180;
const TICK_MS = 500;
/** While the finger slides over the hours, only the block where it rests is downloaded. */
const SCRUB_MS = 200;

export const PAST_SPEEDS = [1, 10, 60] as const;

export const pastState = createStore({
  range: null as HistoryRange | null,
  at: null as number | null,
  playing: false,
  speed: 10 as (typeof PAST_SPEEDS)[number],
  loading: false,
  error: null as Error | null,
  gap: false,
});

/** Frame shown at `at`: the last one recorded before it. */
export function frameAt(frames: LiveFrame[], at: number): LiveFrame | null {
  let low = 0;
  let high = frames.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (frames[middle].feedTime <= at) low = middle + 1;
    else high = middle;
  }
  const frame = frames[low - 1] ?? frames[0];
  return frame && Math.abs(at - frame.feedTime) <= GAP_SECONDS ? frame : null;
}

/** Plays recorded frames. Downloads ten-minute blocks of the visible area. */
class PastPlayer {
  private chunks = new Map<string, LiveFrame[]>();
  private area: Bbox | null = null;
  private routes: string[] | null = null;
  private zone: Pick<ZoneRequest, 'center' | 'radiusMeters'> | null = null;
  private pending = new Map<string, AbortController>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private shown: { frame: LiveFrame; next: LiveFrame | null } | null = null;
  /** The frame on the map was handed over while playing. */
  private moving = false;
  /** True until the first recorded moment was found: the range may start before the first frame. */
  private searching = false;
  private scrubTimer: ReturnType<typeof setTimeout> | null = null;
  /** Ends the wait for the range when the page is left or another recording is opened. */
  private opening = new AbortController();
  /** Block that could not be loaded in advance: not asked again before its turn. */
  private missedAhead: number | null = null;

  async open(area: Bbox | null, routeId: string | null, at: number | null) {
    this.area = area && padBbox(area, 0.3);
    this.routes = routeId ? [routeId] : null;
    this.zone = null;
    const { signal } = this.startOver();
    mapDriver.showPast(null);
    pastState.set({ loading: true, error: null, playing: false, at: null });
    try {
      const range = await patiently(() => api.historyRange(signal), signal);
      if (signal.aborted) return;
      pastState.set({ range, loading: false });
      if (range.to > range.from) {
        this.searching = at === null;
        this.moveTo(at ?? Math.max(range.from, range.to - 1800));
      }
    } catch (error) {
      if (!signal.aborted) pastState.set({ loading: false, error: error as Error });
    }
  }

  /** Film of a circle: the period is short and known, it comes in one block. */
  openZone(zone: Pick<ZoneRequest, 'center' | 'radiusMeters'>, from: number, to: number) {
    this.pause();
    this.zone = zone;
    this.searching = false;
    this.startOver();
    mapDriver.showPast(null);
    pastState.set({ range: { from, to, stepSeconds: 30 }, error: null, gap: false });
    this.moveTo(from);
  }

  close() {
    this.searching = false;
    this.pause();
    this.startOver();
    pastState.set({ range: null, at: null, gap: false, loading: false, error: null });
    mapDriver.showPast(null, false);
  }

  setArea(area: Bbox) {
    if (this.area && bboxContains(this.area, area) && bboxArea(this.area) < bboxArea(area) * 12) return;
    this.area = padBbox(area, 0.3);
    this.reset();
    this.render();
  }

  seek(at: number) {
    this.searching = false;
    this.moveTo(at);
  }

  private moveTo(at: number) {
    const { range } = pastState.get();
    if (!range) return;
    pastState.set({ at: Math.min(range.to, Math.max(range.from, at)) });
    this.render();
  }

  play() {
    if (this.timer) return;
    pastState.set({ playing: true });
    this.timer = setInterval(() => {
      const { at, speed, range, loading } = pastState.get();
      // Waits for the data instead of running over an empty map.
      if (at === null || !range || loading) return;
      if (at >= range.to) this.pause();
      else this.seek(at + (speed * TICK_MS) / 1000);
    }, TICK_MS);
  }

  pause() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    pastState.set({ playing: false });
    const { at } = pastState.get();
    if (this.shown && at !== null) mapDriver.replay(this.shown.frame, this.shown.next, at, null);
  }

  setSpeed(speed: (typeof PAST_SPEEDS)[number]) {
    pastState.set({ speed });
    const { at, playing } = pastState.get();
    if (this.shown && playing && at !== null) mapDriver.replay(this.shown.frame, this.shown.next, at, speed);
  }

  /** Forgets the recording that was open, or still opening. */
  private startOver(): AbortController {
    this.opening.abort();
    this.opening = new AbortController();
    this.reset();
    return this.opening;
  }

  private reset() {
    if (this.scrubTimer) clearTimeout(this.scrubTimer);
    this.scrubTimer = null;
    this.pending.forEach((controller) => controller.abort());
    this.pending.clear();
    this.chunks.clear();
    this.shown = null;
    this.missedAhead = null;
  }

  /** Start of the block that holds the present moment. */
  private blockNow(): number | null {
    const { at, range } = pastState.get();
    if (at === null || !range) return null;
    return this.zone ? range.from : Math.floor(at / CHUNK_SECONDS) * CHUNK_SECONDS;
  }

  private render() {
    const { at, range, speed, playing } = pastState.get();
    const start = this.blockNow();
    if (at === null || !range || start === null) return;
    const frames = this.chunks.get(String(start)) ?? null;
    if (!frames) this.want(start, playing || this.searching);
    const next = start + CHUNK_SECONDS;
    if (!this.zone && playing && next - at < speed * 10 && next !== this.missedAhead) this.load(next);
    if (!frames) return;
    if (this.searching) {
      const first = frames.find(({ feedTime }) => feedTime >= at) ?? null;
      if (!first && next <= range.to) {
        this.moveTo(next);
        return;
      }
      this.searching = false;
      if (first && first.feedTime > at) {
        this.moveTo(first.feedTime);
        return;
      }
    }
    const frame = frameAt(frames, at);
    pastState.set({ gap: frame === null, loading: false });
    if (!frame) {
      this.shown = null;
      mapDriver.showPast(null);
      return;
    }
    // While it plays, the map moves the vehicles alone from one frame to the next.
    if (playing && frame === this.shown?.frame && this.moving) return;
    this.moving = playing;
    this.shown = { frame, next: frames[frames.indexOf(frame) + 1] ?? null };
    mapDriver.replay(frame, this.shown.next, at, playing ? speed : null);
  }

  /** Asks for the block to show and gives up those the clock has already left. */
  private want(start: number, now: boolean) {
    const key = String(start);
    this.pending.forEach((controller, other) => {
      if (other === key) return;
      controller.abort();
      this.pending.delete(other);
    });
    if (this.scrubTimer) clearTimeout(this.scrubTimer);
    this.scrubTimer = null;
    pastState.set({ loading: true });
    if (now) this.load(start);
    else this.scrubTimer = setTimeout(() => this.load(start), SCRUB_MS);
  }

  private load(start: number) {
    const key = String(start);
    const { range } = pastState.get();
    if (!range || start > range.to || this.chunks.has(key) || this.pending.has(key)) return;
    const controller = new AbortController();
    this.pending.set(key, controller);
    const { zone, area, routes } = this;
    const read = () =>
      zone
        ? api.zoneFrames({ ...zone, from: range.from, to: range.to }, controller.signal)
        : // Never an empty period, even when the recording ends on the first second of a block.
          api.history(Math.max(Math.min(start, range.to - 60), range.from), Math.min(start + CHUNK_SECONDS + OVERLAP_SECONDS, range.to), area, routes, null, controller.signal);
    patiently(read, controller.signal)
      .then((buffer) => {
        if (controller.signal.aborted) return;
        this.chunks.set(key, decodeHistory(buffer));
        if (this.chunks.size > MAX_CHUNKS) this.chunks.delete(this.chunks.keys().next().value!);
        pastState.set({ error: null });
        this.render();
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if (start !== this.blockNow()) {
          this.missedAhead = start;
          return;
        }
        this.pause();
        pastState.set({ error, loading: false });
      })
      .finally(() => {
        if (this.pending.get(key) === controller) this.pending.delete(key);
      });
  }
}

export const pastPlayer = new PastPlayer();
