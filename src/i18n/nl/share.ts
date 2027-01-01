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
    journey: 'Deze reis delen',
    print: 'Afdrukken',
    journeyByHand: 'Link van deze reis',
    journeyNote: 'De link bevat het vertrekpunt, de bestemming en het uur. Stuur hem alleen naar mensen die u vertrouwt.',
    start: 'Vertrekpunt',
    end: 'Bestemming',
    changed: 'De dienstregeling is veranderd sinds het delen. Dit is de reis die er het dichtst bij ligt.',
    journeyGone: 'Deze reis is niet meer mogelijk met de huidige dienstregeling.',
    findJourney: 'Een andere reis zoeken',
    printed: (moment: string) => `Afgedrukt op ${moment}. De uren kunnen veranderen: kijk ze na voor u vertrekt.`,
  },
};
