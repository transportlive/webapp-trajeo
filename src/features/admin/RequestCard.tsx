import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { mailAddress } from '@/features/contributions/links';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import type { AskedRequest } from '@/models/administrationRequest';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { SectionTitle } from '@/ui/Rows';
import { ErrorNotice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.admin;

/** What a person wrote, as plain text, and the two answers. */
export function RequestCard({ request, onDecided }: { request: AskedRequest; onDecided: () => void }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState<'accepted' | 'refused' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const decide = async (decision: 'accepted' | 'refused') => {
    setBusy(decision);
    setError(null);
    try {
      await api.decideAdministrationRequest(request.id, { decision, ...(answer.trim() ? { answer: answer.trim() } : null) });
      onDecided();
    } catch (caught) {
      setError(caught);
    }
    setBusy(null);
  };
  return (
    <View style={styles.card}>
      <SectionTitle>{request.organisation}</SectionTitle>
      <Meta>{[texts.requestStates[request.state], formatDate(request.decidedAt ?? request.createdAt)].join(' · ')}</Meta>
      <Txt token="bodyStrong">{request.position}</Txt>
      <Txt selectable>{request.reason}</Txt>
      <Meta>{texts.fromAccount(request.displayName, request.accountEmail)}</Meta>
      <LinkButton label={request.email} role="link" onPress={() => void openOutside(mailAddress(request.email))} />
      {request.state === 'new' ? (
        <>
          <Field label={texts.answer} hint={texts.answerHint} value={answer} onChangeText={setAnswer} multiline maxLength={1000} />
          {error ? <ErrorNotice error={error} /> : null}
          <ButtonRow>
            <Button label={texts.accept} kind="primary" busy={busy === 'accepted'} disabled={busy !== null} onPress={() => void decide('accepted')} />
            <Button label={texts.refuse} kind="danger" busy={busy === 'refused'} disabled={busy !== null || !answer.trim()} onPress={() => void decide('refused')} />
          </ButtonRow>
        </>
      ) : request.answer ? (
        <Txt>{`${texts.answer} : ${request.answer}`}</Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ card: { gap: space.x2, marginBottom: space.x5 } });
