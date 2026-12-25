import type { Alert } from '../../src/models/alert.ts';
import { now } from './settings.ts';
import { patterns, platforms, routeById } from './data.ts';

/** Some are written in one language only, as those of a real operator. The answer says which one it is. */
export function alertIn(alert: Alert, wanted: string): Alert {
  const stop = /arrêt (.+) non desservi/.exec(alert.header)?.[1];
  const words: Record<string, [string, string]> = stop
    ? {
        nl: [`Werken: halte ${stop} niet bediend`, `Voorbeeld voor de ontwikkeling.\nTijdens de werken gebruikt u de volgende halte in plaats van ${stop}.`],
        en: [`Works: stop ${stop} not served`, `Development example.\nDuring the works, use the next stop instead of ${stop}.`],
      }
    : {};
  const [header, description] = words[wanted] ?? [alert.header, alert.description];
  return { ...alert, header, description, language: words[wanted] ? wanted : 'fr' };
}

export const alerts: Alert[] = patterns.flatMap((pattern, i) => {
  if (i % 2) return [];
  const day = Math.floor(now() / 86_400) * 86_400;
  const upcoming = i % 6 === 0;
  const stop = platforms.get(pattern.stops[Math.min(2, pattern.stops.length - 1)].id)!;
  return [
    {
      id: `${pattern.carrierId}:mock-alert-${i}`,
      carrierId: pattern.carrierId,
      header: i % 4 === 0 ? `Travaux : arrêt ${stop.name} non desservi` : `Déviation, ligne ${routeById.get(pattern.routeId)!.shortName}`,
      description: `Exemple de développement.\nL'arrêt ${stop.name} est reporté à l'arrêt suivant pendant les travaux.`,
      url: null,
      cause: 10,
      effect: i % 4 === 0 ? 1 : 4,
      active: !upcoming,
      periods: [upcoming ? { start: day + 3 * 86_400, end: day + 10 * 86_400 } : { start: day - 86_400, end: i % 8 === 2 ? null : day + 5 * 86_400 }],
      routeIds: [pattern.routeId],
      stopIds: i % 4 === 0 ? [stop.id] : [],
      tripIds: [],
    },
  ];
});
