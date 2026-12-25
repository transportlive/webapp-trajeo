import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource, writeResource } from '@/api/resource';
import { session } from '@/api/session';
import { useMailEnabled } from '@/features/config';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { formatClock, formatDate } from '@/lib/time';
import type { AdministrationRequest } from '@/models/administrationRequest';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { ErrorNotice, Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { AddressState } from './AddressState';

const texts = strings.kinds;
const KEY = 'me/administration-request';

function Form({ onSent }: { onSent: () => void }) {
  const [organisation, setOrganisation] = useState('');
  const [position, setPosition] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = Boolean(organisation.trim() && position.trim() && email.includes('@') && reason.trim());
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      writeResource(KEY, await api.askForAdministration({ organisation, position, email: email.trim(), reason }));
      onSent();
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };
  return (
    <View>
      <Field label={texts.organisation} value={organisation} onChangeText={setOrganisation} maxLength={120} autoComplete="organization" />
      <Field label={texts.position} value={position} onChangeText={setPosition} maxLength={120} />
      <Field label={texts.email} hint={texts.emailHint} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" inputMode="email" autoCorrect={false} />
      <Field label={texts.reason} hint={texts.reasonHint} value={reason} onChangeText={setReason} multiline maxLength={1000} />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.send} kind="primary" busy={busy} disabled={!ready} onPress={() => void send()} />
    </View>
  );
}

function State({ request, onAgain }: { request: AdministrationRequest; onAgain: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const withdraw = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.withdrawAdministrationRequest();
      writeResource(KEY, { request: null });
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };
  return (
    <View style={styles.part}>
      <Notice text={texts.states[request.state]} tone={request.state === 'accepted' ? 'ok' : request.state === 'refused' ? 'danger' : 'inkSecondary'} />
      <Txt token="bodyStrong">{request.organisation}</Txt>
      <Meta>{request.decidedAt ? texts.decided(formatDate(request.decidedAt)) : texts.sent(formatDate(request.createdAt))}</Meta>
      {request.answer ? <Txt>{request.answer}</Txt> : null}
      {error ? <ErrorNotice error={error} /> : null}
      {request.state === 'new' ? <Button label={texts.withdraw} busy={busy} onPress={() => void withdraw()} /> : null}
      {request.state === 'refused' ? <Button label={texts.again} onPress={onAgain} /> : null}
    </View>
  );
}

/** A person asks, an admin decides: nothing here gives anything. */
export function AdministrationRequestPart() {
  const own = useResource(KEY, api.administrationRequest, { staleMs: 0 });
  const [again, setAgain] = useState(false);
  const mailEnabled = useMailEnabled();
  const user = useStore(session, (state) => state.user);
  const request = own.data?.request;
  const openFrom = own.data?.openFrom ?? null;
  return (
    <View style={styles.part}>
      <Txt>{texts.askIntro}</Txt>
      <Meta>{mailEnabled ? strings.mail.answerByMail : texts.noMail}</Meta>
      <Pending resource={own} lines={2} />
      {own.data ? request && !again ? <State request={request} onAgain={() => setAgain(true)} /> : openFrom !== null ? <Notice text={texts.tooNew(`${formatDate(openFrom)}, ${formatClock(openFrom)}`)} /> : mailEnabled && user?.emailVerified === false ? (
        <>
          <Notice text={strings.mail.needsProof} />
          <AddressState user={user} />
        </>
      ) : <Form onSent={() => setAgain(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ part: { gap: space.x3 } });
