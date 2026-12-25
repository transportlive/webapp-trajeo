import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { periodStart } from '../tools/mock/boards';
import { publish, readZone, roundZone, zoneHistory } from '../tools/mock/statistics';
import { ApiError } from '@/api/client';
import { api } from '@/api';
import { patiently, retryDelay } from '@/api/retry';
import type { WidgetResult } from '@/models/widget';
import type { ZoneHistory } from '@/models/zone';
import { WidgetBlock } from '@/features/board/WidgetBlock';
import { NoFilm } from '@/features/NoFilm';
import { PastLink } from '@/features/PastLink';
import { ZoneResults } from '@/features/ZoneResults';
import { adoptZone, draftKey, startZone, zoneDraft } from '@/features/zone';
import { strings } from '@/i18n';
import { clearResources, useResource } from '@/api/resource';
import { countedText, shareMarks } from '@/lib/stats';
import { errorText } from '@/ui/States';

// Its gestures need native code; what is inside does not.
jest.mock('@/ui/Sheet', () => ({ PeekArea: ({ children }: { children: React.ReactNode }) => children, useSheet: () => ({ close: () => {} }) }));

const at = (iso: string) => Date.parse(iso) / 1000;
const DAY = 86_400;
const now = at('2026-12-23T12:20:00Z');
const zone = { center: { lat: 50.46975, lon: 4.86434 }, radiusMeters: 500, from: at('2026-12-22T11:00:00Z'), to: at('2026-12-23T11:00:00Z') };

const history = (change: Partial<ZoneHistory> = {}): ZoneHistory => ({
  demo: false,
  zone,
  coverage: { from: zone.from, to: zone.to, observedShare: 1 },
  passages: 40,
  medianDelay: 60,
  vehiclesPerHour: Array.from({ length: 24 }, (_, hour) => ({ hour, count: hour === 8 ? 25 : null, medianDelay: hour === 8 ? 60 : null })),
  routes: [{ routeId: 'r', passages: 5, medianDelay: 60, p90Delay: null, onTimeShare: 0.55 }],
  days: [
    { date: '2026-12-22', passages: null, medianDelay: null, observedShare: 1 },
    { date: '2026-12-23', passages: 35, medianDelay: 60, observedShare: 1 },
  ],
  ...change,
});

describe('numbers under the threshold', () => {
  it('are said to be fewer than 5 in the chart, its table, its legend and aloud, never zero', async () => {
    await render(<ZoneResults data={history()} />);
    expect(screen.getByText('Environ 40 passages')).toBeTruthy();
    expect(screen.getAllByText(strings.stats.fewLegend).length).toBe(2);
    const chart = screen.getByLabelText(strings.stats.perHour, { exact: true });
    await fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByText('0 h : moins de 5')).toBeTruthy();
    expect(screen.getByLabelText(strings.stats.perHour).props['aria-valuetext']).toBe('0 h\u00a0: moins de 5');
    await fireEvent.press(screen.getAllByText(strings.stats.showTable)[0]);
    expect(screen.getAllByText('moins de 5')).toHaveLength(23);
    expect(screen.getByText('environ 25 passages')).toBeTruthy();
    expect(screen.queryByText(/(^|\s)0 passage/)).toBeNull();
  });

  it('leave a line without the figures that are missing', async () => {
    await render(<ZoneResults data={history()} />);
    expect(screen.getByText('environ 5 passages · retard médian 1 min · environ 55 % à l’heure')).toBeTruthy();
    await render(<ZoneResults data={history({ routes: [{ routeId: 'r', passages: 5, medianDelay: null, p90Delay: null, onTimeShare: null }] })} />);
    expect(screen.getByText('environ 5 passages, trop peu de mesures pour un retard')).toBeTruthy();
  });

  it('give no chart when the whole zone is under it, and no claim that no bus passed', async () => {
    await render(<ZoneResults data={history({ passages: null, medianDelay: null, routes: [] })} />);
    expect(screen.getByText('Moins de 5 passages')).toBeTruthy();
    expect(screen.getByText(strings.stats.few)).toBeTruthy();
    expect(screen.queryByText(strings.stats.perHour)).toBeNull();
  });

  it('are shown the same way in a block of the dashboard, with the circle that was counted', async () => {
    const result = { id: 'w', type: 'zoneActivity', coverage: { from: zone.from, to: zone.to, observedShare: 1 }, sample: 15, data: { zone, passages: 15, medianDelay: null, hours: history().vehiclesPerHour, days: [] } } as WidgetResult;
    await render(<WidgetBlock widget={{ id: 'w', type: 'zoneActivity', params: { zoneId: 'z' } }} result={result} period="7d" loading={false} />);
    expect(screen.getByText('Environ 15 passages')).toBeTruthy();
    expect(screen.getByText(new RegExp(`^${countedText(zone)}`))).toBeTruthy();
    expect(screen.getByText(strings.stats.fewLegend)).toBeTruthy();
  });
});

