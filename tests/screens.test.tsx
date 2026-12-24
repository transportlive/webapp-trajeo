import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api';
import FollowRuleScreen from '@/app/follow/[kind]/[id]';
import TripScreen from '@/app/(tabs)/trip';
import { DEFAULT_NOTIFY, follows } from '@/features/follows';
import { trip } from '@/features/trip';
import { strings } from '@/i18n';
import type { PlanResult } from '@/models/itinerary';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));
jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));

afterEach(() => jest.restoreAllMocks());

describe('trip', () => {
  const home = { name: 'Home', lat: 50, lon: 5 };
  const work = { name: 'Work', lat: 50.1, lon: 5.1 };

  it('drops an answer that comes after the places were swapped', async () => {
    let answer = (_: PlanResult) => {};
    let signal: AbortSignal | undefined;
    jest.spyOn(api, 'plan').mockImplementation((_, asked) => {
      signal = asked;
      return new Promise((resolve) => (answer = resolve));
    });
    trip.set({ from: home, to: work });
    await render(<TripScreen />);
    await fireEvent.press(screen.getByRole('button', { name: strings.trip.search }));
    await fireEvent.press(screen.getByLabelText(strings.trip.swap));
    await act(async () => answer({ itineraries: [] } as unknown as PlanResult));
    expect(trip.get()).toMatchObject({ from: work, to: home, result: null });
    expect(signal?.aborted).toBe(true);
  });
});

describe('follow page', () => {
  it('names a line that the list no longer has as it was saved', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ kind: 'route', id: 'gone' });
    follows.set({ items: [{ kind: 'route', id: 'gone', name: 'Namur - Dinant', notify: DEFAULT_NOTIFY, createdAt: 1, dirty: false }] });
    await render(<FollowRuleScreen />);
    expect(screen.getByText('Namur - Dinant')).toBeTruthy();
  });
});
