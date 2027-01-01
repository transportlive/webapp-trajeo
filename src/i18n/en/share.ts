import type { shareTexts as fr } from '../fr/share';
import type { Translated } from '../types';

export const shareTexts: Translated<typeof fr> = {
  share: {
    stop: 'Share this stop',
    copied: 'Link copied. Paste it into a message.',
    byHand: 'Link to this stop',
    refused: 'The link could not be copied. Select it to copy it.',
    stopGone: 'This stop does not exist, or no longer exists. Its name may have changed.',
    findStop: 'Find a stop',
  },
};
