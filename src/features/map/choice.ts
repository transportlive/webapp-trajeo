import type { LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';

export type Choice = { kind: 'vehicles'; handles: number[] } | { kind: 'point'; point: LatLon & { name?: string } } | { kind: 'traffic'; ids: number[] };

/** What the page `/choice` shows. In memory only, and never in its address: a point may be a home. */
export const mapChoice = createStore({ choice: null as Choice | null });
