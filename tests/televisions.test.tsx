import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { ApiError, NetworkError } from '@/api/client';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import ConnectScreen from '@/app/boards/connect';
import { TelevisionsPart } from '@/features/displays/TelevisionsPart';
import { kept, leaveBoard, useTelevision } from '@/features/displays/useTelevision';
import { strings } from '@/i18n';
import { groupsOf, isCode, readCode } from '@/lib/televisionCode';
import type { Board, ShownBoard } from '@/models/board';
import type { Television } from '@/models/television';
import type { AccountKind, User } from '@/models/user';
import { Txt } from '@/ui/Txt';

let mockParams: Record<string, string> = {};
jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), dismissTo: jest.fn() }, useLocalSearchParams: () => mockParams }));

const texts = strings.televisions;
const NOW = 1_798_110_000;
const TELEVISION: Television = { id: 't1', name: 'Vitrine', createdAt: NOW, lastUsedDate: '2026-12-24', on: false };
const BOARD: Board = { id: 'b1', name: 'Boulangerie', content: { type: 'departures', place: { type: 'stops', stopIds: ['s1'] }, routeIds: [], kinds: [], theme: 'auto' }, createdAt: NOW, updatedAt: NOW, link: null, televisions: [TELEVISION, { ...TELEVISION, id: 't2', name: 'Comptoir', on: true }] };
const SHOWN = { name: 'Boulangerie', theme: 'auto', data: {} } as ShownBoard;
const ended = (code: string) => new ApiError(401, code, '');
const signIn = (kind: AccountKind) => session.set({ status: 'signedIn', user: { id: 'u', role: 'user', kind } as User });

beforeEach(() => {
  mockParams = {};
  kept.set({ display: null, waiting: null, code: null });
});
afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    clearResources('');
  });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('code', () => {
  it('is read as it was shown, however it was typed', () => {
    expect(readCode(' c2-zs gb.u8 ')).toBe('C22568V8');
    expect(groupsOf('C22568V8')).toEqual(['C225', '68V8']);
    expect(['C22568V8', 'C22568V', 'C22568V88', 'C22568V0', 'C22568VÉ', ''].map(isCode)).toEqual([true, false, false, false, false, false]);
  });
});

describe('television', () => {
  function Probe() {
    const { board, code, known, failed, starting } = useTelevision();
    return <Txt>{JSON.stringify([board?.name ?? null, code, known, failed, starting])}</Txt>;
  }
  const seen = () => JSON.parse(screen.getByText(/^\[/).props.children as string) as unknown[];
  const wait = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1000));
  const codes = () => {
    let count = 0;
    return jest.spyOn(api, 'openTelevision').mockImplementation(async () => ({ code: `CODE${++count}`, secret: `tvw_${count}`, expiresIn: 600 }));
  };

  it('shows a code, then the board, and drops the secret that waited', async () => {
    jest.useFakeTimers();
    codes();
    const poll = jest.spyOn(api, 'awaitTelevision').mockResolvedValue({ secret: null });
    const display = jest.spyOn(api, 'display').mockResolvedValue(SHOWN);
    await render(<Probe />);
    await wait(1);
    expect(seen()).toEqual([null, 'CODE1', false, false, false]);
    await wait(60);
    expect(poll.mock.calls.length).toBeGreaterThan(9);
    expect(display).not.toHaveBeenCalled();
    poll.mockResolvedValue({ secret: 'tvd_x' });
    await wait(6);
    expect(kept.get()).toEqual({ display: 'tvd_x', waiting: null, code: null });
    expect(seen()).toEqual(['Boulangerie', null, true, false, true]);
    const asked = poll.mock.calls.length;
    await wait(600);
    expect(poll).toHaveBeenCalledTimes(asked);
  });
  it('takes another code when the first one ran out, and keeps it through a cut', async () => {
    jest.useFakeTimers();
    const opened = codes();
    const poll = jest.spyOn(api, 'awaitTelevision').mockResolvedValue({ secret: null });
    await render(<Probe />);
    await wait(10);
    poll.mockRejectedValueOnce(ended('code_ended'));
    await wait(10);
    expect(seen()).toEqual([null, 'CODE2', false, false, false]);
    poll.mockRejectedValue(new NetworkError('cut'));
    await wait(60);
    expect(seen()).toEqual([null, 'CODE2', false, true, false]);
    await wait(900);
    expect(seen()).toEqual([null, null, false, true, false]);
    // Typed just before the cut: the secret that waited still brings the board.
    expect(opened).toHaveBeenCalledTimes(2);
    jest.spyOn(api, 'display').mockResolvedValue(SHOWN);
    poll.mockResolvedValue({ secret: 'tvd_y' });
    await wait(150);
    expect(seen()[0]).toBe('Boulangerie');
  });
  it('goes back to a code when it is disconnected, and to its board when that comes back', async () => {
    jest.useFakeTimers();
    codes();
    jest.spyOn(api, 'awaitTelevision').mockResolvedValue({ secret: null });
    kept.set({ display: 'tvd_old' });
    const display = jest.spyOn(api, 'display').mockRejectedValue(ended('link_ended'));
    await render(<Probe />);
    await wait(2);
    expect(seen()).toEqual([null, 'CODE1', true, false, false]);
    display.mockResolvedValue(SHOWN);
    await wait(360);
    expect(seen()[0]).toBe('Boulangerie');
    expect(display).toHaveBeenCalledWith('tvd_old', expect.anything());
  });
  it('does not ask for a code while the network is missing: its board will come back', async () => {
    jest.useFakeTimers();
    const opened = codes();
    kept.set({ display: 'tvd_old' });
    jest.spyOn(api, 'display').mockRejectedValue(new NetworkError('cut'));
    await render(<Probe />);
    await wait(300);
    expect(seen()).toEqual([null, null, true, true, true]);
    expect(opened).not.toHaveBeenCalled();
  });
  it('lets go of its board, even without the network', async () => {
    kept.set({ display: 'tvd_old' });
    const leave = jest.spyOn(api, 'leaveTelevision').mockRejectedValue(new NetworkError('cut'));
    await leaveBoard();
    expect(leave).toHaveBeenCalledWith('tvd_old');
    expect(kept.get().display).toBeNull();
  });
});

