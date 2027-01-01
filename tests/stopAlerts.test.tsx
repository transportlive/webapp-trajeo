import { fireEvent, render, screen } from '@testing-library/react-native';
import { StopAlerts } from '@/features/transit/StopAlerts';
import type { Alert } from '@/models/alert';

const alert = (id: string, own: Partial<Alert> = {}): Alert => ({ id, header: `Alert ${id}`, description: '', cause: 1, effect: 9, active: true, periods: [{ start: 100 }], routeIds: [], stopIds: ['s'], tripIds: [], ...own });
const show = (alerts: Alert[], stopId = 's', platforms = 1) => render(<StopAlerts alerts={alerts} stopId={stopId} platforms={platforms} />);

describe('alerts of a stop', () => {
  it('names the newest one and says how many others there are', async () => {
    await show([alert('old'), alert('new', { periods: [{ start: 50 }, { start: 300 }] }), alert('undated', { periods: [] })]);
    expect(screen.getByText('Alert new')).toBeTruthy();
    expect(screen.getByText('et 2 autres')).toBeTruthy();
    expect(screen.queryByText('Alert old')).toBeNull();
  });
  it('says first that the stop is not served, even when it is known for long', async () => {
    await show([alert('new', { periods: [{ start: 300 }] }), alert('closed', { effect: 1 })]);
    expect(screen.getByRole('button', { name: 'Arrêt non desservi. Alert closed. et 1 autre' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button'));
    expect(screen.getByText('Arrêt non desservi')).toBeTruthy();
    expect(screen.getByText('2 alertes')).toBeTruthy();
    expect(screen.getByText('Alert new')).toBeTruthy();
  });
  it('does not close a whole station for one platform, nor a stop for a cancelled trip', async () => {
    const { rerender } = await show([alert('one', { effect: 1, stopIds: ['s-2'] })], 's', 3);
    expect(screen.getByText('Un quai non desservi')).toBeTruthy();
    await rerender(<StopAlerts alerts={[alert('trip', { effect: 1, stopIds: [] })]} stopId="s" platforms={1} />);
    expect(screen.queryByText(/desservi/)).toBeNull();
    expect(screen.queryByText(/autre/)).toBeNull();
  });
  it('shows nothing without an alert', async () => {
    await show([]);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
