import { fireEvent, render, screen } from '@testing-library/react-native';
import type { Departure } from '@/models/departure';
import type { Route } from '@/models/route';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { DelayText } from '@/ui/Delay';
import { CheckRow } from '@/ui/Rows';
import { DepartureRow } from '@/features/transit/DepartureRow';
import { ErrorNotice } from '@/ui/States';
import { NetworkError } from '@/api/client';

const route: Route = { index: 0, id: 'L0048', shortName: '48', longName: 'Jemeppe - Rocourt', color: 'FFCD00', textColor: '000000', type: 3 };
const departure: Departure = {
  routeId: 'L0048', tripId: 't', headsign: 'ROCOURT Arsenal', scheduled: 1000, expected: 1360, cancelled: false, live: true, vehicleHandle: 1, stopId: 's',
};

beforeAll(() => network.set({ byId: new Map([[route.id, route]]), items: [route] }));

describe('DepartureRow', () => {
  it('is one button that speaks line, destination, wait and delay', async () => {
    const onPress = jest.fn();
    await render(<DepartureRow departure={departure} now={1000} onPress={onPress} />);
    const row = screen.getByRole('button');
    const label = row.props.accessibilityLabel as string;
    for (const part of ['48', 'Rocourt Arsenal', '6 min de retard']) expect(label).toContain(part);
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledWith(departure);
  });

  it('says that a trip is cancelled', async () => {
    await render(<DepartureRow departure={{ ...departure, cancelled: true }} now={1000} onPress={() => {}} />);
    expect(screen.getByText(strings.delay.canceled)).toBeTruthy();
  });
});

describe('DelayText', () => {
  it('always carries the state in words', async () => {
    await render(<DelayText delay={840} />);
    expect(screen.getByText(strings.delay.late(14))).toBeTruthy();
    await render(<DelayText delay={null} vehicle />);
    expect(screen.getByText(strings.delay.unmeasured)).toBeTruthy();
  });
});

describe('CheckRow', () => {
  it('exposes its state and toggles', async () => {
    const onChange = jest.fn();
    await render(<CheckRow label="Accept" checked={false} onChange={onChange} />);
    const box = screen.getByRole('checkbox', { checked: false });
    await fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('ErrorNotice', () => {
  it('explains a network failure and offers a retry', async () => {
    const retry = jest.fn();
    await render(<ErrorNotice error={new NetworkError('x')} onRetry={retry} />);
    expect(screen.getByText(strings.errors.network)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button'));
    expect(retry).toHaveBeenCalled();
  });
});
