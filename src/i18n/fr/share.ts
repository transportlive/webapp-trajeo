/** Sharing a stop or a journey, and the pages that their links open. */
export const shareTexts = {
  share: {
    stop: 'Partager cet arrêt',
    copied: 'Lien copié. Collez-le dans un message.',
    byHand: 'Lien de cet arrêt',
    refused: 'La copie n’a pas marché. Sélectionnez le lien pour le copier.',
    stopGone: 'Cet arrêt n’existe pas ou n’existe plus. Il a peut-être changé de nom.',
    findStop: 'Chercher un arrêt',
    journey: 'Partager ce trajet',
    print: 'Imprimer',
    journeyByHand: 'Lien de ce trajet',
    journeyNote: 'Le lien contient le départ, l’arrivée et l’heure. Envoyez-le seulement à des personnes de confiance.',
    start: 'Point de départ',
    end: 'Point d’arrivée',
    changed: 'Les horaires ont changé depuis le partage. Voici le trajet le plus proche.',
    journeyGone: 'Ce trajet n’est plus possible aux horaires actuels.',
    findJourney: 'Chercher un autre trajet',
    printed: (moment: string) => `Imprimé le ${moment}. Les horaires peuvent changer : vérifiez avant de partir.`,
  },
};
