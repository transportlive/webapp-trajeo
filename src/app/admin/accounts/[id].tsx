import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api';
import { invalidateResources, useResourceFor, writeResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { AccountActions } from '@/features/admin/AccountActions';
import { LogLine } from '@/features/admin/LogLine';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import type { AccountDetail } from '@/models/admin';
import { Divided, SectionTitle } from '@/ui/Rows';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.admin;
const keyOf = (id: string) => `me/admin/account/${id}`;

function Account({ detail: { account, log } }: { detail: AccountDetail }) {
  const refreshLists = () => invalidateResources('me/admin/accounts/');
  return (
    <>
      <Txt token="title" heading>
        {account.displayName}
      </Txt>
      <Txt selectable>{account.email}</Txt>
      <Txt token="bodyStrong">{[strings.kinds.names[account.kind], account.moderator && texts.moderator, account.boards > 0 && texts.boards(account.boards)].filter(Boolean).join(' · ')}</Txt>
      <Meta>{texts.created(formatDate(account.createdAt))}</Meta>
      <Meta selectable>{`${texts.id} : ${account.id}`}</Meta>
      {account.suspendedAt === null ? null : <Notice text={texts.suspendedSince(formatDate(account.suspendedAt))} tone="danger" />}
      <AccountActions
        account={account}
        onChanged={(changed) => {
          writeResource(keyOf(account.id), changed);
          refreshLists();
        }}
        onDeleted={() => {
          refreshLists();
          goBack('/admin/accounts');
        }}
      />
      <Meta>{texts.limits}</Meta>
      <SectionTitle>{texts.log}</SectionTitle>
      {log.length === 0 ? <Txt color="inkSecondary">{texts.noLog}</Txt> : null}
      {log.map((entry, index) => (
        <Divided key={`${entry.at}/${index}`}>
          <LogLine entry={entry} short />
        </Divided>
      ))}
    </>
  );
}

function OneAccount() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const resource = useResourceFor(id, keyOf, api.account, { staleMs: 0 });
  return (
    <>
      <Pending resource={resource} />
      {resource.data ? <Account key={id} detail={resource.data} /> : null}
    </>
  );
}

export default function AdminAccountScreen() {
  return (
    <ForAdmins title={texts.account}>
      <OneAccount />
    </ForAdmins>
  );
}
