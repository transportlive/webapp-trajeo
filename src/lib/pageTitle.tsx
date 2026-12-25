/** Same extension as the file of the web: the bundler would otherwise take this one everywhere. */
/** The tab of a browser has a title, a phone has none. See `pageTitle.web.tsx`. */
export function usePageTitle(_title: string | null | undefined) {}
export const PageTitle = () => null;
