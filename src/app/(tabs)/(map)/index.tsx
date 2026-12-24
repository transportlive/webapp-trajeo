import { router } from 'expo-router';
import { LocateFixed, Search } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { locate, userLocation } from '@/features/location';
import { focusMap } from '@/features/mapScene';
import { openStop } from '@/features/navigation';
import { preferences } from '@/features/preferences';
import { NearbyStops } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { radius, size, space } from '@/theme/tokens';
import { useLayout, usePalette } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { MascotNote } from '@/ui/MascotNote';
import { Pressy } from '@/ui/Pressy';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { PeekArea, useSheet } from '@/ui/Sheet';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const SHORT_SCREEN = 700;

let storeAnswered = false;
void preferences.ready.then(() => {
  storeAnswered = true;
});

export default function HomeSheet() {
  const palette = usePalette();
  const { setLevel, choosePoint } = useSheet();
  const { height } = useLayout();
  // On a short screen the map keeps its share: the button becomes an icon beside the field.
  const short = height < SHORT_SCREEN;
  const { position, status, busy } = useStore(userLocation, (state) => state);
  const lastView = useStore(preferences, (state) => state.lastView);
  const welcomed = useStore(preferences, (state) => state.welcomed);
  // Nothing is shown before the device store has answered: the greeting would flash, or push the rest away.
  const [loaded, setLoaded] = useState(storeAnswered);
  useEffect(() => {
    void preferences.ready.then(() => setLoaded(true));
  }, []);
  const center = position ?? (lastView && lastView.zoom >= 13 ? lastView.center : null);

  const showNearby = async () => {
    preferences.set({ welcomed: true });
    const found = await locate();
    if (!found) return;
    focusMap({ ...found, zoom: 15 });
    setLevel('half');
  };

  if (!loaded) return null;
  return (
    <View>
      <PeekArea>
        {welcomed ? null : (
          <MascotNote height={short ? 56 : 88}>
            <Txt token="heading">{strings.map.welcome}</Txt>
            {short ? null : (
              <Meta>
                {strings.map.welcomeText}
              </Meta>
            )}
          </MascotNote>
        )}
        <View style={styles.row}>
        <Pressy
          onPress={() => router.push('/search')}
          accessibilityRole="search"
          accessibilityLabel={strings.search.placeholder}
          style={[styles.search, { borderColor: palette.lineControl, backgroundColor: palette.base }]}
        >
          <Search size={22} strokeWidth={1.75} color={palette.inkSecondary} />
          <Txt color="inkSecondary" style={styles.grow}>{strings.search.placeholder}</Txt>
        </Pressy>
        {short && !position ? <IconButton label={strings.map.nearMe} icon={LocateFixed} active disabled={busy} onPress={() => void showNearby()} /> : null}
        </View>
        {position || short ? null : (
          <Button label={strings.map.nearMe} kind="primary" busy={busy} onPress={() => void showNearby()} style={styles.near} />
        )}
        <Txt token="label" color="inkSecondary" style={styles.independence}>
          {strings.independence}
        </Txt>
      </PeekArea>
      {status === 'denied' ? <Notice text={strings.location.denied} /> : null}
      {status === 'unavailable' ? <Notice text={strings.location.unavailable} /> : null}
      <SectionTitle>{position ? strings.map.nearby : strings.map.centerStops}</SectionTitle>
      {center ? (
        <NearbyStops center={center} limit={4} onStop={(stop) => openStop(stop.id)} />
      ) : (
        <Txt color="inkSecondary">{strings.map.zoomForStops}</Txt>
      )}
      <SectionTitle>{strings.map.explore}</SectionTitle>
      <Divider />
      <ListRow
        title={strings.map.usePoint}
        detail={strings.map.usePointDetail}
        onPress={() => {
          const { lastView: view } = preferences.get();
          if (view) choosePoint(view.center);
        }}
      />
      <Divider />
      <ListRow title={strings.zone.open} detail={strings.zone.openDetail} onPress={() => router.push('/zone')} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  grow: { flex: 1 },
  search: {
    flex: 1,
    minHeight: size.touch,
    borderWidth: 1,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.x3,
    paddingHorizontal: space.x3,
  },
  near: { marginTop: space.x2 },
  independence: { marginTop: space.x2, fontSize: 12, lineHeight: 16 },
});
