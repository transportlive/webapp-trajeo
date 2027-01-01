import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import type { Commute } from '@/models/commute';
import type { CommuteRule } from '@/models/commuteAlert';
import { useCommutes } from '@/features/board';
import { ForMembers } from '@/features/board/ForMembers';
import { useCommuteAlerts } from '@/features/commuteAlerts';
import { AlertFields, formError, formOf, settingsOf } from '@/features/commuteAlerts/AlertFields';
import { useCarriers } from '@/features/carriers';
import { goBack } from '@/features/navigation';
import { picked } from '@/features/picker';
import { groupText } from '@/features/transit/LineFilter';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { parseTime } from '@/lib/brussels';
import { groupLines } from '@/lib/lineGroups';
import { useResourceFor } from '@/api/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { DayPicker } from '@/ui/DayPicker';
import { Field } from '@/ui/Field';
import { CheckRow, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** Limit of the server. One name may stand for a hundred routes of a railway. */
const MAX_ROUTES = 200;

const twoDigits = (time: string) => time.trim().replace(/[h.]/, ':').padStart(5, '0');

const useStation = (id: string | null) => useResourceFor(id, (known) => `stop/${known}`, api.stop, { staleMs: 3_600_000 });

export default function CommuteScreen() {
  return (
    <ForMembers>
      <CommutePage />
    </ForMembers>
  );
}

function CommutePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, error, refresh, save, remove } = useCommutes();
  const alerts = useCommuteAlerts();
  const known = items?.find((item) => item.id === id);
  // The form starts from what is saved: it waits for it, but not for a server that does not answer.
  if (known && !alerts.rules && !alerts.error) return <Screen><Skeleton lines={4} /></Screen>;
  if (id !== 'new' && !known) {
    return <Screen>{error ? <ErrorNotice error={error} onRetry={refresh} /> : items ? <Notice text={strings.errors.byCode.not_found} /> : <Skeleton lines={4} />}</Screen>;
  }
  const rule = alerts.rules?.find((item) => item.commuteId === id);
  return <CommuteForm key={id} known={known} rule={rule} setRule={alerts.error ? null : alerts.setRule} onSave={(savedId, body) => save(known?.id ?? savedId, body)} onDelete={known ? () => remove(known.id) : undefined} />;
}

