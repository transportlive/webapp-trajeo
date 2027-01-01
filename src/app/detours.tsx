import { api } from '@/api';
import { useResource } from '@/api/resource';
import { AnnouncedRow, DetourRow, mergeNotices } from '@/features/detours/DetourRow';
import { strings } from '@/i18n';
import { SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** What the map shows, in words. */
export default function DetoursScreen() {
  const list = useResource('detours/all', (signal) => api.detours({}, signal), { staleMs: 30_000, pollMs: 60_000 });
  const { detours, announced } = list.data ?? { detours: [], announced: [] };
  return (
    <Screen>
      <Meta>{strings.detour.listIntro}</Meta>
      <Pending resource={list} lines={6} />
      {list.data && detours.length === 0 ? <Txt>{strings.detour.none}</Txt> : null}
      {detours.map((detour) => (
        <DetourRow key={detour.id} detour={detour} />
      ))}
      {announced.length > 0 ? (
        <>
          <SectionTitle>{strings.detour.listAnnounced}</SectionTitle>
          <Meta>{strings.detour.listAnnouncedText}</Meta>
          {mergeNotices(announced).map((item) => (
            <AnnouncedRow key={item.notice.alertId} item={item} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
