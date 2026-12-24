import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/client';
import { api } from '@/api/endpoints';
import { session } from '@/api/session';
import type { HistoryRange } from '@/api/types';
import { useZones } from '@/features/board';
import { serverConfig, useFeedMode } from '@/features/config';
import { locate, userLocation } from '@/features/location';
import { useFilm, useHistoryRange } from '@/features/film';
import { focusMap, useMapScene } from '@/features/mapScene';
import { preferences } from '@/features/preferences';
import { MAX_RADIUS, MIN_RADIUS, RADIUS_STEP, adoptZone, draftKey, filmStart, radiusToRatio, ratioToRadius, setRadius, startZone, zoneDraft } from '@/features/zone';
import { ZoneResults } from '@/features/ZoneResults';
import { strings } from '@/i18n';
import { dateField, parseDateTime } from '@/lib/brussels';
import { bboxAround } from '@/lib/geo';
import { useResource, writeResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatClock, formatRadius } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Slider } from '@/ui/Slider';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const DAY = 86_400;
const FILM_WINDOW = 1_800;
/** The counted circle may lie this far from the one placed, in metres: room for it is kept in view. */
const MAX_SHIFT = 180;
/** The circle must rest before figures are asked for. */
const SETTLE_MS = 450;
const DAYS = { day: 1, week: 7, month: 30 } as const;
type PeriodKind = keyof typeof DAYS | 'custom';
interface Period {
  from: number;
  to: number;
}

function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export default function ZonePage() {
  const { center, radiusMeters, dragging, placed } = useStore(zoneDraft, (state) => state);
  const [notLocated, setNotLocated] = useState(false);
  const range = useHistoryRange();

  // The page always opens with a circle: placing one is never a riddle.
  const lastView = useStore(preferences, (state) => state.lastView);
  useEffect(() => {
    // Opened from a link, the page comes before the first view of the map.
    if (lastView && !zoneDraft.get().center) startZone(lastView.center);
  }, [lastView]);
  // Bring the circle in view when it is placed, not at every change of its radius.
  useEffect(() => {
    const timer = setTimeout(() => {
      const draft = zoneDraft.get();
      if (draft.center) focusMap({ bbox: bboxAround(draft.center, draft.radiusMeters + MAX_SHIFT) });
    }, 60);
    return () => clearTimeout(timer);
  }, [placed]);

  useMapScene(useMemo(() => ({ zone: center ? { center, radiusMeters, editable: true } : null }), [center, radiusMeters]));

  const place = () => {
    if (lastView) startZone(lastView.center, radiusMeters, zoneDraft.get().savedId);
  };
  const placeOnMe = async () => {
    const position = userLocation.get().position ?? (await locate());
    setNotLocated(!position);
    if (position) startZone(position, radiusMeters, zoneDraft.get().savedId);
  };
  const step = (direction: 1 | -1, big: boolean) => setRadius(radiusMeters + direction * RADIUS_STEP * (big ? 4 : 1));

  return (
    <View>
      <PeekArea>
        <SheetHeader title={strings.zone.title} />
        <View style={styles.radius}>
          <Txt token="label">{strings.zone.radius}</Txt>
          <Txt token="heading">{formatRadius(radiusMeters)}</Txt>
        </View>
        <Slider
          label={strings.zone.radius}
          valueText={formatRadius(radiusMeters)}
          ratio={radiusToRatio(radiusMeters)}
          ends={[formatRadius(MIN_RADIUS), formatRadius(MAX_RADIUS)]}
          color="accent"
          onMove={(ratio) => setRadius(ratioToRadius(ratio), true)}
          onEnd={() => zoneDraft.set({ dragging: false })}
          onStep={step}
        />
      </PeekArea>
      <Txt token="meta" color="inkSecondary">
        {strings.zone.how}
      </Txt>
      <View style={styles.block}>
        <ButtonRow>
          <Button label={strings.zone.center} onPress={place} />
          <Button label={strings.zone.mine} onPress={() => void placeOnMe()} />
        </ButtonRow>
        <LinkButton label={strings.zone.search} onPress={() => router.push({ pathname: '/search', params: { pick: 'zone' } })} />
      </View>
      {notLocated ? <Notice text={strings.location.denied} /> : null}
      {range.data && center ? (
        range.data.to > range.data.from ? (
          <Figures range={range.data} dragging={dragging} />
        ) : (
          <Notice text={strings.past.unavailable} />
        )
      ) : range.error ? (
        <ErrorNotice error={range.error} onRetry={range.refresh} />
      ) : null}
      <SaveZone />
      <Txt token="meta" color="inkSecondary" style={styles.block}>
        {strings.zone.privacy}
      </Txt>
    </View>
  );
}

