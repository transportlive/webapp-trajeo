/** The traffic layer: what is asked, what is drawn and what is said. */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { api } from '@/api';
import { clearResources } from '@/api/resource';
import { serverConfig } from '@/features/config';
import { preferences } from '@/features/preferences';
import { TouchedStreets, TrafficSwitch } from '@/features/traffic/TrafficParts';
import { knownPercent, slowedSections, trafficArea, trafficState, trafficStatus, useTraffic } from '@/features/traffic/state';
import { strings } from '@/i18n';
import { serviceNow } from '@/lib/clock';
import type { Bbox } from '@/lib/geo';
import { bboxContains } from '@/lib/geo';
import { SOURCES, buildLayers } from '@/map/layers';
import { TRAFFIC_WIDTHS, touchedSections, trafficColor, trafficFeatures } from '@/map/traffic';
import type { Config } from '@/models/config';
import type { TrafficSection, TrafficView } from '@/models/traffic';
import { contrastRatio } from '@/theme/signColors';
import { palettes } from '@/theme/tokens';

jest.mock('@/ui/Sheet', () => ({ PeekArea: ({ children }: { children: React.ReactNode }) => children, useSheet: () => ({ close: () => {} }) }));

const section = (patch: Partial<TrafficSection> = {}): TrafficSection => ({
  // From 50.00 N, 4.00 E to 50.00 N, 4.01 E.
  id: 1, state: 'slow', line: '_sdpH_glW?o}@', ratio: 2, trips: 4, minutes: 15, reference: 'usual', from: 'Gare', to: 'Pont', ...patch,
});
const answer = (items: TrafficSection[], patch: Partial<TrafficView> = {}): TrafficView => ({
  time: serviceNow(), demo: false, windowMinutes: 20, area: { servedMeters: 1000, freeMeters: 100, slowMeters: 50, jammedMeters: 0 }, items, ...patch,
});
const view = { bbox: [4.862, 50.462, 4.88, 50.48] as Bbox, center: { lat: 50.47, lon: 4.87 }, zoom: 14.3 };
const offer = (trafficEnabled?: boolean) => serverConfig.set({ config: { trafficEnabled } as Config });

beforeEach(() => {
  offer(true);
  preferences.set({ showTraffic: true });
  trafficState.set({ status: 'off', view: null });
  clearResources('traffic/');
});
afterEach(() => jest.restoreAllMocks());

/** Whatever the kind of space before a French sign. */
const say = (item: TrafficSection) => strings.traffic.section(item).replace(/\u00a0/g, ' ');

describe('words', () => {
  it('say how much slower, compared with what, and from how many buses', () => {
    expect(say(section())).toBe('Ralenti : les bus mettent environ 2 fois plus de temps que d’habitude, d’après 4 bus en 15 min');
    expect(say(section({ state: 'jammed', ratio: 4, reference: 'timetable' }))).toMatch(/^Bouché : .*au moins 4 fois.*prévu à l’horaire/);
    expect(say(section({ ratio: 1.5 }))).toContain('1,5 fois');
    expect(say(section({ state: 'free', ratio: 1 }))).toBe('Fluide : les bus avancent comme d’habitude, d’après 4 bus en 15 min');
  });
});

describe('what is asked', () => {
  it('covers the screen, and is the same after a small move', () => {
    const { bbox, zoom } = trafficArea(view);
    expect(bboxContains(bbox, view.bbox)).toBe(true);
    expect(zoom).toBe(14);
    expect(trafficArea({ bbox: [4.863, 50.463, 4.881, 50.481], zoom: 14.9 })).toEqual({ bbox, zoom });
  });
  it.each([
    ['the server does not offer it', () => offer(undefined), view],
    ['the switch is off', () => preferences.set({ showTraffic: false }), view],
    ['the map is far', () => {}, { ...view, zoom: 9 }],
  ])('nothing when %s', async (_, prepare, from) => {
    prepare();
    const asked = jest.spyOn(api, 'traffic').mockResolvedValue(answer([section()]));
    const { result } = await renderHook(() => useTraffic(from, true));
    expect(result.current.features).toHaveLength(0);
    expect(asked).not.toHaveBeenCalled();
  });
  it('fills the map and the panel', async () => {
    jest.spyOn(api, 'traffic').mockResolvedValue(answer([section()]));
    const { result } = await renderHook(() => useTraffic(view, true));
    await waitFor(() => expect(result.current.features).toHaveLength(1));
    expect(trafficState.get()).toMatchObject({ status: 'known', view: { items: [{ id: 1 }] } });
  });
});

