/** The panel of the map, put away and brought back. */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { RequestsPaused, useResource } from '@/api/resource';
import { PanelToggle } from '@/features/map/PanelToggle';
import { usePanel } from '@/features/map/usePanel';
import { preferences } from '@/features/preferences';
import { strings } from '@/i18n';
import { sheetHeights } from '@/ui/Sheet';

// Their native parts do not exist here, and only the heights of the sheet are read.
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: {} }));
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('react-native-worklets', () => ({}));

beforeEach(() => {
  jest.useFakeTimers();
  preferences.set({ panelHidden: false });
});
afterEach(() => jest.useRealTimers());

const panel = (holdsPage = false) => renderHook(() => usePanel(holdsPage, 180));

describe('the panel', () => {
  it('goes away, keeps the choice, and leaves the page only after its slide', async () => {
    const { result } = await panel();
    await act(async () => result.current.setCollapsed(true));
    expect(result.current).toMatchObject({ collapsed: true, gone: false });
    await act(async () => jest.advanceTimersByTime(200));
    expect(result.current.gone).toBe(true);
    expect(preferences.get().panelHidden).toBe(true);
    await act(async () => result.current.setCollapsed(false));
    expect(result.current).toMatchObject({ collapsed: false, gone: false });
  });
  it('comes back for what is opened from the map, without forgetting the choice', async () => {
    preferences.set({ panelHidden: true });
    const { result } = await panel();
    expect(result.current).toMatchObject({ collapsed: true, gone: true });
    await act(async () => result.current.setOpened(true));
    expect(result.current).toMatchObject({ collapsed: false, gone: false });
    expect(preferences.get().panelHidden).toBe(true);
    await act(async () => result.current.setOpened(false));
    expect(result.current.collapsed).toBe(true);
  });
  it('can be put away again over an open page, and shows a page opened from a link', async () => {
    preferences.set({ panelHidden: true });
    const { result } = await panel(true);
    expect(result.current.collapsed).toBe(false);
    await act(async () => result.current.setCollapsed(true));
    expect(result.current.collapsed).toBe(true);
  });
  it('has a button that says what it does and the present state', async () => {
    const press = jest.fn();
    const view = await render(<PanelToggle collapsed={false} onPress={press} />);
    const button = screen.getByLabelText(strings.map.hidePanel);
    expect(button.props['aria-expanded'] ?? button.props.accessibilityState?.expanded).toBe(true);
    await fireEvent.press(button);
    expect(press).toHaveBeenCalledTimes(1);
    await view.rerender(<PanelToggle collapsed onPress={press} />);
    const back = screen.getByLabelText(strings.map.showPanel);
    expect(back.props['aria-expanded'] ?? back.props.accessibilityState?.expanded).toBe(false);
  });
  it('leaves only the handle of the sheet on a phone', () => {
    const heights = sheetHeights(700, 180);
    expect(heights.hidden).toBeLessThan(40);
    expect(heights.hidden).toBeLessThan(heights.peek);
  });
});

describe('requests of what is put away', () => {
  it('stop, then start again', async () => {
    const fetcher = jest.fn(async () => 'answer');
    const Page = () => <Text>{useResource('panel/test', fetcher, { staleMs: 0, pollMs: 1_000 }).data ?? 'nothing'}</Text>;
    const wrapped = (paused: boolean) => (
      <RequestsPaused value={paused}>
        <Page />
      </RequestsPaused>
    );
    const view = await render(wrapped(false));
    await act(async () => jest.advanceTimersByTime(2_500));
    const before = fetcher.mock.calls.length;
    expect(before).toBeGreaterThan(1);
    await view.rerender(wrapped(true));
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(fetcher).toHaveBeenCalledTimes(before);
    expect(screen.getByText('answer')).toBeTruthy();
    await view.rerender(wrapped(false));
    await act(async () => jest.advanceTimersByTime(0));
    expect(fetcher).toHaveBeenCalledTimes(before + 1);
  });
});