function Figures({ range, dragging }: { range: HistoryRange; dragging: boolean }) {
  const { center, radiusMeters } = useStore(zoneDraft, (state) => state);
  const filmed = useFilm() === 'all';
  const retention = useStore(serverConfig, (state) => state.config?.history.retentionDays ?? 30);
  const replayed = useFeedMode() === 'replay';
  const [kind, setKind] = useState<PeriodKind>('day');
  const [custom, setCustom] = useState<Period | null>(null);
  // Fixed when the page opens: a period that slides would ask for the same figures again and again.
  const [end] = useState(range.to);
  const longest = Math.min(30, retention) * DAY;

  const period = kind === 'custom' ? custom : { from: end - Math.min(longest, DAYS[kind] * DAY), to: end };
  const circle = useSettled(draftKey({ center, radiusMeters, dragging }), SETTLE_MS);
  // The key stays in memory: the circle itself travels in the body of the request.
  const keyOf = (name: string | null) => (name && period ? `zone/${name}/${period.from}/${period.to}` : null);
  const result = useResource(
    keyOf(circle),
    (signal) => api.zoneHistory({ center: center!, radiusMeters, ...period! }, signal),
    { staleMs: 300_000 },
  );
  // The server counts a circle on a grid: the page moves to that one, with the answer already there.
  const answer = result.data;
  const from = period?.from;
  const to = period?.to;
  useEffect(() => {
    if (!answer?.zone || !circle || dragging) return;
    const adopted = adoptZone(answer.zone, circle);
    if (adopted) writeResource(`zone/${adopted}/${from}/${to}`, answer);
  }, [answer, circle, dragging, from, to]);
  const unsupported = result.error instanceof ApiError && result.error.status === 404;

  const film = () => {
    // Not `period!`: the compiler of React would then read it before a period is chosen.
    if (!period) return;
    const to = Math.min(end, period.to);
    filmStart.set({ at: Math.max(period.from, to - FILM_WINDOW), min: end - longest, max: end });
    router.push('/film');
  };

  return (
    <View>
      <SectionTitle>{strings.zone.period}</SectionTitle>
      <Segmented
        label={strings.zone.period}
        value={kind}
        onChange={setKind}
        options={(['day', 'week', 'month', 'custom'] as const)
          .filter((value) => value === 'custom' || DAYS[value] <= Math.max(1, retention))
          .map((value) => ({ value, label: strings.zone.periods[value] }))}
      />
      {kind === 'custom' ? <CustomPeriod end={end} longest={longest} onChange={setCustom} /> : null}
      {period ? (
        <View accessibilityLiveRegion="polite" style={styles.block}>
          {unsupported ? <Notice text={strings.zone.unsupported} /> : result.error && !result.waiting ? <ErrorNotice error={result.error} onRetry={result.refresh} /> : null}
          {(result.data?.demo ?? replayed) && result.data ? <Notice text={strings.stats.demo} /> : null}
          {result.waiting ? <Notice text={strings.errors.waiting} /> : null}
          {result.data ? <ZoneResults data={result.data} /> : result.error || result.waiting ? null : <Skeleton lines={3} />}
          {filmed && result.data && result.data.coverage.observedShare > 0 ? <Button label={strings.zone.film} kind="primary" onPress={film} style={styles.block} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function CustomPeriod({ end, longest, onChange }: { end: number; longest: number; onChange: (period: Period) => void }) {
  const [fields, setFields] = useState({ fromDate: dateField(end - DAY), fromTime: formatClock(end - DAY), toDate: dateField(end), toTime: formatClock(end) });
  const [error, setError] = useState<string | null>(null);
  const field = (name: keyof typeof fields) => ({
    value: fields[name],
    onChangeText: (text: string) => setFields({ ...fields, [name]: text }),
    keyboardType: 'numbers-and-punctuation' as const,
  });
  const apply = () => {
    const from = parseDateTime(fields.fromDate, fields.fromTime);
    const to = parseDateTime(fields.toDate, fields.toTime);
    if (from === null || to === null) return setError(strings.zone.invalid);
    if (to <= from) return setError(strings.zone.invalidOrder);
    // Fields hold whole minutes: the last one may end just after the recording.
    if (from < end - longest - 60 || from >= end) return setError(strings.zone.invalidRange(longest / DAY));
    setError(null);
    onChange({ from, to: Math.min(to, end) });
  };
  return (
    <View style={styles.block}>
      <View style={styles.fields}>
        <View style={styles.date}>
          <Field label={strings.zone.from} maxLength={10} {...field('fromDate')} />
        </View>
        <View style={styles.time}>
          <Field label={strings.zone.time} maxLength={5} {...field('fromTime')} />
        </View>
      </View>
      <View style={styles.fields}>
        <View style={styles.date}>
          <Field label={strings.zone.to} maxLength={10} {...field('toDate')} />
        </View>
        <View style={styles.time}>
          <Field label={strings.zone.time} maxLength={5} {...field('toTime')} />
        </View>
      </View>
      {error ? <Notice text={error} tone="danger" /> : null}
      <Button label={strings.zone.apply} onPress={apply} />
    </View>
  );
}

function SaveZone() {
  const { center, radiusMeters, savedId } = useStore(zoneDraft, (state) => state);
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const { items, unsupported, save } = useZones();
  const known = items?.find((item) => item.id === savedId);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [state, setState] = useState<{ busy: boolean; text?: string; error?: unknown }>({ busy: false });
  if (!center) return null;
  if (!signedIn) {
    return (
      <Txt token="meta" color="inkSecondary" style={styles.block}>
        {strings.zone.saveNeedsAccount}
      </Txt>
    );
  }
  if (unsupported || !items) return null;
  const value = name ?? known?.name ?? '';
  const submit = async () => {
    setState({ busy: true });
    try {
      const saved = await save(known?.id ?? null, { name: value.trim(), center: { lat: center.lat, lon: center.lon }, radiusMeters });
      zoneDraft.set({ savedId: saved.id });
      setState({ busy: false, text: strings.zone.saved });
      setOpen(false);
    } catch (error) {
      setState({ busy: false, error });
    }
  };
  if (!known && items.length >= 10) return <Notice text={strings.zone.full} />;
  return (
    <View style={styles.block}>
      {state.text ? <Notice text={state.text} tone="ok" /> : null}
      {open || known ? (
        <>
          <Field label={strings.zone.saveName} value={value} onChangeText={setName} maxLength={40} />
          {state.error ? <ErrorNotice error={state.error} /> : null}
          <Button
            label={known ? strings.zone.update : strings.zone.save}
            busy={state.busy}
            disabled={value.trim().length === 0}
            onPress={() => void submit()}
          />
        </>
      ) : (
        <Button label={strings.zone.save} onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  radius: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  block: { marginTop: space.x4 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.x3 },
  date: { flexGrow: 3, flexBasis: 160 },
  time: { flexGrow: 2, flexBasis: 110 },
});
