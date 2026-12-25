import { router } from 'expo-router';
import type { CommuteAlert } from '@/models/commuteAlert';
import { LineSign } from '@/features/transit/LineSign';
import { useRoute } from '@/features/network';
import { formatWeekdayClock } from '@/lib/time';
import { Divided, ListRow } from '@/ui/Rows';
import { alertTitle, nextText } from '.';

export function CommuteAlertRow({ alert, dated }: { alert: CommuteAlert; dated?: boolean }) {
  const route = useRoute(alert.routeId);
  return (
    <Divided>
      <ListRow
        lead={<LineSign route={route ?? { shortName: alert.line, color: null }} />}
        title={alertTitle(alert)}
        detail={[dated ? formatWeekdayClock(alert.departure) : null, nextText(alert)].filter(Boolean).join('\n')}
        onPress={() => router.push({ pathname: '/board/alerts/[id]', params: { id: alert.id } })}
      />
    </Divided>
  );
}
