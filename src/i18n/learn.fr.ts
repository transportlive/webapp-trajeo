import { APP_NAME } from '@/config';

export interface LearnPage {
  slug: string;
  title: string;
  summary: string;
  paragraphs: string[];
}

export const learnPages: LearnPage[] = [
  {
    slug: 'lire-une-girouette',
    title: 'Lire une girouette',
    summary: 'Le numéro, la pointe et le petit chiffre.',
    paragraphs: [
      "La girouette est le panneau à l’avant du bus. Sur la carte, chaque véhicule en porte une petite, avec le numéro de sa ligne.",
      'La pointe indique le sens de la marche. Sans pointe, la direction est inconnue ou la position date de plus de trois minutes.',
      "Un bus à l’heure ne porte rien d’autre. « +6 » veut dire six minutes de retard, « ‹2 » deux minutes d’avance. Au-delà de dix minutes, le contour change aussi.",
      "Un contour gris signale que l’écart avec l’horaire n’est pas connu.",
      "De près, un dessin montre s’il s’agit d’un bus, d’un tram ou d’un métro. La girouette passe dessous et une petite flèche, autour du dessin, montre le sens de la marche.",
      "Carte éloignée, la girouette devient une flèche, puis un point. Un losange ou une flèche barrée à l’arrière signale un retard.",
    ],
  },
  {
    slug: 'pourquoi-plusieurs-lignes-25',
    title: 'Pourquoi plusieurs lignes 25',
    summary: 'Un numéro ne suffit pas toujours.',
    paragraphs: [
      "En Wallonie, plus de cent numéros sont portés par plusieurs lignes. Il existe ainsi une ligne 25 près de Liège, une autre près de Dinant, une autre près de Charleroi.",
      "C’est pourquoi le numéro est toujours suivi du parcours et, si besoin, de la zone.",
      `Quand vous suivez une ligne dans ${APP_NAME}, vous suivez ce parcours précis, jamais toutes les lignes du même numéro.`,
    ],
  },
  {
    slug: 'd-ou-viennent-les-donnees',
    title: "D’où viennent les données",
    summary: 'De l’antenne du bus à votre écran.',
    paragraphs: [
      'Le bus relève sa position. LETEC la publie en données ouvertes, avec les horaires et les alertes.',
      `Le serveur de ${APP_NAME} lit ce flux, compare la position à l’horaire et estime les heures de passage. LETEC publie très peu de prévisions : l’estimation est donc la nôtre.`,
      "L’âge de chaque position est affiché. Une donnée ancienne est grisée, puis retirée de la carte après dix minutes.",
      "Une heure suivie de « prévu » vient de l’horaire théorique, sans information du bus.",
    ],
  },
  {
    slug: 'pourquoi-le-bus-saute',
    title: 'Pourquoi le bus « saute »',
    summary: 'Ce qui se passe entre deux relevés.',
    paragraphs: [
      "Une position arrive toutes les quinze secondes environ. Entre deux relevés, l’app fait glisser le bus de l’ancienne position vers la nouvelle.",
      "Elle ne devine jamais la suite : l’image a donc jusqu’à trente secondes de retard, mais elle ne montre pas un bus là où il n’est pas encore.",
      "Si l’écart entre deux relevés dépasse 800 mètres, le bus est déplacé d’un coup. Un tunnel ou une perte de réseau suffit.",
    ],
  },
  {
    slug: 'naissance-d-un-retard',
    title: "Naissance d’un retard",
    summary: "Il grandit et se résorbe d’arrêt en arrêt.",
    paragraphs: [
      "Un retard naît souvent de peu : un feu, une montée nombreuse, un chantier. Il s’ajoute à celui de l’arrêt précédent.",
      "Il peut aussi diminuer : l’horaire garde un peu de marge, et un bus en avance attend.",
      "L’app arrondit le retard vers le bas. Annoncer plus de retard que la réalité ferait manquer le bus.",
    ],
  },
  {
    slug: 'une-journee-du-reseau',
    title: 'Une journée du réseau',
    summary: 'La pointe du matin, le creux, le dernier bus.',
    paragraphs: [
      "Les jours d’école, le réseau atteint son maximum tôt le matin, vers 7 h 40. Il se vide ensuite, puis se remplit à la sortie des cours.",
      "Ouvrez « Passé » sur la carte et choisissez la vitesse 60× : une heure défile en une minute.",
      'Les positions passées ne montrent ni vitesse ni véhicule identifiable. Elles servent à comprendre le service, pas à suivre un conducteur.',
    ],
  },
  {
    slug: 'e-comme-express',
    title: 'E comme Express',
    summary: "Longue distance, peu d’arrêts.",
    paragraphs: [
      "Les lignes dont le numéro commence par E relient des villes éloignées en s’arrêtant peu.",
      "Elles n’ont pas toujours les mêmes quais que les lignes locales. Vérifiez le quai dans la fiche de l’arrêt.",
    ],
  },
];
