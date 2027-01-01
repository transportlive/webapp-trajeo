import { View } from 'react-native';
import { api } from '@/api';
import type { Carrier } from '@/models/carrier';
import { useCarriers } from '@/features/carriers';
import { strings } from '@/i18n';
import { formatNumber } from '@/i18n/formats';
import { kindsText } from '@/lib/network';
import { useResource } from '@/api/resource';
import { formatClock } from '@/lib/time';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { Meta, Txt } from '@/ui/Txt';

function StatusRow({ carrier }: { carrier: Carrier }) {
  const { data } = useResource(`carrier/${carrier.id}`, (signal) => api.carrier(carrier.id, signal), { staleMs: 15_000, pollMs: 30_000 });
  const { positions, delays } = carrier.capabilities;
  // Silent means that nothing which moves the vehicles comes any more. Old alerts alone are no failure.
  const feeds = data?.feeds.filter(({ kind }) => kind !== 'alerts') ?? [];
  const silent = feeds.length > 0 && feeds.every(({ fresh }) => !fresh);
  const last = Math.max(0, ...feeds.map(({ feedTime }) => feedTime ?? 0));
  const available = data?.available ?? carrier.available;
  const state = !available ? strings.carriers.unavailable : silent ? (last ? strings.carriers.silentSince(formatClock(last)) : strings.carriers.silent) : null;
  const detail = [kindsText(carrier.kinds), strings.carriers[positions], delays ? null : strings.carriers.noDelays].filter(Boolean).join(' · ');
  const count = data ? strings.carriers.vehicles(data.vehicles) : null;
  return (
    <Divided>
      <ListRow
        lead={<CarrierBadge carrierId={carrier.id} large />}
        title={carrier.name}
        detail={state ? `${detail}\n${state}` : detail}
        label={[carrier.name, count, detail, state].filter(Boolean).join(', ')}
        trail={data ? <Txt token="bodyStrong">{formatNumber(data.vehicles)}</Txt> : null}
      />
    </Divided>
  );
}

/** Each network with its own health: one that went silent says so, without a word on the others. */
export function CarrierStatusList() {
  const carriers = useCarriers();
  if (carriers.length === 0) return null;
  return (
    <View>
      <SectionTitle>{strings.carriers.title}</SectionTitle>
      {carriers.map((carrier) => (
        <StatusRow key={carrier.id} carrier={carrier} />
      ))}
      <Meta>{strings.carriers.othersFine}</Meta>
    </View>
  );
}
