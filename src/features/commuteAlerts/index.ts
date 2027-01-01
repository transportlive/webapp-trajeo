import { api } from '@/api';
import { ApiError } from '@/api/client';
import { invalidateResources, useResource } from '@/api/resource';
import { session } from '@/api/session';
import type { CommuteAlert, CommuteDeparture, CommuteRule, CommuteRuleSettings } from '@/models/commuteAlert';
import { carrierNames } from '@/features/carriers';
import { strings } from '@/i18n';
import { kindNoun } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatClock, formatWeekdayClock } from '@/lib/time';

/** Starts with `me/`: signing out forgets it. */
const KEY = 'me/commute-alerts';

export const DEFAULT_RULE = { minutesBefore: 30, quiet: null, showPlaces: false } satisfies Partial<CommuteRuleSettings>;

export function useCommuteAlerts() {
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const { data, error, refresh } = useResource(signedIn ? KEY : null, api.commuteAlerts, { staleMs: 20_000, pollMs: 60_000 });
  const changed = () => {
    invalidateResources(KEY);
    refresh();
  };
  return {
    rules: data?.rules,
    items: data?.items,
    demo: data?.demo ?? false,
    error,
    refresh,
    /** A server without them, or an account whose list is not known yet. */
    unsupported: error instanceof ApiError && error.status === 404,
    /** Null turns it off. */
    async setRule(commuteId: string, settings: Partial<CommuteRuleSettings> | null) {
      if (settings) await api.putCommuteRule(commuteId, settings);
      else await api.deleteCommuteRule(commuteId);
      changed();
    },
    async remove(alertId: string) {
      await api.deleteCommuteAlert(alertId);
      changed();
    },
  };
}

/** Still of use: the bus, or the one given instead, has not arrived. */
export const isCurrent = (alert: CommuteAlert, now: number) => now <= Math.max(alert.arrival, alert.next?.arrival ?? 0);

const kindOf = (item: CommuteDeparture) => kindNoun(item.kind);

/** "Votre bus de 07:42 ne roule pas" */
export function alertTitle(alert: CommuteAlert): string {
  const texts = strings.commuteAlert;
  const says = alert.state === 'restored' ? texts.restored : texts.reasons[alert.reason];
  return says(kindOf(alert), formatClock(alert.departure));
}

/** One line about the next departure. */
export function nextText(alert: CommuteAlert): string {
  const texts = strings.commuteAlert;
  if (alert.state === 'restored') return texts.restoredDetail;
  const ride = alert.next?.rides[0];
  if (!alert.next || !ride) return alert.nextState === 'none' ? texts.none : texts.pending;
  return texts.next(formatClock(ride.departure), kindOf(ride), ride.line, formatClock(alert.next.arrival));
}

/** What the switch does now, in words. */
export function watchText({ watch, next }: CommuteRule): string {
  const texts = strings.commuteAlert.watch;
  if (watch === 'noDirect' || !next) return texts.noDirect;
  const carrier = carrierNames([next.carrierId]);
  if (watch === 'notPublished') return texts.notPublished(carrier);
  const departure = texts.on(kindOf(next), next.line, formatWeekdayClock(next.departure));
  return watch === 'silent' ? `${departure} ${texts.silent(carrier)}` : departure;
}
