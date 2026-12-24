import { api } from '@/api/endpoints';
import type { FilmMode, HistoryRange } from '@/api/types';
import { useResource } from '@/lib/resource';

/** What was recorded, and who can be watched moving in it. */
export const useHistoryRange = () => useResource<HistoryRange>('history-range', (signal) => api.historyRange(signal), { staleMs: 300_000 });

/** Null until the server answered: nothing leads to a film before that. When it cannot answer, the page says why. */
export function useFilm(): FilmMode | null {
  const { data, error } = useHistoryRange();
  return data ? (data.film ?? 'all') : error ? 'all' : null;
}
