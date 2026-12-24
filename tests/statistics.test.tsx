import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { clearResources } from '@/api/resource';
import { carriers } from '@/features/carriers';
import { StatisticsPage } from '@/features/statistics/StatisticsPage';
import { strings } from '@/i18n';
import { compare, firstPeriod, formatShare, observedText, partsOf, periodDates, periodName, periodShortName, unitOf } from '@/lib/statistics';
import type { Carrier } from '@/models/carrier';
import type { LineRanking, PeriodFigures, StatisticsRange, StatisticsReport } from '@/models/statistics';
import { networkStatisticsRoutes } from '../tools/mock/networkStatistics';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), setParams: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));

const texts = strings.statistics;
const figures: PeriodFigures = {
  trips: 12_345, onTimeShare: 0.784, medianDelay: 80, p90Delay: 420, cancelled: 150, cancelledShare: 0.012, observedShare: 0.98, observedDays: 30, workingDays: 22, carriers: ['red'],
};
const month = (id: string, until: string | null = null) => ({ id, unit: 'month' as const, from: `${id}-01`, to: `${id}-31`, until, complete: until === null });
const units = { day: '2028-03-31', week: '2028-W13', month: '2028-03', year: '2028' };
const report: StatisticsReport = {
  demo: false,
  period: month('2028-03'),
  navigation: { previous: '2028-02', next: null, units },
  figures,
  parts: [{ period: '2028-03-01', figures }, { period: '2028-03-02', figures: null }, { period: '2028-03-03', figures: { ...figures, observedShare: 0.5 } }],
  hours: [{ ...figures, hour: 8 }],
  previous: { period: month('2028-02'), figures: { ...figures, onTimeShare: 0.8 }, caveats: ['coverage'] },
  years: [
    { period: month('2028-03'), figures, caveats: [] },
    { period: month('2027-03'), figures: { ...figures, onTimeShare: 0.734 }, caveats: [] },
    { period: month('2026-03'), figures: null, caveats: [] },
  ],
};
const range: StatisticsRange = { demo: false, from: '2026-04-01', to: '2028-03-31', collecting: true, latest: units, carriers: [] };
const ranking: LineRanking = {
  demo: false, period: month('2028-03'), minimumTrips: 100, ranked: 1, tooSmall: 3,
  items: [{ ...figures, routeId: 'red:9', carrierId: 'red', kind: 'bus', shortName: '9', longName: 'Gare - Parc' }],
};
const carrier = (id: string, delays: boolean) =>
  ({ id, name: `Carrier ${id}`, shortName: id.toUpperCase(), color: null, textColor: null, kinds: ['bus'], available: true, capabilities: { delays } }) as unknown as Carrier;

beforeEach(() => {
  clearResources('');
  const items = [carrier('red', true), carrier('blue', false)];
  carriers.set({ items, byId: new Map(items.map((item) => [item.id, item])) });
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.spyOn(api, 'statisticsRange').mockResolvedValue(range);
  jest.spyOn(api, 'networkStatistics').mockImplementation((id) => Promise.resolve({ ...report, period: month(id) }));
  jest.spyOn(api, 'lineRanking').mockResolvedValue(ranking);
});
afterEach(() => jest.restoreAllMocks());

describe('names of periods', () => {
  it('reads and writes each unit', () => {
    expect(['2027', '2027-W03', '2027-03', '2027-03-01', 'x', '2027-3'].map(unitOf)).toEqual(['year', 'week', 'month', 'day', null, null]);
    expect(periodName('2027-03-01')).toBe('Lundi 1er mars 2027');
    expect([periodName('2026-W53'), periodName('2027-03'), periodName('2027')]).toEqual(['Semaine 53 de 2026', 'Mars 2027', '2027']);
    expect(periodShortName('2027-03')).toMatch(/^Mars 2027$/);
    expect(periodDates({ id: '2026-W53', unit: 'week', from: '2026-12-28', to: '2027-01-03', until: null, complete: true })).toBe(texts.dates('28 décembre', '3 janvier'));
    expect(periodDates(month('2027-03', '2027-03-10'))).toBe(texts.until('10 mars'));
  });
  it('begins with a period that the history can fill', () => {
    expect(firstPeriod({ ...range, from: '2028-03-30' })).toBe(units.day);
    expect(firstPeriod({ ...range, from: '2028-03-15' })).toBe(units.week);
    expect(firstPeriod(range)).toBe(units.month);
    expect(firstPeriod({ ...range, from: null, to: null, latest: null })).toBeNull();
  });
});

describe('comparison', () => {
  const [, before] = report.years;
  it('gives the difference in points', () => {
    expect(compare(figures, before)).toEqual({ difference: texts.worse('5 points'), warning: null });
    expect(compare(figures, { ...before, figures: { ...figures, onTimeShare: 0.787 } }).difference).toBe(texts.same);
  });
  it('gives none when the periods are not alike', () => {
    for (const caveat of ['coverage', 'carriers', 'sample', 'a new one'] as const) {
      const verdict = compare(figures, { ...before, caveats: [caveat as 'sample'] });
      expect(verdict.difference).toBeNull();
      expect(verdict.warning).toMatch(/Pas comparable/);
    }
    const days = compare(figures, { ...before, caveats: ['days'] });
    expect(days.difference).toBe(texts.worse('5 points'));
    expect(days.warning).toContain(texts.caveats.days);
  });
  it('never rounds an incomplete observation up to a whole one', () => {
    expect(observedText({ ...figures, observedShare: 0.994 })).toContain('99\u00a0%');
    expect(observedText({ ...figures, observedShare: 0.004 })).toContain(texts.lessThanOne);
  });
});

