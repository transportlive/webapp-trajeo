import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { api } from '@/api';
import { keepTrying } from '@/api/keepTrying';
import { clearResources } from '@/api/resource';
import { session } from '@/api/session';
import { nameCarriers } from '@/features/carriers';
import { loadPlaceNames } from '@/features/placeNames';
import { trip } from '@/features/trip';
import type { TripPlace } from '@/features/trip';
import { applyLanguage, prepareLanguage, strings } from '@/i18n';
import { language, locale, parseLanguage, pickLanguage } from '@/i18n/language';
import type { Language } from '@/i18n/language';
import { createStore } from '@/lib/store';

const KEY = 'trajeo.language';
/** A slow network shows French rather than nothing; the right language comes when it is there. */
const TEXTS_PATIENCE_MS = 6_000;
/** The names of the stops may come later: they are only better, not necessary. */
const NAMES_PATIENCE_MS = 1_500;

/** What is drawn. Every page is drawn again when it changes: see `_layout.tsx`. */
export const appLanguage = createStore<{ language: Language; ready: boolean }>({ language: 'fr', ready: false });

const onWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const waited = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * From a page of the site in this language: "/?lang=nl". It holds for this visit only: that page may be in the
 * language of a stop, not of its reader.
 */
function languageOfAddress(): Language | null {
  if (!onWeb) return null;
  try {
    const found = parseLanguage(new URLSearchParams(window.location.search).get('lang'));
    if (found) window.sessionStorage.setItem(KEY, found);
    return found ?? parseLanguage(window.sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** What the browser or the phone prefers, in order. */
const deviceLanguages = (): readonly string[] => (onWeb ? (window.navigator.languages ?? [window.navigator.language]) : [Intl.DateTimeFormat().resolvedOptions().locale]);

/** On the web this is read at once, so that nothing waits for it. */
function storedOnWeb(): Language | null {
  try {
    return parseLanguage(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

const keep = (next: Language) => void AsyncStorage.setItem(KEY, next).catch(() => {});

/** The names that the app itself gives to a place, stored in a trip as if they were names of stops. */
export const ownPlaces = () => [strings.location.mine, strings.places.home, strings.places.work, strings.trip.point];

function show(next: Language) {
  const before = ownPlaces();
  applyLanguage(next);
  const after = new Map(ownPlaces().map((name, index) => [before[index], name]));
  const { from, to, selectedFor } = trip.get();
  const renamed = (place: TripPlace | null) => place && { ...place, name: after.get(place.name) ?? place.name };
  if (from || to) trip.set({ from: renamed(from), to: renamed(to) });
  if (selectedFor) trip.set({ selectedFor: { ...selectedFor, from: renamed(selectedFor.from)!, to: renamed(selectedFor.to)! } });
  if (onWeb) document.documentElement.lang = locale();
  nameCarriers();
  // The operators write some texts in several languages: those of the other one are asked for again.
  for (const answer of ['alert', 'detour', 'stop/', 'route/', 'me/board-preview/']) clearResources(answer);
}

/** Texts first, then names if they are quick. Nothing is drawn again yet. */
async function load(next: Language) {
  await prepareLanguage(next);
  show(next);
  await Promise.race([loadPlaceNames(), waited(NAMES_PATIENCE_MS)]).catch(() => {});
}

async function change(next: Language) {
  await load(next);
  appLanguage.set({ language: next, ready: true });
}

/** Once, before anything is drawn. Nothing waits for a French reader on the web. */
export function startLanguage(): void {
  const begin = (stored: Language | null) => {
    const asked = languageOfAddress();
    const wanted = stored ?? asked ?? pickLanguage(deviceLanguages());
    if (wanted === 'fr') {
      if (onWeb) document.documentElement.lang = locale();
      return appLanguage.set({ ready: true });
    }
    void Promise.race([change(wanted), waited(TEXTS_PATIENCE_MS)])
      .catch(() => {})
      .then(() => {
        if (appLanguage.get().ready) return;
        appLanguage.set({ ready: true });
        keepTrying(async () => {
          // Another one was chosen by hand meanwhile.
          if (language() === 'fr') await change(wanted);
        });
      });
  };
  if (onWeb) begin(storedOnWeb());
  else
    AsyncStorage.getItem(KEY).then(
      (text) => begin(parseLanguage(text)),
      () => begin(null),
    );
}

/** The choice of the person, kept on this device. Fails when its texts cannot be downloaded: nothing changes then. */
export async function chooseLanguage(next: Language): Promise<void> {
  if (next === appLanguage.get().language) return;
  await change(next);
  keep(next);
  void tellAccount().catch(() => {});
}

/** For a television: the language of its board. The caller draws itself again; the choice of this device stays. */
export async function borrowLanguage(next: Language): Promise<void> {
  if (next !== language()) await load(next);
}

/** The e-mails and notifications of an account follow the app that was used last. An older server has no such field. */
export async function tellAccount(): Promise<void> {
  const { user } = session.get();
  if (!user || user.language === undefined || user.language === language()) return;
  session.set({ user: await api.updateMe({ language: language() }) });
}
