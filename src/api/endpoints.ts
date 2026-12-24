import type { Bbox, LatLon } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import { getDeviceId } from '@/lib/device';
import { query, request, requestAs } from './client';
import type {
  Alert,
  BodyReceipt,
  BusBody,
  Config,
  Commute,
  CrowdingLevel,
  CrowdingReceipt,
  DashboardData,
  DashboardPeriod,
  Dataset,
  Departure,
  Favorite,
  FeedList,
  FollowKind,
  GeoPlace,
  HistoryRange,
  Notice,
  Notify,
  OpenStats,
  OwnPhoto,
  Page,
  Photo,
  PlanRequest,
  PlanResult,
  Progress,
  RouteDetail,
  SearchResult,
  Stop,
  StopDetail,
  TicketOptions,
  User,
  Vehicle,
  VehicleDetail,
  Widget,
  Zone,
  ZoneHistory,
  ZoneRequest,
} from './types';

type Signal = AbortSignal | undefined;
const id = encodeURIComponent;

export const api = {
  config: (signal?: Signal) => request<Config>('/v1/config', { signal }),
  vehicles: (bbox: Bbox | null, routes: string[] | null, signal?: Signal) =>
    request<FeedList<Vehicle>>(`/v1/vehicles${query({ bbox: bbox && formatBbox(bbox), routes: routes?.join(',') })}`, { signal }),
  vehicle: (handle: number, signal?: Signal) => request<VehicleDetail>(`/v1/vehicles/${handle}`, { signal }),
  route: (routeId: string, signal?: Signal) => request<RouteDetail>(`/v1/routes/${id(routeId)}`, { signal }),
  stops: (bbox: Bbox, kinds: 'stop' | 'station' | null, signal?: Signal) =>
    request<{ items: Stop[]; truncated: boolean }>(`/v1/stops${query({ bbox: formatBbox(bbox), kinds })}`, { signal }),
  stop: (stopId: string, signal?: Signal) => request<StopDetail>(`/v1/stops/${id(stopId)}`, { signal }),
  departures: (stopId: string, limit: number, signal?: Signal) =>
    request<FeedList<Departure>>(`/v1/stops/${id(stopId)}/departures${query({ limit })}`, { signal }),
  search: (text: string, signal?: Signal) => request<SearchResult>(`/v1/search${query({ q: text })}`, { signal }),
  alerts: (
    params: { routeId?: string; stopId?: string; state?: 'active' | 'upcoming' | 'all'; cursor?: string; limit?: number },
    signal?: Signal,
  ) => request<FeedList<Alert>>(`/v1/alerts${query({ ...params, lang: 'fr' })}`, { signal }),
  /** Both ends are null before the first recording: an empty range here. */
  historyRange: async (signal?: Signal): Promise<HistoryRange> => {
    const { from, to, ...rest } = await request<Omit<HistoryRange, 'from' | 'to'> & { from: number | null; to: number | null }>('/v1/history/range', { signal });
    return { ...rest, from: from ?? 0, to: to ?? 0 };
  },
  history: async (from: number, to: number, bbox: Bbox | null, routes: string[] | null, step: number | null, signal?: Signal) => {
    const params = query({ from, to, bbox: bbox && formatBbox(bbox), routes: routes?.join(','), step });
    const { body } = await requestAs(`/v1/history${params}`, (response) => response.arrayBuffer(), { signal, timeoutMs: 20_000 });
    return body ?? new ArrayBuffer(0);
  },
  /** POST on purpose: coordinates never end up in a URL. */
  plan: (body: PlanRequest, signal?: Signal) =>
    request<PlanResult>('/v1/plan', { method: 'POST', body, signal, timeoutMs: 20_000 }),
  /** Three calls whose content says where someone lives or goes: always in the body, never in a URL. */
  geocode: (body: { query: string; near?: LatLon; limit?: number }, signal?: Signal) =>
    request<{ items: GeoPlace[] }>('/v1/geocode', { method: 'POST', body, signal }),
  reverseGeocode: ({ lat, lon }: LatLon, signal?: Signal) =>
    request<{ item: GeoPlace | null }>('/v1/geocode/reverse', { method: 'POST', body: { lat, lon }, signal }),
  zoneHistory: (body: ZoneRequest, signal?: Signal) =>
    request<ZoneHistory>('/v1/history/zone', { method: 'POST', body, signal, timeoutMs: 30_000 }),
  zoneFrames: async (body: ZoneRequest, signal?: Signal) => {
    const answer = await requestAs('/v1/history/zone/frames', (response) => response.arrayBuffer(), { method: 'POST', body, signal, timeoutMs: 30_000 });
    return answer.body ?? new ArrayBuffer(0);
  },
  tickets: (signal?: Signal) => request<TicketOptions>('/v1/tickets/options', { signal }),
  stats: (signal?: Signal) => request<OpenStats>('/v1/open/stats', { signal }),
  datasets: (signal?: Signal) => request<{ items: Dataset[] }>('/v1/open/datasets', { signal }),

  reportCrowding: async (body: { vehicleHandle: number; level: CrowdingLevel; lat?: number; lon?: number }, auth: boolean) =>
    request<CrowdingReceipt>('/v1/reports/crowding', {
      method: 'POST',
      body,
      auth,
      headers: { 'X-Device-Id': await getDeviceId() },
    }),

  reportBody: async (body: { vehicleHandle: number; body: Exclude<BusBody, 'unknown'>; lat?: number; lon?: number }, auth: boolean) =>
    request<BodyReceipt>('/v1/reports/body', {
      method: 'POST',
      body,
      auth,
      headers: { 'X-Device-Id': await getDeviceId() },
    }),

  me: (signal?: Signal) => request<User>('/v1/me', { auth: true, signal }),
  /** A new password goes through `changePassword` of the session module. */
  updateMe: (body: { displayName?: string; gamification?: boolean } | { email: string; currentPassword: string }) =>
    request<User>('/v1/me', { method: 'PATCH', body, auth: true }),
  deleteMe: (currentPassword: string) => request<void>('/v1/me', { method: 'DELETE', body: { currentPassword }, auth: true }),
  exportMe: async () => (await requestAs('/v1/me/export', (response) => response.text(), { auth: true, timeoutMs: 30_000 })).body ?? '',
  progress: (signal?: Signal) => request<Progress>('/v1/me/progress', { auth: true, signal }),
  favorites: () => request<{ items: Favorite[] }>('/v1/me/favorites', { auth: true }),
  putFavorite: (kind: FollowKind, itemId: string, notify: Notify) =>
    request<Favorite>(`/v1/me/favorites/${kind}/${id(itemId)}`, { method: 'PUT', body: { notify }, auth: true }),
  deleteFavorite: (kind: FollowKind, itemId: string) =>
    request<void>(`/v1/me/favorites/${kind}/${id(itemId)}`, { method: 'DELETE', auth: true }),
  addDevice: (pushToken: string, platform: string) =>
    request<void>('/v1/me/devices', { method: 'POST', body: { pushToken, platform }, auth: true }),
  removeDevice: (pushToken: string, platform: string) =>
    request<void>('/v1/me/devices', { method: 'DELETE', body: { pushToken, platform }, auth: true }),

  zones: (signal?: Signal) => request<{ items: Zone[] }>('/v1/me/zones', { auth: true, signal }),
  addZone: (body: Omit<Zone, 'id'>) => request<Zone>('/v1/me/zones', { method: 'POST', body, auth: true }),
  updateZone: (zoneId: string, body: Partial<Omit<Zone, 'id'>>) =>
    request<Zone>(`/v1/me/zones/${id(zoneId)}`, { method: 'PATCH', body, auth: true }),
  deleteZone: (zoneId: string) => request<void>(`/v1/me/zones/${id(zoneId)}`, { method: 'DELETE', auth: true }),
  commutes: (signal?: Signal) => request<{ items: Commute[] }>('/v1/me/commutes', { auth: true, signal }),
  addCommute: (body: Omit<Commute, 'id'>) => request<Commute>('/v1/me/commutes', { method: 'POST', body, auth: true }),
  updateCommute: (commuteId: string, body: Partial<Omit<Commute, 'id'>>) =>
    request<Commute>(`/v1/me/commutes/${id(commuteId)}`, { method: 'PATCH', body, auth: true }),
  deleteCommute: (commuteId: string) => request<void>(`/v1/me/commutes/${id(commuteId)}`, { method: 'DELETE', auth: true }),
  dashboard: (signal?: Signal) => request<{ widgets: Widget[] }>('/v1/me/dashboard', { auth: true, signal }),
  putDashboard: (widgets: Widget[]) => request<{ widgets: Widget[] }>('/v1/me/dashboard', { method: 'PUT', body: { widgets }, auth: true }),
  dashboardData: (period: DashboardPeriod, signal?: Signal) =>
    request<DashboardData>(`/v1/me/dashboard/data${query({ period })}`, { auth: true, signal, timeoutMs: 30_000 }),

  photos: (routeId: string, cursor?: string, signal?: Signal) =>
    request<Page<Photo>>(`/v1/photos${query({ routeId, cursor })}`, { signal }),
  myPhotos: (signal?: Signal) => request<Page<OwnPhoto>>('/v1/me/photos', { auth: true, signal }),
  sendPhoto: (form: FormData) =>
    request<{ id: string; status: 'pending' }>('/v1/photos', { method: 'POST', form, auth: true, timeoutMs: 60_000 }),
  deletePhoto: (photoId: string) => request<void>(`/v1/photos/${id(photoId)}`, { method: 'DELETE', auth: true }),
  flagPhoto: (
    photoId: string,
    body: { reason: string; explanation: string; contactName: string; contactEmail: string; goodFaith: boolean },
  ) => request<{ noticeId: string }>(`/v1/photos/${id(photoId)}/flag`, { method: 'POST', body }),
  notice: (noticeId: string, signal?: Signal) => request<Notice>(`/v1/notices/${id(noticeId)}`, { signal }),
};
