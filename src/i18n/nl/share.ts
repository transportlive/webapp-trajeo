import type { shareTexts as fr } from '../fr/share';
import type { Translated } from '../types';

export const shareTexts: Translated<typeof fr> = {
  share: {
    stop: 'Deze halte delen',
    copied: 'Link gekopieerd. Plak hem in een bericht.',
    byHand: 'Link van deze halte',
    refused: 'Het kopiëren is mislukt. Selecteer de link om hem te kopiëren.',
    stopGone: 'Deze halte bestaat niet of niet meer. Misschien is de naam veranderd.',
    findStop: 'Een halte zoeken',
  },
};
