/** A price to come never stands among those of today. */
import { render, screen } from '@testing-library/react-native';
import { api } from '@/api';
import { CarrierTicket } from '@/features/CarrierTicket';
import { syncServiceClock } from '@/lib/clock';
import type { Carrier } from '@/models/carrier';
import type { TicketOptions } from '@/models/ticket';

const product = (name: string, priceCents: number, validFrom: string, validTo: string | null = null) => ({ name, network: 'Express', priceCents, validFrom, validTo });
const carrier = { id: 'tec', name: 'TEC', shortName: 'TEC', website: 'https://www.letec.be/', region: 'Wallonie' } as Carrier;

it('says until when a price holds and from when the next one does', async () => {
  syncServiceClock(Date.parse('2026-12-25T12:00:00Z') / 1000);
  jest.spyOn(api, 'carrierTickets').mockResolvedValue({
    purchase: { website: 'https://www.letec.be/', ios: null, android: null },
    products: [product('Abonnement A', 1200, '2026-02-01', '2027-01-31'), product('Abonnement B', 12000, '2027-02-01'), product('1 voyage', 550, '2026-02-01')],
    source: 'x',
    sourceDate: '2026-12-18',
  } as unknown as TicketOptions);
  await render(<CarrierTicket carrier={carrier} />);
  await screen.findByText('Tarifs indicatifs');
  expect(screen.getByText('Express · jusqu’au 31 janvier 2027')).toBeTruthy();
  const shown = JSON.stringify(screen.toJSON());
  const order = ['Tarifs indicatifs', 'Abonnement A', '1 voyage', 'Dès le 1er février 2027', 'Abonnement B'].map((text) => shown.lastIndexOf(`"${text}"`));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order[0]).toBeGreaterThan(0);
});
