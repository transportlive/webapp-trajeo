import type { CarrierStatus, FeedKind } from '../../src/models/carrier.ts';
import { SILENT, carrierById, carriers } from './carriers.ts';
import { version } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure } from './http.ts';
import { vehiclesAt } from './live.ts';
import { feedTime, now } from './settings.ts';

const SILENT_FOR = 2400;

function statusOf(id: string): CarrierStatus {
  const { available, capabilities } = carrierById.get(id)!;
  const kinds: FeedKind[] = [capabilities.positions === 'measured' ? 'positions' : 'tripUpdates', ...(capabilities.delays ? [] : (['waitingTimes'] as const)), 'alerts'];
  const silent = id === SILENT;
  return {
    id,
    available,
    timetable: { version, from: '2026-12-01', to: '2027-01-31' },
    feeds: kinds.map((kind) => ({ kind, feedTime: silent ? feedTime() - SILENT_FOR : feedTime(), fresh: !silent })),
    vehicles: vehiclesAt(now(), null, null, { carriers: new Set([id]), kinds: null }).length,
  };
}

export async function carrierRoutes({ request, path }: Call): Promise<Answer | undefined> {
  const [, resource, id, action] = path;
  if (resource !== 'carriers' || request.method !== 'GET') return undefined;
  if (!id) return { json: { items: carriers }, etag: `"carriers-${carriers.length}"` };
  const carrier = carrierById.get(id);
  if (!carrier) throw new Failure(404, 'not_found');
  if (!action) return { json: statusOf(id) };
  if (action !== 'tickets') return undefined;
  // No price was checked: only the official link.
  return { json: { officialOnly: true, notice: 'Development data.', purchase: { website: carrier.website, ios: null, android: null }, products: [], source: 'mock', sourceDate: '2026-12-22' } };
}
