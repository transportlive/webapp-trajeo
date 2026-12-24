import { encodeFrame } from '../tools/mock/frames';
import { LiveConnection, reconnectDelay } from '@/live/connection';
import type { Bbox } from '@/lib/geo';

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  binaryType = '';
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
  }
}

const view: Bbox = [5, 50, 5.1, 50.1];

function setup() {
  FakeSocket.all = [];
  const onFrame = jest.fn();
  const onState = jest.fn();
  const connection = new LiveConnection({ url: 'ws://x', onFrame, onState, random: () => 1, createSocket: () => new FakeSocket() as unknown as WebSocket });
  return { connection, onFrame, onState };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('reconnectDelay', () => {
  it('grows, is capped and carries jitter', () => {
    expect(reconnectDelay(0, () => 1)).toBe(1000);
    expect(reconnectDelay(3, () => 1)).toBe(8000);
    expect(reconnectDelay(30, () => 1)).toBe(30_000);
    expect(reconnectDelay(3, () => 0)).toBe(4000);
  });
});

describe('LiveConnection', () => {
  it('sends one subscription after a burst of moves, and none inside the margin', () => {
    const { connection } = setup();
    connection.start();
    FakeSocket.all[0].open();
    for (let i = 0; i < 5; i++) connection.setView(view.map((value) => value + i) as Bbox);
    jest.advanceTimersByTime(400);
    expect(FakeSocket.all[0].sent).toHaveLength(1);
    connection.setView(view.map((value) => value + 4.01) as Bbox);
    jest.advanceTimersByTime(400);
    expect(FakeSocket.all[0].sent).toHaveLength(1);
  });

  it('reconnects with a delay and subscribes again', () => {
    const { connection, onState } = setup();
    connection.start();
    connection.setView(view);
    FakeSocket.all[0].open();
    FakeSocket.all[0].onclose?.();
    expect(onState).toHaveBeenLastCalledWith('waiting');
    jest.advanceTimersByTime(999);
    expect(FakeSocket.all).toHaveLength(1);
    jest.advanceTimersByTime(1);
    FakeSocket.all[1].open();
    expect(FakeSocket.all[1].sent).toHaveLength(1);
  });

  it('asks for a new snapshot after an unreadable frame', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { connection, onFrame } = setup();
    connection.start();
    FakeSocket.all[0].open();
    FakeSocket.all[0].onmessage?.({ data: new ArrayBuffer(2) });
    jest.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1].open();
    FakeSocket.all[1].onmessage?.({ data: encodeFrame({ kind: 'snapshot', feedTime: 1, vehicles: [], removed: [] }) });
    expect(onFrame).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('stays closed once stopped', () => {
    const { connection } = setup();
    connection.start();
    FakeSocket.all[0].onclose?.();
    connection.stop();
    jest.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
