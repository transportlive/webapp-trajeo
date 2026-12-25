import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { session } from '@/api/session';
import { carrierNames, loadCarriers } from '@/features/carriers';
import { trip } from '@/features/trip';
import { appLanguage, borrowLanguage, chooseLanguage } from '@/features/language';
import { searchRoutes } from '@/features/network';
import { strings } from '@/i18n';
import { download } from '@/i18n/download';
import { language } from '@/i18n/language';
import { placeName } from '@/i18n/names';
import type { Carrier } from '@/models/carrier';
import type { Route } from '@/models/route';
import type { User } from '@/models/user';

const USER: User = { id: 'u', email: 'a@example.test', displayName: 'A', role: 'user', kind: 'user', createdAt: 0, termsVersion: '1', gamification: true };
const answer = (names: Record<string, string>) => ({ status: 200, headers: new Headers(), body: { language: 'nl', names } });

beforeEach(() => appLanguage.set({ language: 'fr', ready: true }));
afterEach(async () => {
  jest.restoreAllMocks();
  session.set({ user: null });
  trip.set({ from: null, to: null });
  jest.spyOn(api, 'placeNames').mockRejectedValue(new ApiError(404, 'not_found', ''));
  await chooseLanguage('fr');
  jest.restoreAllMocks();
});

it('changes the texts, the names and the account, and keeps the choice', async () => {
  jest.spyOn(api, 'placeNames').mockResolvedValue(answer({ 'Bruxelles-Midi': 'Brussel-Zuid', 'Namur - Liege': 'Namen - Luik' }));
  const tell = jest.spyOn(api, 'updateMe').mockImplementation(async (body) => ({ ...USER, ...body }) as User);
  session.set({ user: { ...USER, language: 'fr' } });
  trip.set({ from: { name: strings.location.mine, lat: 50, lon: 4 }, to: { name: 'Bruxelles-Midi', lat: 50, lon: 4 } });
  await chooseLanguage('nl');
  expect([language(), appLanguage.get().language, strings.tabs.map]).toEqual(['nl', 'nl', 'Kaart']);
  expect(await AsyncStorage.getItem('trajeo.language')).toBe('nl');
  expect([placeName('Bruxelles-Midi'), placeName('Charleroi')]).toEqual(['Brussel-Zuid', 'Charleroi']);
  // What the app named itself follows. The name of a stop stays as the server gives it.
  expect([trip.get().from?.name, trip.get().to?.name]).toEqual([strings.location.mine, 'Bruxelles-Midi']);
  expect(tell).toHaveBeenCalledWith({ language: 'nl' });
  // A line is found by both of its names.
  const route = { id: 'r', shortName: '5', longName: 'Namur - Liege' } as Route;
  for (const text of ['luik', 'liege']) expect(searchRoutes([route], text, new Set())).toEqual([route]);
});

it('lives with a server that knows neither the names nor the language of an account', async () => {
  jest.spyOn(api, 'placeNames').mockRejectedValue(new ApiError(404, 'not_found', ''));
  const tell = jest.spyOn(api, 'updateMe');
  session.set({ user: USER });
  await chooseLanguage('en');
  expect(strings.tabs.map).toBe('Map');
  expect(tell).not.toHaveBeenCalled();
});

it('changes nothing when the texts cannot be downloaded', async () => {
  // Never loaded here: the module keeps what it has.
  await jest.isolateModulesAsync(async () => {
    const broken = jest.requireMock<{ download: typeof download }>('@/i18n/download').download;
    broken.nl = () => Promise.reject(new Error('offline'));
    const fresh = jest.requireActual<typeof import('@/features/language')>('@/features/language');
    await expect(fresh.chooseLanguage('nl')).rejects.toThrow('offline');
    expect(fresh.appLanguage.get().language).toBe('fr');
  });
});

it('lends a language to a television without changing the choice of the device', async () => {
  jest.spyOn(api, 'placeNames').mockRejectedValue(new ApiError(404, 'not_found', ''));
  await AsyncStorage.removeItem('trajeo.language');
  await borrowLanguage('en');
  expect([language(), appLanguage.get().language]).toEqual(['en', 'fr']);
  expect(await AsyncStorage.getItem('trajeo.language')).toBeNull();
  await borrowLanguage('fr');
});

it('names an operator as its travellers do', async () => {
  jest.spyOn(api, 'placeNames').mockRejectedValue(new ApiError(404, 'not_found', ''));
  const items = [{ id: 'stib', name: 'STIB-MIVB', shortName: 'STIB' }, { id: 'delijn', name: 'De Lijn', shortName: 'De Lijn' }] as Carrier[];
  jest.spyOn(api, 'carriers').mockResolvedValue({ status: 200, headers: new Headers(), body: { items } });
  await loadCarriers();
  expect(carrierNames(['stib', 'delijn'])).toBe('STIB, De Lijn');
  await chooseLanguage('nl');
  expect(carrierNames(['stib', 'delijn'])).toBe('MIVB, De Lijn');
  await chooseLanguage('en');
  expect(carrierNames(['stib'])).toBe('STIB');
});
