import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { strings } from '@/i18n';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { SectionTitle } from '@/ui/Rows';
import { ErrorNotice } from '@/ui/States';

const texts = strings.admin;

/** The same answer to several requests: a crowd of accounts can send many. */
export function RefuseMany({ requestIds, onDone }: { requestIds: string[]; onDone: () => void }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const refuse = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.refuseAdministrationRequests({ requestIds, answer: answer.trim() });
      onDone();
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <View>
      <SectionTitle>{texts.chosen(requestIds.length)}</SectionTitle>
      <Field label={texts.sameAnswer} value={answer} onChangeText={setAnswer} multiline maxLength={1000} />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.refuseChosen} kind="danger" busy={busy} disabled={!answer.trim()} onPress={() => void refuse()} />
    </View>
  );
}
