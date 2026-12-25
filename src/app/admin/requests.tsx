import { useState } from 'react';
import { api } from '@/api';
import { invalidateResources, useResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { Pages } from '@/features/admin/Pages';
import { RequestCard } from '@/features/admin/RequestCard';
import { strings } from '@/i18n';
import type { RequestState } from '@/models/administrationRequest';
import { Segmented } from '@/ui/Segmented';
import { Notice, Pending } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.admin;
const STATES: RequestState[] = ['new', 'accepted', 'refused'];

function Requests() {
  const [state, setState] = useState<RequestState>('new');
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? null;
  const list = useResource(`me/admin/requests/${state}/${cursor ?? ''}`, (signal) => api.administrationRequests({ state, cursor }, signal), { staleMs: 0 });
  return (
    <>
      <Segmented
        label={texts.requestFilter}
        value={state}
        options={STATES.map((value) => ({ value, label: texts.requestStates[value] }))}
        onChange={(value) => {
          setState(value);
          setPages([]);
        }}
      />
      <Notice text={texts.unverified} />
      <Pending resource={list} />
      {list.data?.items.length === 0 ? <Txt color="inkSecondary">{texts.noRequest}</Txt> : null}
      {list.data?.items.map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          onDecided={() => {
            invalidateResources('me/admin/');
            list.refresh();
          }}
        />
      ))}
      <Pages pages={pages} next={list.data?.nextCursor} onChange={setPages} />
    </>
  );
}

export default function AdminRequestsScreen() {
  return (
    <ForAdmins title={texts.requests}>
      <Requests />
    </ForAdmins>
  );
}
