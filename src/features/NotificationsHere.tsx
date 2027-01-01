import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { session } from '@/api/session';
import { disablePush, enablePush, usePushStatus } from '@/features/push';
import type { PushResult } from '@/features/push';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

function noteOf(result: PushResult): string | null {
  const { pushDenied: denied, pushFull: full, pushFailed: failed } = strings.rule;
  return { granted: null, denied, full, failed, unsupported: strings.push.unsupported }[result];
}

/** Can this device receive notifications, and the button that asks for them. */
export function NotificationsHere() {
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const status = usePushStatus();
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    setAsking(true);
    const result = await enablePush();
    setAsking(false);
    setNote(noteOf(result));
  };
  const stop = async () => {
    setAsking(true);
    const done = await disablePush();
    setAsking(false);
    setNote(done ? null : strings.push.stopFailed);
  };

  if (!signedIn) {
    return (
      <View style={styles.block}>
        <Meta>{strings.rule.needsAccount}</Meta>
        <LinkButton label={strings.rule.createAccount} onPress={() => router.push('/account/sign-in')} />
      </View>
    );
  }
  return (
    <View style={styles.block}>
      {status === 'on' ? (
        <>
          <Txt token="meta">{strings.rule.pushOn}</Txt>
          {Platform.OS === 'web' ? <Meta>{strings.push.until}</Meta> : null}
          <LinkButton label={strings.push.stop} onPress={() => void stop()} />
        </>
      ) : status === 'off' ? (
        <Button label={strings.rule.pushEnable} busy={asking} onPress={() => void ask()} />
      ) : (
        <Notice text={strings.push[status]} />
      )}
      {note ? <Notice text={note} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ block: { marginVertical: space.x3, gap: space.x2 } });
