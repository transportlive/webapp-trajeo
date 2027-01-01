import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NetworkError } from '@/api/client';
import { api } from '@/api';
import type { Carrier } from '@/models/carrier';
import type { TicketOptions } from '@/models/ticket';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { numberFormat } from '@/i18n/formats';
import { useResource } from '@/api/resource';
import { localDate } from '@/lib/brussels';
import { useServiceNow } from '@/lib/clock';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { ExternalLink } from '@/ui/icons';
import { Divided, Divider, ListRow } from '@/ui/Rows';
import { Notice, errorText } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const day = (date: string) => formatDate(Date.parse(`${date}T12:00:00Z`) / 1000);
const euros = numberFormat({ style: 'currency', currency: 'EUR' });
const price = (cents: number) => euros.format(cents / 100);

function Products({ items }: { items: TicketOptions['products'] }) {
  return items.map((product) => (
    <Divided key={`${product.name}/${product.network}`}>
      <ListRow
        title={strings.ticket.product(product.name)}
        detail={[product.network, product.validTo && strings.ticket.until(day(product.validTo))].filter(Boolean).join(' · ')}
        trail={<Txt token="bodyStrong">{price(product.priceCents)}</Txt>}
      />
    </Divided>
  ));
}

/** Where one carrier sells its tickets. No price is made up: without a checked one, only its links are given. */
export function CarrierTicket({ carrier }: { carrier: Carrier }) {
  const { data, error } = useResource(`tickets/${carrier.id}`, (signal) => api.carrierTickets(carrier.id, signal), { staleMs: 3_600_000 });
  const [failed, setFailed] = useState(false);
  const app = Platform.OS === 'ios' ? data?.purchase.ios : Platform.OS === 'android' ? data?.purchase.android : null;
  const open = async (url: string) => setFailed(!(await openOutside(url)));
  const name = carrier.shortName;
  // A price to come is never shown among those of today.
  const today = localDate(useServiceNow(60_000));
  const inForce = data?.products.filter((product) => product.validFrom <= today) ?? [];
  const starts = [...new Set(data?.products.map((product) => product.validFrom).filter((start) => start > today))].sort();
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <CarrierBadge carrierId={carrier.id} large />
        <View style={styles.grow}>
          <Txt token="bodyStrong" heading>
            {carrier.name}
          </Txt>
          <Meta>{strings.ticket.regions[carrier.region] ?? carrier.region}</Meta>
        </View>
      </View>
      {app ? <Button label={strings.ticket.openApp(name)} icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void open(app)} /> : null}
      <Button label={strings.ticket.openSite(name)} icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void open(data?.purchase.website ?? carrier.website)} />
      {failed ? <Notice text={strings.errors.generic} tone="danger" /> : null}
      {error && !data ? <Notice text={error instanceof NetworkError ? strings.ticket.offline : errorText(error)} /> : null}
      {data?.products.length ? (
        <View>
          {inForce.length ? <Txt token="label">{strings.ticket.products}</Txt> : null}
          <Products items={inForce} />
          {starts.map((start) => (
            <View key={start} style={styles.next}>
              <Txt token="label">{strings.ticket.next(day(start))}</Txt>
              <Products items={data.products.filter((product) => product.validFrom === start)} />
            </View>
          ))}
          <Meta style={styles.note}>{strings.ticket.productsNote(name, day(data.sourceDate))}</Meta>
        </View>
      ) : null}
      <Divider />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.x3, marginTop: space.x4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  grow: { flex: 1 },
  note: { marginTop: space.x3 },
  next: { marginTop: space.x3 },
});
