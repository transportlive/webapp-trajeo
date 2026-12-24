/** Texts about the transport companies. Their names always come from the server. */
import { plural } from './words';

export const carrierTexts = {
  carriers: {
    title: 'Transporteurs',
    all: 'Tous',
    kinds: 'Moyens de transport',
    filterTitle: 'Filtrer la carte',
    filterOpen: 'Filtrer par transporteur ou moyen de transport',
    filterNote: 'Sans choix, tout est affiché.',
    filterReset: 'Tout afficher',
    filterCount: (count: number) => plural(count, 'filtre', 'filtres'),
    hidden: 'Le filtre de la carte cache une partie des véhicules.',
    spoken: (carrier: string) => `transporteur ${carrier}`,
    measured: 'positions mesurées',
    estimated: 'positions estimées',
    noDelays: 'retards non publiés',
    unavailable: 'horaire pas encore chargé',
    vehicles: (count: number) => plural(count, 'véhicule', 'véhicules'),
    silentSince: (time: string) => `aucune donnée reçue depuis ${time}`,
    silent: 'aucune donnée reçue pour l’instant',
    othersFine: 'Un transporteur muet n’arrête pas les autres : leurs véhicules restent à jour.',
    recordedOnly: (names: string) => `Seules les positions mesurées sont enregistrées : ${names}.`,
    countedOnly: (names: string) => `Chiffres calculés pour ${names}. Les autres transporteurs ne publient pas de position mesurée.`,
  },
};
