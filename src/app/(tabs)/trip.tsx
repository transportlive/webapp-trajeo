import { router } from 'expo-router';
import { ArrowUpDown, Ticket } from '@/ui/icons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { patiently } from '@/api/retry';
import type { Itinerary } from '@/models/itinerary';
import { carrierNames, useCarriers, useTripFilter } from '@/features/carriers';
import { locate } from '@/features/location';
import { openOnMap } from '@/features/navigation';
import { preferences } from '@/features/preferences';
import { TripOptions } from '@/features/TripOptions';
import { ItineraryRow, distinction } from '@/features/TripResults';
import { brusselsTime, setTripPlace, trip } from '@/features/trip';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { colon } from '@/i18n/formats';
import { serviceNow, useServiceNow } from '@/lib/clock';
import { distanceMeters } from '@/lib/geo';
import { isFiltered } from '@/lib/networkFilter';
import { useStore } from '@/lib/store';
import { formatClock, formatDistance } from '@/lib/time';
import { radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button, ButtonRow, IconButton, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Pressy } from '@/ui/Pressy';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const WALK_CHOICES = [500, 1000, 2000] as const;
const LATER_SECONDS = 1800;
/** Closer than this, there is nothing to plan. */
const SAME_PLACE_METERS = 30;

function PlaceButton({ side }: { side: 'from' | 'to' }) {
  const palette = usePalette();
  const place = useStore(trip, (state) => state[side]);
  const label = side === 'from' ? strings.trip.from : strings.trip.to;
  return (
    <Pressy
      onPress={() => router.push({ pathname: '/search', params: { pick: side } })}
      accessibilityLabel={`${side === 'from' ? strings.trip.pickFrom : strings.trip.pickTo}${colon()} ${place ? placeName(place.name) : strings.trip.choose}`}
      style={[styles.place, { borderColor: palette.lineControl, backgroundColor: palette.raised }]}
    >
      <Txt token="label" color="inkSecondary" style={styles.placeLabel}>
        {label}
      </Txt>
      <Txt token={place ? 'bodyStrong' : 'body'} color={place ? 'ink' : 'inkSecondary'} style={styles.grow}>
        {place ? placeName(place.name) : strings.trip.choose}
      </Txt>
    </Pressy>
  );
}

