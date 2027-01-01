import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import BoardScreen from '@/app/boards/[id]';
import BoardsScreen from '@/app/boards/index';
import { DisplayBoard } from '@/features/displays/DisplayBoard';
import { contentOf, draftOf, emptyDraft } from '@/features/displays/draft';
import { useDisplay } from '@/features/displays/useDisplay';
import { picked } from '@/features/picker';
import { strings } from '@/i18n';
import { columnsFor, departuresAt, displayLink, frameFor, isReloadTime, namedStops, nextQuestion, readSecret, trustOf } from '@/lib/display';
import type { Board, BoardData, ShownBoard } from '@/models/board';
import type { Departure } from '@/models/departure';
import type { Route } from '@/models/route';
import type { AccountKind, User } from '@/models/user';
import { Txt } from '@/ui/Txt';

let mockParams: Record<string, string> = {};
jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
}));

const texts = strings.screens;
const SECRET = `dsp_${'x'.repeat(43)}`;
const NOW = 1_798_110_000;
const ROUTE = { id: 'tec:1', shortName: '4', longName: 'Namur - Jambes', color: '123456', textColor: 'FFFFFF', kind: 'bus', carrierId: 'tec' } as Route;
const departure = (over: Partial<Departure>): Departure =>
  ({ routeId: 'tec:1', carrierId: 'tec', tripId: 't', headsign: 'Jambes', scheduled: NOW + 300, expected: NOW + 420, cancelled: false, live: true, vehicleHandle: null, platform: null, source: 'computed', stopId: 's1', ...over }) as Departure;
const DATA: BoardData = { type: 'departures', time: NOW, feedTime: NOW, demo: false, silentCarriers: [], missing: 0, lines: [ROUTE], stops: [{ id: 's1', name: 'Namur Gare', distanceMeters: null }], departures: [departure({}), departure({ tripId: 'u', headsign: 'Wépion', cancelled: true, expected: null, live: false })] };
const BOARD: Board = { id: 'b1', name: 'Vitrine', content: { type: 'departures', place: { type: 'stops', stopIds: ['s1'] }, routeIds: [], kinds: [], theme: 'auto', language: 'nl' }, createdAt: NOW, updatedAt: NOW, link: null, televisions: [] };
const signIn = (kind: AccountKind) => session.set({ status: 'signedIn', user: { id: 'u', role: 'user', kind } as User });

beforeEach(() => {
  mockParams = {};
  jest.spyOn(api, 'stop').mockResolvedValue({ feedTime: NOW, stop: { id: 's1', name: 'Namur Gare' }, platforms: [], routes: [], alerts: [] } as never);
  jest.spyOn(api, 'previewBoard').mockResolvedValue({ data: DATA });
});
afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    clearResources('');
  });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('link of a screen', () => {
  it('carries its secret after the "#", where no server reads it', () => {
    const url = new URL(displayLink('https://x.test', SECRET));
    expect(url.pathname + url.search).toBe('/display');
    expect(readSecret(url.hash)).toBe(SECRET);
    for (const bad of [undefined, '', '#', '#dsp_short', `#trj_${'x'.repeat(43)}`, `#${SECRET}x`]) expect(readSecret(bad)).toBeNull();
  });
});

describe('without the network', () => {
  it('trusts the expected times for five minutes, then only the timetable', () => {
    expect([30, 61, 301].map(trustOf)).toEqual(['fresh', 'old', 'timetable']);
    const late = departure({ scheduled: NOW - 60, expected: NOW + 200 });
    expect(departuresAt([late], NOW, 'old')).toHaveLength(1);
    expect(departuresAt([late], NOW, 'timetable')).toHaveLength(0);
    expect(departuresAt([departure({})], NOW, 'timetable')[0]).toMatchObject({ expected: null, live: false });
    expect(departuresAt([departure({ cancelled: true })], NOW, 'timetable')[0].cancelled).toBe(true);
  });
  it('asks less and less often, never at the same moment as the others', () => {
    const middle = () => 0.5;
    expect([0, 1, 2, 3, 4, 9].map((failures) => nextQuestion(failures, null, middle))).toEqual([15, 15, 30, 60, 120, 120].map((value) => expect.closeTo(value, 5)));
    expect(nextQuestion(1, 300, middle)).toBeCloseTo(300);
    expect(nextQuestion(0, null, () => 0)).toBeLessThan(nextQuestion(0, null, () => 1));
  });
  it('is loaded again at night, and not the first night after an hour', () => {
    expect(isReloadTime(NOW - 3600, NOW, 3)).toBe(false);
    expect(isReloadTime(NOW - 86_400, NOW, 12)).toBe(false);
    expect(isReloadTime(NOW - 86_400, NOW, 3)).toBe(true);
  });
});

