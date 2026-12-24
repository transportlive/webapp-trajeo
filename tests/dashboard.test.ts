import { api } from '@/api';
import { moveWidget, saveBoard } from '@/features/board';
import type { Widget } from '@/models/widget';

afterEach(() => jest.restoreAllMocks());

describe('dashboard', () => {
  const widgets = ['a', 'b', 'c'].map((id): Widget => ({ id, type: 'disruptions', params: {} }));
  it('moves a block by one place, and not past the ends', () => {
    expect(moveWidget(widgets, 'c', -1).map(({ id }) => id)).toEqual(['a', 'c', 'b']);
    expect(moveWidget(widgets, 'a', -1)).toBe(widgets);
    expect(moveWidget(widgets, 'none', 1)).toBe(widgets);
  });
  it('sends quick changes one after the other, even after a failure', async () => {
    const order: string[] = [];
    jest.spyOn(api, 'putDashboard').mockImplementation(async (sent) => {
      order.push(`start ${sent.length}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(`end ${sent.length}`);
      if (sent.length === 1) throw new Error('refused');
      return { widgets: sent };
    });
    await Promise.all([saveBoard(widgets.slice(0, 1)).catch(() => {}), saveBoard(widgets)]);
    expect(order).toEqual(['start 1', 'end 1', 'start 3', 'end 3']);
  });
});
