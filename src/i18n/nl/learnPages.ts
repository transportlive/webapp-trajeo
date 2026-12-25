import { APP_NAME } from '@/config';
import type { LearnPage } from '../fr/learnPages';

/** The slugs are addresses: they stay as they are in French. */
export const learnPages: LearnPage[] = [
  {
    slug: 'plusieurs-reseaux',
    title: 'Verschillende netten, één kaart',
    summary: 'Wie rijdt waar, en met welk ticket.',
    paragraphs: [
      'In België verdelen verschillende vervoerders het land: de trein aan de ene kant, en per gewest een net van bussen, trams of metro’s. Hun naam staat op een gekleurd label, in de lijsten en de fiches.',
      'Een reis gaat van de ene vervoerder naar de andere zonder dat u eraan hoeft te denken. Tickets koopt u wel bij elke vervoerder apart, behalve een combiticket.',
      'Met de filterknop op de kaart houdt u maar één vervoerder of één vervoermiddel over. Uw keuze blijft op uw toestel.',
    ],
  },
  {
    slug: 'positions-estimees',
    title: 'Gemeten of geschat',
    summary: 'Wat het teken “~” betekent.',
    paragraphs: [
      'Sommige vervoerders publiceren de positie van hun voertuigen. Andere geven alleen de dienstregeling en de aangekondigde vertraging.',
      `In dat tweede geval berekent ${APP_NAME} waar het voertuig zou moeten zijn. Dat is een geschatte positie: ze volgt de dienstregeling, geen antenne.`,
      'Op de kaart staat er dan een “~” voor het nummer, is de vorm hol en ziet u van dichtbij een stippelcirkel rond de tekening. In de fiche staat het voluit.',
      'We vermelden dan geen snelheid en ook niet “staat stil”, want niemand heeft dat gemeten. Deze posities komen niet in het verleden en niet in de statistieken.',
    ],
  },
  {
    slug: 'lire-une-girouette',
    title: 'Het bord vooraan lezen',
    summary: 'Het nummer, de punt en het kleine cijfer.',
    paragraphs: [
      'Vooraan op een bus of tram hangt een bord met het lijnnummer. Op de kaart heeft elk voertuig zo’n bordje, met het nummer van zijn lijn.',
      'De punt toont de rijrichting. Zonder punt is de richting niet bekend of is de positie ouder dan drie minuten.',
      'Bij een voertuig dat op tijd is, staat er niets anders. “+6” betekent zes minuten te laat, “‹2” twee minuten te vroeg. Boven tien minuten verandert ook de rand.',
      'Een grijze rand betekent dat we het verschil met de dienstregeling niet kennen.',
      'Van dichtbij toont een tekening of het een trein, een metro, een tram of een bus is. Het bord komt er dan onder, en een pijltje rond de tekening toont de rijrichting.',
      'Als u uitzoomt, wordt het bord een pijl en daarna een punt. Een ruit, of een pijl met een streep achteraan, betekent vertraging.',
    ],
  },
  {
    slug: 'pourquoi-plusieurs-lignes-25',
    title: 'Waarom er meer dan één lijn 25 is',
    summary: 'Een nummer is niet altijd genoeg.',
    paragraphs: [
      'Elke vervoerder nummert zijn lijnen zelf, en hetzelfde net kan een nummer in een andere streek opnieuw gebruiken. Zo is er een lijn 25 bij Luik, een andere bij Dinant en nog een andere bij Charleroi.',
      'Daarom staan bij het nummer altijd de vervoerder, het traject en, als het nodig is, de zone. Bij treinen is “IC” of “S1” een soort trein: daar telt de bestemming.',
      `Als u een lijn volgt in ${APP_NAME}, volgt u precies dat traject, nooit alle lijnen met hetzelfde nummer.`,
    ],
  },
  {
    slug: 'd-ou-viennent-les-donnees',
    title: 'Waar de gegevens vandaan komen',
    summary: 'Van de antenne van het voertuig tot uw scherm.',
    paragraphs: [
      'Veel voertuigen meten hun positie. Hun vervoerder publiceert ze als open data, samen met de dienstregeling en de meldingen.',
      `De server van ${APP_NAME} leest die gegevens. Kondigt een vervoerder een doorkomsttijd aan, dan tonen we die. Anders vergelijkt de server de positie met de dienstregeling en maakt hij zelf een schatting.`,
      'De fiche van een halte zegt waar elke tijd vandaan komt.',
      'Bij elke positie staat hoe oud ze is. Oude gegevens worden grijs en verdwijnen na tien minuten van de kaart.',
      'Een tijd met “gepland” komt uit de dienstregeling, zonder informatie van het voertuig.',
    ],
  },
  {
    slug: 'pourquoi-le-bus-saute',
    title: 'Waarom een voertuig “springt”',
    summary: 'Wat er tussen twee metingen gebeurt.',
    paragraphs: [
      'Om de vijftien tot dertig seconden komt er een gemeten positie binnen. Tussen twee metingen laat de app het voertuig van de oude naar de nieuwe positie glijden.',
      'De app raadt nooit wat er daarna komt: het beeld loopt dus tot dertig seconden achter, maar het toont een voertuig niet op een plaats waar het nog niet is.',
      'Liggen twee metingen meer dan 800 meter uit elkaar, dan wordt het voertuig in één keer verplaatst. Een tunnel of een zwak netwerk is daarvoor genoeg.',
    ],
  },
  {
    slug: 'naissance-d-un-retard',
    title: 'Hoe een vertraging ontstaat',
    summary: 'Ze groeit en krimpt van halte tot halte.',
    paragraphs: [
      'Een vertraging begint vaak klein: een verkeerslicht, veel mensen die opstappen, wegenwerken. Ze komt bij die van de vorige halte.',
      'Ze kan ook kleiner worden: er zit wat speling in de dienstregeling, en een voertuig dat te vroeg is, wacht.',
      'De app rondt de vertraging naar beneden af. Als we meer vertraging tonen dan er is, zou u uw vertrek kunnen missen.',
    ],
  },
  {
    slug: 'une-journee-du-reseau',
    title: 'Een dag op de netten',
    summary: 'De ochtendspits, de daluren, het laatste vertrek.',
    paragraphs: [
      'Op schooldagen is het ’s ochtends vroeg het drukst, rond 7.40 uur. Daarna wordt het rustiger, tot de scholen uitgaan.',
      'Open “Verleden” op de kaart en kies de snelheid 60×: een uur duurt dan een minuut.',
      'Bij vroegere posities ziet u geen snelheid en geen herkenbaar voertuig. Ze dienen om de dienst te begrijpen, niet om een bestuurder te volgen.',
    ],
  },
  {
    slug: 'e-comme-express',
    title: 'De E van Express',
    summary: 'Lange afstand, weinig haltes.',
    paragraphs: [
      'Op het Waalse net verbinden de buslijnen waarvan het nummer met E begint steden die ver uit elkaar liggen, met weinig haltes onderweg.',
      'Ze vertrekken niet altijd van dezelfde perrons als de lokale lijnen. Kijk het perron na in de fiche van de halte.',
    ],
  },
];
