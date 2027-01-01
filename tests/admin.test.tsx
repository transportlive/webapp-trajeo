import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import AccountScreen from '@/app/account';
import AccountKindScreen from '@/app/account/kind';
import AdminScreen from '@/app/admin';
import AdminAccountsScreen from '@/app/admin/accounts';
import AdminAccountScreen from '@/app/admin/accounts/[id]';
import AdminLogScreen from '@/app/admin/log';
import AdminRequestsScreen from '@/app/admin/requests';
import AdminStatisticsScreen from '@/app/admin/statistics';
import { strings } from '@/i18n';
import type { AccountSummary } from '@/models/admin';
import type { AccountKind, User } from '@/models/user';

jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }, useIsFocused: () => true, useLocalSearchParams: () => ({ id: 'a' }) }));

const texts = strings.admin;
const HOSTILE = '<img src=x onerror=alert(1)>';
const ACCOUNT: AccountSummary = { id: 'a', email: 'ada@example.test', displayName: HOSTILE, kind: 'user', moderator: false, createdAt: 1_790_000_000, suspendedAt: null, boards: 0 };
const ASKED = { id: 'a', requestId: 'r1', displayName: 'Ada', accountEmail: 'ada@example.test', organisation: 'Ville', position: 'Mobilité', email: 'ada@ville.test', reason: HOSTILE, state: 'new' as const, createdAt: 1_790_000_000, decidedAt: null, answer: '' };
const signIn = (kind: AccountKind | undefined, role: User['role'] = 'user') => session.set({ status: 'signedIn', user: { id: 'u', role, kind } as User });

afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    clearResources('');
  });
  jest.restoreAllMocks();
});

const PAGES = [AdminScreen, AdminAccountsScreen, AdminAccountScreen, AdminLogScreen, AdminRequestsScreen, AdminStatisticsScreen];
const QUESTIONS = ['searchAccounts', 'account', 'adminLog', 'administrationRequests', 'usageStatistics'] as const;

describe('admin pages', () => {
  it.each(['visitor', 'user', 'merchant', 'administration', 'moderator', undefined] as const)('do not exist for: %s', async (who) => {
    if (who === 'visitor') session.set({ status: 'signedOut', user: null });
    else if (who === 'moderator') signIn('user', 'moderator');
    else signIn(who);
    const asked = QUESTIONS.map((name) => jest.spyOn(api, name));
    await render(
      <>
        {PAGES.map((Page, index) => (
          <Page key={index} />
        ))}
      </>,
    );
    expect(screen.getAllByText(strings.errors.notFound)).toHaveLength(PAGES.length);
    for (const question of asked) expect(question).not.toHaveBeenCalled();
  });

  it('suspends with a reason and the password of the admin, and says when it is wrong', async () => {
    signIn('admin');
    jest.spyOn(api, 'account').mockResolvedValue({ account: ACCOUNT, log: [] });
    const suspend = jest.spyOn(api, 'suspendAccount').mockRejectedValueOnce(new ApiError(403, 'invalid_credentials', ''));
    await render(<AdminAccountScreen />);
    // What a person typed stays text.
    expect(await screen.findByText(HOSTILE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: texts.suspend }));
    const confirm = screen.getByRole('button', { name: texts.confirm });
    expect(confirm).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(texts.reason), ' Abus ');
    await fireEvent.changeText(screen.getByLabelText(texts.confirmPassword), 'typed');
    await fireEvent.press(confirm);
    expect(suspend).toHaveBeenCalledWith('a', { reason: 'Abus', currentPassword: 'typed' });
    expect(await screen.findByText(strings.account.wrongPassword)).toBeTruthy();
    expect(screen.getByLabelText(texts.confirmPassword).props.value).toBe('');
    suspend.mockResolvedValue({ account: { ...ACCOUNT, suspendedAt: 1_790_000_100 }, log: [] });
    await fireEvent.changeText(screen.getByLabelText(texts.confirmPassword), 'typed');
    await fireEvent.press(confirm);
    expect(await screen.findByRole('button', { name: texts.reactivate })).toBeTruthy();
  });

  it('offers no way to make an admin, nor to touch one', async () => {
    signIn('admin');
    const ask = jest.spyOn(api, 'account').mockResolvedValue({ account: ACCOUNT, log: [] });
    const { unmount } = await render(<AdminAccountScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: texts.changeKind }));
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByRole('radio', { name: strings.kinds.names.admin })).toBeNull();
    await unmount();
    await act(async () => clearResources(''));
    ask.mockResolvedValue({ account: { ...ACCOUNT, kind: 'admin' }, log: [] });
    await render(<AdminAccountScreen />);
    expect(await screen.findByText(texts.adminHere)).toBeTruthy();
    expect(screen.queryByRole('button', { name: texts.delete })).toBeNull();
  });

  it('accepts a request, and refuses only with an answer', async () => {
    signIn('admin');
    jest.spyOn(api, 'administrationRequests').mockResolvedValue({ items: [ASKED], nextCursor: null, waiting: 1 });
    const decide = jest.spyOn(api, 'decideAdministrationRequest').mockResolvedValue(undefined);
    await render(<AdminRequestsScreen />);
    expect(await screen.findByText(HOSTILE)).toBeTruthy();
    expect(screen.getByText(texts.unverified)).toBeTruthy();
    expect(screen.getByRole('button', { name: texts.refuse })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: texts.accept }));
    // Accepting gives a kind of account: the password first.
    expect(decide).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(texts.confirmPassword), 'typed');
    await fireEvent.press(screen.getByRole('button', { name: texts.confirmAccept }));
    expect(decide).toHaveBeenCalledWith('a', { decision: 'accepted', requestId: 'r1', currentPassword: 'typed' });
  });

  it('refuses several requests with one answer', async () => {
    signIn('admin');
    jest.spyOn(api, 'administrationRequests').mockResolvedValue({ items: [ASKED, { ...ASKED, id: 'b', requestId: 'r2', organisation: 'Village' }], nextCursor: null, waiting: 2 });
    const refuse = jest.spyOn(api, 'refuseAdministrationRequests').mockResolvedValue({ refused: 2 });
    await render(<AdminRequestsScreen />);
    for (const name of ['Ville', 'Village']) await fireEvent.press(await screen.findByRole('checkbox', { name: texts.choose(name) }));
    await fireEvent.changeText(screen.getByLabelText(texts.sameAnswer), 'Sans suite');
    await fireEvent.press(screen.getByRole('button', { name: texts.refuseChosen }));
    expect(refuse).toHaveBeenCalledWith({ requestIds: ['r1', 'r2'], answer: 'Sans suite' });
  });

  it('gives an account back only with the password', async () => {
    signIn('admin');
    jest.spyOn(api, 'account').mockResolvedValue({ account: { ...ACCOUNT, suspendedAt: 1_790_000_100 }, log: [] });
    const reactivate = jest.spyOn(api, 'reactivateAccount').mockResolvedValue({ account: ACCOUNT, log: [] });
    await render(<AdminAccountScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: texts.reactivate }));
    expect(screen.getByRole('button', { name: texts.confirm })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(texts.confirmPassword), 'typed');
    await fireEvent.press(screen.getByRole('button', { name: texts.confirm }));
    expect(reactivate).toHaveBeenCalledWith('a', 'typed');
  });

  it('tells two admins with the same name apart, and counts the accounts opened', async () => {
    signIn('admin');
    const line = { at: 1_790_000_000, adminName: 'Boss', account: 'a', accountName: 'Ada', action: 'suspended', reason: '' };
    jest.spyOn(api, 'adminLog').mockResolvedValue({ items: [{ ...line, admin: '11111111-x' }, { ...line, admin: '22222222-x' }, { ...line, admin: '11111111-x', account: '', accountName: null, action: 'opened:12' }], nextCursor: null });
    await render(<AdminLogScreen />);
    expect((await screen.findAllByText(/Boss \(11111111\)/)).length).toBe(2);
    expect(screen.getByText(/Boss \(22222222\)/)).toBeTruthy();
    expect(screen.getByText('12 comptes ouverts dans la journée')).toBeTruthy();
  });
});