function CommuteForm({ known, rule, setRule, onSave, onDelete }: {
  known?: Commute;
  rule: CommuteRule | undefined;
  /** Null: this server has no such alert, or does not answer. */
  setRule: ReturnType<typeof useCommuteAlerts>['setRule'] | null;
  onSave: (savedId: string | null, body: Omit<Commute, 'id'>) => Promise<Commute>;
  onDelete?: () => Promise<void>;
}) {
  useEffect(() => picked.set({ route: null, stop: null, stopTo: null }), []);
  const answer = useStore(picked, (state) => state);
  const fromId = answer.stop?.id ?? known?.fromStopId ?? null;
  const toId = answer.stopTo?.id ?? known?.toStopId ?? null;
  const start = useStation(fromId);
  const end = useStation(toId);
  const [name, setName] = useState(known?.name ?? '');
  const [days, setDays] = useState(known?.days ?? [1, 2, 3, 4, 5]);
  const [between, setBetween] = useState<[string, string]>(known?.between ?? ['07:00', '08:30']);
  const [routeIds, setRouteIds] = useState<string[]>(known?.routeIds ?? []);
  const [alert, setAlert] = useState(() => formOf(rule));
  /** Saved, when only the alert was refused: a second try must not add the journey twice. */
  const [saved, setSaved] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [opens, closes] = between.map(parseTime);
  const timeError = opens === null || closes === null ? strings.rule.invalidTime : closes <= opens ? strings.commute.invalidOrder : null;
  const same = fromId !== null && fromId === toId;
  const shared = (start.data?.routes ?? []).filter((route) => end.data?.routes.some((other) => other.id === route.id));

  const chosen = shared.length ? routeIds.filter((routeId) => shared.some((route) => route.id === routeId)) : routeIds;
  const tooMany = chosen.length > MAX_ROUTES;

  const alertError = formError(alert, between);
  const allCarriers = useCarriers();
  // An operator that publishes no delay says nothing of its cancelled trips either.
  const mute = allCarriers.filter(({ id, capabilities }) => !capabilities.delays && shared.some((route) => route.carrierId === id && (!chosen.length || chosen.includes(route.id))));

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      goBack('/board/places');
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };
  const submit = () => {
    if (!fromId || !toId) return;
    return run(async () => {
      const body = {
        name: name.trim(),
        fromStopId: fromId,
        toStopId: toId,
        // Lines that do not link the two stops any more are dropped.
        routeIds: chosen,
        days,
        between: [twoDigits(between[0]), twoDigits(between[1])] as [string, string],
      };
      const commuteId = (await onSave(saved, body)).id;
      setSaved(commuteId);
      if (setRule && (alert.on || rule)) await setRule(commuteId, alert.on ? settingsOf(alert) : null);
    });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: known ? strings.commute.editTitle : strings.commute.newTitle }} />
      <Field label={strings.commute.name} hint={strings.commute.nameHint} value={name} onChangeText={setName} maxLength={40} />
      <Divider />
      <ListRow
        title={strings.commute.fromStop}
        detail={answer.stop ? placeName(answer.stop.name) : (start.data ? placeName(start.data.stop.name) : (fromId ? strings.common.loading : strings.commute.choose))}
        onPress={() => router.push({ pathname: '/search', params: { pick: 'stop' } })}
      />
      <Divider />
      <ListRow
        title={strings.commute.toStop}
        detail={answer.stopTo ? placeName(answer.stopTo.name) : (end.data ? placeName(end.data.stop.name) : (toId ? strings.common.loading : strings.commute.choose))}
        onPress={() => router.push({ pathname: '/search', params: { pick: 'stopTo' } })}
      />
      <Divider />
      {same ? <Txt color="danger">{strings.commute.sameStop}</Txt> : null}

      {shared.length > 1 ? (
        <>
          <SectionTitle>{strings.commute.lines}</SectionTitle>
          <CheckRow label={strings.commute.linesAll} checked={routeIds.length === 0} onChange={() => setRouteIds([])} />
          {groupLines(shared).map((group) => (
            <CheckRow
              key={group.key}
              label={groupText(group)}
              checked={group.ids.some((routeId) => routeIds.includes(routeId))}
              onChange={(checked) => {
                const others = routeIds.filter((routeId) => !group.ids.includes(routeId));
                setRouteIds(checked ? [...others, ...group.ids] : others);
              }}
            />
          ))}
          {tooMany ? <Txt color="danger">{strings.commute.tooManyLines}</Txt> : null}
        </>
      ) : null}

      <SectionTitle>{strings.commute.days}</SectionTitle>
      <DayPicker days={days} onChange={setDays} />
      <View style={styles.times}>
        <View style={styles.grow}>
          <Field label={strings.commute.between} value={between[0]} onChangeText={(text) => setBetween([text, between[1]])} maxLength={5} keyboardType="numbers-and-punctuation" />
        </View>
        <View style={styles.grow}>
          <Field label={strings.commute.and} value={between[1]} onChangeText={(text) => setBetween([between[0], text])} maxLength={5} keyboardType="numbers-and-punctuation" />
        </View>
      </View>
      {timeError ? <Txt color="danger">{timeError}</Txt> : null}
      <Meta style={styles.note}>
        {strings.commute.betweenNote}
      </Meta>

      {setRule ? <AlertFields form={alert} onChange={setAlert} between={between} mute={mute.map(({ shortName }) => shortName).join(', ')} /> : null}

      {error ? <ErrorNotice error={error} full={strings.commute.full} /> : null}
      <Button
        label={strings.common.save}
        kind="primary"
        busy={busy}
        disabled={!name.trim() || !fromId || !toId || same || days.length === 0 || tooMany || timeError !== null || alertError !== null}
        onPress={() => void submit()}
      />
      {onDelete && known ? (
        confirming ? (
          <View style={styles.note}>
            <Notice text={strings.board.deleteConfirm(known.name)} tone="danger" />
            <ButtonRow>
              <Button label={strings.common.cancel} onPress={() => setConfirming(false)} />
              <Button label={strings.common.delete} kind="danger" busy={busy} onPress={() => void run(onDelete)} />
            </ButtonRow>
          </View>
        ) : (
          <LinkButton label={strings.commute.delete} color="danger" onPress={() => setConfirming(true)} />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', gap: space.x3, marginTop: space.x4 },
  grow: { flex: 1 },
  note: { marginVertical: space.x3 },
});
