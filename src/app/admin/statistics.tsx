import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { strings } from '@/i18n';
import { formatNumber } from '@/i18n/formats';
import { niceMax } from '@/lib/chart';
import { formatIsoDay } from '@/lib/time';
import type { EmailShare, UsageDay, UsageStatistics } from '@/models/admin';
import type { AccountKind } from '@/models/user';
import { space } from '@/theme/tokens';
import { Chart } from '@/ui/Chart';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.admin;
const PERIODS = [7, 30, 90];
const KINDS: AccountKind[] = ['user', 'merchant', 'administration', 'admin'];
const CHARTS: (keyof typeof texts.charts & keyof UsageDay)[] = ['newAccounts', 'activeAccounts', 'requests', 'errors', 'mostLiveConnections', 'mostDisplays'];
const count = formatNumber;
/** A count has no half. */
const scale = (max: number) => Math.max(2, niceMax(max));

function Line({ label, value }: { label: string; value: number }) {
  return (
    <Divided>
      <ListRow title={label} label={`${label} : ${count(value)}`} trail={<Txt token="heading">{count(value)}</Txt>} />
    </Divided>
  );
}

function Emails({ shares }: { shares: EmailShare[] }) {
  return (
    <>
      <SectionTitle>{texts.emails}</SectionTitle>
      {shares.some(({ isNearlyFull }) => isNearlyFull) ? <Notice text={texts.emailsWarning} tone="danger" /> : null}
      {shares.map(({ name, sent, most }) => {
        const used = texts.emailsUsed(count(sent), count(most));
        return (
          <Divided key={name}>
            <ListRow title={texts.emailShares[name]} label={`${texts.emailShares[name]} : ${used}`} trail={<Txt token="heading">{used}</Txt>} />
          </Divided>
        );
      })}
    </>
  );
}

function Totals({ data }: { data: UsageStatistics }) {
  return (
    <>
      <SectionTitle>{texts.now}</SectionTitle>
      <Line label={texts.live} value={data.liveConnections} />
      <Line label={texts.displays} value={data.displays} />
      {data.emails ? <Emails shares={data.emails} /> : null}
      <SectionTitle>{texts.total}</SectionTitle>
      {KINDS.map((kind) => (
        <Line key={kind} label={strings.kinds.names[kind]} value={data.accounts.byKind[kind]} />
      ))}
      <Line label={texts.suspendedCount} value={data.accounts.suspended} />
      <Line label={texts.moderators} value={data.accounts.moderators} />
      <SectionTitle>{texts.access}</SectionTitle>
      <Line label={texts.screens} value={data.boards} />
      <Line label={texts.links} value={data.displayLinks} />
      <Line label={strings.televisions.title} value={data.televisions} />
      <Line label={texts.tokens} value={data.apiTokens} />
    </>
  );
}

function Statistics() {
  const [days, setDays] = useState(30);
  const usage = useResource(`me/admin/statistics/${days}`, (signal) => api.usageStatistics(days, signal), { staleMs: 0, pollMs: 60_000 });
  const list = usage.data?.days ?? [];
  return (
    <>
      <Meta>{texts.totalsOnly}</Meta>
      <Pending resource={usage} />
      {usage.data ? (
        <>
          <Totals data={usage.data} />
          <View style={styles.period}>
            <Segmented label={texts.period} value={days} options={PERIODS.map((value) => ({ value, label: texts.days(value) }))} onChange={setDays} />
          </View>
          {CHARTS.map((name) => {
            // Today has no count of active accounts yet.
            const shown = list.filter((day) => day[name] !== null);
            const marks = shown.map(({ date }) => ({ label: formatIsoDay(date) }));
            const ticks = marks.length > 1 ? [marks[0].label, marks[marks.length - 1].label] : marks.map(({ label }) => label);
            return marks.length ? (
              <Chart key={name} title={texts.charts[name]} kind="bars" marks={marks} series={[{ name: texts.count, values: shown.map((day) => day[name]) }]} format={count} scale={scale} head={texts.day} ticks={ticks} />
            ) : null;
          })}
          <Meta>{texts.sampled}</Meta>
        </>
      ) : null}
    </>
  );
}

export default function AdminStatisticsScreen() {
  return (
    <ForAdmins title={texts.statistics}>
      <Statistics />
    </ForAdmins>
  );
}

const styles = StyleSheet.create({ period: { marginTop: space.x5 } });