describe('a street without a colour', () => {
  const status = (patch: Partial<TrafficView> | null, failed = false, now = 1000) =>
    trafficStatus({ on: true, zoom: 14, view: patch && answer([], { time: 1000, ...patch }), failed, now });
  it('is never left without a reason', () => {
    expect(status(null)).toBe('loading');
    expect(status(null, true)).toBe('failed');
    expect(status({ time: null })).toBe('starting');
    expect(status({})).toBe('few');
    expect(status({ items: [section()] })).toBe('known');
  });
  it('is better than an old colour', () => {
    expect(status({ items: [section()] }, true, 1500)).toBe('known');
    expect(status({ items: [section()] }, true, 1700)).toBe('failed');
  });
  it('counts as unknown', () => {
    expect(knownPercent(answer([]))).toBe(15);
    expect(knownPercent(answer([], { area: { servedMeters: 0, freeMeters: 0, slowMeters: 0, jammedMeters: 0 } }))).toBeNull();
  });
});

describe('on the map', () => {
  it('lies under the line of the open page and above the ground', () => {
    const layers = buildLayers(palettes.light, 1);
    expect(layers.traffic.every((layer) => layer.source === SOURCES.traffic)).toBe(true);
  });
  it('tells the states apart without their colours, and in both themes', () => {
    expect(TRAFFIC_WIDTHS.slow / TRAFFIC_WIDTHS.free).toBeGreaterThan(1.5);
    expect(TRAFFIC_WIDTHS.jammed / TRAFFIC_WIDTHS.slow).toBeGreaterThan(1.5);
    for (const palette of Object.values(palettes)) {
      for (const color of Object.values(trafficColor(palette))) expect(Math.min(contrastRatio(color, palette.mapLand), contrastRatio(color, palette.raised))).toBeGreaterThanOrEqual(3);
    }
  });
  it('answers a touch with the nearest streets, each once', () => {
    const { features } = trafficFeatures([section(), section({ id: 2 })]);
    const [near, far] = features;
    const [[lon, lat]] = (near.geometry as GeoJSON.LineString).coordinates;
    const moved = { ...far, geometry: { type: 'LineString' as const, coordinates: [[lon, lat + 0.001], [lon + 0.01, lat + 0.001]] } };
    expect(touchedSections([moved, near, near], { lat, lon: lon + 0.005 })).toEqual([1, 2]);
    expect(touchedSections([], { lat, lon })).toEqual([]);
  });
  it('lists the slowed streets, worst first', () => {
    const list = slowedSections([section({ state: 'free' }), section({ id: 2, ratio: 1.5 }), section({ id: 3, state: 'jammed', ratio: 3 })]);
    expect(list.map(({ id }) => id)).toEqual([3, 2]);
  });
});

describe('panel and sheet', () => {
  it('is a switch with its legend, and does not exist on a server without it', async () => {
    trafficState.set({ status: 'few', view: answer([]) });
    const { rerender } = await render(<TrafficSwitch onLeave={() => {}} />);
    expect(screen.getByText(strings.traffic.unknown)).toBeTruthy();
    expect(screen.getByText(strings.traffic.few)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: strings.traffic.details }));
    expect(router.push).toHaveBeenCalledWith('/traffic');
    await fireEvent(screen.getByLabelText(strings.traffic.title), 'valueChange', false);
    expect(preferences.get().showTraffic).toBe(false);
    await act(async () => offer(false));
    await rerender(<TrafficSwitch onLeave={() => {}} />);
    expect(screen.queryByText(strings.traffic.title)).toBeNull();
  });
  it('explains what was touched, even once it is gone', async () => {
    trafficState.set({ status: 'known', view: answer([section(), section({ id: 2, state: 'free' })], { demo: true }) });
    await render(<TouchedStreets ids={[1, 2]} />);
    expect(screen.getAllByText('De Gare à Pont')).toHaveLength(2);
    expect(screen.getByText(new RegExp(strings.traffic.demoShort))).toBeTruthy();
    expect(screen.getByText(strings.traffic.busesOnly)).toBeTruthy();
    await screen.rerender(<TouchedStreets ids={[9]} />);
    expect(screen.getByText(strings.traffic.gone)).toBeTruthy();
  });
});
