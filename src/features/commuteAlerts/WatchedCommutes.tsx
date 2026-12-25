import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Commute } from '@/models/commute';
import type { CommuteRule } from '@/models/commuteAlert';
import { useCommutes } from '@/features/board';
import { describeDays } from '@/features/follows';
import { usePushStatus } from '@/features/push';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { space } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { SlidersHorizontal } from '@/ui/icons';
import { Divided, Divider, ListRow, SectionTitle, SwitchRow } from '@/ui/Rows';
import { ErrorNotice } from '@/ui/States';
import { DEFAULT_RULE, isCurrent, useCommuteAlerts, watchText } from '.';
import { CommuteAlertRow } from './AlertRow';

function CommuteSwitch({ commute, rule, onChange }: { commute: Commute; rule: CommuteRule | undefined; onChange: (on: boolean) => Promise<void> }) {
  // Shown at once; the server has the last word.
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<unknown>(null);
  const change = async (on: boolean) => {
    setWanted(on);
    setError(null);
    try {
      await onChange(on);
    } catch (caught) {
      setError(caught);
    }
    setWanted(null);
  };
  const when = `${describeDays(commute.days)}, ${commute.between.join('–')}`;
  return (
    <Divided>
      <View style={styles.row}>
        <View style={styles.grow}>
          <SwitchRow label={commute.name} detail={rule ? `${when}\n${watchText(rule)}` : when} value={wanted ?? rule !== undefined} onChange={(on) => void change(on)} />
        </View>
        <IconButton
          label={`${strings.following.edit}\u00a0: ${commute.name}`}
          icon={SlidersHorizontal}
          onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: commute.id } })}
        />
      </View>
      {error ? <ErrorNotice error={error} /> : null}
    </Divided>
  );
}

/** The usual journeys, for those who have an account: what is cancelled now, and the switch of each. */
export function WatchedCommutes() {
  const texts = strings.commuteAlert;
  const commutes = useCommutes();
  const alerts = useCommuteAlerts();
  const now = useServiceNow();
  const status = usePushStatus();
  if (alerts.unsupported || commutes.unsupported || (!commutes.items && !commutes.error)) return null;
  const current = (alerts.items ?? []).filter((alert) => isCurrent(alert, now));
  const isWatched = Boolean(alerts.rules?.length);
  return (
    <>
      <SectionTitle>{texts.mine}</SectionTitle>
      <Divider />
      {commutes.error ? <ErrorNotice error={commutes.error} onRetry={commutes.refresh} /> : null}
      {alerts.error ? <ErrorNotice error={alerts.error} onRetry={alerts.refresh} /> : null}
      {current.map((alert) => (
        <CommuteAlertRow key={alert.id} alert={alert} />
      ))}
      {/* A switch whose state is not known would look turned off. */}
      {alerts.rules && commutes.items?.map((commute) => (
        <CommuteSwitch
          key={commute.id}
          commute={commute}
          rule={alerts.rules?.find((rule) => rule.commuteId === commute.id)}
          onChange={(on) => alerts.setRule(commute.id, on ? DEFAULT_RULE : null)}
        />
      ))}
      {commutes.items?.length === 0 ? (
        <ListRow title={texts.invite} detail={texts.inviteDetail} onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: 'new' } })} />
      ) : (
        <ListRow title={texts.title} detail={isWatched && status !== 'on' ? texts.onlyHere : texts.titleDetail} onPress={() => router.push('/board/alerts')} />
      )}
      <Divider />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  grow: { flex: 1 },
});
