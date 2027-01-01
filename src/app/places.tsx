import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { erasePlaces, places } from '@/features/places';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, IconButton, LinkButton } from '@/ui/Button';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';
import { X } from '@/ui/icons';

/** Everything the device knows about the places of the user, and how to erase it. */
export default function PlacesScreen() {
  const { home, work, recent } = useStore(places, (state) => state);
  const saved = { home, work };
  return (
    <Screen>
      <Txt color="inkSecondary">{strings.places.note}</Txt>
      <View style={styles.block}>
        {(['home', 'work'] as const).map((side) => (
          <Divided key={side}>
            <View style={styles.row}>
              <View style={styles.grow}>
                <ListRow
                  title={strings.places[side]}
                  detail={saved[side]?.name ?? strings.places.none}
                  onPress={() => router.push({ pathname: '/search', params: { pick: side } })}
                />
              </View>
              {saved[side] ? <IconButton label={strings.places.erase(strings.places[side])} icon={X} onPress={() => places.set({ [side]: null })} /> : null}
            </View>
          </Divided>
        ))}
      </View>
      {recent.length ? (
        <>
          <SectionTitle action={<LinkButton label={strings.search.clearRecent} onPress={() => places.set({ recent: [] })} />}>{strings.places.recent}</SectionTitle>
          {recent.map((place) => (
            <View key={`${place.lat},${place.lon}`} style={styles.row}>
              <View style={styles.grow}>
                <ListRow title={placeName(place.name)} />
              </View>
              <IconButton
                label={strings.places.erase(placeName(place.name))}
                icon={X}
                onPress={() => places.set({ recent: recent.filter((other) => other !== place) })}
              />
            </View>
          ))}
        </>
      ) : null}
      {home || work || recent.length ? <Button label={strings.places.eraseAll} kind="danger" onPress={erasePlaces} style={styles.block} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.x4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
