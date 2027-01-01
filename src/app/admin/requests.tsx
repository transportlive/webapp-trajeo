import { useState } from 'react';
import { api } from '@/api';
import { invalidateResources, useResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { Pages } from '@/features/admin/Pages';
import { RefuseMany } from '@/features/admin/RefuseMany';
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
  const [chosen, setChosen] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? null;
  const list = useResource(`me/admin/requests/${state}/${cursor ?? ''}`, (signal) => api.administrationRequests({ state, cursor }, signal), { staleMs: 0 });
  const items = list.data?.items ?? [];
  // Only those still on screen.
  const several = items.map(({ requestId }) => requestId).filter((id) => chosen.includes(id));
  const refresh = () => {
    setChosen([]);
    invalidateResources('me/admin/');
    list.refresh();
  };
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
      {items.map((request) => (
        <RequestCard
          key={request.requestId}
          request={request}
          chosen={chosen.includes(request.requestId)}
          onChoose={items.length > 1 ? (wanted) => setChosen(wanted ? [...several, request.requestId] : several.filter((id) => id !== request.requestId)) : undefined}
          onDecided={refresh}
        />
      ))}
      {several.length ? <RefuseMany requestIds={several} onDone={refresh} /> : null}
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
