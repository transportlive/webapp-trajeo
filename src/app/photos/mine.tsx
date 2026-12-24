import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { absoluteUrl } from '@/api/client';
import { api } from '@/api/endpoints';
import { session } from '@/api/session';
import type { OwnPhoto } from '@/api/types';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatMonth } from '@/lib/time';
import { radius, space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Divider } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

function PhotoBlock({ photo, onDeleted }: { photo: OwnPhoto; onDeleted: () => void }) {
  const route = useStore(network, (state) => state.byId.get(photo.routeId));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const remove = async () => {
    setBusy(true);
    try {
      await api.deletePhoto(photo.id);
      onDeleted();
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        {/* Images are public once approved; before that the server does not serve them. */}
        {photo.status === 'approved' ? <Image source={absoluteUrl(photo.thumbUrl)} accessibilityLabel={strings.photos.alt(route?.shortName ?? '')} style={styles.thumb} /> : null}
        <View style={styles.grow}>
          <Txt token="bodyStrong">{strings.photos.status[photo.status]}</Txt>
          {photo.reason ? <Txt>{photo.reason}</Txt> : null}
          <Txt token="meta" color="inkSecondary">
            {[route && strings.common.line(route.shortName), formatMonth(photo.month)].filter(Boolean).join(' · ')}
          </Txt>
        </View>
      </View>
      {error ? <ErrorNotice error={error} /> : null}
      {confirming ? (
        <View style={styles.confirm}>
          <Txt>{strings.photos.deleteConfirm}</Txt>
          <ButtonRow>
            <Button label={strings.common.cancel} onPress={() => setConfirming(false)} />
            <Button label={strings.common.delete} kind="danger" busy={busy} onPress={() => void remove()} />
          </ButtonRow>
        </View>
      ) : photo.status === 'removed' ? null : (
        <LinkButton label={strings.common.delete} color="danger" onPress={() => setConfirming(true)} />
      )}
      <Divider />
    </View>
  );
}

export default function MyPhotosScreen() {
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const { data, error, refresh } = useResource(signedIn ? 'me/photos' : null, api.myPhotos, { staleMs: 10_000 });
  return (
    <Screen>
      {!signedIn ? <Notice text={strings.account.signedOut} action={strings.profile.signIn} onAction={() => router.push('/account/sign-in')} /> : null}
      {error && !data ? <ErrorNotice error={error} onRetry={refresh} /> : null}
      {signedIn && !data && !error ? <Skeleton /> : null}
      {data?.items.length === 0 ? <Txt>{strings.photos.noMine}</Txt> : null}
      {data?.items.map((photo) => (
        <PhotoBlock key={photo.id} photo={photo} onDeleted={refresh} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: space.x3 },
  row: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x2 },
  thumb: { width: 96, height: 72, borderRadius: radius.sign },
  grow: { flex: 1 },
  confirm: { gap: space.x2, marginBottom: space.x3 },
});
