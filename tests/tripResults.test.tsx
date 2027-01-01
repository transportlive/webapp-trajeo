/** What the results of a trip say, and when they no longer answer the question. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import TripScreen from '@/app/(tabs)/trip';
import { departureText } from '@/features/TripResults';
import { preferences } from '@/features/preferences';
import { trip } from '@/features/trip';
import { strings } from '@/i18n';
import { serviceNow } from '@/lib/clock';
import type { Itinerary, PlanResult } from '@/models/itinerary';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/ui/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));

const at = (text: string) => Date.parse(text) / 1000;
const home = { name: 'Home', lat: 50, lon: 5 };
const work = { name: 'Work', lat: 50.1, lon: 5.1 };

describe('departure of a trip', () => {
  const now = at('2026-12-24T10:04:00+01:00');
  it.each([
    ['2026-12-24T06:16:00+01:00', 'Parti à 06:16'],
    ['2026-12-23T23:50:00+01:00', 'Parti mer. 23 déc. à 23:50'],
    ['2026-12-24T10:03:30+01:00', 'Départ maintenant'],
    ['2026-12-24T10:04:30+01:00', 'Départ maintenant'],
    ['2026-12-24T10:20:00+01:00', 'Départ dans 16 min'],
    ['2026-12-24T23:50:00+01:00', 'Départ à 23:50'],
    ['2026-12-25T05:16:00+01:00', 'Départ demain à 05:16'],
    ['2026-12-26T05:16:00+01:00', 'Départ sam. 26 déc. à 05:16'],
  ])('%s: %s', (departure, text) => expect(departureText(at(departure), now)).toBe(text));

  it('knows tomorrow on the night of 25 hours', () => {
    expect(departureText(at('2026-10-26T06:00:00+01:00'), at('2026-10-25T00:30:00+02:00'))).toBe('Départ demain à 06:00');
  });
});

describe('results of a search', () => {
  const now = serviceNow();
  const itinerary = { departure: now + 600, arrival: now + 1800, transfers: 0, walkMeters: 0, legs: [] } as unknown as Itinerary;
  const row = () => screen.queryByText(/Départ dans 9 min|Départ dans 10 min/);
  const search = async () => {
    await fireEvent.press(screen.getByRole('button', { name: strings.trip.search }));
    expect(row()).toBeTruthy();
  };
  beforeEach(() => {
    jest.spyOn(api, 'plan').mockResolvedValue({ itineraries: [itinerary], ranking: 'earliestArrival' } as unknown as PlanResult);
    trip.set({ from: home, to: work, when: { mode: 'now' }, result: null });
    preferences.set({ maxWalkMeters: 1000 });
  });
  afterEach(() => jest.restoreAllMocks());

  it('leave the page with the walk and the hour they were made for', async () => {
    await render(<TripScreen />);
    await search();
    await act(async () => preferences.set({ maxWalkMeters: 500 }));
    expect(row()).toBeNull();
    await search();
    await act(async () => trip.set({ when: { mode: 'leave', time: '12:00', day: 'tomorrow' } }));
    expect(row()).toBeNull();
    await search();
    await act(async () => trip.set({ when: { mode: 'leave', time: '12:30', day: 'tomorrow' } }));
    expect(row()).toBeNull();
  });

  it('are not asked for between a place and itself', async () => {
    trip.set({ to: { ...home, name: 'Same' } });
    await render(<TripScreen />);
    expect(screen.getByText(strings.trip.samePlace)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: strings.trip.search }));
    expect(api.plan).not.toHaveBeenCalled();
  });
});

it('asks about a vehicle whose line is not known', () => {
  expect(strings.report.title('véhicule', '')).toBe('Dans ce véhicule, il reste…');
  expect(strings.report.title('bus', '80')).toBe('Dans ce bus 80, il reste…');
});
