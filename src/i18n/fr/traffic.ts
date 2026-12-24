import type { TrafficSection, TrafficState } from '@/models/traffic';
import { plural } from './words';

const times = (ratio: number) => `${ratio >= 4 ? 'au moins 4' : `environ ${ratio.toLocaleString('fr-BE')}`} fois plus de temps`;
const states: Record<TrafficState, string> = { free: 'Fluide', slow: 'Ralenti', jammed: 'Bouché' };

export const traffic = {
  traffic: {
    title: 'Trafic (bêta)',
    show: 'Afficher sur la carte',
    states,
    unknown: 'Rue sans couleur : inconnu',
    legend: 'Légende',
    /** "Ralenti : les bus mettent environ 2 fois plus de temps que d’habitude, d’après 4 bus en 15 min". */
    section: ({ state, ratio, reference, trips, minutes }: Pick<TrafficSection, 'state' | 'ratio' | 'reference' | 'trips' | 'minutes'>) => {
      const usual = reference === 'usual';
      const pace = state === 'free' ? `les bus avancent ${usual ? 'comme d’habitude' : 'comme prévu'}` : `les bus mettent ${times(ratio)} ${usual ? 'que d’habitude' : 'que prévu à l’horaire'}`;
      return `${states[state]} : ${pace}, d’après ${plural(trips, 'bus', 'bus')} en ${minutes} min`;
    },
    between: (from: string, to: string) => `De ${from} à ${to}`,
    street: 'Rue desservie par des bus',
    here: 'Trafic à cet endroit',
    gone: 'L’état de cette rue n’est plus connu.',
    details: 'Rues ralenties et explications',
    slowed: 'Rues ralenties sur la carte',
    noneSlowed: 'Aucun ralentissement connu ici. Les rues sans couleur restent inconnues.',
    more: (count: number) => `Et ${plural(count, 'autre rue', 'autres rues')} : rapprochez la carte.`,
    updated: (time: string) => `Mis à jour à ${time}`,
    known: (percent: number) => `État connu pour ${percent < 1 ? 'moins de 1' : percent} % des rues desservies ici`,
    zoom: 'Rapprochez la carte pour voir le trafic.',
    loading: 'Calcul du trafic en cours',
    failed: 'Le trafic ne peut pas être affiché pour l’instant.',
    starting: 'Le calcul commence. L’état d’une rue apparaît après le passage de 3 bus.',
    few: 'Trafic inconnu ici : trop peu de bus sont passés.',
    demo: 'Démonstration : calculé avec des positions enregistrées.',
    demoShort: 'Démonstration',
    firstDays: 'Pour l’instant, la comparaison se fait avec l’horaire, ce qui est moins précis. Après quelques jours, elle se fera avec le temps habituel des bus.',
    how: 'Comment est-ce calculé ?',
    howText: (minutes: number) => `Nous comparons le temps mis par les bus entre deux arrêts avec leur temps normal. Une rue n’a une couleur que si au moins 3 bus différents sont d’accord en ${minutes} minutes. Un ralentissement apparaît donc avec un quart d’heure de retard environ.`,
    busesOnly: 'Cette carte parle des bus, pas des voitures : une voie réservée rend un bus plus rapide qu’une voiture, les arrêts le rendent plus lent.',
  },
};
