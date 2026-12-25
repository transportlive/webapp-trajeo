import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { Pages } from '@/features/admin/Pages';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import type { AccountSummary } from '@/models/admin';
import type { AccountKind } from '@/models/user';
import { space } from '@/theme/tokens';
import { Chip, chipRow } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { CheckRow, Divided, ListRow } from '@/ui/Rows';
import { Pending } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.admin;
const KINDS: (AccountKind | 'all')[] = ['all', 'user', 'merchant', 'administration', 'admin'];

const detailOf = ({ email, kind, moderator, suspendedAt, createdAt }: AccountSummary) =>
  [email, [strings.kinds.names[kind], moderator && texts.moderator, suspendedAt !== null && texts.suspended, texts.created(formatDate(createdAt))].filter(Boolean).join(' · ')].join('\n');

function Accounts() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<AccountKind | 'all'>('all');
  const [suspended, setSuspended] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim());
      setPages([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);
  const cursor = pages.at(-1) ?? null;
  const focused = useIsFocused();
  const list = useResource(
    `me/admin/accounts/${kind}/${suspended}/${cursor ?? ''}/${query}`,
    (signal) => api.searchAccounts({ query, kind: kind === 'all' ? null : kind, suspended: suspended || null, cursor }, signal),
    { staleMs: 0, enabled: focused },
  );
  return (
    <>
      <Field label={texts.search} value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} autoComplete="off" inputMode="search" />
      <View style={styles.filter}>
        <View role="group" accessibilityLabel={texts.filter} style={chipRow}>
          {KINDS.map((value) => {
            const label = value === 'all' ? texts.all : strings.kinds.names[value];
            const choose = () => {
              setKind(value);
              setPages([]);
            };
            return (
              <Chip key={value} label={label} selected={kind === value} onPress={choose}>
                <Txt token="label">{label}</Txt>
              </Chip>
            );
          })}
        </View>
        <CheckRow
          label={texts.suspendedOnly}
          checked={suspended}
          onChange={(value) => {
            setSuspended(value);
            setPages([]);
          }}
        />
      </View>
      <Pending resource={list} />
      {list.data?.items.length === 0 ? <Txt color="inkSecondary">{texts.none}</Txt> : null}
      {list.data?.items.map((account) => (
        <Divided key={account.id}>
          <ListRow title={account.displayName} detail={detailOf(account)} onPress={() => router.push({ pathname: '/admin/accounts/[id]', params: { id: account.id } })} />
        </Divided>
      ))}
      <Pages pages={pages} next={list.data?.nextCursor} onChange={setPages} />
    </>
  );
}

export default function AdminAccountsScreen() {
  return (
    <ForAdmins title={texts.accounts}>
      <Accounts />
    </ForAdmins>
  );
}

const styles = StyleSheet.create({ filter: { gap: space.x2, marginBottom: space.x3 } });