describe('circle of the server', () => {
  it('replaces the one of the rider once it is counted, without moving the map', () => {
    startZone({ lat: 50.4689, lon: 4.8634 }, 500, 'saved');
    const asked = draftKey(zoneDraft.get())!;
    const { placed } = zoneDraft.get();
    expect(adoptZone(zone, asked)).toBe('50.46975,4.86434,500');
    expect(zoneDraft.get()).toMatchObject({ center: zone.center, radiusMeters: 500, savedId: 'saved', placed });
    expect(adoptZone(zone, draftKey(zoneDraft.get())!)).toBeNull();
  });
  it('never moves under the finger, nor after another change', () => {
    startZone({ lat: 50.4689, lon: 4.8634 });
    const asked = draftKey(zoneDraft.get())!;
    zoneDraft.set({ dragging: true });
    expect(adoptZone(zone, asked)).toBeNull();
    zoneDraft.set({ dragging: false, radiusMeters: 750 });
    expect(adoptZone(zone, asked)).toBeNull();
    expect(zoneDraft.get().center).toEqual({ lat: 50.4689, lon: 4.8634 });
  });
  it('is described with its own hours, and with the year over a long period', () => {
    expect(countedText(zone)).toBe('Cercle de 500 m, du mardi 22 décembre à 12:00 au mercredi 23 décembre à 12:00.');
    expect(countedText({ ...zone, radiusMeters: 1250, from: at('2025-11-30T23:00:00Z') })).toMatch(/^Cercle de 1,25 km, du 1er décembre 2025 à 00:00/);
  });
});

describe('twelve months', () => {
  it('are named after days of the period, not after the week before it', () => {
    const { marks, ticks } = shareMarks([], at('2025-11-30T23:00:00Z') + DAY * 31, now, false);
    // 1 January 2026 is a Thursday: its week starts in December.
    expect(marks[0].label).toMatch(/1er janv/);
    expect(ticks[0]).toBe('2026-01-01');
  });
});

describe('film', () => {
  afterEach(() => act(() => clearResources('history-range')));
  const link = <PastLink label="Passé" routeId="r" />;
  it.each([['all', true], ['general', true], ['none', false], [undefined, true]] as const)('mode %s: link to the past of a line is %s', async (film, shown) => {
    jest.spyOn(api, 'historyRange').mockResolvedValue({ from: 0, to: 9, stepSeconds: 30, film });
    await render(link);
    await act(async () => {});
    expect(screen.queryByText('Passé') !== null).toBe(shown);
  });
  it('explains itself where a link leads nowhere, and offers the statistics', async () => {
    await render(<NoFilm title="Passé" pending={false} />);
    expect(screen.getByText(strings.past.noFilm)).toBeTruthy();
    expect(screen.getByText(strings.zone.open)).toBeTruthy();
  });
});

