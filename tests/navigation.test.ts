import { router } from 'expo-router';
import { isAskedByTab, markAskedByTab, openLine, openVehicle, setMapOnTop, wantedPage } from '@/features/navigation';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canDismiss: jest.fn(() => false), dismissAll: jest.fn(), dismissTo: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
  wantedPage.set({ href: null });
  setMapOnTop(false);
});

describe('opening a page of the map', () => {
  it('is one more page when the map is on screen', () => {
    setMapOnTop(true);
    openVehicle(4);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/vehicle/[handle]', params: { handle: '4' } });
    expect(wantedPage.get().href).toBeNull();
  });

  it('is asked of the tabs from anywhere else, and `dismissTo` is never used for it', () => {
    openLine('tec:1');
    expect(wantedPage.get().href).toEqual({ pathname: '/line/[routeId]', params: { routeId: 'tec:1' } });
    expect(router.dismissAll).not.toHaveBeenCalled();
    (router.canDismiss as jest.Mock).mockReturnValueOnce(true);
    openLine('tec:2');
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('remembers which one gives its tab back', () => {
    markAskedByTab({ pathname: '/line/[routeId]', params: { routeId: 'tec:B0025-1' } });
    expect(isAskedByTab('/line/tec:B0025-1')).toBe(true);
    expect(isAskedByTab('/line/tec%3AB0025-1')).toBe(true);
    expect(isAskedByTab('/line/tec:B0025-2')).toBe(false);
    markAskedByTab('/itinerary');
    expect(isAskedByTab('/itinerary')).toBe(true);
  });
});
