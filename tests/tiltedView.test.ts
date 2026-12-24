import { bboxOfView, groundProjector, tiltedSightTest } from '@/lib/visibleArea';
import { UpdatePacer } from '@/map/vehicle3d/pacer';

describe('tilted map', () => {
  const view = { center: { lat: 50.5, lon: 4.9 }, zoom: 16, bearing: 0, pitch: 0, height: 800, anchor: { x: 200, y: 400 } };
  it('agrees with the flat map when it lies flat', () => {
    const [west, , , north] = bboxOfView(view.center, view.zoom, 400, 800);
    const corner = groundProjector(view)(north, west)!;
    expect(corner.x).toBeCloseTo(0, 3);
    expect(corner.y).toBeCloseTo(0, 3);
  });
  it('brings the far side closer, and never shows what is behind the camera', () => {
    const north = groundProjector({ ...view, pitch: 60 })(50.503, 4.9)!;
    expect(north.y).toBeGreaterThan(groundProjector(view)(50.503, 4.9)!.y);
    expect(groundProjector({ ...view, pitch: 60 })(50.4, 4.9)).toBeNull();
    const inSight = tiltedSightTest({ ...view, pitch: 60 }, { width: 400, height: 800, rects: [{ left: 0, right: 400, top: 390, bottom: 800 }] });
    expect([inSight(50.5, 4.9), inSight(50.503, 4.9)]).toEqual([false, true]);
  });
});

describe('pace of the 3D view', () => {
  it('slows down on slow images and comes back by small steps', () => {
    const pacer = new UpdatePacer();
    const run = (ms: number, count: number) => Array.from({ length: count }).forEach(() => pacer.frame(ms));
    run(16, 200);
    expect(pacer.interval(100)).toBe(100);
    run(50, 100);
    const slow = pacer.interval(100);
    expect(slow).toBe(500);
    run(5000, 100);
    expect(pacer.interval(100)).toBe(slow);
    run(16, 3000);
    expect(pacer.interval(100)).toBe(100);
  });
});
