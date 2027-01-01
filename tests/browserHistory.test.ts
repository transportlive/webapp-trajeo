import { keepInsideApp } from '@/lib/browserHistory.web';

/** Just enough of the browser: entries, a position, and what lies before the app. */
function browser() {
  const entries: unknown[] = ['another site', null];
  let at = 1;
  const history = {
    get state() {
      return entries[at];
    },
    pushState: (state: unknown) => {
      entries.splice(++at, Infinity, state);
    },
    go: (steps = 0) => {
      at += steps;
    },
  };
  return { history: history as unknown as History, back: () => at--, position: () => at };
}

describe('the history of the browser', () => {
  it('never goes before the first page of the app', () => {
    const { history, back, position } = browser();
    keepInsideApp(history);
    history.pushState({ id: 'a' }, '');
    history.pushState({ id: 'b' }, '');
    history.go(-3);
    expect(position()).toBe(1);
    // The browser went back alone: one step fewer is left.
    history.pushState({ id: 'c' }, '');
    history.pushState({ id: 'd' }, '');
    back();
    history.go(-2);
    expect(position()).toBe(1);
    history.go(-1);
    expect(position()).toBe(1);
  });

  it('leaves the other steps alone', () => {
    const { history, position } = browser();
    keepInsideApp(history);
    for (const id of ['a', 'b', 'c']) history.pushState({ id }, '');
    history.go(-2);
    expect(position()).toBe(2);
    history.go(1);
    expect(position()).toBe(3);
  });
});
