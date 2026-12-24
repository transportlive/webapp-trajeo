import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NetworkError } from '@/api/client';
import { api } from '@/api';
import type { Carrier } from '@/models/carrier';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { useResource } from '@/api/resource';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { ExternalLink } from '@/ui/icons';
import { Divided, Divider, ListRow } from '@/ui/Rows';
import { Notice, errorText } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const day = (date: string) => formatDate(Date.parse(`${date}T12:00:00Z`) / 1000);
const price = (cents: number) => (cents / 100).toLocaleString('fr-BE', { style: 'currency', currency: 'EUR' });

/** Where one carrier sells its tickets. No price is made up: without a checked one, only its links are given. */
export function CarrierTicket({ carrier }: { carrier: Carrier }) {
  const { data, error } = useResource(`tickets/${carrier.id}`, (signal) => api.carrierTickets(carrier.id, signal), { staleMs: 3_600_000 });
  const [failed, setFailed] = useState(false);
  const app = Platform.OS === 'ios' ? data?.purchase.ios : Platform.OS === 'android' ? data?.purchase.android : null;
  const open = async (url: string) => setFailed(!(await openOutside(url)));
  const name = carrier.shortName;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <CarrierBadge carrierId={carrier.id} large />
        <View style={styles.grow}>
          <Txt token="bodyStrong" heading>
            {carrier.name}
          </Txt>
          <Meta>{carrier.region}</Meta>
        </View>
      </View>
      {app ? <Button label={strings.ticket.openApp(name)} icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void open(app)} /> : null}
      <Button label={strings.ticket.openSite(name)} icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void open(data?.purchase.website ?? carrier.website)} />
      {failed ? <Notice text={strings.errors.generic} tone="danger" /> : null}
      {error && !data ? <Notice text={error instanceof NetworkError ? strings.ticket.offline : errorText(error)} /> : null}
      {data?.products.length ? (
        <View>
          <Txt token="label">{strings.ticket.products}</Txt>
          {data.products.map((product) => (
            <Divided key={`${product.name}/${product.network}/${product.validFrom}`}>
              <ListRow
                title={product.name}
                detail={[product.network, strings.ticket.from(day(product.validFrom))].filter(Boolean).join(' · ')}
                trail={<Txt token="bodyStrong">{price(product.priceCents)}</Txt>}
              />
            </Divided>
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
});