describe('busy server', () => {
  const busy = (retryAfter: number | null = null) => new ApiError(503, 'unavailable', '', retryAfter);
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is asked again later and later, never before the time it gave', () => {
    for (const random of [() => 0, () => 0.999]) {
      const waits = [0, 1, 2].map((attempt) => retryDelay(attempt, 5, random));
      expect(waits[0]).toBeGreaterThan(5);
      expect(waits[1]).toBeGreaterThan(waits[0]);
      expect(waits[2]).toBeGreaterThan(waits[1]);
    }
    expect(retryDelay(1, null, () => 0)).not.toBe(retryDelay(1, null, () => 0.9));
  });
  it('gets four requests at most, then the rider is told', async () => {
    const read = jest.fn().mockRejectedValue(busy());
    const failure = patiently(read).catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(read).toHaveBeenCalledTimes(4);
    expect(errorText(await failure)).toBe(strings.errors.busy(null));
    expect(strings.errors.busy(5)).toMatch(/dans 5 secondes/);
  });
  it('answers as soon as it has room', async () => {
    const read = jest.fn().mockRejectedValueOnce(busy(2)).mockResolvedValue('ok');
    const answer = patiently(read);
    await jest.advanceTimersByTimeAsync(1_900);
    expect(read).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1_200);
    expect(await answer).toBe('ok');
  });
  it('is not waited for when it asks for minutes, nor asked again by a page that was left', async () => {
    const long = jest.fn().mockRejectedValue(busy(300));
    await expect(patiently(long)).rejects.toMatchObject({ status: 503 });
    expect(long).toHaveBeenCalledTimes(1);
    const controller = new AbortController();
    const left = jest.fn().mockRejectedValue(busy());
    const failure = patiently(left, controller.signal).catch(() => 'stopped');
    await jest.advanceTimersByTimeAsync(10);
    controller.abort();
    expect(await failure).toBe('stopped');
    await jest.advanceTimersByTimeAsync(60_000);
    expect(left).toHaveBeenCalledTimes(1);
  });
  it('never gets a second request after a 429, not even from a page that refreshes itself', async () => {
    const read = jest.fn().mockRejectedValue(new ApiError(429, 'rate_limited', '', 40));
    const { result } = await renderHook(() => useResource('test/limited', read, { pollMs: 5_000 }));
    await act(async () => void (await jest.advanceTimersByTimeAsync(35_000)));
    expect(read).toHaveBeenCalledTimes(1);
    expect(errorText(result.current.error)).toMatch(/Trop de demandes.*40 secondes/);
    await act(async () => result.current.refresh());
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('says that it is trying again', async () => {
    const read = jest.fn().mockRejectedValueOnce(busy()).mockResolvedValue('ok');
    const { result } = await renderHook(() => useResource('test/busy', read));
    await act(async () => void (await jest.advanceTimersByTimeAsync(10)));
    expect([result.current.waiting, result.current.error]).toEqual([true, null]);
    await act(async () => void (await jest.advanceTimersByTimeAsync(2_000)));
    expect([result.current.waiting, result.current.data]).toEqual([false, 'ok']);
  });
});

describe('development server', () => {
  it('rounds like the real one', () => {
    expect([0, 4, 5, 7, 8, 1537].map(publish)).toEqual([null, null, 5, 5, 10, 1535]);
    const rounded = roundZone({ center: { lat: 50.46893, lon: 4.86341 }, radiusMeters: 537, from: now - DAY, to: now }, now);
    expect(rounded).toEqual({ center: { lat: 50.46975, lon: 4.86434 }, radiusMeters: 500, from: at('2026-12-22T12:00:00Z'), to: at('2026-12-23T12:00:00Z') });
    // Asking for the rounded circle gives the same one: the app does so when it adopts it.
    expect(roundZone(rounded, now)).toEqual(rounded);
    const answer = zoneHistory(readZone({ ...rounded, radiusMeters: 100 }, now, 30 * DAY), now);
    expect(answer.zone!.radiusMeters).toBe(250);
    for (const { count } of answer.vehiclesPerHour) expect(count === null || (count >= 5 && count % 5 === 0)).toBe(true);
  });
  it('starts twelve months on the first of a month, at midnight in Brussels', () => {
    expect(periodStart('12m', now)).toBe(at('2025-11-30T23:00:00Z'));
    expect(periodStart('12m', at('2026-07-15T12:00:00Z'))).toBe(at('2025-06-30T22:00:00Z'));
  });
});
