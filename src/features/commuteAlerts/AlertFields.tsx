import { StyleSheet, View } from 'react-native';
import type { CommuteRule, CommuteRuleSettings } from '@/models/commuteAlert';
import { NotificationsHere } from '@/features/NotificationsHere';
import { strings } from '@/i18n';
import { parseTime } from '@/lib/brussels';
import { space } from '@/theme/tokens';
import { Field } from '@/ui/Field';
import { SectionTitle, SwitchRow } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** What is typed, before it is checked. */
export interface AlertForm {
  on: boolean;
  minutesBefore: number;
  /** Empty: the start of the commute. */
  departure: string;
  isQuiet: boolean;
  quiet: [string, string];
  showPlaces: boolean;
}

export const formOf = (rule: CommuteRule | undefined): AlertForm => ({
  on: rule !== undefined,
  minutesBefore: rule?.minutesBefore ?? 30,
  departure: rule?.departure ?? '',
  isQuiet: Boolean(rule?.quiet),
  quiet: rule?.quiet ?? ['22:00', '06:00'],
  showPlaces: rule?.showPlaces ?? false,
});

const twoDigits = (time: string) => time.trim().replace(/[h.]/, ':').padStart(5, '0');

/** Text of the first mistake, null when it can be sent. */
export function formError(form: AlertForm, between: [string, string]): string | null {
  if (!form.on) return null;
  const [opens, closes] = between.map(parseTime);
  if (form.departure.trim()) {
    const time = parseTime(form.departure);
    if (time === null) return strings.rule.invalidTime;
    if (opens !== null && closes !== null && (time < opens || time >= closes)) return strings.commuteAlert.outside(...between);
  }
  if (!form.isQuiet) return null;
  const [from, to] = form.quiet.map(parseTime);
  if (from === null || to === null) return strings.rule.invalidTime;
  return from === to ? strings.commuteAlert.sameQuiet : null;
}

export const settingsOf = (form: AlertForm): Partial<CommuteRuleSettings> => ({
  minutesBefore: form.minutesBefore,
  ...(form.departure.trim() ? { departure: twoDigits(form.departure) } : null),
  quiet: form.isQuiet ? [twoDigits(form.quiet[0]), twoDigits(form.quiet[1])] : null,
  showPlaces: form.showPlaces,
});

const LEADS = [15, 30, 45, 60, 90];

export function AlertFields({ form, onChange, between, mute }: {
  form: AlertForm;
  onChange: (form: AlertForm) => void;
  between: [string, string];
  /** Names of the carriers of these stops that do not publish their cancellations. */
  mute: string;
}) {
  const texts = strings.commuteAlert;
  const set = (patch: Partial<AlertForm>) => onChange({ ...form, ...patch });
  const error = formError(form, between);
  const leads = LEADS.includes(form.minutesBefore) ? LEADS : [...LEADS, form.minutesBefore].sort((a, b) => a - b);
  return (
    <View>
      <SectionTitle>{texts.section}</SectionTitle>
      <SwitchRow label={texts.switch} detail={texts.switchDetail} value={form.on} onChange={(on) => set({ on })} />
      {mute ? <Notice text={texts.watch.notPublished(mute)} /> : null}
      {form.on ? (
        <View style={styles.block}>
          <Field
            label={texts.departure}
            hint={texts.departureHint}
            value={form.departure}
            placeholder={between[0]}
            onChangeText={(departure) => set({ departure })}
            maxLength={5}
            keyboardType="numbers-and-punctuation"
          />
          <Txt token="label" style={styles.label}>{texts.before}</Txt>
          <Segmented label={texts.before} value={form.minutesBefore} onChange={(minutesBefore) => set({ minutesBefore })} options={leads.map((value) => ({ value, label: strings.rule.delayFrom(value) }))} />
          <SwitchRow label={texts.quiet} detail={texts.quietDetail} value={form.isQuiet} onChange={(isQuiet) => set({ isQuiet })} />
          {form.isQuiet ? (
            <View style={styles.times}>
              <View style={styles.grow}>
                <Field label={texts.quietFrom} value={form.quiet[0]} onChangeText={(text) => set({ quiet: [text, form.quiet[1]] })} maxLength={5} keyboardType="numbers-and-punctuation" />
              </View>
              <View style={styles.grow}>
                <Field label={texts.quietTo} value={form.quiet[1]} onChangeText={(text) => set({ quiet: [form.quiet[0], text] })} maxLength={5} keyboardType="numbers-and-punctuation" />
              </View>
            </View>
          ) : null}
          <SwitchRow label={texts.showPlaces} detail={texts.showPlacesDetail} value={form.showPlaces} onChange={(showPlaces) => set({ showPlaces })} />
          {error ? <Txt color="danger">{error}</Txt> : null}
          <NotificationsHere />
          <Meta style={styles.label}>{texts.promise}</Meta>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.x2, marginBottom: space.x3 },
  label: { marginVertical: space.x2 },
  times: { flexDirection: 'row', gap: space.x3 },
  grow: { flex: 1 },
});
