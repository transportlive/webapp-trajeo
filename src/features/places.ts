import type { GeoPlace } from '@/models/place';
import type { Stop } from '@/models/stop';
import { ApiError } from '@/api/client';
import { api } from '@/api';
import { serverConfig } from '@/features/config';
import { userLocation } from '@/features/location';
import { preferences } from '@/features/preferences';
import type { TripPlace } from '@/features/trip';
import { strings } from '@/i18n';
import type { LatLon } from '@/lib/geo';
import { useResourceFor } from '@/api/resource';
import { createPersistedStore, createStore, useStore } from '@/lib/store';

const MAX_RECENT = 6;

/** Where someone lives, works and goes. On this device only: never sent to the account, never in a page address. */
export const places = createPersistedStore('trajeo.places', {
  home: null as TripPlace | null,
  work: null as TripPlace | null,
  recent: [] as TripPlace[],
});

const samePlace = (a: LatLon, b: LatLon) => Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;

export const rememberPlace = (place: TripPlace) =>
  places.set(({ recent }) => ({ recent: [place, ...recent.filter((other) => !samePlace(other, place))].slice(0, MAX_RECENT) }));

export const erasePlaces = () => places.set({ home: null, work: null, recent: [] });

/**
 * The two lines of a suggestion. A label reads "Rue de Fer 12, 5020 Champion", where Champion is a
 * village of the municipality: the second line then says "5020 Champion (Namur)".
 */
export function placeLines({ label, postalCode, municipality }: GeoPlace): { title: string; detail: string } {
  const cut = postalCode ? label.lastIndexOf(`, ${postalCode} `) : -1;
  if (cut < 0) return { title: label, detail: '' };
  const locality = label.slice(cut + 2);
  return { title: label.slice(0, cut), detail: municipality && !locality.includes(municipality) ? `${locality} (${municipality})` : locality };
}

const HOUSE = /(^|\s)\d{1,3}\s?[a-z]?($|[\s,])/i;
/** A house number was typed, but the best answers are whole streets. */
export const lacksNumber = (query: string, found: GeoPlace[]) =>
  HOUSE.test(query) && found[0]?.kind === 'street' && !/\d/.test(placeLines(found[0]).title);

const STREET_WORD =
  /(^|\s)(rue|avenue|av|boulevard|bd|chauss[ée]e|place|pl|all[ée]e|chemin|clos|impasse|quai|route|sentier|square|ruelle|dr[èe]ve|faubourg|cit[ée]|r[ée]sidence|voie|am|auf|zum|zur)\.?\s|(stra(ss|ß)e|weg|platz|gasse|straat|laan|plein|dreef|kaai|lei|baan|steeg|hof)(\s|$)|(^|\s)(street|road|lane|square)(\s|$)/i;
const HOUSE_NUMBER = /(^|\s)\d{1,4}\s?[a-z]?($|[\s,])/i;

/** True for what may be someone's address: such a text goes in the body of a POST, never in a URL. */
export const looksLikeAddress = (query: string) => STREET_WORD.test(`${query} `) || (HOUSE_NUMBER.test(query) && /\p{L}{3}/u.test(query));

/** What is left when an older server can only search by URL. */
export const withoutNumbers = (query: string) => query.replace(/\d+\s?[a-z]?(?=$|[\s,])/gi, '').replace(/[\s,]+/g, ' ').trim();

/** The stops of an address search, for the texts that are not sent to the search of the network. */
const asStops = (items: GeoPlace[]): Stop[] =>
  items.flatMap(({ kind, stopId, label, lat, lon }) => (kind === 'stop' && stopId ? [{ id: stopId, name: label, lat, lon, kind: 'station' as const, wheelchair: 0 as const }] : []));

/** False once the server answered that it has no such service: no use in asking at every key. */
const addressSearch = createStore({ supported: true });

/** About one kilometre: enough to sort suggestions, too coarse to tell where someone is. */
const roughly = ({ lat, lon }: LatLon): LatLon => ({ lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });

/** Suggestions while typing. A new query cancels the previous one. */
export function useAddresses(query: string | null) {
  const supported = useStore(addressSearch, (state) => state.supported);
  // The key stays in memory: the query itself travels in the body of the request.
  const result = useResourceFor(
    query && query.length >= 3 && supported ? query : null,
    (text) => `geocode/${text.toLowerCase()}`,
    async (text, signal) => {
      const { lastView } = preferences.get();
      const near = userLocation.get().position ?? (lastView && lastView.zoom >= 9 ? lastView.center : null);
      try {
        const { items } = await api.geocode({ query: text, near: near ? roughly(near) : undefined, limit: 12 }, signal);
        return { places: items.filter((item) => item.kind !== 'stop'), stops: asStops(items) };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) addressSearch.set({ supported: false });
        throw error;
      }
    },
    { staleMs: 600_000 },
  );
  return { ...result, supported };
}

/** The nearest known address, as "près de …". Null while it is looked for, and where there is none. */
export function useNearestAddress(point: LatLon | null): string | null {
  // The coordinates travel in the body of the request, like the text of a search.
  const { data } = useResourceFor(point, ({ lat, lon }) => `reverse/${lat.toFixed(5)},${lon.toFixed(5)}`, api.reverseGeocode, { staleMs: 600_000 });
  return data?.item ? strings.map.near(data.item.label) : null;
}

/** Attribution of the address data: the words of the server when it has some. */
export function useAddressAttribution(): string {
  return useStore(serverConfig, (state) => {
    const list = state.config?.attributions;
    const own = Array.isArray(list) ? list.find((item) => item.id === 'addresses' || /adresse/i.test(item.text)) : undefined;
    return own?.text ?? strings.search.attribution;
  });
}
