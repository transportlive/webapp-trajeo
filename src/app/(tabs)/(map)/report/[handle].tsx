import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/endpoints';
import type { CrowdingLevel } from '@/api/types';
import { ReportForm } from '@/features/ReportForm';
import type { ReportOption } from '@/features/ReportForm';
import { strings } from '@/i18n';
import { parseHandle } from '@/lib/network';
import { CrowdingBars } from '@/ui/Delay';

const OPTIONS = ([1, 2, 3] as const).map(
  (level): ReportOption<CrowdingLevel> => ({ value: level, label: strings.crowding.levels[level], picture: <CrowdingBars level={level} /> }),
);

export default function CrowdingReportPage() {
  const { handle: param, line } = useLocalSearchParams<{ handle: string; line?: string }>();
  const handle = parseHandle(param);
  return (
    <ReportForm
      handle={handle}
      title={strings.report.title(line ?? '')}
      options={OPTIONS}
      earnsPoints
      send={(level, position, signedIn) => api.reportCrowding({ vehicleHandle: handle!, level, ...position }, signedIn)}
    />
  );
}
