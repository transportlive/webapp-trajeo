import type { PlanLeg } from '@/models/itinerary';
import { strings } from '@/i18n';
import { formatStopName, normalizeText, platformText } from './network';
import { formatDuration } from './time';

/** Written "1 min" at most. */
const SHORT_WALK_SECONDS = 90;
/** Some places carry the platform in their name: "GEMBLOUX Gare - Quai 12". */
const NAMED_PLATFORM = /[\s-]+(?:quai|voie|perron)\s+(\S+)$/i;

const placeKey = (name: string) => normalizeText(name.replace(NAMED_PLATFORM, ''));

/** A walk that only leads to another platform of the same place, between two rides. Null for any other leg. */
export function platformChange(legs: PlanLeg[], index: number): { platform: string | null } | null {
  const leg = legs[index];
  const next = legs[index + 1];
  if (leg.mode !== 'walk' || !next || next.mode === 'walk' || index === 0 || legs[index - 1].mode === 'walk') return null;
  if (leg.arrival - leg.departure >= SHORT_WALK_SECONDS) return null;
  const { from, to } = leg;
  if (!from.name || !to.name || placeKey(from.name) !== placeKey(to.name)) return null;
  // The same platform: there is nothing to change.
  if (from.stopId && from.stopId === to.stopId) return null;
  const platform = to.platform ?? next.from.platform ?? NAMED_PLATFORM.exec(to.name)?.[1];
  const text = platformText(platform, next.mode);
  // It comes inside a sentence.
  return { platform: text && text.charAt(0).toLocaleLowerCase('fr-BE') + text.slice(1) };
}

/** What to do on foot, in a few words. */
export function walkSummary(legs: PlanLeg[], index: number): string {
  const change = platformChange(legs, index);
  if (change) return strings.trip.changePlatformShort(change.platform);
  return strings.trip.walk(formatDuration(legs[index].arrival - legs[index].departure));
}

/** The same, as an instruction. */
export function walkInstruction(legs: PlanLeg[], index: number): string {
  const change = platformChange(legs, index);
  if (change) return strings.trip.changePlatform(change.platform);
  const { to, departure, arrival } = legs[index];
  return strings.trip.walkTo(formatDuration(arrival - departure), to.name ? formatStopName(to.name).stop : strings.trip.destination);
}
