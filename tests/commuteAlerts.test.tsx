import { render, screen } from '@testing-library/react-native';
import { alertTitle, isCurrent, nextText, watchText } from '@/features/commuteAlerts';
import { AlertFields, formError, formOf, settingsOf } from '@/features/commuteAlerts/AlertFields';
import type { CommuteAlert, CommuteRule, WayRide } from '@/models/commuteAlert';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const AT = Date.parse('2026-12-24T06:42:00Z') / 1000;
const departure = { departure: AT, arrival: AT + 900, kind: 'bus' as const, carrierId: 'tec', routeId: 'tec:4', line: '4', headsign: 'Jambes' };
const ride: WayRide = { ...departure, departure: AT + 600, arrival: AT + 1500, line: '5', tripId: 't', from: { stopId: 'a', name: 'A' }, to: { stopId: 'b', name: 'B' } };
const alert: CommuteAlert = {
  ...departure, id: 'x', commuteId: 'c', state: 'cancelled', reason: 'trip', from: 'A', to: 'B', fresh: true, nextState: 'found', createdAt: AT, updatedAt: AT,
  next: { departure: AT + 600, arrival: AT + 1500, transfers: 0, walkMeters: 0, unconfirmed: [], rides: [ride] },
};
const rule: CommuteRule = { commuteId: 'c', minutesBefore: 45, departure: '07:30', quiet: null, showPlaces: false, watch: 'on', next: departure };

describe('alert of a commute', () => {
  it('says what happens and what comes next', () => {
    expect(alertTitle(alert)).toBe('Votre bus de 07:42 ne roule pas');
    expect(alertTitle({ ...alert, reason: 'boarding' })).toBe('Votre bus de 07:42 ne dessert pas votre arrêt');
    expect(alertTitle({ ...alert, state: 'restored' })).toBe('Votre bus de 07:42 roule finalement');
    expect(plain(nextText(alert))).toBe('Départ suivant : 07:52, bus 5, arrivée 08:07');
  });
  it('does not mix up "none found" and "not searched yet"', () => {
    const [none, pending] = (['none', 'pending'] as const).map((nextState) => nextText({ ...alert, next: null, nextState }));
    expect(none).toMatch(/Aucun autre départ/);
    expect(pending).toMatch(/en cours/);
  });
  it('stays while the bus given instead is of use', () => {
    expect(isCurrent(alert, AT + 1400)).toBe(true);
    expect(isCurrent(alert, AT + 1600)).toBe(false);
  });
  it('promises nothing when the operator does not speak', () => {
    expect(plain(watchText(rule))).toMatch(/^Prochain départ surveillé : bus 4, /);
    expect(watchText({ ...rule, watch: 'silent' })).toMatch(/interrompues/);
    expect(watchText({ ...rule, watch: 'notPublished' })).toMatch(/ne publie pas/);
    expect(watchText({ ...rule, watch: 'noDirect', next: null })).toMatch(/Aucun départ direct/);
  });
});

describe('form of an alert', () => {
  const between: [string, string] = ['07:00', '09:00'];
  it('is off at first, and sends what was typed in the form of the server', () => {
    expect(formOf(undefined).on).toBe(false);
    const form = { ...formOf(rule), departure: '7h45', isQuiet: true };
    expect(formError(form, between)).toBeNull();
    expect(settingsOf(form)).toEqual({ minutesBefore: 45, departure: '07:45', quiet: ['22:00', '06:00'], showPlaces: false });
    expect(settingsOf({ ...form, departure: ' ', isQuiet: false })).toEqual({ minutesBefore: 45, quiet: null, showPlaces: false });
  });
  it('refuses a time outside of the journey, only when it is on', () => {
    const form = { ...formOf(rule), departure: '09:00' };
    expect(formError(form, between)).toMatch(/entre 07:00 et 09:00/);
    expect(formError({ ...form, on: false }, between)).toBeNull();
    expect(formError({ ...form, departure: '7:99' }, between)).toMatch(/heure/i);
    expect(formError({ ...form, departure: '', isQuiet: true, quiet: ['22:00', '22:00'] }, between)).toMatch(/différentes/);
  });
  it('warns before anything is turned on', async () => {
    await render(<AlertFields form={formOf(undefined)} onChange={jest.fn()} between={between} mute="STIB" />);
    expect(screen.getByText(/STIB ne publie pas ses départs supprimés/)).toBeTruthy();
    expect(screen.queryByText('Départ habituel')).toBeNull();
  });
});