describe('owner', () => {
  it('sees each television, and disconnects one after a question', async () => {
    const cut = jest.spyOn(api, 'disconnectTelevision').mockResolvedValue(undefined);
    const changed = jest.fn();
    await render(<TelevisionsPart board={BOARD} onChanged={changed} />);
    expect(screen.getByText(texts.state.on)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: texts.disconnect('Vitrine') }));
    expect(cut).not.toHaveBeenCalled();
    expect(screen.getByText(texts.disconnectNote('Vitrine'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: texts.disconnect('Vitrine') }));
    expect(cut).toHaveBeenCalledWith('b1', 't1');
    expect(changed).toHaveBeenCalledWith({ ...BOARD, televisions: [BOARD.televisions[1]] });
  });
  it('connects nothing before he has seen the code, the board and a warning', async () => {
    signIn('merchant');
    jest.spyOn(api, 'boards').mockResolvedValue({ items: [BOARD, { ...BOARD, id: 'b2', name: 'Atelier', televisions: [] }], limit: 5 });
    const find = jest.spyOn(api, 'findTelevision').mockResolvedValue({ code: 'C22568V8', waitingSince: NOW, sameNetwork: false });
    const connect = jest.spyOn(api, 'connectTelevision').mockRejectedValueOnce(new ApiError(404, 'unknown_code', '')).mockResolvedValue(TELEVISION);
    await render(<ConnectScreen />);
    await fireEvent.changeText(await screen.findByLabelText(texts.code), 'c225 68u8');
    // Two boards: none is chosen for him.
    expect(screen.getByRole('button', { name: texts.next })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Atelier' }));
    await fireEvent.changeText(screen.getByLabelText(texts.name), 'Entrée');
    await fireEvent.press(screen.getByRole('button', { name: texts.next }));
    expect(find).toHaveBeenCalledWith('C22568V8');
    expect(await screen.findByText(texts.checkNote)).toBeTruthy();
    expect(screen.getByText(texts.otherNetwork)).toBeTruthy();
    expect(screen.getByText(texts.what('Entrée', 'Atelier'))).toBeTruthy();
    expect(connect).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: texts.confirm }));
    expect(await screen.findByText(strings.errors.byCode.unknown_code)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: texts.confirm }));
    expect(connect).toHaveBeenLastCalledWith('b2', { code: 'C22568V8', name: 'Entrée' });
    expect(await screen.findByText(texts.done('Entrée', 'Atelier'))).toBeTruthy();
  });
  it('is asked to sign in, or told that his account has no screens', async () => {
    const { rerender } = await render(<ConnectScreen />);
    expect(screen.getByRole('button', { name: strings.profile.signIn })).toBeTruthy();
    await act(async () => signIn('user'));
    await rerender(<ConnectScreen />);
    expect(screen.getByText(strings.screens.forOwners)).toBeTruthy();
    expect(screen.queryByLabelText(texts.code)).toBeNull();
  });
});
