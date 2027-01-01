import type { carrierTexts as fr } from '../fr/carriers';
import type { Translated } from '../types';
import { plural } from './words';

export const carrierTexts: Translated<typeof fr> = {
  carriers: {
    title: 'Vervoerders',
    all: 'Alle',
    kinds: 'Vervoermiddelen',
    filterTitle: 'De kaart filteren',
    filterOpen: 'Filteren op vervoerder of vervoermiddel',
    filterNote: 'Zonder keuze ziet u alles.',
    filterReset: 'Alles tonen',
    filterCount: (count) => plural(count, 'filter', 'filters'),
    hidden: 'De filter van de kaart verbergt een deel van de voertuigen.',
    spoken: (carrier) => `vervoerder ${carrier}`,
    measured: 'gemeten posities',
    estimated: 'geschatte posities',
    noDelays: 'vertragingen niet gepubliceerd',
    unavailable: 'dienstregeling nog niet geladen',
    vehicles: (count) => plural(count, 'voertuig', 'voertuigen'),
    silentSince: (time) => `geen gegevens ontvangen sinds ${time}`,
    silent: 'nog geen gegevens ontvangen',
    othersFine: 'Als één vervoerder niets stuurt, gaat het bij de andere gewoon door: hun voertuigen blijven up-to-date.',
    recordedOnly: (names) => `Alleen gemeten posities worden bewaard: ${names}.`,
    countedOnly: (names) => `Cijfers berekend voor ${names}. De andere vervoerders publiceren geen gemeten positie.`,
  },
};
