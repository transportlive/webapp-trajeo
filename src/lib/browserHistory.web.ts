/**
 * Closing several pages goes back as many steps in the history of the browser. The router counts these
 * steps by itself, and counts too many when a page was opened by its address, or after the browser went
 * back alone: the last step then left the app. No step made by the app goes before its first page.
 */
export function keepInsideApp(history: History = window.history) {
  const places = new Map<string, number>();
  const { pushState, go } = history;
  const idOf = (state: unknown) => (state as { id?: string } | null)?.id ?? '';
  const place = () => places.get(idOf(history.state)) ?? 0;
  history.pushState = function (state: unknown, ...rest) {
    places.set(idOf(state), place() + 1);
    pushState.call(history, state, ...rest);
  };
  history.go = function (steps = 0) {
    const kept = Math.max(steps, -place());
    if (kept !== 0 || steps === 0) go.call(history, kept);
  };
}
