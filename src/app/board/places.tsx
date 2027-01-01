import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Zone } from '@/models/zone';
import { MAX_COMMUTES, useCommutes, useZones } from '@/features/board';
import { ForMembers } from '@/features/board/ForMembers';
import { describeDays } from '@/features/follows';
import { openInTabs } from '@/features/navigation';
import { startZone } from '@/features/zone';
import { strings } from '@/i18n';
import { colon } from '@/i18n/formats';
import { formatRadius } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, IconButton } from '@/ui/Button';
import { Divided, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';
import { Trash2 } from '@/ui/icons';

export default function BoardPlacesScreen() {
  return (
    <ForMembers>
      <BoardPlaces />
    </ForMembers>
  );
}

/** Zones and commutes typed in by the user. */
function BoardPlaces() {
  const zones = useZones();
  const commutes = useCommutes();
  const [deleting, setDeleting] = useState<Zone | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (zones.unsupported || commutes.unsupported) {
    return (
      <Screen>
        <Notice text={strings.board.unsupported} />
      </Screen>
    );
  }
  const openZone = (zone: Zone) => {
    startZone(zone.center, zone.radiusMeters, zone.id);
    openInTabs('/zone');
  };
  const remove = async (zone: Zone) => {
    setError(null);
    try {
      await zones.remove(zone.id);
      setDeleting(null);
    } catch (caught) {
      setError(caught);
    }
  };
  return (
    <Screen>
      <SectionTitle>{strings.board.zones}</SectionTitle>
      <Divider />
      {zones.error ? <ErrorNotice error={zones.error} onRetry={zones.refresh} /> : !zones.items ? <Skeleton lines={2} /> : null}
      {zones.items?.length === 0 ? <Txt color="inkSecondary" style={styles.empty}>{strings.board.noZone}</Txt> : null}
      {zones.items?.map((zone) => (
        <Divided key={zone.id}>
          <View style={styles.row}>
            <View style={styles.grow}>
              <ListRow title={zone.name} detail={strings.zone.spoken(formatRadius(zone.radiusMeters))} onPress={() => openZone(zone)} />
            </View>
            <IconButton label={`${strings.common.delete}${colon()} ${zone.name}`} icon={Trash2} onPress={() => setDeleting(zone)} />
          </View>
          {deleting?.id === zone.id ? (
            <>
              <Notice text={strings.board.deleteConfirm(zone.name)} tone="danger" />
              {error ? <ErrorNotice error={error} /> : null}
              <ButtonRow>
                <Button label={strings.common.cancel} onPress={() => setDeleting(null)} />
                <Button label={strings.common.delete} kind="danger" onPress={() => void remove(zone)} />
              </ButtonRow>
            </>
          ) : null}
        </Divided>
      ))}
      <ListRow
        title={strings.board.addZone}
        onPress={() => {
          startZone(null);
          openInTabs('/zone');
        }}
      />
      <Divider />
      <SectionTitle>{strings.board.commutes}</SectionTitle>
      <Divider />
      {commutes.error ? <ErrorNotice error={commutes.error} onRetry={commutes.refresh} /> : !commutes.items ? <Skeleton lines={2} /> : null}
      {commutes.items?.length === 0 ? <Txt color="inkSecondary" style={styles.empty}>{strings.board.noCommute}</Txt> : null}
      {commutes.items?.map((commute) => (
        <Divided key={commute.id}>
          <ListRow
            title={commute.name}
            detail={`${describeDays(commute.days)}, ${commute.between.join('–')}`}
            onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: commute.id } })}
          />
        </Divided>
      ))}
      {commutes.items && commutes.items.length >= MAX_COMMUTES ? (
        <Notice text={strings.commute.full} />
      ) : (
        <ListRow title={strings.board.addCommute} onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: 'new' } })} />
      )}
      <Divider />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  empty: { paddingVertical: space.x4 },
});
