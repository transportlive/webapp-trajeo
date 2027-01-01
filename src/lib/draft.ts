import { useEffect, useState } from 'react';

const drafts = new Map<string, string>();
const shown = new Set<string>();
/** The time for a page to be drawn again. Longer away, it was left. */
const PATIENCE_MS = 1_000;

/**
 * Like `useState`, for a text being typed: it is still there when the page is drawn again in another language.
 * In memory only, and forgotten with the page. Never for a password.
 */
export function useDraft(name: string): [string, (text: string) => void] {
  const [text, setText] = useState(() => drafts.get(name) ?? '');
  useEffect(() => {
    drafts.set(name, text);
  }, [name, text]);
  useEffect(() => {
    shown.add(name);
    return () => {
      shown.delete(name);
      setTimeout(() => {
        if (!shown.has(name)) drafts.delete(name);
      }, PATIENCE_MS);
    };
  }, [name]);
  return [text, setText];
}
