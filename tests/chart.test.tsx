import { fireEvent, render, screen } from '@testing-library/react-native';
import { Chart } from '@/ui/Chart';

const chart = (days: number) => {
  const names = Array.from({ length: days }, (_, i) => `day ${i + 1}`);
  return <Chart title="Passages" kind="bars" marks={names.map((label) => ({ label }))} series={[{ name: 'count', values: names.map((_, i) => i) }]} format={String} head="Day" ticks={[]} />;
};

describe('Chart', () => {
  it('forgets the picked mark when the new period does not have it', async () => {
    await render(chart(30));
    const plot = screen.getByRole('adjustable');
    await fireEvent(plot, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByText('day 30 : 29')).toBeTruthy();
    await screen.rerender(chart(7));
    expect(screen.queryByText(/^day/)).toBeNull();
    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByText('day 7 : 6')).toBeTruthy();
  });
});
