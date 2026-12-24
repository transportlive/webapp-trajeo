import { bboxArea, bboxContains, clipBbox, coarseBbox, joinBbox, padBbox } from '@/lib/geo';
import type { Bbox } from '@/lib/geo';
import type { NetworkFilter } from '@/lib/networkFilter';
import { NO_FILTER, sameFilter } from '@/lib/networkFilter';
import { decodeFrame } from './frame';
import type { LiveFrame } from './frame';

export type LiveState = 'idle' | 'connecting' | 'open' | 'waiting';

export interface LiveConnectionOptions {
  url: string;
  /** Where the vehicles are. Nothing is asked for a view that only leaves this area. */
  bounds?: () => Bbox;
  onFrame: (frame: LiveFrame) => void;
  onState: (state: LiveState) => void;
  createSocket?: (url: string) => WebSocket;
  random?: () => number;
}

const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
/** Close code of a server that received too much from this address. */
const TOO_FAST = 1008;
const SLOW_DOWN_MS = 15_000;
const SUBSCRIBE_DEBOUNCE_MS = 300;
/** The upstream refreshes every 15 to 30 s: this long without a frame means a dead socket. */
const SILENCE_MS = 100_000;
const VIEW_PADDING = 0.3;
/** Lines cross the border. */
const BORDER_PADDING = 0.1;
/** A view that needs this share of the whole takes it all: moving the map then costs nothing more. */
const WHOLE_SHARE = 0.4;

/** Exponential backoff with full jitter, so that clients do not return all at once. */
export function reconnectDelay(attempt: number, random: () => number): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
  return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}

/** One WebSocket, one subscription. Closed whenever nobody looks at the map. */
export class LiveConnection {
  private socket: WebSocket | null = null;
  private wanted = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private subscribeTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private area: Bbox | null = null;
  private routes: string[] | null = null;
  private filter = NO_FILTER;
  private sent = '';

  constructor(private readonly options: LiveConnectionOptions) {}

  start() {
    if (this.wanted) return;
    this.wanted = true;
    this.attempt = 0;
    this.open();
  }

  stop() {
    this.wanted = false;
    this.clearTimers();
    this.closeSocket();
    this.options.onState('idle');
  }

  /**
   * Subscribes to the view plus a margin. Small moves inside the margin send
   * nothing; a view much smaller than the area shrinks it to save data.
   */
  setView(view: Bbox, routes: string[] | null = null, filter: NetworkFilter = NO_FILTER) {
    const same = (routes ?? []).join() === (this.routes ?? []).join() && sameFilter(filter, this.filter);
    const whole = this.options.bounds ? padBbox(this.options.bounds(), BORDER_PADDING) : null;
    const seen = whole ? clipBbox(view, whole) : view;
    const covered = this.area && bboxContains(this.area, seen) && bboxArea(this.area) < bboxArea(view) * 12;
    if (same && covered) return;
    const padded = padBbox(view, VIEW_PADDING);
    const wide = whole && bboxArea(clipBbox(padded, whole)) >= bboxArea(whole) * WHOLE_SHARE;
    this.area = wide ? joinBbox(padded, whole) : padded;
    this.routes = routes;
    this.filter = filter;
    if (this.subscribeTimer) clearTimeout(this.subscribeTimer);
    this.subscribeTimer = setTimeout(() => this.subscribe(), SUBSCRIBE_DEBOUNCE_MS);
  }

  private subscribe() {
    if (!this.area || this.socket?.readyState !== 1) return;
    const message = JSON.stringify({
      type: 'subscribe',
      bbox: coarseBbox(this.area),
      ...(this.routes ? { routes: this.routes } : null),
      ...(this.filter.carriers.length ? { carriers: this.filter.carriers } : null),
      ...(this.filter.kinds.length ? { kinds: this.filter.kinds } : null),
    });
    if (message === this.sent) return;
    this.sent = message;
    this.socket.send(message);
  }

  private open() {
    this.options.onState('connecting');
    const socket = this.options.createSocket ? this.options.createSocket(this.options.url) : new WebSocket(this.options.url);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    this.sent = '';
    socket.onopen = () => {
      if (socket !== this.socket) return;
      this.options.onState('open');
      this.watchSilence();
      this.subscribe();
    };
    socket.onmessage = ({ data }: MessageEvent) => {
      if (socket !== this.socket || !(data instanceof ArrayBuffer)) return;
      let frame: LiveFrame;
      try {
        frame = decodeFrame(data);
      } catch (error) {
        // A frame we cannot read may leave the picture wrong: ask for a new snapshot.
        console.warn('live frame rejected', error);
        this.reconnect();
        return;
      }
      this.watchSilence();
      // Outside the `try`: a new snapshot would not mend an error of the app.
      this.options.onFrame(frame);
      this.attempt = 0;
    };
    socket.onclose = (event) => {
      if (socket === this.socket) this.reconnect(event?.code === TOO_FAST ? SLOW_DOWN_MS : 0);
    };
    socket.onerror = () => {
      // Always followed by onclose.
    };
  }

  private reconnect(atLeastMs = 0) {
    this.closeSocket();
    if (!this.wanted || this.retryTimer) return;
    this.options.onState('waiting');
    this.retryTimer = setTimeout(
      () => {
        this.retryTimer = null;
        if (this.wanted) this.open();
      },
      atLeastMs + reconnectDelay(this.attempt++, this.options.random ?? Math.random),
    );
  }

  private watchSilence() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => this.reconnect(), SILENCE_MS);
  }

  private closeSocket() {
    const socket = this.socket;
    this.socket = null;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    try {
      socket.close();
    } catch {
      // Closing a socket that never opened may throw on some platforms.
    }
  }

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.subscribeTimer) clearTimeout(this.subscribeTimer);
    this.retryTimer = null;
    this.subscribeTimer = null;
  }
}
