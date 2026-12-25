import type { TrafficState } from '@/models/traffic';
import type { traffic as fr } from '../fr/traffic';
import type { Translated } from '../types';
import { plural } from './words';

const number = new Intl.NumberFormat('nl-BE');
const times = (ratio: number) => (ratio >= 4 ? 'minstens 4' : `ongeveer ${number.format(ratio)}`);
const states: Record<TrafficState, string> = { free: 'Vlot', slow: 'Vertraagd', jammed: 'Vast' };

export const traffic: Translated<typeof fr> = {
  traffic: {
    title: 'Verkeer (bèta)',
    show: 'Op de kaart tonen',
    states,
    unknown: 'Straat zonder kleur: onbekend',
    legend: 'Legende',
    section: ({ state, ratio, reference, trips, minutes }) => {
      const usual = reference === 'usual';
      const pace = state === 'free' ? `de bussen rijden ${usual ? 'zoals gewoonlijk' : 'zoals gepland'}` : `de bussen doen er ${times(ratio)} keer langer over dan ${usual ? 'gewoonlijk' : 'gepland'}`;
      return `${states[state]}: ${pace}, volgens ${plural(trips, 'bus', 'bussen')} in ${minutes} min`;
    },
    between: (from, to) => `Van ${from} naar ${to}`,
    street: 'Straat waar bussen rijden',
    here: 'Verkeer op deze plaats',
    gone: 'De toestand van deze straat is niet meer bekend.',
    details: 'Trage straten en uitleg',
    slowed: 'Trage straten op de kaart',
    noneSlowed: 'Hier is geen vertraging bekend. Van straten zonder kleur weten we niets.',
    more: (count) => `En nog ${plural(count, 'straat', 'straten')}: zoom in op de kaart.`,
    updated: (time) => `Bijgewerkt om ${time}`,
    known: (percent) => `Toestand bekend voor ${percent < 1 ? 'minder dan 1' : percent}% van de straten met bussen hier`,
    zoom: 'Zoom in op de kaart om het verkeer te zien.',
    loading: 'Het verkeer wordt berekend',
    failed: 'Het verkeer kan nu niet worden getoond.',
    starting: 'De berekening begint. De toestand van een straat verschijnt nadat er 3 bussen voorbij zijn.',
    few: 'Verkeer hier onbekend: er reden te weinig bussen.',
    demo: 'Demonstratie: berekend met opgenomen posities.',
    demoShort: 'Demonstratie',
    firstDays: 'Voorlopig vergelijken we met de dienstregeling. Dat is minder nauwkeurig. Na enkele dagen vergelijken we met de gewone rijtijd van de bussen.',
    how: 'Hoe wordt dit berekend?',
    howText: (minutes) => `We vergelijken de rijtijd van de bussen tussen twee haltes met hun normale tijd. Een straat krijgt alleen een kleur als minstens 3 verschillende bussen binnen ${minutes} minuten hetzelfde aangeven. Een vertraging verschijnt dus ongeveer een kwartier later.`,
    busesOnly: 'Deze kaart gaat over bussen, niet over auto’s: op een busbaan is een bus sneller dan een auto, door de haltes is hij trager.',
  },
};
