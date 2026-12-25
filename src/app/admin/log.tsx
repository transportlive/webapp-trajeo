import { useState } from 'react';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { LogLine } from '@/features/admin/LogLine';
import { Pages } from '@/features/admin/Pages';
import { strings } from '@/i18n';
import { Divided } from '@/ui/Rows';
import { Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.admin;

function Log() {
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? null;
  const log = useResource(`me/admin/log/${cursor ?? ''}`, (signal) => api.adminLog(cursor, signal), { staleMs: 0 });
  return (
    <>
      <Meta>{texts.logDetail}</Meta>
      <Pending resource={log} />
      {log.data?.items.length === 0 ? <Txt color="inkSecondary">{texts.noLog}</Txt> : null}
      {log.data?.items.map((entry, index) => (
        <Divided key={`${entry.at}/${index}`}>
          <LogLine entry={entry} />
        </Divided>
      ))}
      <Pages pages={pages} next={log.data?.nextCursor} onChange={setPages} />
    </>
  );
}

export default function AdminLogScreen() {
  return (
    <ForAdmins title={texts.log}>
      <Log />
    </ForAdmins>
  );
}
