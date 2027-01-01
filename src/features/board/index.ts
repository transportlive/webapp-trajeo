import { ApiError } from '@/api/client';
import { api } from '@/api';
import { session } from '@/api/session';
import type { Commute } from '@/models/commute';
import type { DashboardPeriod, Widget, WidgetType } from '@/models/widget';
import type { Zone } from '@/models/zone';
import { invalidateResources, useResource, writeResource } from '@/api/resource';
import { createStore, useStore } from '@/lib/store';

export const MAX_WIDGETS = 12;
export const MAX_COMMUTES = 5;
export const MAX_ZONES = 10;

/** An older server does not know these addresses at all. */
export const isUnsupported = (error: unknown) => error instanceof ApiError && error.status === 404;

const useSignedIn = () => useStore(session, (state) => state.status === 'signedIn');

/** Every key starts with `me/`: signing out forgets the data. */
function useList<T>(key: string, load: (signal: AbortSignal) => Promise<{ items: T[] }>) {
  const signedIn = useSignedIn();
  const { data, error, refresh } = useResource(signedIn ? key : null, load, { staleMs: 60_000 });
  return { items: data?.items, error, refresh, unsupported: isUnsupported(error) };
}

const changed = (list: string) => {
  invalidateResources(`me/${list}`);
  invalidateResources('me/board-data');
};

export function useZones() {
  const list = useList<Zone>('me/zones', api.zones);
  const save = async (id: string | null, body: Omit<Zone, 'id'>) => {
    const zone = await (id ? api.updateZone(id, body) : api.addZone(body));
    changed('zones');
    list.refresh();
    return zone;
  };
  const remove = async (id: string) => {
    await api.deleteZone(id);
    changed('zones');
    list.refresh();
  };
  return { ...list, save, remove };
}

export function useCommutes() {
  const list = useList<Commute>('me/commutes', api.commutes);
  const save = async (id: string | null, body: Omit<Commute, 'id'>) => {
    const commute = await (id ? api.updateCommute(id, body) : api.addCommute(body));
    changed('commutes');
    list.refresh();
    return commute;
  };
  const remove = async (id: string) => {
    await api.deleteCommute(id);
    changed('commutes');
    list.refresh();
  };
  return { ...list, save, remove };
}

/** Kept while the app is open, so that a return to the page finds the same view. */
export const boardView = createStore({ period: '30d' as DashboardPeriod });

/** One change after the other: two quick moves must not arrive in the wrong order. */
let saving: Promise<unknown> = Promise.resolve();

export function saveBoard(widgets: Widget[]): Promise<void> {
  const task = saving.then(async () => {
    await api.putDashboard(widgets);
    if (saving === settled) writeResource('me/board', { widgets });
  });
  const settled = task.catch(() => {});
  saving = settled;
  return task;
}

export function useBoard() {
  const signedIn = useSignedIn();
  const { data, error, refresh } = useResource(signedIn ? 'me/board' : null, api.dashboard, { staleMs: 60_000 });
  return { widgets: data?.widgets, error, refresh, save: saveBoard, unsupported: isUnsupported(error) };
}

export const newWidget = (type: WidgetType, params: Record<string, string>): Widget => ({
  id: `${type}-${Date.now().toString(36)}`,
  type,
  params,
});

/** Two blocks with the same figures. */
export const isSameWidget = (one: Widget, other: Widget) =>
  one.type === other.type && Object.keys({ ...one.params, ...other.params }).every((name) => one.params[name] === other.params[name]);

/** Moves one block by one place. Returns the same list when it is already at the end. */
export function moveWidget(widgets: Widget[], id: string, delta: 1 | -1): Widget[] {
  const from = widgets.findIndex((widget) => widget.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= widgets.length) return widgets;
  const next = [...widgets];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
