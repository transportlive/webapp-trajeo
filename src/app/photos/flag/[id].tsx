import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/endpoints';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { CheckRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

type Reason = keyof typeof strings.flag.reasons;

/** Notice under article 16 of the DSA: reason, explanation, contact, good faith. */
export default function FlagPhotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [reason, setReason] = useState<Reason | null>(null);
  const [explanation, setExplanation] = useState('');
  const [contactName, setName] = useState('');
  const [contactEmail, setEmail] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [noticeId, setNoticeId] = useState<string | null>(null);
  const ready = reason !== null && explanation.trim().length >= 5 && contactName.trim() && contactEmail.includes('@') && goodFaith;

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      const receipt = await api.flagPhoto(id, {
        reason,
        explanation: explanation.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        goodFaith,
      });
      setNoticeId(receipt.noticeId);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };

  if (noticeId) {
    return (
      <Screen>
        <Notice text={strings.flag.sent} tone="ok" />
        <Txt token="bodyStrong" selectable>
          {strings.flag.number(noticeId)}
        </Txt>
        <Txt style={{ marginVertical: space.x3 }}>{strings.flag.keep}</Txt>
        <Button label={strings.common.close} onPress={() => goBack('/')} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt>{strings.flag.intro}</Txt>
      <SectionTitle>{strings.flag.reason}</SectionTitle>
      <View role="radiogroup" accessibilityLabel={strings.flag.reason}>
        {(Object.keys(strings.flag.reasons) as Reason[]).map((key) => (
          <CheckRow key={key} label={strings.flag.reasons[key]} checked={reason === key} onChange={() => setReason(key)} />
        ))}
      </View>
      <Field label={strings.flag.explanation} value={explanation} onChangeText={setExplanation} multiline maxLength={1000} />
      <Field label={strings.flag.name} value={contactName} onChangeText={setName} autoComplete="name" maxLength={100} />
      <Field label={strings.flag.email} value={contactEmail} onChangeText={setEmail} autoComplete="email" autoCapitalize="none" inputMode="email" />
      <CheckRow label={strings.flag.goodFaith} checked={goodFaith} onChange={setGoodFaith} />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={strings.flag.send} kind="primary" busy={busy} disabled={!ready} onPress={() => void send()} />
    </Screen>
  );
}
