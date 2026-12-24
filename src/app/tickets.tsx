import { ExternalLink } from '@/ui/icons';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NetworkError } from '@/api/client';
import { api } from '@/api/endpoints';
import { OPERATOR_SITE_URL } from '@/config';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice, errorText } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const day = (date: string) => formatDate(Date.parse(`${date}T12:00:00Z`) / 1000);
const price = (cents: number) => (cents / 100).toLocaleString('fr-BE', { style: 'currency', currency: 'EUR' });

/** Hands the purchase over to the operator. No price is made up, no payment is taken. */
export default function TicketsScreen() {
  const { data, error } = useResource('tickets', api.tickets, { staleMs: 3_600_000 });
  const [failed, setFailed] = useState(false);
  const app = Platform.OS === 'ios' ? data?.purchase.ios : Platform.OS === 'android' ? data?.purchase.android : null;
  const open = async (url: string) => setFailed(!(await openOutside(url)));
  return (
    <Screen>
      <Txt token="heading" heading>
        {strings.ticket.honest}
      </Txt>
      <View style={styles.actions}>
        {app ? <Button label={strings.ticket.openApp} kind="primary" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void open(app)} /> : null}
        <Button
          label={strings.ticket.openSite}
          kind={app ? 'secondary' : 'primary'}
          icon={ExternalLink}
          hint={strings.common.opensOutside}
          onPress={() => void open(data?.purchase.website ?? OPERATOR_SITE_URL)}
        />
      </View>
      {failed ? <Notice text={strings.errors.generic} tone="danger" /> : null}
      <Txt token="bodyStrong">{strings.ticket.leaving}</Txt>
      <Txt color="inkSecondary">{strings.ticket.noPayment}</Txt>
      {error && !data ? <Notice text={error instanceof NetworkError ? strings.ticket.offline : errorText(error)} /> : null}
      {data?.products.length ? (
        <>
          <SectionTitle>{strings.ticket.products}</SectionTitle>
          {data.products.map((product) => (
            <View key={`${product.name}/${product.network}/${product.validFrom}`}>
              <ListRow
                title={product.name}
                detail={[product.network, strings.ticket.from(day(product.validFrom))].filter(Boolean).join(' · ')}
                trail={<Txt token="bodyStrong">{price(product.priceCents)}</Txt>}
              />
              <Divider />
            </View>
          ))}
          <Txt token="meta" color="inkSecondary" style={styles.note}>
            {strings.ticket.productsNote(day(data.sourceDate))}
          </Txt>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.x2, marginVertical: space.x4 },
  note: { marginTop: space.x3 },
});
