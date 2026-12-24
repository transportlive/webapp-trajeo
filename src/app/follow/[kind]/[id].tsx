import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { session } from '@/api/session';
import type { FollowKind } from '@/models/favorite';
import { DEFAULT_NOTIFY, removeFollow, saveFollow, useFollow } from '@/features/follows';
import { goBack } from '@/features/navigation';
import { useRoute } from '@/features/network';
import { enablePush, push, pushSupported } from '@/features/push';
import { strings } from '@/i18n';
import { formatStopName } from '@/lib/network';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { DayPicker } from '@/ui/DayPicker';
import { Field } from '@/ui/Field';
import { LineSign } from '@/features/transit/LineSign';
import { RouteTags } from '@/features/transit/RouteTags';
import { SectionTitle, SwitchRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const normalizeTime = (text: string) => (/^\d:[0-5]\d$/.test(text) ? `0${text}` : text);

export default function FollowRuleScreen() {
  const { kind, id, name = '' } = useLocalSearchParams<{ kind: FollowKind; id: string; name?: string }>();
  const existing = useFollow(kind, id);
  const route = useRoute(kind === 'route' ? id : null);
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const pushToken = useStore(push, (state) => state.token);
  const initial = existing?.notify ?? DEFAULT_NOTIFY;
  const [days, setDays] = useState(initial.days);
  const [allDay, setAllDay] = useState(!initial.from);
  const [from, setFrom] = useState(initial.from ?? '07:00');
  const [to, setTo] = useState(initial.to ?? '09:00');
  const [delay, setDelay] = useState(initial.delayMinutes ?? 0);
  const [alerts, setAlerts] = useState(initial.alerts);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const start = normalizeTime(from.trim());
  const end = normalizeTime(to.trim());
  const invalidTime = !allDay && !(TIME.test(start) && TIME.test(end));
  const label = existing?.name || name || route?.longName || id;
  const shown = kind === 'stop' ? formatStopName(label) : null;

  const save = () => {
    saveFollow(kind, id, label, { alerts, delayMinutes: delay || null, days, from: allDay ? null : start, to: allDay ? null : end });
    goBack('/following');
  };

  const askPush = async () => {
    setAsking(true);
    const result = await enablePush();
    setAsking(false);
    setPushNote(result === 'granted' ? null : result === 'denied' ? strings.rule.pushDenied : result === 'failed' ? strings.rule.pushFailed : strings.rule.pushWeb);
  };

  return (
    <Screen>
      <View style={styles.header}>
        {route ? <LineSign route={route} /> : null}
        <View style={styles.grow}>
          <Txt token="bodyStrong">{route?.longName ?? ([shown?.stop, shown?.locality].filter(Boolean).join(', ') || label)}</Txt>
          {route ? <RouteTags route={route} /> : null}
        </View>
      </View>

      <SectionTitle>{strings.rule.when}</SectionTitle>
      <DayPicker days={days} onChange={setDays} />
      <SwitchRow label={strings.rule.allDay} value={allDay} onChange={setAllDay} />
      {allDay ? null : (
        <>
          <View style={styles.times}>
            <View style={styles.grow}>
              <Field label={strings.rule.from} value={from} onChangeText={setFrom} maxLength={5} keyboardType="numbers-and-punctuation" />
            </View>
            <View style={styles.grow}>
              <Field label={strings.rule.to} value={to} onChangeText={setTo} maxLength={5} keyboardType="numbers-and-punctuation" />
            </View>
          </View>
          {invalidTime ? <Txt color="danger">{strings.rule.invalidTime}</Txt> : null}
        </>
      )}

      <SectionTitle>{strings.rule.what}</SectionTitle>
      <Txt style={styles.gap}>{strings.rule.delay}</Txt>
      <Segmented
        label={strings.rule.delay}
        value={delay}
        onChange={setDelay}
        options={[{ value: 0, label: strings.rule.delayOff }, ...[5, 10, 15].map((value) => ({ value, label: strings.rule.delayFrom(value) }))]}
      />
      <SwitchRow label={strings.rule.alerts} value={alerts} onChange={setAlerts} />

      <View style={styles.push}>
        {!pushSupported ? (
          <Meta>
            {strings.rule.pushWeb}
          </Meta>
        ) : !signedIn ? (
          <>
            <Meta>
              {strings.rule.needsAccount}
            </Meta>
            <LinkButton label={strings.rule.createAccount} onPress={() => router.push('/account/sign-in')} />
          </>
        ) : pushToken ? (
          <Txt token="meta">{strings.rule.pushOn}</Txt>
        ) : (
          <Button label={strings.rule.pushEnable} busy={asking} onPress={() => void askPush()} />
        )}
        {pushNote ? <Notice text={pushNote} /> : null}
        <Meta>
          {strings.rule.limits}
        </Meta>
      </View>

      <ButtonRow>
        <Button label={strings.common.save} kind="primary" disabled={invalidTime || days.length === 0} onPress={save} />
        {existing ? (
          <Button
            label={strings.rule.unfollow}
            kind="danger"
            onPress={() => {
              removeFollow(kind, id);
              goBack('/following');
            }}
          />
        ) : null}
      </ButtonRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  grow: { flex: 1 },
  times: { flexDirection: 'row', gap: space.x3 },
  gap: { marginBottom: space.x2 },
  push: { marginVertical: space.x4, gap: space.x2 },
});
