import { APP_NAME } from '@/config';
import { typeset } from '../typography';

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export interface LegalPage {
  slug: 'mentions' | 'privacy' | 'terms' | 'photos' | 'sources' | 'accessibility';
  title: string;
  sections: LegalSection[];
}

/**
 * Drafts based on docs/legal/review.md. They describe what the app does today
 * and must be validated by a lawyer before any release.
 */
export const legalPages: LegalPage[] = typeset([
  {
    slug: 'mentions',
    title: 'Mentions légales',
    sections: [
      {
        title: 'Indépendance',
        paragraphs: [
          'Application indépendante, non affiliée aux transporteurs ni approuvée par eux.',
          "Les noms des transporteurs ne sont cités que pour désigner les réseaux dont l’application montre les données. Leurs logos ne sont pas utilisés.",
        ],
      },
      {
        title: 'Fiabilité des horaires',
        paragraphs: [
          'Les horaires viennent des transporteurs et sont donnés à titre indicatif. Vérifiez auprès du transporteur pour un trajet important.',
          "Les heures estimées sont calculées par l’application à partir de la dernière position connue. Elles peuvent être fausses.",
          'Pour certains transporteurs, la position elle-même est estimée d’après l’horaire et le retard annoncé. La carte et la fiche du véhicule le signalent.',
        ],
      },
      {
        title: 'Points de contact',
        paragraphs: [
          "Les autorités et les utilisateurs peuvent écrire à l’adresse indiquée ci-dessus, en français. Une personne lit les messages.",
          'Une photo pose problème ? Utilisez « Signaler cette photo », sans compte, ou le point de contact pour la modération.',
        ],
      },
    ],
  },
  {
    slug: 'privacy',
    title: 'Confidentialité',
    sections: [
      {
        title: 'Sans compte',
        paragraphs: [
          "Vous pouvez consulter la carte, les horaires, les itinéraires et les alertes sans compte. Aucun outil de mesure d’audience ni publicité n’est présent.",
          'Vos suivis, vos recherches récentes, vos réglages et votre carnet restent sur votre appareil.',
          'Votre domicile, votre travail et vos lieux récents restent aussi sur votre appareil, même avec un compte. Vous pouvez les effacer dans « Profil ».',
        ],
      },
      {
        title: 'Votre position',
        paragraphs: [
          "Elle n’est demandée que lorsque vous touchez une fonction qui en a besoin, et jamais en arrière-plan.",
          "Autour de vous : l’application demande au serveur les arrêts d’une zone de deux à trois kilomètres de côté, aux limites arrondies, sans envoyer votre point exact ni vous identifier.",
          'Itinéraire : le départ et l’arrivée sont envoyés pour le calcul, puis oubliés. Base légale : le service que vous demandez.',
          'Recherche d’adresse : le texte tapé est envoyé à notre serveur, avec un point arrondi à un kilomètre environ pour trier les résultats. Il n’est ni conservé ni transmis à un tiers.',
          'Zone observée : le cercle est envoyé pour le calcul, puis oublié, sauf si vous l’enregistrez dans votre compte.',
          "Signalement d’affluence ou de type de bus : la position est comparée à celle du véhicule, puis effacée.",
        ],
      },
      {
        title: 'Avec un compte',
        paragraphs: [
          "Nous conservons votre e-mail, votre mot de passe sous forme hachée, votre pseudonyme, la version des conditions acceptée, vos suivis, vos points et vos photos. Base légale : le contrat qui nous lie.",
          'Si vous les créez, nous conservons aussi vos zones, vos trajets habituels et la composition de votre tableau. Ils peuvent révéler où vous vivez ou travaillez : vous seul les voyez, vous pouvez les supprimer un par un, et ils partent avec le compte.',
          'Si vous demandez une alerte pour un trajet, le serveur compare son prochain départ à ce que le transporteur annonce. Il garde vos réglages, et chaque alerte pendant 48 heures : le départ, vos deux arrêts et le trajet proposé à la place. Base légale : le service que vous demandez. Cela ne nous dit pas si vous avez voyagé.',
          'Les chiffres du tableau décrivent le réseau. Nous ne notons jamais les véhicules que vous prenez.',
          'Votre adresse reçoit seulement des messages de service : lien pour un mot de passe oublié, confirmation de l’adresse, avis de sécurité, réponse à votre demande, décision sur votre compte. Jamais de publicité, ni image, ni suivi. Un prestataire, Infomaniak, en Suisse, les achemine pour nous. Notre serveur efface un message dès qu’il est parti, ou au plus tard après trois jours, et garde un jour une empreinte de l’adresse pour ne pas remplir votre boîte.',
          "Votre date de naissance vérifie l’âge minimum de 13 ans, puis elle est effacée.",
          'À l’inscription et à la connexion, l’app envoie un identifiant aléatoire. Il reconnaît votre appareil, pour ne pas vous bloquer quand quelqu’un d’autre essaie de deviner votre mot de passe.',
          "Durée : la vie de votre compte. Le lien entre un signalement et votre compte est supprimé après 30 jours.",
        ],
      },
      {
        title: 'Écrans et comptes professionnels',
        paragraphs: [
          'Compte commerçant ou administration : nous conservons vos écrans, avec leur nom, leurs arrêts ou leur lieu, leurs lignes et le jour de leur dernier affichage. Ils partent avec le compte.',
          'Le lien d’un écran ouvre cet écran et rien d’autre. Nous n’en gardons qu’une empreinte. Un lien que personne n’affiche pendant un an est supprimé.',
          'Une télévision connectée avec un code garde un secret dans son navigateur. Nous conservons le nom que vous lui donnez, une empreinte de ce secret, la date de sa connexion et le jour de son dernier affichage. Vous pouvez la déconnecter à tout moment ; elle est retirée après un an sans affichage.',
          'Demande de compte administration : organisation, fonction, adresse professionnelle, motif et réponse sont lus par une personne, puis supprimés après 180 jours. Base légale : votre demande.',
          'Un écran ne mesure rien et ne filme rien. Une vigie montre des totaux et des lignes, jamais un véhicule ni un conducteur.',
        ],
      },
      {
        title: 'Gestion des comptes',
        paragraphs: [
          'Un administrateur voit votre e-mail, votre pseudonyme, le type de votre compte, sa date de création et le nombre de vos écrans. Il ne voit ni mot de passe, ni jeton, ni suivi, ni lieu, ni trajet. Les listes masquent votre e-mail ; seule la page de votre compte le montre en entier.',
          'Il peut changer le type d’un compte, le suspendre ou le supprimer. Chaque action et son motif sont notés dans un journal pendant un an. Vous les trouvez dans l’export de vos données. Quand l’envoi d’e-mails est ouvert, vous recevez aussi un message, avec le motif si votre adresse est confirmée. Base légale : notre intérêt légitime à protéger le service et à contrôler ces accès.',
          'Si votre compte est suspendu, écrivez à contact@trajeo.be pour connaître le motif, recevoir une copie de vos données ou les faire supprimer.',
          'Les statistiques d’utilisation sont des totaux par jour, gardés deux ans, sans lien avec une personne.',
        ],
      },
      {
        title: 'Notifications',
        paragraphs: [
          'Elles sont inactives tant que vous ne les demandez pas. Leur texte cite la ligne, l’heure et le retard, jamais un lieu qui vous est propre, sauf si vous demandez qu’il nomme vos arrêts.',
          'Dans l’app, elles passent par les services d’Apple ou de Google. Sur le site, elles passent par le service de votre navigateur (Google, Mozilla, Apple ou Microsoft) : le texte est chiffré, ce service ne peut pas le lire. Il sait quand un message part et vers quel navigateur. Nous gardons l’adresse que ce service donne à votre navigateur.',
          'Nous l’effaçons quand vous vous déconnectez, quand vous arrêtez les notifications, avec votre compte, et au plus tard 30 jours après votre dernière connexion.',
          'Vous pouvez aussi les couper à tout moment dans les réglages de l’appareil ou du navigateur.',
        ],
      },
      {
        title: 'Conducteurs',
        paragraphs: [
          "Les positions des véhicules ne contiennent aucun nom. Le passé est limité dans le temps, sans vitesse, sans identifiant de véhicule, et ses positions sont arrondies à 100 m environ. Avec l’horaire public, un passage peut quand même être rattaché à une course prévue. Un conducteur peut s’opposer à un traitement en écrivant à l’éditeur.",
        ],
      },
      {
        title: 'Vos droits',
        paragraphs: [
          "Vous pouvez consulter, exporter, corriger et supprimer vos données dans « Profil », puis « Gérer mon compte ». Vous pouvez aussi demander la limitation d’un traitement ou vous y opposer.",
          "Réponse sous un mois. Vous pouvez introduire une plainte auprès de l’Autorité de protection des données, rue de la Presse 35, 1000 Bruxelles, autoriteprotectiondonnees.be.",
        ],
      },
    ],
  },
  {
    slug: 'terms',
    title: "Conditions d’utilisation",
    sections: [
      {
        title: 'Le service',
        paragraphs: [
          `${APP_NAME} montre gratuitement les données ouvertes de plusieurs transporteurs. Le service peut être interrompu, par exemple si l’un d’eux cesse de publier ses données.`,
          `${APP_NAME} ne vend aucun titre de transport et ne reçoit aucun paiement.`,
        ],
      },
      {
        title: 'Votre compte',
        paragraphs: [
          'Un compte est réservé aux personnes de 13 ans ou plus. Il est personnel. Vous pouvez le supprimer à tout moment.',
          'Un compte peut être suspendu ou supprimé en cas d’abus. Le motif est noté, et vous pouvez contester en écrivant à l’adresse des mentions légales.',
        ],
      },
      {
        title: 'Écrans',
        paragraphs: [
          'Un commerçant ou une administration peut afficher ses écrans dans un lieu ouvert au public. Gardez visibles la source des données et la mention d’indépendance.',
          'Le compte administration est accordé par une personne, après une demande. Il peut être retiré.',
          'Il est interdit d’utiliser un écran ou une vigie pour surveiller ou évaluer un conducteur.',
          'Les heures viennent des transporteurs et peuvent être fausses. L’écran le signale quand ses données sont anciennes.',
        ],
      },
      {
        title: 'Vos contributions',
        paragraphs: [
          "Signalez uniquement ce que vous constatez vous-même. Un signalement est présenté comme l’avis d’un voyageur, avec son heure, et disparaît vite.",
          "Les contributions fausses, illicites ou qui montrent des personnes peuvent être refusées ou retirées. L’auteur reçoit le motif et peut contester.",
          'Un abus répété peut mener à la suspension des contributions. La décision est motivée.',
        ],
      },
      {
        title: 'Points et badges',
        paragraphs: [
          "Ils n’ont aucune valeur marchande, ne se cèdent pas et ne s’achètent pas. Ils peuvent être masqués sans perdre d’autre fonction.",
        ],
      },
      {
        title: 'Responsabilité',
        paragraphs: [
          "Les informations viennent de tiers et peuvent être incomplètes ou en retard. L’application indique leur âge et leur nature : mesuré, estimé ou prévu.",
          'Ces conditions ne limitent pas les droits que la loi vous garantit. Le droit belge est applicable.',
        ],
      },
      {
        title: 'Classement des itinéraires',
        paragraphs: ["Les résultats sont classés par heure d’arrivée, la plus tôt d’abord. Aucun classement n’est payant."],
      },
    ],
  },
  {
    slug: 'photos',
    title: 'Règles et licence des photos',
    sections: [
      {
        title: 'Ce qui est accepté',
        paragraphs: [
          "L’extérieur d’un véhicule, photographié depuis le trottoir ou l’arrêt. Aucun visage reconnaissable, aucune plaque lisible, aucun enfant comme sujet.",
          'Ne photographiez pas en conduisant et ne gênez pas le service.',
        ],
      },
      {
        title: 'Modération',
        paragraphs: [
          'Aucune photo ne paraît sans la validation d’une personne. Le motif d’un refus ou d’un retrait vous est toujours donné.',
          "La photo n’est jamais liée à un véhicule en circulation. Seul le mois est affiché.",
        ],
      },
      {
        title: 'Licence',
        paragraphs: [
          "Vous gardez vos droits. Vous autorisez, à titre gratuit et non exclusif, l’affichage de la photo dans l’application, sur son site et dans ses supports de présentation, dans le monde entier, tant que la photo y est publiée.",
          'Si vous cochez la case facultative, la photo paraît aussi dans les données ouvertes sous licence CC BY 4.0. Cette autorisation ne peut pas être reprise.',
        ],
      },
    ],
  },
  {
    slug: 'sources',
    title: 'Sources et licences',
    sections: [],
  },
  {
    slug: 'accessibility',
    title: 'Accessibilité',
    sections: [
      {
        title: 'Ce qui est prévu',
        paragraphs: [
          'La vue en liste donne les mêmes informations que la carte. Les gestes ont un équivalent en bouton, y compris l’appui long et le cercle d’une zone. Chaque graphique existe en tableau, et aucune information ne repose sur la seule couleur.',
          "L’application suit la taille du texte, le mode sombre et la réduction des animations de votre appareil.",
        ],
      },
      {
        title: 'Limites connues',
        paragraphs: [
          'La vue en 3D est une image de plus : elle n’apporte aucune information qui ne soit aussi dans la fiche du véhicule.',
          "Aucun audit d’accessibilité complet n’a encore été mené. Les textes des alertes sont ceux des transporteurs et peuvent être difficiles à lire.",
          "Un obstacle ? Écrivez à l’adresse de contact des mentions légales.",
        ],
      },
    ],
  },
]);
