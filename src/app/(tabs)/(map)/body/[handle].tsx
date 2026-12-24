import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/endpoints';
import type { BusBody } from '@/api/types';
import { ReportForm } from '@/features/ReportForm';
import type { ReportOption } from '@/features/ReportForm';
import { strings } from '@/i18n';
import { parseHandle } from '@/lib/network';
import { BodyShape } from '@/ui/BodyShape';

type KnownBody = Exclude<BusBody, 'unknown'>;

const OPTIONS = (['standard', 'articulated', 'midi'] as const).map(
  (body): ReportOption<KnownBody> => ({ value: body, label: strings.body.names[body], detail: strings.body.hints[body], picture: <BodyShape body={body} /> }),
);

export default function BodyReportPage() {
  const { handle: param } = useLocalSearchParams<{ handle: string }>();
  const handle = parseHandle(param);
  return (
    <ReportForm
      handle={handle}
      title={strings.body.question}
      options={OPTIONS}
      send={(body, position, signedIn) => api.reportBody({ vehicleHandle: handle!, body, ...position }, signedIn)}
    />
  );
}
