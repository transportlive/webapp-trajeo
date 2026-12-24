import { createStore } from '@/lib/store';

/** Nothing of the 3D view is downloaded or run before it is asked for. */
export type Vehicle3DModule = typeof import('@/map/vehicle3d');

export const view3d = createStore({ three: null as Vehicle3DModule | null, busy: false, failed: false });

let wanted = false;

/** Not kept between two launches: the app always opens on the light 2D map. */
export async function setView3D(on: boolean) {
  wanted = on;
  if (!on) return view3d.set({ three: null, busy: false });
  view3d.set({ busy: true, failed: false });
  try {
    const three = await import('@/map/vehicle3d');
    if (wanted) view3d.set({ three, busy: false });
  } catch {
    view3d.set({ busy: false, failed: true });
  }
}
