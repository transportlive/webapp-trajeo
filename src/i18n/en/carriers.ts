import type { carrierTexts as fr } from '../fr/carriers';
import type { Translated } from '../types';
import { plural } from './words';

export const carrierTexts: Translated<typeof fr> = {
  carriers: {
    title: 'Operators',
    all: 'All',
    kinds: 'Types of transport',
    filterTitle: 'Filter the map',
    filterOpen: 'Filter by operator or type of transport',
    filterNote: 'With nothing selected, everything is shown.',
    filterReset: 'Show all',
    filterCount: (count) => plural(count, 'filter', 'filters'),
    hidden: 'The map filter is hiding some of the vehicles.',
    spoken: (carrier) => `operator ${carrier}`,
    measured: 'measured positions',
    estimated: 'estimated positions',
    noDelays: 'delays not published',
    unavailable: 'timetable not loaded yet',
    vehicles: (count) => plural(count, 'vehicle', 'vehicles'),
    silentSince: (time) => `no data received since ${time}`,
    silent: 'no data received yet',
    othersFine: 'When one operator goes silent, the others carry on: their vehicles stay up to date.',
    recordedOnly: (names) => `Only measured positions are recorded: ${names}.`,
    countedOnly: (names) => `Figures calculated for ${names}. The other operators do not publish measured positions.`,
  },
};
