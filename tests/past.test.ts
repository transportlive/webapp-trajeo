import { encodeHistory } from '../tools/mock/frames';
import { api } from '@/api';
import { NetworkError } from '@/api/client';
import { mapDriver } from '@/features/mapDriver';
import { pastPlayer, pastState } from '@/features/past';
import type { HistoryRange } from '@/models/history';

const RANGE: HistoryRange = { from: 0, to: 9000, stepSeconds: 30 };
/** Twenty minutes of recording, one frame every 30 s. */
const block = (from: number) =>
  encodeHistory(Array.from({ length: 21 }, (_, i) => ({ kind: 'snapshot' as const, feedTime: from + i * 30, vehicles: [], removed: [] }))) as unknown as ArrayBuffer;
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  pastPlayer.close();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('a recording that opens slowly', () => {
  const ranges: ((range: HistoryRange) => void)[] = [];
  beforeEach(() => {
    ranges.length = 0;
    jest.spyOn(api, 'historyRange').mockImplementation(() => new Promise((resolve) => ranges.push(resolve)));
    jest.spyOn(api, 'history').mockImplementation(async (from) => block(from));
  });

  it('never replaces the live map once the page was left', async () => {
    const show = jest.spyOn(mapDriver, 'showPast');
    const replay = jest.spyOn(mapDriver, 'replay');
    void pastPlayer.open(null, null, 100);
    pastPlayer.close();
    ranges[0](RANGE);
    await jest.advanceTimersByTimeAsync(1000);
    expect(replay).not.toHaveBeenCalled();
    expect(show.mock.lastCall).toEqual([null, false]);
    expect(pastState.get()).toMatchObject({ range: null, at: null, loading: false });
  });

  it('gives way to the one that was opened after it', async () => {
    void pastPlayer.open(null, 'line', 100);
    void pastPlayer.open(null, null, 700);
    ranges[1](RANGE);
    await settle();
    ranges[0]({ ...RANGE, to: 200 });
    await settle();
    expect(pastState.get()).toMatchObject({ range: RANGE, at: 700 });
  });
});

describe('the block loaded in advance', () => {
  const open = async (at: number) => {
    jest.spyOn(api, 'historyRange').mockResolvedValue(RANGE);
    void pastPlayer.open(null, null, at);
    await jest.advanceTimersByTimeAsync(300);
    pastPlayer.setSpeed(10);
    pastPlayer.play();
  };

  it('may fail while the film goes on, and is asked again when its turn comes', async () => {
    let refused = 0;
    const history = jest.spyOn(api, 'history').mockImplementation(async (from) => {
      if (from === 600 && refused++ === 0) throw new NetworkError('cut');
      return block(from);
    });
    await open(550);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(pastState.get()).toMatchObject({ playing: true, error: null });
    // Once in advance, not at each step of the clock.
    expect(history.mock.calls.map(([from]) => from)).toEqual([0, 600]);
    await jest.advanceTimersByTimeAsync(6_000);
    expect(history.mock.calls.map(([from]) => from)).toEqual([0, 600, 600]);
    expect(pastState.get()).toMatchObject({ playing: true, error: null });
    expect(pastState.get().at).toBeGreaterThan(600);
  });

  it('stops the film when it is still missing at that moment', async () => {
    jest.spyOn(api, 'history').mockImplementation(async (from) => {
      if (from === 600) throw new NetworkError('cut');
      return block(from);
    });
    await open(550);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(pastState.get()).toMatchObject({ playing: false, loading: false });
    expect(pastState.get().error).toBeInstanceOf(NetworkError);
  });
});

describe('a block', () => {
  it('is asked with one frame of the next one', async () => {
    jest.spyOn(api, 'historyRange').mockResolvedValue(RANGE);
    const history = jest.spyOn(api, 'history').mockImplementation(async (from) => block(from));
    const replay = jest.spyOn(mapDriver, 'replay');
    void pastPlayer.open(null, null, 1015);
    await jest.advanceTimersByTimeAsync(300);
    expect(history.mock.calls[0].slice(0, 2)).toEqual([600, 1230]);
    expect(replay.mock.lastCall!.slice(2)).toEqual([1015, null]);
  });
});
