import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import DevelopersScreen from '@/app/developers';
import ApiTokensScreen from '@/app/developers/tokens';
import { apiExamples, mcpExamples } from '@/features/developers/examples';
import { strings } from '@/i18n';
import type { ApiToken } from '@/models/apiToken';
import type { DeveloperOffer } from '@/models/developers';
import type { User } from '@/models/user';

jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));

const texts = strings.developers.tokens;
const SECRET = `nvb_${'x'.repeat(43)}`;
const OFFER: DeveloperOffer = { enabled: true, unitsPerMinute: 60, unitsPerDay: 5000, tokensPerAccount: 2, tokenDays: [30, 90], endpoints: [{ method: 'POST', path: '/v1/plan', units: 10 }] };
const token = (name: string, expired = false): ApiToken => ({ id: name, name, prefix: 'nvb_xxxxxx', createdAt: 1_790_000_000, expiresAt: 1_800_000_000, expired, lastUsedDate: null });
const usage = { today: 7, perDay: 5000, perMinute: 60, resetsAt: 1_798_153_200 };

beforeEach(() => {
  jest.spyOn(api, 'developerOffer').mockResolvedValue(OFFER);
  jest.spyOn(api, 'apiTokens').mockResolvedValue({ items: [], usage });
  session.set({ status: 'signedIn', user: { id: 'u' } as User });
});
afterEach(async () => {
  await act(async () => {
    session.set({ status: 'signedOut', user: null });
    clearResources('');
  });
  jest.restoreAllMocks();
});

async function fill() {
  await fireEvent.changeText(await screen.findByLabelText(texts.name), 'Board');
  await fireEvent.changeText(screen.getByLabelText(strings.account.currentPassword), 'typed');
  await fireEvent.press(screen.getByRole('button', { name: texts.create }));
}

describe('documentation', () => {
  it('is readable without an account, and asks nothing of one', async () => {
    session.set({ status: 'signedOut', user: null });
    await render(<DevelopersScreen />);
    expect(await screen.findByText('POST /v1/plan')).toBeTruthy();
    expect(api.apiTokens).not.toHaveBeenCalled();
  });
  it('never puts a token in an example, only where to read it', () => {
    const all = [...Object.values(apiExamples('https://x.test')), ...Object.values(mcpExamples('https://x.test/v1/mcp')).map(({ text }) => text)];
    for (const text of all) {
      expect(text).not.toContain('nvb_');
      expect(text).toMatch(/NAVIBEE_TOKEN|input:navibee-token/);
      expect(text).not.toMatch(/[?&](token|key)=/);
    }
    expect(() => JSON.parse(mcpExamples('u').claudeCode.text)).not.toThrow();
    expect(() => JSON.parse(mcpExamples('u').vscode.text)).not.toThrow();
  });
});

describe('tokens', () => {
  it('shows a new token once, and forgets it with the screen', async () => {
    const create = jest.spyOn(api, 'createApiToken').mockResolvedValue({ ...token('Board'), token: SECRET });
    const { unmount } = await render(<ApiTokensScreen />);
    await fill();
    expect(create).toHaveBeenCalledWith({ name: 'Board', days: 30, currentPassword: 'typed' });
    expect(await screen.findByText(SECRET)).toBeTruthy();
    expect(screen.getByLabelText(strings.account.currentPassword).props.value).toBe('');
    await unmount();
    await render(<ApiTokensScreen />);
    expect(screen.queryByText(SECRET)).toBeNull();
  });
  it('tells a wrong password from a lost session', async () => {
    jest.spyOn(api, 'createApiToken').mockRejectedValue(new ApiError(403, 'invalid_credentials', ''));
    await render(<ApiTokensScreen />);
    await fill();
    expect(await screen.findByText(strings.account.wrongPassword)).toBeTruthy();
  });
  it('asks before it revokes', async () => {
    jest.mocked(api.apiTokens).mockResolvedValue({ items: [token('Board')], usage });
    const revoke = jest.spyOn(api, 'revokeApiToken').mockResolvedValue(undefined);
    await render(<ApiTokensScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: texts.revoke('Board') }));
    expect(revoke).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: texts.revokeConfirm }));
    expect(revoke).toHaveBeenCalledWith('Board');
  });
  it('counts only the active ones against the limit', async () => {
    jest.mocked(api.apiTokens).mockResolvedValue({ items: [token('a'), token('b', true)], usage });
    await render(<ApiTokensScreen />);
    expect(await screen.findByLabelText(texts.name)).toBeTruthy();
  });
  it('says so when the limit is reached', async () => {
    jest.mocked(api.apiTokens).mockResolvedValue({ items: [token('a'), token('c')], usage });
    await render(<ApiTokensScreen />);
    expect(await screen.findByText(texts.full(2))).toBeTruthy();
    expect(screen.queryByLabelText(texts.name)).toBeNull();
  });
  it('explains a server that offers none', async () => {
    jest.mocked(api.developerOffer).mockResolvedValue({ ...OFFER, enabled: false });
    await render(<ApiTokensScreen />);
    expect(await screen.findByText(strings.developers.closed)).toBeTruthy();
  });
});
