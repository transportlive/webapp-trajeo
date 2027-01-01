import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useCommutes } from '@/features/board';
import { ForMembers } from '@/features/board/ForMembers';
import { useCommuteAlerts, watchText } from '@/features/commuteAlerts';
import { CommuteAlertRow } from '@/features/commuteAlerts/AlertRow';
import { NotificationsHere } from '@/features/NotificationsHere';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Divided, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

export default function CommuteAlertsScreen() {
  return (
    <ForMembers>
      <CommuteAlerts />
    </ForMembers>
  );
}

function CommuteAlerts() {
  const texts = strings.commuteAlert;
  const { rules, items, demo, error, refresh, unsupported } = useCommuteAlerts();
  const commutes = useCommutes();
  if (unsupported) {
    return (
      <Screen>
        <Notice text={strings.board.unsupported} />
      </Screen>
    );
  }
  const names = new Map(commutes.items?.map((commute) => [commute.id, commute.name]));
  return (
    <Screen>
      {error ? <ErrorNotice error={error} onRetry={refresh} /> : null}
      {!items && !error ? <Skeleton lines={3} /> : null}
      {items ? (
        <>
          {demo ? <Notice text={texts.demo} /> : null}
          <SectionTitle>{texts.recent}</SectionTitle>
          <Divider />
          {items.length === 0 ? <Txt color="inkSecondary" style={styles.empty}>{texts.empty}</Txt> : null}
          {items.map((alert) => (
            <CommuteAlertRow key={alert.id} alert={alert} dated />
          ))}
          <SectionTitle>{texts.watched}</SectionTitle>
          <Divider />
          {rules?.length === 0 ? <ListRow title={strings.board.places} detail={texts.noWatched} onPress={() => router.push('/board/places')} /> : null}
          {rules?.map((rule) => (
            <Divided key={rule.commuteId}>
              <ListRow
                title={names.get(rule.commuteId) ?? strings.commute.editTitle}
                detail={watchText(rule)}
                onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: rule.commuteId } })}
              />
            </Divided>
          ))}
          <SectionTitle>{texts.device}</SectionTitle>
          <NotificationsHere />
          <Meta>{texts.promise}</Meta>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ empty: { paddingVertical: space.x4 } });
