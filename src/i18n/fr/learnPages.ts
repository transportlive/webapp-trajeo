import { APP_NAME } from '@/config';
import { typeset } from '../typography';

export interface LearnPage {
  slug: string;
  title: string;
  summary: string;
  paragraphs: string[];
}

export const learnPages: LearnPage[] = typeset([
  {
    slug: 'plusieurs-reseaux',
    title: 'Plusieurs réseaux, une carte',
    summary: 'Qui roule où, et avec quel titre.',
    paragraphs: [
      'En Belgique, plusieurs transporteurs se partagent le pays : le train d’un côté, et un réseau de bus, trams ou métros par région. Leur nom est écrit sur une étiquette de couleur, dans les listes et les fiches.',
      'Un itinéraire passe de l’un à l’autre sans que vous ayez à y penser. Le titre de transport, lui, s’achète chez chacun, sauf formule combinée.',
      'Le bouton de filtre de la carte permet de ne garder qu’un transporteur ou qu’un moyen de transport. Le choix reste sur votre appareil.',
    ],
  },
  {
    slug: 'positions-estimees',
    title: 'Mesurée ou estimée',
    summary: 'Ce que veut dire le signe « ~ ».',
    paragraphs: [
      'Certains transporteurs publient la position de leurs véhicules. D’autres ne donnent que l’horaire et le retard annoncé.',
      `Dans ce second cas, ${APP_NAME} calcule où le véhicule devrait se trouver. C’est une position estimée : elle suit l’horaire, pas une antenne.`,
      'Sur la carte, elle porte un « ~ » devant le numéro, une forme creuse et, de près, un cercle en pointillé autour du dessin. Sa fiche le dit en toutes lettres.',
      'Nous n’indiquons alors ni vitesse ni « à l’arrêt », car personne ne les a mesurés. Et ces positions n’entrent ni dans le passé ni dans les statistiques.',
    ],
  },
  {
    slug: 'lire-une-girouette',
    title: 'Lire une girouette',
    summary: 'Le numéro, la pointe et le petit chiffre.',
    paragraphs: [
      "La girouette est le panneau à l’avant d’un bus ou d’un tram. Sur la carte, chaque véhicule en porte une petite, avec le numéro de sa ligne.",
      'La pointe indique le sens de la marche. Sans pointe, la direction est inconnue ou la position date de plus de trois minutes.',
      "Un véhicule à l’heure ne porte rien d’autre. « +6 » veut dire six minutes de retard, « ‹2 » deux minutes d’avance. Au-delà de dix minutes, le contour change aussi.",
      "Un contour gris signale que l’écart avec l’horaire n’est pas connu.",
      "De près, un dessin montre s’il s’agit d’un train, d’un métro, d’un tram ou d’un bus. La girouette passe dessous et une petite flèche, autour du dessin, montre le sens de la marche.",
      "Carte éloignée, la girouette devient une flèche, puis un point. Un losange ou une flèche barrée à l’arrière signale un retard.",
    ],
  },
  {
    slug: 'pourquoi-plusieurs-lignes-25',
    title: 'Pourquoi plusieurs lignes 25',
    summary: 'Un numéro ne suffit pas toujours.',
    paragraphs: [
      "Chaque transporteur numérote ses lignes, et un même réseau peut réutiliser un numéro dans une autre région. Il existe ainsi une ligne 25 près de Liège, une autre près de Dinant, une autre près de Charleroi.",
      "C’est pourquoi le numéro est toujours suivi du transporteur, du parcours et, si besoin, de la zone. Pour les trains, « IC » ou « S1 » désigne un type de service : c’est la destination qui compte.",
      `Quand vous suivez une ligne dans ${APP_NAME}, vous suivez ce parcours précis, jamais toutes les lignes du même numéro.`,
    ],
  },
  {
    slug: 'd-ou-viennent-les-donnees',
    title: "D’où viennent les données",
    summary: 'De l’antenne du véhicule à votre écran.',
    paragraphs: [
      'Beaucoup de véhicules relèvent leur position. Leur transporteur la publie en données ouvertes, avec les horaires et les alertes.',
      `Le serveur de ${APP_NAME} lit ces flux. Quand un transporteur annonce une heure de passage, c’est elle qui est affichée. Sinon, le serveur compare la position à l’horaire et fait sa propre estimation.`,
      'La fiche d’un arrêt dit d’où vient chaque heure.',
      "L’âge de chaque position est affiché. Une donnée ancienne est grisée, puis retirée de la carte après dix minutes.",
      "Une heure suivie de « prévu » vient de l’horaire théorique, sans information du véhicule.",
    ],
  },
  {
    slug: 'pourquoi-le-bus-saute',
    title: 'Pourquoi un véhicule « saute »',
    summary: 'Ce qui se passe entre deux relevés.',
    paragraphs: [
      "Une position mesurée arrive toutes les quinze à trente secondes. Entre deux relevés, l’app fait glisser le véhicule de l’ancienne position vers la nouvelle.",
      "Elle ne devine jamais la suite : l’image a donc jusqu’à trente secondes de retard, mais elle ne montre pas un véhicule là où il n’est pas encore.",
      "Si l’écart entre deux relevés dépasse 800 mètres, le véhicule est déplacé d’un coup. Un tunnel ou une perte de réseau suffit.",
    ],
  },
  {
    slug: 'naissance-d-un-retard',
    title: "Naissance d’un retard",
    summary: "Il grandit et se résorbe d’arrêt en arrêt.",
    paragraphs: [
      "Un retard naît souvent de peu : un feu, une montée nombreuse, un chantier. Il s’ajoute à celui de l’arrêt précédent.",
      "Il peut aussi diminuer : l’horaire garde un peu de marge, et un véhicule en avance attend.",
      "L’app arrondit le retard vers le bas. Annoncer plus de retard que la réalité ferait manquer le départ.",
    ],
  },
  {
    slug: 'une-journee-du-reseau',
    title: 'Une journée des réseaux',
    summary: 'La pointe du matin, le creux, le dernier départ.',
    paragraphs: [
      "Les jours d’école, les réseaux atteignent leur maximum tôt le matin, vers 7 h 40. Ils se vident ensuite, puis se remplissent à la sortie des cours.",
      "Ouvrez « Passé » sur la carte et choisissez la vitesse 60× : une heure défile en une minute.",
      'Les positions passées ne montrent ni vitesse ni véhicule identifiable. Elles servent à comprendre le service, pas à suivre un conducteur.',
    ],
  },
  {
    slug: 'e-comme-express',
    title: 'E comme Express',
    summary: "Longue distance, peu d’arrêts.",
    paragraphs: [
      "Sur le réseau wallon, les lignes de bus dont le numéro commence par E relient des villes éloignées en s’arrêtant peu.",
      "Elles n’ont pas toujours les mêmes quais que les lignes locales. Vérifiez le quai dans la fiche de l’arrêt.",
    ],
  },
]);