describe('drawing', () => {
  it('grows with the screen, and turns with it', () => {
    expect(frameFor(1920, 1080)).toEqual({ unit: 1, portrait: false });
    expect(frameFor(3840, 2160).unit).toBe(2);
    expect(frameFor(1080, 1920)).toEqual({ unit: 1, portrait: true });
    expect([1, 4, 7].map((tiles) => columnsFor(tiles, frameFor(1920, 1080)))).toEqual([1, 2, 3]);
  });
  it('names the stops only when there are several', () => {
    expect(namedStops(DATA).size).toBe(0);
    expect(namedStops({ ...DATA, stops: [...DATA.stops, { id: 's2', name: 'Namur Église', distanceMeters: null }] }).size).toBe(2);
  });
  it('says cancelled in words, and that the data is old', async () => {
    const board: ShownBoard = { name: 'Vitrine', theme: 'light', data: DATA };
    const { rerender } = await render(<DisplayBoard board={board} width={1920} height={1080} now={NOW + 5} />);
    expect(screen.getByText('Vitrine')).toBeTruthy();
    expect(screen.getByText(/Jambes/)).toBeTruthy();
    expect(screen.getByText(strings.display.cancelled)).toBeTruthy();
    expect(screen.queryByText(/Sans réseau/)).toBeNull();
    await rerender(<DisplayBoard board={board} width={1920} height={1080} now={NOW + 90} />);
    expect(screen.getByText(/Sans réseau : données de/)).toBeTruthy();
    await rerender(<DisplayBoard board={board} width={1920} height={1080} now={NOW + 310} />);
    expect(screen.getByText(/horaires prévus, sans temps réel/)).toBeTruthy();
  });
});

describe('questions of a screen', () => {
  function Probe() {
    const { board, ended, failed } = useDisplay(SECRET);
    return <Txt>{JSON.stringify([board?.name ?? null, ended, failed])}</Txt>;
  }
  it('keeps the last answer when the network is lost, and one timer whatever the days', async () => {
    jest.useFakeTimers();
    const ask = jest.spyOn(api, 'display').mockResolvedValue({ name: 'Vitrine', theme: 'auto', data: DATA });
    const { unmount } = await render(<Probe />);
    await act(async () => jest.advanceTimersByTimeAsync(10));
    expect(screen.getByText('["Vitrine",false,false]')).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(3600_000));
    expect(ask.mock.calls.length).toBeGreaterThan(180);
    // Its own, and at most one of React.
    expect(jest.getTimerCount()).toBeLessThanOrEqual(2);
    await act(async () => jest.advanceTimersByTimeAsync(24 * 3600_000));
    expect(jest.getTimerCount()).toBeLessThanOrEqual(2);
    ask.mockRejectedValue(new ApiError(0, 'network', ''));
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText('["Vitrine",false,true]')).toBeTruthy();
    await unmount();
    const asked = ask.mock.calls.length;
    await jest.advanceTimersByTimeAsync(600_000);
    expect(ask.mock.calls.length).toBe(asked);
  });
  it('shows nothing more once the link is cut', async () => {
    jest.useFakeTimers();
    const ask = jest.spyOn(api, 'display').mockResolvedValue({ name: 'Vitrine', theme: 'auto', data: DATA });
    await render(<Probe />);
    await act(async () => jest.advanceTimersByTimeAsync(10));
    ask.mockRejectedValue(new ApiError(401, 'link_ended', ''));
    await act(async () => jest.advanceTimersByTimeAsync(20_000));
    expect(screen.getByText('[null,true,false]')).toBeTruthy();
  });
});

