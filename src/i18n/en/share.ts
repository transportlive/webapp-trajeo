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
    journey: 'Share this journey',
    print: 'Print',
    journeyByHand: 'Link to this journey',
    journeyNote: 'The link contains the start, the destination and the time. Only send it to people you trust.',
    start: 'Starting point',
    end: 'Destination',
    changed: 'The timetable has changed since this was shared. This is the closest journey.',
    journeyGone: 'This journey is no longer possible with the current timetable.',
    findJourney: 'Find another journey',
    printed: (moment: string) => `Printed on ${moment}. Times may change: check before you leave.`,
  },
};
