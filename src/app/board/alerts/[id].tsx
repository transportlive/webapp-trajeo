import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import type { CommuteAlert, WayRide } from '@/models/commuteAlert';
import { ForMembers } from '@/features/board/ForMembers';
import { useCarrierNames } from '@/features/carriers';
import { alertTitle, nextText, useCommuteAlerts } from '@/features/commuteAlerts';
import { goBack, openLine, openStop } from '@/features/navigation';
import { useRoute } from '@/features/network';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { LineSign } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { kindName, kindNoun, platformText } from '@/lib/network';
import { formatClock, formatDistance, formatDuration, formatWeekdayClock } from '@/lib/time';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { Divided, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

export default function CommuteAlertScreen() {
  return (
    <ForMembers>
      <CommuteAlertPage />
    </ForMembers>
  );
}

function CommuteAlertPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alert = useResource(`me/commute-alert/${id}`, (signal) => api.commuteAlert(id, signal), { staleMs: 15_000, pollMs: 30_000 });
  return (
    <Screen>
      <Pending resource={alert} lines={4} />
      {alert.data ? <Details alert={alert.data} /> : null}
    </Screen>
  );
}

function Ride({ ride }: { ride: WayRide }) {
  const texts = strings.commuteAlert;
  const route = useRoute(ride.routeId);
  const stop = (time: number, { name, platform }: WayRide['from']) => [texts.boardAt(formatClock(time), placeName(name)), platformText(platform, ride.kind)].filter(Boolean).join(' · ');
  const lines = [texts.towards(placeName(ride.headsign)), stop(ride.departure, ride.from), stop(ride.arrival, ride.to)];
  return (
    <Divided>
      <ListRow
        lead={<LineSign route={route ?? { shortName: ride.line, color: null }} />}
        title={`${kindName(ride.kind)} ${ride.line}`}
        detail={lines.join('\n')}
        trail={<CarrierBadge carrierId={ride.carrierId} />}
        onPress={() => openLine(ride.routeId)}
      />
    </Divided>
  );
}

function Details({ alert }: { alert: CommuteAlert }) {
  const texts = strings.commuteAlert;
  const names = useCarrierNames();
  const { remove, demo } = useCommuteAlerts();
  const [error, setError] = useState<unknown>(null);
  const { next } = alert;
  // Of the vehicle, as in the notification; the journey itself may start with some steps.
  const leaves = next?.rides[0]?.departure ?? alert.departure;
  const isRestored = alert.state === 'restored';
  const discard = async () => {
    try {
      await remove(alert.id);
      goBack('/board/alerts');
    } catch (caught) {
      setError(caught);
    }
  };
  return (
    <>
      {demo ? <Notice text={texts.demo} /> : null}
      <Txt token="title" heading>{alertTitle(alert)}</Txt>
      <Txt style={styles.line}>{`${formatWeekdayClock(alert.departure)}, ${kindNoun(alert.kind)} ${alert.line}`}</Txt>
      <Txt color="inkSecondary">{`${placeName(alert.from)} – ${placeName(alert.to)}`}</Txt>
      <Meta style={styles.line}>{texts.announced(names([alert.carrierId]), formatClock(alert.updatedAt))}</Meta>
      {alert.fresh ? null : <Notice text={texts.old(names([alert.carrierId]))} tone="late" />}

      {isRestored ? (
        <Notice text={texts.restoredDetail} />
      ) : (
        <>
          <SectionTitle>{texts.nextTitle}</SectionTitle>
          <Divider />
          {next ? (
            <>
              <View style={styles.summary}>
                <Txt token="minutes">{`${formatClock(leaves)} – ${formatClock(next.arrival)}`}</Txt>
                <Meta>{texts.lasts(formatDuration(next.arrival - leaves), next.transfers)}</Meta>
              </View>
              <Divider />
              {next.rides.map((ride) => (
                <Ride key={`${ride.tripId}/${ride.departure}`} ride={ride} />
              ))}
              {next.walkMeters >= 50 ? <Meta style={styles.line}>{texts.walk(formatDistance(next.walkMeters))}</Meta> : null}
              {next.unconfirmed.length ? <Notice text={texts.unconfirmed(names(next.unconfirmed))} /> : null}
              {next.rides[0] ? <LinkButton label={texts.allDepartures(placeName(next.rides[0].from.name))} onPress={() => openStop(next.rides[0]!.from.stopId)} /> : null}
            </>
          ) : (
            <Txt style={styles.summary}>{nextText(alert)}</Txt>
          )}
        </>
      )}
      {error ? <ErrorNotice error={error} /> : null}
      <View style={styles.end}>
        <LinkButton label={texts.delete} color="danger" onPress={() => void discard()} />
        <Meta>{texts.deleteNote}</Meta>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  line: { marginTop: space.x2 },
  summary: { paddingVertical: space.x3, gap: space.x1 },
  end: { marginTop: space.x5 },
});
