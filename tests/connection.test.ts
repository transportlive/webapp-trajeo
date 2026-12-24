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

  it('takes the whole area at once for a view of the country, and nothing more while it moves', () => {
    FakeSocket.all = [];
    const createSocket = () => new FakeSocket() as unknown as WebSocket;
    const connection = new LiveConnection({ url: 'ws://x', bounds: () => [2, 49, 6, 52], onFrame: jest.fn(), onState: jest.fn(), createSocket });
    connection.start();
    const [socket] = FakeSocket.all;
    socket.open();
    const look = (bbox: Bbox) => {
      connection.setView(bbox);
      jest.advanceTimersByTime(400);
      return socket.sent.length;
    };
    expect(look([3, 49, 5, 52])).toBe(1);
    const [west, south, east, north] = (JSON.parse(socket.sent[0]) as { bbox: Bbox }).bbox;
    expect(west <= 2 && south <= 49 && east >= 6 && north >= 52).toBe(true);
    // Far over the border, where nothing runs.
    expect(look([5, 50, 9, 54])).toBe(1);
    expect(look([0, 47, 3, 50])).toBe(1);
    // A town is asked for alone.
    expect(look([4.3, 50.8, 4.4, 50.9])).toBe(2);
    expect((JSON.parse(socket.sent[1]) as { bbox: Bbox }).bbox[0]).toBeGreaterThan(4);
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

  it('does not take an error of the app for a bad frame', () => {
    const { connection, onFrame } = setup();
    onFrame.mockImplementation(() => {
      throw new Error('bug in the map');
    });
    connection.start();
    FakeSocket.all[0].open();
    const data = encodeFrame({ kind: 'snapshot', feedTime: 1, vehicles: [], removed: [] });
    expect(() => FakeSocket.all[0].onmessage?.({ data })).toThrow('bug in the map');
    jest.advanceTimersByTime(10_000);
    expect(FakeSocket.all).toHaveLength(1);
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

describe('connection refused for going too fast', () => {
  it('waits longer than after a plain cut', () => {
    const sockets: { onclose: ((event: { code: number }) => void) | null; close: () => void }[] = [];
    const createSocket = () => {
      sockets.push({ onclose: null, close: () => {} });
      return sockets[sockets.length - 1] as unknown as WebSocket;
    };
    const connection = new LiveConnection({ url: 'ws://x', onFrame: jest.fn(), onState: jest.fn(), random: () => 1, createSocket });
    connection.start();
    sockets[0].onclose!({ code: 1006 });
    jest.advanceTimersByTime(1_100);
    expect(sockets).toHaveLength(2);
    sockets[1].onclose!({ code: 1008 });
    jest.advanceTimersByTime(14_000);
    expect(sockets).toHaveLength(2);
    jest.advanceTimersByTime(4_000);
    expect(sockets).toHaveLength(3);
    connection.stop();
  });
});
