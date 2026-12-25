import { useNavigation, useNavigationContainerRef, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { APP_NAME } from '@/config';
import { createStore, useStore } from '@/lib/store';

/** What the page on screen is about: the name of a stop, of a line, of an alert. */
const named = createStore({ pathname: '', title: '' });

/** Only the page on screen counts: those under it stay in the document. */
export function usePageTitle(title: string | null | undefined) {
  const navigation = useNavigation();
  const pathname = usePathname();
  useEffect(() => {
    if (title && navigation.isFocused()) named.set({ pathname, title });
  }, [navigation, pathname, title]);
}

/** As the server named its first page, before anything changed it. A shared stop comes with its own name. */
const HOME = (typeof document !== 'undefined' && window.location.pathname === '/' && document.title) || APP_NAME;

/** expo-router leaves the title of the document alone: this gives it the name of the page. */
export function PageTitle() {
  const container = useNavigationContainerRef();
  const pathname = usePathname();
  const own = useStore(named, (state) => (state.pathname === pathname && pathname !== '/' ? state.title : ''));
  const [kind, setKind] = useState<string | undefined>();
  useEffect(() => {
    const read = () => setKind((container.getCurrentOptions() as { title?: string } | undefined)?.title);
    read();
    const stops = [container.addListener('options', read), container.addListener('state', read)];
    return () => stops.forEach((stop) => stop());
  }, [container]);
  const title = own || (pathname === '/' || kind === APP_NAME ? '' : kind);
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : HOME;
  }, [title]);
  return null;
}