describe('type of the account', () => {
  it('asks for an administration, and promises nothing', async () => {
    signIn('user');
    jest.spyOn(api, 'me').mockResolvedValue({ id: 'u', role: 'user', kind: 'user' } as User);
    jest.spyOn(api, 'administrationRequest').mockResolvedValue({ request: null });
    const ask = jest.spyOn(api, 'askForAdministration').mockImplementation(async (body) => ({ request: { ...ASKED, ...body } }));
    await render(<AccountKindScreen />);
    expect(screen.getByText(/Rien n.est accordé automatiquement/)).toBeTruthy();
    for (const [label, value] of [[strings.kinds.organisation, 'Ville'], [strings.kinds.position, 'Mobilité'], [strings.kinds.email, 'ada@ville.test'], [strings.kinds.reason, 'Suivre']]) await fireEvent.changeText(await screen.findByLabelText(label), value);
    await fireEvent.press(screen.getByRole('button', { name: strings.kinds.send }));
    expect(ask).toHaveBeenCalledWith({ organisation: 'Ville', position: 'Mobilité', email: 'ada@ville.test', reason: 'Suivre' });
    expect(await screen.findByText(strings.kinds.states.new)).toBeTruthy();
    expect(session.get().user?.kind).toBe('user');
  });
  it('says from when a new account may ask', async () => {
    signIn('user');
    jest.spyOn(api, 'me').mockImplementation(async () => session.get().user!);
    jest.spyOn(api, 'administrationRequest').mockResolvedValue({ request: null, openFrom: 1_790_000_000 });
    await render(<AccountKindScreen />);
    expect(await screen.findByText(/^Un compte peut faire cette demande trois jours après sa création/)).toBeTruthy();
    expect(screen.queryByLabelText(strings.kinds.organisation)).toBeNull();
  });
  it('becomes a merchant at once, and goes back only without screens', async () => {
    signIn('user');
    jest.spyOn(api, 'me').mockImplementation(async () => session.get().user!);
    jest.spyOn(api, 'administrationRequest').mockResolvedValue({ request: null });
    const choose = jest.spyOn(api, 'chooseKind').mockResolvedValueOnce({ id: 'u', role: 'user', kind: 'merchant' } as User);
    await render(<AccountKindScreen />);
    await fireEvent.press(screen.getByRole('button', { name: strings.kinds.toMerchant }));
    expect(choose).toHaveBeenCalledWith('merchant');
    choose.mockRejectedValue(new ApiError(409, 'boards_left', ''));
    await fireEvent.press(await screen.findByRole('button', { name: strings.kinds.toUser }));
    expect(await screen.findByText(/^Supprimez d.abord vos écrans/)).toBeTruthy();
    expect(session.get().user?.kind).toBe('merchant');
  });
});

it('tells people their own account number, which the server commands ask for', async () => {
  session.set({ status: 'signedIn', user: { id: 'Ab_c-123', role: 'user', kind: 'user', email: 'ada@example.test', displayName: 'Ada', createdAt: 1_790_000_000 } as User });
  await render(<AccountScreen />);
  expect(screen.getByText(strings.account.number('Ab_c-123'))).toBeTruthy();
});
