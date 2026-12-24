import { fireEvent, render, screen } from '@testing-library/react-native';
import { shareFloor } from '@/lib/chart';
import type { ChartSeries } from '@/ui/Chart';
import { Chart } from '@/ui/Chart';

const chart = (days: number) => {
  const names = Array.from({ length: days }, (_, i) => `day ${i + 1}`);
  return <Chart title="Passages" kind="bars" marks={names.map((label) => ({ label }))} series={[{ name: 'count', values: names.map((_, i) => i) }]} format={String} head="Day" ticks={[]} />;
};

describe('Chart', () => {
  it('writes both ends of a lifted scale, and keeps zero for bars', async () => {
    const shared = { title: 'Part', marks: [{ label: 'a' }, { label: 'b' }], series: [{ name: 'x', values: [0.72, 0.8] }] as [ChartSeries], head: 'h', ticks: [] };
    const format = (value: number) => `${Math.round(value * 100)} %`;
    const view = await render(<Chart {...shared} kind="lines" format={format} scale={() => 1} floor={shareFloor} />);
    expect(screen.getByText('100 %')).toBeTruthy();
    expect(screen.getByText('70 %')).toBeTruthy();
    await view.rerender(<Chart {...shared} kind="bars" format={format} scale={() => 1} floor={shareFloor} />);
    expect(screen.queryByText('70 %')).toBeNull();
  });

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
