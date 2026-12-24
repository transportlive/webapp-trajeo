import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { api } from '@/api';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import ModerationScreen from '@/app/moderation';
import ContributionScreen from '@/app/moderation/[id]';
import { githubProfile, mailAddress } from '@/features/contributions/links';
import * as navigation from '@/features/navigation';
import { strings } from '@/i18n';
import type { Contribution, PersonContribution } from '@/models/contribution';
import type { User } from '@/models/user';

jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn() }, useIsFocused: () => true, useLocalSearchParams: () => ({ id: 'a' }) }));

const texts = strings.contributions;
const HOSTILE = '<img src=x onerror=alert(1)>';
const PERSON: PersonContribution = {
  id: 'a', kind: 'person', name: 'octo-cat', github: 'octo-cat', state: 'new', createdAt: 1_790_000_000, decidedAt: null, expiresAt: 1_805_811_200,
  language: 'nl', wishes: ['code', 'unheard'], languages: [], email: null, message: HOSTILE, note: '',
};
const signIn = (role: User['role']) => session.set({ status: 'signedIn', user: { id: 'u', role } as User });

beforeEach(() => signIn('moderator'));
afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    clearResources('');
  });
  jest.restoreAllMocks();
});

describe('addresses made from what a stranger typed', () => {
  it('only opens a profile for a real username', () => {
    expect(githubProfile('octo-cat')).toBe('https://github.com/octo-cat');
    for (const bad of ['', '-a', 'a--b', '../login', 'a/b', 'a?b', 'a b', 'a'.repeat(40), 'https://evil.example']) expect(githubProfile(bad)).toBeNull();
  });
  it('writes to one address, and to nobody else', () => {
    expect(mailAddress('ada@example.org')).toBe('mailto:ada@example.org');
    expect(mailAddress('a&b?bcc=c@example.org')).toBe('mailto:a%26b%3Fbcc%3Dc@example.org');
  });
});

describe('list', () => {
  const item = { id: 'a', kind: 'person' as const, name: 'octo-cat', state: 'new' as const, createdAt: 1_790_000_000 };

  it.each(['a rider', 'a visitor', 'someone whose session is not read yet'])('asks nothing and says nothing to %s', async (who) => {
    if (who === 'a rider') signIn('user');
    else session.set({ status: who === 'a visitor' ? 'signedOut' : 'unknown', user: null });
    const list = jest.spyOn(api, 'contributions');
    const one = jest.spyOn(api, 'contribution');
    await render(
      <>
        <ModerationScreen />
        <ContributionScreen />
      </>,
    );
    expect(screen.getAllByText(who.startsWith('someone') ? strings.common.loading : strings.errors.notFound)).toHaveLength(2);
    expect(screen.queryByText(/demande|modérat/i)).toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect(one).not.toHaveBeenCalled();
  });
  it('starts with the new ones, says how many, and goes from page to page', async () => {
    const ask = jest.spyOn(api, 'contributions').mockResolvedValue({ items: [item], nextCursor: '50', waiting: 51 });
    await render(<ModerationScreen />);
    expect(await screen.findByText('51 nouvelles demandes')).toBeTruthy();
    expect(ask.mock.calls[0]?.[0]).toEqual({ state: 'new', cursor: null });
    await fireEvent.press(screen.getByRole('button', { name: texts.older }));
    expect(ask.mock.calls.at(-1)?.[0]).toEqual({ state: 'new', cursor: '50' });
    await fireEvent.press(await screen.findByRole('radio', { name: texts.all }));
    expect(ask.mock.calls.at(-1)?.[0]).toEqual({ state: null, cursor: null });
    await fireEvent.press(await screen.findByRole('button', { name: /octo-cat/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/moderation/[id]', params: { id: 'a' } });
  });
});

describe('one request', () => {
  const show = async (contribution: Contribution) => {
    jest.spyOn(api, 'contribution').mockResolvedValue(contribution);
    await render(<ContributionScreen />);
    await screen.findByText(texts.byHand);
  };

  it('shows what was typed as text, and opens the profile of that name', async () => {
    const open = jest.spyOn(navigation, 'openOutside').mockResolvedValue(true);
    await show(PERSON);
    expect(screen.getByText(HOSTILE)).toBeTruthy();
    expect(screen.getByText('code, unheard')).toBeTruthy();
    expect(screen.queryByRole('button', { name: texts.writeTo })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: texts.openProfile }));
    expect(open).toHaveBeenLastCalledWith('https://github.com/octo-cat');
    await fireEvent.press(screen.getByRole('link', { name: texts.openOrganisation }));
    expect(open).toHaveBeenLastCalledWith('https://github.com/transportlive');
  });
  it('changes the state and the note apart', async () => {
    const change = jest.spyOn(api, 'changeContribution').mockImplementation(async (_, body) => ({ ...PERSON, ...body, decidedAt: 1_790_100_000 }));
    await show(PERSON);
    await fireEvent.press(screen.getByRole('radio', { name: texts.states.accepted }));
    expect(change).toHaveBeenLastCalledWith('a', { state: 'accepted' });
    expect(await screen.findByText(`${texts.kinds.person} · ${texts.states.accepted}`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(texts.note), 'Invited');
    await fireEvent.press(screen.getByRole('button', { name: texts.saveNote }));
    expect(change).toHaveBeenLastCalledWith('a', { note: 'Invited' });
  });
  it('deletes only after a second press', async () => {
    const remove = jest.spyOn(api, 'deleteContribution').mockResolvedValue(undefined);
    const back = jest.spyOn(navigation, 'goBack').mockImplementation(() => {});
    await show(PERSON);
    await fireEvent.press(screen.getByRole('button', { name: texts.delete }));
    expect(remove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: texts.deleteConfirm }));
    expect(remove).toHaveBeenCalledWith('a');
    expect(back).toHaveBeenCalledWith('/moderation');
  });
});
