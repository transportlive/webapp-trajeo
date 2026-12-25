import type { TrafficState } from '@/models/traffic';
import type { traffic as fr } from '../fr/traffic';
import type { Translated } from '../types';
import { plural } from './words';

const times = (ratio: number) => (ratio >= 4 ? 'at least 4' : `about ${ratio}`);
const states: Record<TrafficState, string> = { free: 'Clear', slow: 'Slow', jammed: 'Congested' };

export const traffic: Translated<typeof fr> = {
  traffic: {
    title: 'Traffic (beta)',
    show: 'Show on the map',
    states,
    unknown: 'Street with no colour: unknown',
    legend: 'Legend',
    section: ({ state, ratio, reference, trips, minutes }) => {
      const usual = reference === 'usual';
      const pace = state === 'free' ? `buses are moving ${usual ? 'as usual' : 'as planned'}` : `buses take ${times(ratio)} times longer than ${usual ? 'usual' : 'planned in the timetable'}`;
      return `${states[state]}: ${pace}, based on ${plural(trips, 'bus', 'buses')} in ${minutes} min`;
    },
    between: (from, to) => `From ${from} to ${to}`,
    street: 'Street served by buses',
    here: 'Traffic at this place',
    gone: 'The state of this street is no longer known.',
    details: 'Slow streets and explanations',
    slowed: 'Slow streets on the map',
    noneSlowed: 'No slow traffic known here. Streets with no colour remain unknown.',
    more: (count) => `And ${plural(count, 'more street', 'more streets')}: zoom in on the map.`,
    updated: (time) => `Updated at ${time}`,
    known: (percent) => `State known for ${percent < 1 ? 'less than 1' : percent}% of the streets with buses here`,
    zoom: 'Zoom in on the map to see the traffic.',
    loading: 'Calculating the traffic',
    failed: 'The traffic cannot be shown at the moment.',
    starting: 'The calculation is starting. The state of a street appears after 3 buses have passed.',
    few: 'Traffic unknown here: too few buses have passed.',
    demo: 'Demonstration: calculated from recorded positions.',
    demoShort: 'Demonstration',
    firstDays: 'For now, the comparison is made with the timetable, which is less accurate. After a few days, it will be made with the usual time taken by the buses.',
    how: 'How is this calculated?',
    howText: (minutes) => `We compare the time buses take between two stops with their normal time. A street only gets a colour if at least 3 different buses agree within ${minutes} minutes. Slow traffic therefore appears about a quarter of an hour late.`,
    busesOnly: 'This map is about buses, not cars: a bus lane makes a bus faster than a car, and stops make it slower.',
  },
};
