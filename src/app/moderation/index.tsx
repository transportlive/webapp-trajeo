import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ForModerators } from '@/features/contributions/ForModerators';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import type { ContributionState } from '@/models/contribution';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Divided, ListRow } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.contributions;
type Filter = ContributionState | 'all';
const FILTERS: Filter[] = ['new', 'answered', 'accepted', 'refused', 'all'];

function Requests() {
  const [filter, setFilter] = useState<Filter>('new');
  // Cursors of the pages already seen, the present one last.
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? null;
  const state = filter === 'all' ? null : filter;
  // Asked again on the way back from a request, which may have changed.
  const focused = useIsFocused();
  const list = useResource(`me/contributions/list/${filter}/${cursor ?? ''}`, (signal) => api.contributions({ state, cursor }, signal), { staleMs: 0, enabled: focused });
  const next = list.data?.nextCursor;
  return (
    <>
      {list.data ? <Txt token="bodyStrong">{texts.waiting(list.data.waiting)}</Txt> : null}
      <View style={styles.filter}>
        <Segmented
          label={texts.filter}
          value={filter}
          options={FILTERS.map((value) => ({ value, label: value === 'all' ? texts.all : texts.filters[value] }))}
          onChange={(value) => {
            setFilter(value);
            setPages([]);
          }}
        />
      </View>
      <Pending resource={list} lines={3} />
      {list.data && list.error ? <ErrorNotice error={list.error} onRetry={list.refresh} /> : null}
      {list.data?.items.length === 0 ? <Txt color="inkSecondary">{texts.none}</Txt> : null}
      {list.data?.items.map(({ id, kind, name, state: current, createdAt }) => (
        <Divided key={id}>
          <ListRow
            title={name}
            detail={[texts.kinds[kind], texts.states[current], formatDate(createdAt)].join(' · ')}
            onPress={() => router.push({ pathname: '/moderation/[id]', params: { id } })}
          />
        </Divided>
      ))}
      {next || cursor ? (
        <View style={styles.pages}>
          <ButtonRow>
            {cursor ? <Button label={texts.newer} onPress={() => setPages(pages.slice(0, -1))} /> : null}
            {next ? <Button label={texts.older} onPress={() => setPages([...pages, next])} /> : null}
          </ButtonRow>
        </View>
      ) : null}
    </>
  );
}

export default function ModerationScreen() {
  return (
    <ForModerators title={texts.title}>
      <Requests />
      <Meta style={styles.intro}>{texts.intro}</Meta>
    </ForModerators>
  );
}

const styles = StyleSheet.create({
  filter: { marginVertical: space.x3 },
  pages: { marginTop: space.x3 },
  intro: { marginTop: space.x4 },
});