describe('parts', () => {
  it('tells holes, incomplete days and days to come apart', () => {
    const { marks } = partsOf([...report.parts, { period: '2028-03-04', figures: null }], month('2028-03', '2028-03-03'));
    expect(marks.map(({ missing, partial }) => [missing, partial])).toEqual([[false, undefined], [true, undefined], [false, 0.5]]);
  });
});

describe('page', () => {
  it('shows the figures, the years and the lines', async () => {
    await render(<StatisticsPage />);
    expect((await screen.findAllByText('Mars 2028')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatShare(0.784)).length).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(texts.noDelays('BLUE', false).replace(/[.]/g, '\\.').replace(/\u00a0/g, ' ')))).toBeTruthy();
    expect(screen.getByText(new RegExp(texts.incomparable(texts.caveats.coverage).replace(/[.]/g, '\\.').replace(/\u00a0/g, ' ')))).toBeTruthy();
    const line = await screen.findByLabelText(/Gare - Parc/);
    await fireEvent.press(line);
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ params: { routeId: 'red:9', period: '2028-03' } }));
    await fireEvent.press(screen.getByLabelText(texts.goTo(texts.previous, 'Février 2028')));
    expect(router.setParams).toHaveBeenCalledWith({ period: '2028-02' });
  });

  it('lays another year over the charts and takes it off', async () => {
    await render(<StatisticsPage />);
    await fireEvent.press(await screen.findByLabelText(/^Mars 2027/));
    await waitFor(() => expect(api.networkStatistics).toHaveBeenCalledWith('2027-03', expect.anything(), expect.anything()));
    expect(screen.getByLabelText(/^Mars 2027.*superposée/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(texts.compareStop));
    expect(screen.queryByLabelText(/superposée/)).toBeNull();
    // Nothing was observed then: there is nothing to lay over.
    expect(screen.getByLabelText(/^Mars 2026/).props.accessibilityRole).toBeUndefined();
  });

  it('says what happens on the first day', async () => {
    jest.spyOn(api, 'statisticsRange').mockResolvedValue({ ...range, from: null, to: null, latest: null });
    jest.spyOn(api, 'stats').mockResolvedValue({ measured: 200, onTime: 150 } as Awaited<ReturnType<typeof api.stats>>);
    await render(<StatisticsPage />);
    expect(await screen.findByText(texts.firstDayTitle)).toBeTruthy();
    expect(await screen.findByText(texts.nowText(75, 200))).toBeTruthy();
    expect(api.networkStatistics).not.toHaveBeenCalled();
  });

  it('explains a carrier without delays, an unknown line and an old server', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ carrier: 'blue' });
    jest.spyOn(api, 'networkStatistics').mockResolvedValue({ ...report, figures: null });
    const page = await render(<StatisticsPage />);
    expect(await screen.findByText(texts.carrierWithoutDelays('Carrier blue'))).toBeTruthy();
    await page.unmount();
    jest.spyOn(api, 'lineStatistics').mockRejectedValue(new ApiError(404, 'not_found', ''));
    const line = await render(<StatisticsPage routeId="red:0" />);
    expect(await screen.findByText(texts.unknownLine)).toBeTruthy();
    await line.unmount();
    clearResources('');
    jest.spyOn(api, 'statisticsRange').mockRejectedValue(new ApiError(404, 'not_found', ''));
    await render(<StatisticsPage />);
    expect(await screen.findByText(texts.unsupported)).toBeTruthy();
  });

  it('marks a demonstration', async () => {
    jest.spyOn(api, 'statisticsRange').mockResolvedValue({ ...range, demo: true });
    await render(<StatisticsPage />);
    expect(await screen.findByText(texts.demo)).toBeTruthy();
  });
});

describe('development server', () => {
  const ask = async (path: string) => {
    const url = new URL(path, 'http://x');
    const parts = url.pathname.split('/').slice(1).map(decodeURIComponent);
    return (await networkStatisticsRoutes({ request: { method: 'GET' } as never, key: '', path: parts, params: url.searchParams }))?.json;
  };
  it('answers each unit like the real one', async () => {
    const { latest } = (await ask('/v1/statistics/range')) as StatisticsRange;
    for (const period of Object.values(latest!)) {
      const found = (await ask(`/v1/statistics/network?period=${period}`)) as StatisticsReport;
      expect(found.period.id).toBe(period);
      expect(found.years.map((item) => item.period.id)).toContain(period);
    }
    const week = (await ask('/v1/statistics/network?period=2026-W53')) as StatisticsReport;
    expect([week.period.from, week.period.to]).toEqual(['2026-12-28', '2027-01-03']);
    await expect(ask('/v1/statistics/network?period=2027-W53')).rejects.toThrow();
    await expect(ask('/v1/statistics/network?period=2027-02-30')).rejects.toThrow();
  });
});
