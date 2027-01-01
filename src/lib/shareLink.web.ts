import { copyText } from './copyText.web';
import type { Shared } from './shareLink';

/** On a computer the sheet, when there is one, is slower than a paste. */
const hasSheet = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

export async function shareLink(url: string, title: string): Promise<Shared> {
  if (hasSheet()) {
    try {
      await navigator.share({ url, title });
      return 'done';
    } catch (error) {
      // Closed by the person: they do not want it copied either.
      if ((error as Error | null)?.name === 'AbortError') return 'done';
    }
  }
  try {
    await copyText(url);
    return 'copied';
  } catch {
    return 'refused';
  }
}
