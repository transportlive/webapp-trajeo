import { useEffect, useState } from 'react';
import { keepTrying } from '@/api/keepTrying';
import { appLanguage, borrowLanguage } from '@/features/language';
import { LANGUAGES, language } from '@/i18n/language';
import type { ShownBoard } from '@/models/board';

/** Long enough to read a screen from the back of a shop. */
const TURN_MS = 20_000;

/** The language that is drawn now: that of the device as long as there is no board. */
export function useBoardLanguage(board: ShownBoard | null): string {
  const wanted = board && (board.language ?? 'fr');
  const [turn, setTurn] = useState(0);
  const [drawn, setDrawn] = useState<string>(language);
  useEffect(() => {
    if (wanted !== 'turns') return;
    const timer = setInterval(() => setTurn((count) => (count + 1) % LANGUAGES.length), TURN_MS);
    return () => clearInterval(timer);
  }, [wanted]);
  const next = wanted === 'turns' ? LANGUAGES[turn] : (wanted ?? appLanguage.get().language);
  useEffect(() => {
    let current = true;
    const stop = keepTrying(async () => {
      await borrowLanguage(next);
      if (current) setDrawn(next);
    });
    return () => {
      current = false;
      stop();
    };
  }, [next]);
  // Another page of the app may follow, in the language of the device.
  useEffect(() => () => void borrowLanguage(appLanguage.get().language).catch(() => {}), []);
  return drawn;
}
