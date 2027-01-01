import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { session } from '@/api/session';
import ForgottenScreen from '@/app/account/forgotten';
import ResetScreen from '@/app/account/reset';
import { AddressState } from '@/features/accounts/AddressState';
import { serverConfig } from '@/features/config';
import { strings } from '@/i18n';
import { keepSecretsOut, keyFor, readMailSecret } from '@/lib/mailLink';
import type { Config } from '@/models/config';
import type { User } from '@/models/user';

const SECRET = 'a'.repeat(43);
let mockHash: string | undefined = `${SECRET}`;
jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }, useLocalSearchParams: () => ({ '#': mockHash }) }));

const texts = strings.mail;
const user = (more: Partial<User>) => ({ id: 'u', email: 'ada@example.test', ...more }) as User;
const mail = (mailEnabled: boolean | undefined) => serverConfig.set({ config: { mailEnabled } as Config });

afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    serverConfig.set({ config: null });
  });
  mockHash = SECRET;
  jest.restoreAllMocks();
});

it('reads whole secrets only', () => {
  expect(readMailSecret(`#${SECRET}`)).toBe(SECRET);
  for (const bad of [undefined, '', '#', '#abc', `#${SECRET}a`, `#${'<'.repeat(43)}`]) expect(readMailSecret(bad)).toBeNull();
});

it('keeps the secret out of the addresses that the router writes', () => {
  const replaceState = jest.fn();
  const history = { replaceState } as unknown as History;
  keepSecretsOut(history);
  history.replaceState(null, '', `/account/reset#${SECRET}`);
  history.replaceState(null, '', '/display#dsp_x');
  history.replaceState(null, '');
  expect(replaceState.mock.calls.map(([, , url]) => url)).toEqual(['/account/reset', '/display#dsp_x', undefined]);
});

it('says nothing about an address when the server cannot write to it', async () => {
  mail(undefined);
  const { toJSON } = await render(<AddressState user={user({ emailVerified: false })} />);
  expect(toJSON()).toBeNull();
});

it('asks for the confirmation, and tells when the server refuses', async () => {
  mail(true);
  jest.spyOn(api, 'sendAddressLink').mockRejectedValueOnce(new ApiError(429, 'rate_limited', '')).mockResolvedValueOnce(undefined);
  await render(<AddressState user={user({ emailVerified: false })} />);
  await fireEvent.press(screen.getByText(texts.sendAgain));
  expect(screen.getByText(strings.errors.byCode.rate_limited)).toBeTruthy();
  await fireEvent.press(screen.getByText(texts.sendAgain));
  expect(screen.getByText(texts.sentAgain)).toBeTruthy();
});

it('tells an account that lost its address', async () => {
  mail(true);
  await render(<AddressState user={user({ email: '', emailVerified: false })} />);
  expect(screen.getByText(texts.lost)).toBeTruthy();
});

it('never says whether an account exists', async () => {
  mail(true);
  jest.spyOn(api, 'forgotPassword').mockResolvedValue(undefined);
  await render(<ForgottenScreen />);
  await fireEvent.changeText(screen.getByLabelText(strings.account.email), ' ada@example.test ');
  await fireEvent.press(screen.getByText(texts.send));
  expect(api.forgotPassword).toHaveBeenCalledWith('ada@example.test');
  expect(screen.getByText(texts.sent('ada@example.test'))).toBeTruthy();
});

it('offers no new password for an address that nobody proved', async () => {
  const open = jest.spyOn(api, 'openPasswordLink').mockResolvedValue({ gives: 'address' });
  const takeBack = jest.spyOn(api, 'takeAddressBack').mockRejectedValue(new ApiError(404, 'link_expired', ''));
  await render(<ResetScreen />);
  expect(await screen.findByText(texts.unprovenTitle)).toBeTruthy();
  expect(screen.queryByLabelText(strings.account.newPassword)).toBeNull();
  await fireEvent.press(screen.getByText(texts.takeBack));
  // Not the secret of the e-mail, which the history of the browser keeps.
  expect(keyFor(SECRET)).not.toBe(SECRET);
  expect(readMailSecret(keyFor(SECRET))).not.toBeNull();
  expect(open).toHaveBeenCalledWith(SECRET, keyFor(SECRET), expect.anything());
  expect(takeBack).toHaveBeenCalledWith(keyFor(SECRET));
  expect(await screen.findByText(texts.expired)).toBeTruthy();
});

it('asks nothing for a link cut on the way', async () => {
  mockHash = 'abc';
  const read = jest.spyOn(api, 'openPasswordLink');
  await render(<ResetScreen />);
  expect(screen.getByText(texts.incomplete)).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
});

it('says what to do with a link that was opened before', async () => {
  jest.spyOn(api, 'openPasswordLink').mockRejectedValue(new ApiError(409, 'link_opened', ''));
  await render(<ResetScreen />);
  expect(await screen.findByText(texts.opened)).toBeTruthy();
  expect(screen.getByText(texts.askAgain)).toBeTruthy();
});
