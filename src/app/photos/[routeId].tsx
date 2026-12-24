import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { absoluteUrl } from '@/api/client';
import { api } from '@/api/endpoints';
import type { Photo } from '@/api/types';
import { serverConfig } from '@/features/config';
import { useRoute } from '@/features/network';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatMonth } from '@/lib/time';
import { radius, space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { RouteRow } from '@/ui/Rows';
import { MascotNote } from '@/ui/MascotNote';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

export default function PhotosScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const route = useRoute(routeId);
  const enabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  const { data, error, refresh } = useResource(enabled ? `photos/${routeId}` : null, (signal) => api.photos(routeId, undefined, signal), {
    staleMs: 300_000,
  });
  if (!enabled) {
    return (
      <Screen>
        <Notice text={strings.photos.disabled} />
      </Screen>
    );
  }
  return (
    <Screen scroll={false}>
      {route ? <RouteRow route={route} /> : null}
      <Button label={strings.photos.add} kind="primary" onPress={() => router.push({ pathname: '/photos/new', params: { routeId } })} style={styles.add} />
      {error && !data ? <ErrorNotice error={error} onRetry={refresh} /> : null}
      {!data && !error ? <Skeleton /> : null}
      {data?.items.length === 0 ? (
        <View style={styles.none}>
          <MascotNote>
            <Txt>{strings.photos.none}</Txt>
          </MascotNote>
        </View>
      ) : null}
      <View style={styles.list}>
        <FlashList
          data={data?.items ?? []}
          keyExtractor={(photo) => photo.id}
          renderItem={({ item }: { item: Photo }) => (
            <View style={styles.photo}>
              <Image
                source={absoluteUrl(item.url)}
                placeholder={absoluteUrl(item.thumbUrl)}
                accessibilityLabel={strings.photos.alt(route?.shortName ?? '')}
                contentFit="cover"
                style={styles.image}
              />
              <Txt token="meta" color="inkSecondary">
                {[strings.photos.credit(item.credit, formatMonth(item.month)), item.vehicleModel].filter(Boolean).join(' · ')}
              </Txt>
              <LinkButton label={strings.photos.flag} onPress={() => router.push({ pathname: '/photos/flag/[id]', params: { id: item.id } })} />
            </View>
          )}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { flexGrow: 0, marginVertical: space.x3 },
  none: { marginTop: space.x3 },
  list: { flex: 1 },
  photo: { marginBottom: space.x5 },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sign, marginBottom: space.x2 },
});
