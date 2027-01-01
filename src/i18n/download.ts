import type { Texts } from './index';

/** Files of their own on the web: a French reader never downloads them. */
export const download: Record<'nl' | 'en', () => Promise<Texts>> = {
  nl: () => import('./nl').then(({ nl }) => nl),
  en: () => import('./en').then(({ en }) => en),
};
