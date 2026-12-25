import { router, useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';
import { markAskedByTab, wantedPage } from '@/features/navigation';
import { useStore } from '@/lib/store';

const TAB_PAGES: readonly unknown[] = ['/', '/trip', '/following'];

interface State {
  index?: number;
  stale?: boolean;
  routes: { name: string; state?: State }[];
}
const topOf = (state: State | undefined) => (state?.stale === false ? state.routes[state.index ?? 0] : undefined);

/** The tab on screen, once its pages are there: under a page opened by its address, the tabs are not built yet. */
function shownTab(root: State | undefined): string | null {
  let page = topOf(root);
  if (page?.name === '__root') page = topOf(page.state);
  if (page?.name !== '(tabs)') return null;
  const tab = topOf(page.state);
  if (!tab || (tab.name === '(map)' && !topOf(tab.state))) return null;
  return tab.name;
}

/** Opens what `openInTabs` asked for. */
export function WantedPage() {
  const href = useStore(wantedPage, (state) => state.href);
  const navigation = useNavigationContainerRef();
  useEffect(() => {
    if (href === null) return;
    let timer: ReturnType<typeof setTimeout>;
    // The history of the browser is told of the pages that went away right after this event. One step at a time:
    // told of both at once, it would put this page in the place of the one before.
    const openSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const tab = shownTab(navigation.getRootState() as State | undefined);
        if (tab === null) return;
        wantedPage.set({ href: null });
        if (tab !== '(map)' && !TAB_PAGES.includes(href)) markAskedByTab(href);
        // A page that is there already, a zone for instance, is not opened a second time.
        if (typeof href === 'string') router.navigate(href);
        else router.push(href);
      }, 0);
    };
    openSoon();
    const stop = navigation.addListener('state', openSoon);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [href, navigation]);
  return null;
}