export default function TripScreen() {
  const now = useServiceNow(15_000);
  const { from, to, when, result, criteria } = useStore(trip, (state) => state);
  const maxWalkMeters = useStore(preferences, (state) => state.maxWalkMeters);
  const filter = useTripFilter();
  // An older server does not know these two.
  const options = isFiltered(filter) ? filter : null;
  const names = carrierNames(useCarriers().filter((carrier) => carrier.available).map(({ id }) => id));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notLocated, setNotLocated] = useState(false);
  const [asked, setAsked] = useState<{ time: number; arriveBy: boolean } | null>(null);
  const wanted = JSON.stringify([when, maxWalkMeters, options]);
  // An answer for other places or criteria than those shown is of no use.
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), [from, to, wanted]);
  const [failed, setFailed] = useState<{ error: unknown; wanted: string } | null>(null);
  const error = failed?.wanted === wanted ? failed.error : null;
  const timeInvalid = when.mode !== 'now' && brusselsTime(now, when.time, 0) === null;

  const plan = async (time: number, arriveBy: boolean) => {
    if (!from || !to) return;
    const { signal } = (running.current = new AbortController());
    setBusy(true);
    setFailed(null);
    setAsked({ time, arriveBy });
    try {
      const planned = await patiently(
        () => api.plan({ from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon }, time, arriveBy, maxWalkMeters, ...options }, signal),
        signal,
      );
      if (!signal.aborted) trip.set({ result: planned, criteria: wanted });
    } catch (caught) {
      if (signal.aborted) return;
      setFailed({ error: caught, wanted });
      trip.set({ result: null });
    } finally {
      setBusy(false);
    }
  };

  const search = () => {
    if (when.mode === 'now') return plan(serviceNow(), false);
    const time = brusselsTime(serviceNow(), when.time, when.day === 'tomorrow' ? 1 : 0);
    if (time !== null) return plan(time, when.mode === 'arrive');
  };

  const fromHere = async () => {
    setLocating(true);
    const position = await locate();
    setLocating(false);
    setNotLocated(!position);
    if (position) setTripPlace('from', { ...position, name: strings.location.mine });
  };

  const open = (itinerary: Itinerary) => {
    if (from && to) trip.set({ selected: itinerary, selectedFor: { from, to, maxWalkMeters } });
    openOnMap('/itinerary');
  };
  const itineraries = criteria === wanted ? result?.itineraries : undefined;
  const samePlace = from !== null && to !== null && distanceMeters(from.lat, from.lon, to.lat, to.lon) < SAME_PLACE_METERS;

  return (
    <Screen topInset>
      <Txt token="title" heading style={styles.title}>
        {strings.trip.title}
      </Txt>
      <View style={styles.places}>
        <View style={[styles.grow, styles.stack]}>
          <PlaceButton side="from" />
          <PlaceButton side="to" />
        </View>
        <IconButton label={strings.trip.swap} icon={ArrowUpDown} onPress={() => trip.set({ from: to, to: from, result: null })} />
      </View>
      {from ? null : <LinkButton label={strings.location.mine} onPress={() => void fromHere()} />}
      {locating ? <Txt color="inkSecondary">{strings.common.loading}</Txt> : null}
      {notLocated && !from ? <Notice text={strings.location.denied} /> : null}

      <View style={styles.block}>
        <Segmented
          label={strings.trip.leaveNow}
          value={when.mode}
          onChange={(mode) =>
            trip.set({
              when: mode === 'now' ? { mode } : { mode, time: when.mode === 'now' ? formatClock(now + 900) : when.time, day: when.mode === 'now' ? 'today' : when.day },
            })
          }
          options={[
            { value: 'now', label: strings.trip.leaveNow },
            { value: 'leave', label: strings.trip.leaveAt },
            { value: 'arrive', label: strings.trip.arriveAt },
          ]}
        />
      </View>
      {when.mode === 'now' ? null : (
        <View style={styles.block}>
          <Field
            label={strings.trip.timeLabel}
            value={when.time}
            onChangeText={(time) => trip.set({ when: { ...when, time } })}
            inputMode="numeric"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={timeInvalid ? strings.trip.invalidTime : null}
          />
          <Segmented
            label={strings.trip.today}
            value={when.day}
            onChange={(day) => trip.set({ when: { ...when, day } })}
            options={[
              { value: 'today', label: strings.trip.today },
              { value: 'tomorrow', label: strings.trip.tomorrow },
            ]}
          />
        </View>
      )}
      <View style={styles.block}>
        <Txt token="label">{strings.trip.maxWalk}</Txt>
        <Segmented
          label={strings.trip.maxWalk}
          value={maxWalkMeters}
          onChange={(value) => preferences.set({ maxWalkMeters: value })}
          options={WALK_CHOICES.map((value) => ({ value, label: formatDistance(value) }))}
        />
      </View>
      <TripOptions />
      <Button
        label={strings.trip.search}
        kind="primary"
        busy={busy}
        disabled={!from || !to || samePlace || timeInvalid}
        onPress={() => void search()}
        style={styles.block}
      />

      {samePlace ? <Notice text={strings.trip.samePlace} /> : null}
      {error ? <ErrorNotice error={error} onRetry={() => void search()} /> : null}
      {busy && !itineraries ? <Skeleton lines={3} /> : null}
      {itineraries?.length === 0 ? <Notice text={options ? `${strings.trip.none} ${strings.trip.narrow}` : strings.trip.none} /> : null}
      {itineraries?.length ? (
        <View style={styles.block}>
          {itineraries.slice(0, 3).map((itinerary, index) => (
            <ItineraryRow
              key={`${itinerary.departure}-${itinerary.arrival}-${index}`}
              itinerary={itinerary}
              note={distinction(itineraries.slice(0, 3), index)}
              now={now}
              onPress={open}
            />
          ))}
          <ButtonRow>
            <Button label={strings.trip.earlier} disabled={busy || !asked} onPress={() => asked && void plan(asked.time - LATER_SECONDS, asked.arriveBy)} />
            <Button label={strings.trip.later} disabled={busy || !asked} onPress={() => asked && void plan(asked.time + LATER_SECONDS, asked.arriveBy)} />
          </ButtonRow>
          <Meta style={styles.block}>
            {`${result?.ranking === 'latestDeparture' ? strings.trip.rankingLatest : strings.trip.ranking} ${strings.trip.walking}`}
          </Meta>
        </View>
      ) : null}

      <SectionTitle>{strings.trip.ticket}</SectionTitle>
      <Divider />
      <TicketRow />
      <Meta style={styles.block}>
        {`${strings.trip.scope(names)} ${strings.trip.privacy}`}
      </Meta>
    </Screen>
  );
}

function TicketRow() {
  const palette = usePalette();
  return (
    <ListRow
      lead={<Ticket size={size.icon} strokeWidth={1.75} color={palette.ink} />}
      title={strings.ticket.choose}
      detail={strings.ticket.each}
      onPress={() => router.push('/tickets')}
    />
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: space.x3 },
  places: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  stack: { gap: space.x2 },
  grow: { flex: 1 },
  place: {
    minHeight: size.touch + 4,
    borderWidth: 1,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.x2,
    paddingHorizontal: space.x3,
    paddingVertical: space.x2,
  },
  placeLabel: { minWidth: 24 },
  block: { marginTop: space.x4, gap: space.x1 },
});
