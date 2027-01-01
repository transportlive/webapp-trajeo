import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '@/api';
import { patiently } from '@/api/retry';
import { trip } from '@/features/trip';
import { strings } from '@/i18n';
import type { SharedJourney } from '@/lib/journeyLink';
import { parseJourney, sameJourney } from '@/lib/journeyLink';

type State = 'loading' | 'found' | 'gone' | 'failed';

/** The first bus may be a little early on its timetable. */
const EARLY_SECONDS = 60;

/** With the carriers of the journey first: those that its reader leaves out must not hide it. */
async function search({ from, to, at, maxWalkMeters, carriers }: SharedJourney, signal: AbortSignal) {
  const ask = (more: { carriers?: string[] }) =>
    patiently(() => api.plan({ from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon }, time: at - EARLY_SECONDS, arriveBy: false, maxWalkMeters, ...more }, signal), signal);
  const { itineraries } = await ask(carriers.length ? { carriers } : {});
  return itineraries.length || !carriers.length ? itineraries : (await ask({})).itineraries;
}

/** Finds the journey of a shared link again, and puts its places in the search. Null when the page was opened another way. */
export function useSharedJourney() {
  // Of this page only: under another tab it keeps its journey, and does not search again.
  const hash = useLocalSearchParams<{ '#'?: string }>()['#'];
  const [attempt, setAttempt] = useState(0);
  const key = `${attempt} ${hash}`;
  const [outcome, setOutcome] = useState<{ key: string; state: State; changed: boolean; error: unknown } | null>(null);
  useEffect(() => {
    const journey = hash ? parseJourney(hash) : null;
    if (!journey) return;
    const controller = new AbortController();
    const { signal } = controller;
    const from = { ...journey.from, name: journey.from.name || strings.share.start };
    const to = { ...journey.to, name: journey.to.name || strings.share.end };
    trip.set({ from, to, result: null, selected: null });
    search(journey, signal).then(
      (found) => {
        if (signal.aborted) return;
        const same = sameJourney(journey, found);
        const itinerary = same ?? found[0] ?? null;
        if (itinerary) trip.set({ selected: itinerary, selectedFor: { from, to, maxWalkMeters: journey.maxWalkMeters } });
        setOutcome({ key, state: itinerary ? 'found' : 'gone', changed: !same, error: null });
      },
      (error: unknown) => {
        if (!signal.aborted) setOutcome({ key, state: 'failed', changed: false, error });
      },
    );
    return () => controller.abort();
  }, [hash, key]);
  if (!hash || !parseJourney(hash)) return null;
  const now = outcome?.key === key ? outcome : { state: 'loading' as State, changed: false, error: null };
  return { state: now.state, changed: now.changed, error: now.error, retry: () => setAttempt(attempt + 1) };
}
