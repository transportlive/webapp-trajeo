import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';
import { ApiError } from '@/api/client';
import { StopActions } from '@/features/share/StopActions';
import { strings } from '@/i18n';
import { shareLink as shareInBrowser } from '@/lib/shareLink.web';
import { stopLink } from '@/lib/stopLink';
import { SheetPending } from '@/ui/SheetPending';

jest.mock('@/ui/Sheet', () => ({ PeekArea: ({ children }: { children: React.ReactNode }) => children, useSheet: () => ({ close: jest.fn() }) }));
jest.mock('@/lib/pageTitle', () => ({ usePageTitle: jest.fn() }));

const SITE = 'https://site.test';
const URL_OF_STOP = `${SITE}/stop/tec:N544`;

describe('link of a stop', () => {
  it('gives the stop back, whatever its id is made of', () => {
    // The last ones are in the timetables of the four carriers.
    for (const id of ['tec:N544', 'a b', "x!'()*~_.", '100%', 'a/b?c#d&e=f', '<script>"', 'tec:LNEgare*', 'sncb:8811007_TE BEPAL', 'tec:Lhönkirch+', 'stib:0470F']) {
      const link = stopLink(SITE, id);
      expect(decodeURIComponent(new URL(link).pathname)).toBe(`/stop/${id}`);
      expect(link.slice(SITE.length)).toMatch(/^\/stop\/[\w:%-]+$/);
      expect(link).not.toMatch(/_|[^A-Za-z0-9]$/);
    }
  });

  it('is short and readable for an ordinary stop', () => expect(stopLink(SITE, 'tec:N544')).toBe(URL_OF_STOP));
});

describe('sharing in a browser', () => {
  const share = jest.fn();
  const writeText = jest.fn();
  const browser = (touch: boolean, withSheet = true) => {
    Object.assign(globalThis, { window: globalThis });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText }, ...(withSheet && { share }) } });
    Object.assign(globalThis, { matchMedia: () => ({ matches: touch }) });
  };
  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined);
    writeText.mockReset().mockResolvedValue(undefined);
  });

  it('opens the sheet of a phone, with the link and the name only', async () => {
    browser(true);
    expect(await shareInBrowser(URL_OF_STOP, 'Namur Gare')).toBe('done');
    expect(share).toHaveBeenCalledWith({ url: URL_OF_STOP, title: 'Namur Gare' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('does nothing more when the sheet is closed', async () => {
    browser(true);
    share.mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }));
    expect(await shareInBrowser(URL_OF_STOP, 'x')).toBe('done');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies on a computer, without a sheet, or when the sheet fails', async () => {
    browser(false);
    expect(await shareInBrowser(URL_OF_STOP, 'x')).toBe('copied');
    expect(share).not.toHaveBeenCalled();
    browser(true, false);
    expect(await shareInBrowser(URL_OF_STOP, 'x')).toBe('copied');
    browser(true);
    share.mockRejectedValue(new Error('NotAllowedError'));
    expect(await shareInBrowser(URL_OF_STOP, 'x')).toBe('copied');
    expect(writeText).toHaveBeenLastCalledWith(URL_OF_STOP);
  });

  it('says when nothing was copied', async () => {
    browser(false);
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    expect(await shareInBrowser(URL_OF_STOP, 'x')).toBe('refused');
  });
});

describe('button of a stop', () => {
  const press = () => fireEvent.press(screen.getByRole('button', { name: strings.share.stop }));
  afterEach(() => jest.restoreAllMocks());

  it('gives the link to the sheet of the phone and says nothing more', async () => {
    const sheet = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction' } as never);
    await render(<StopActions id="tec:N544" name="Namur Gare">{null}</StopActions>);
    await press();
    expect(JSON.stringify(sheet.mock.calls[0])).toContain('/stop/tec:N544"');
    expect(screen.queryByText(strings.share.refused)).toBeNull();
  });

  it('shows the link when the phone refuses', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no'));
    await render(<StopActions id="tec:N544" name="Namur Gare">{null}</StopActions>);
    await press();
    await act(async () => {});
    expect(screen.getByText(strings.share.refused)).toBeTruthy();
    expect(screen.getByText(/\/stop\/tec:N544$/)).toBeTruthy();
  });
});

describe('a stop that is gone', () => {
  const gone = { text: strings.share.stopGone, action: strings.share.findStop, onAction: jest.fn() };
  const show = (error: unknown) => render(<SheetPending title="x" resource={{ error, refresh: jest.fn() }} gone={gone} />);

  it('is said, with a way to find another', async () => {
    await show(new ApiError(404, 'not_found', ''));
    await fireEvent.press(screen.getByRole('button', { name: strings.share.findStop }));
    expect(gone.onAction).toHaveBeenCalled();
  });

  it('is not what a failure of the server says', async () => {
    await show(new ApiError(503, 'unavailable', ''));
    expect(screen.queryByText(strings.share.stopGone)).toBeNull();
  });
});
