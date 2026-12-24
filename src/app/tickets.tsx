import { useLocalSearchParams } from 'expo-router';
import { CarrierTicket } from '@/features/CarrierTicket';
import { useCarriers } from '@/features/carriers';
import { strings } from '@/i18n';
import { SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** Hands the purchase over to the carriers. No price is made up, no payment is taken. `carriers` = those of a trip, in travel order. */
export default function TicketsScreen() {
  const { carriers: asked } = useLocalSearchParams<{ carriers?: string }>();
  const all = useCarriers();
  const used = (asked?.split(',') ?? []).flatMap((id) => all.find((carrier) => carrier.id === id) ?? []);
  const others = all.filter((carrier) => !used.includes(carrier));
  return (
    <Screen>
      <Txt token="heading" heading>
        {strings.ticket.honest}
      </Txt>
      <Meta>{strings.ticket.each}</Meta>
      {all.length === 0 ? <Notice text={strings.ticket.none} /> : null}
      {used.length ? <SectionTitle>{strings.ticket.forTrip}</SectionTitle> : null}
      {used.map((carrier) => (
        <CarrierTicket key={carrier.id} carrier={carrier} />
      ))}
      {others.length ? <SectionTitle>{used.length ? strings.ticket.others : strings.carriers.title}</SectionTitle> : null}
      {others.map((carrier) => (
        <CarrierTicket key={carrier.id} carrier={carrier} />
      ))}
      <Meta>{`${strings.ticket.leaving} ${strings.ticket.noPayment}`}</Meta>
    </Screen>
  );
}