describe('form', () => {
  it('sends nothing before there is something to show', () => {
    expect(contentOf(emptyDraft('departures'))).toBeNull();
    expect(contentOf(emptyDraft('watch'))).toBeNull();
    expect(contentOf({ ...emptyDraft('watch'), carriers: ['tec'] })).toMatchObject({ type: 'watch', carriers: ['tec'], area: null });
    expect(contentOf({ ...emptyDraft('departures'), where: 'area', stopIds: ['s1'] })).toBeNull();
  });
  it('gives back what it was given', () => {
    const area = { name: 'Dépôt', lat: 50.4, lon: 4.8, radiusMeters: 500 };
    const contents = [BOARD.content, { ...BOARD.content, place: { type: 'area' as const, ...area } }, { type: 'watch' as const, carriers: ['tec'], routeIds: ['tec:1'], stopIds: [], area, widgets: ['alerts' as const], theme: 'dark' as const, language: 'turns' as const }];
    for (const content of contents) expect(contentOf(draftOf('x', content as Board['content']))).toEqual(content);
  });
  it('creates a board from the stop that was picked', async () => {
    signIn('merchant');
    mockParams = { id: 'new' };
    const create = jest.spyOn(api, 'createBoard').mockResolvedValue(BOARD);
    await render(<BoardScreen />);
    expect(screen.getByRole('button', { name: texts.create })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(texts.name), 'Vitrine');
    await act(async () => picked.set({ stop: { id: 's1', name: 'Namur Gare' } as never }));
    expect(await screen.findByText('Namur Gare')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Nederlands' }));
    await fireEvent.press(screen.getByRole('button', { name: texts.create }));
    expect(create).toHaveBeenCalledWith({ name: 'Vitrine', content: BOARD.content });
  });
  it('shows the link once, and cuts it', async () => {
    signIn('merchant');
    mockParams = { id: 'b1' };
    const read = jest.spyOn(api, 'board').mockResolvedValue(BOARD);
    const link = { createdAt: NOW, lastUsedDate: null, on: false };
    jest.spyOn(api, 'makeBoardLink').mockResolvedValue({ secret: SECRET, board: { ...BOARD, link } });
    const cut = jest.spyOn(api, 'revokeBoardLink').mockResolvedValue(undefined);
    const { unmount } = await render(<BoardScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: texts.makeLink }));
    expect(await screen.findByText(new RegExp(`/display#${SECRET}$`))).toBeTruthy();
    await unmount();
    read.mockResolvedValue({ ...BOARD, link });
    await render(<BoardScreen />);
    await screen.findByRole('button', { name: texts.renewLink });
    expect(screen.queryByText(new RegExp(SECRET))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: texts.revokeLink }));
    expect(cut).toHaveBeenCalledWith('b1');
    expect(await screen.findByText(texts.revoked)).toBeTruthy();
  });
});

describe('who has screens', () => {
  it.each(['user', 'admin'] as const)('not a %s', async (kind) => {
    signIn(kind);
    jest.spyOn(api, 'boards').mockResolvedValue({ items: [], limit: 0 });
    await render(<BoardsScreen />);
    expect(screen.getByText(texts.forOwners)).toBeTruthy();
    expect(screen.queryByRole('button', { name: texts.newDepartures })).toBeNull();
  });
  it('a merchant has departures, an administration has watches too', async () => {
    jest.spyOn(api, 'boards').mockResolvedValue({ items: [BOARD], limit: 5 });
    signIn('merchant');
    await render(<BoardsScreen />);
    expect(await screen.findByRole('button', { name: texts.newDepartures })).toBeTruthy();
    expect(screen.queryByRole('button', { name: texts.newWatch })).toBeNull();
    await act(async () => signIn('administration'));
    expect(await screen.findByRole('button', { name: texts.newWatch })).toBeTruthy();
  });
  it('a merchant does not open the form of a watch by its address', async () => {
    signIn('merchant');
    mockParams = { id: 'new', type: 'watch' };
    await render(<BoardScreen />);
    expect(screen.getByText(texts.forOwners)).toBeTruthy();
  });
});
