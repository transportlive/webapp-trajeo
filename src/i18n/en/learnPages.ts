import { APP_NAME } from '@/config';
import type { LearnPage } from '../fr/learnPages';

/** The slugs are addresses: they stay as they are in French. */
export const learnPages: LearnPage[] = [
  {
    slug: 'plusieurs-reseaux',
    title: 'Several networks, one map',
    summary: 'Who runs where, and with which ticket.',
    paragraphs: [
      'In Belgium, several operators share the country: trains on one side, and one network of buses, trams or metros per region. Their name is written on a coloured label, in the lists and on the pages.',
      'A journey goes from one to the other without you having to think about it. Tickets, however, are bought from each operator, unless there is a combined one.',
      'With the filter button on the map, you can keep only one operator or one type of transport. Your choice stays on your device.',
    ],
  },
  {
    slug: 'positions-estimees',
    title: 'Measured or estimated',
    summary: 'What the “~” sign means.',
    paragraphs: [
      'Some operators publish the position of their vehicles. Others only give the timetable and the announced delay.',
      `In that second case, ${APP_NAME} calculates where the vehicle should be. This is an estimated position: it follows the timetable, not an antenna.`,
      'On the map, it has a “~” before the number, a hollow shape and, close up, a dotted circle around the drawing. The page of the vehicle says so in words.',
      'We then give neither a speed nor “not moving”, because nobody measured them. These positions are not part of the past or the statistics.',
    ],
  },
  {
    slug: 'lire-une-girouette',
    title: 'Reading the front sign',
    summary: 'The number, the tip and the small figure.',
    paragraphs: [
      'Every bus or tram has a sign at the front with its number. On the map, each vehicle has a small one, with the number of its line.',
      'The tip shows which way it is going. With no tip, the direction is unknown or the position is more than three minutes old.',
      'A vehicle that is on time shows nothing else. “+6” means six minutes late, “‹2” two minutes early. Beyond ten minutes, the outline changes too.',
      'A grey outline means that the gap with the timetable is not known.',
      'Close up, a drawing shows whether it is a train, a metro, a tram or a bus. The sign moves below it, and a small arrow around the drawing shows which way it is going.',
      'When you zoom out, the sign becomes an arrow, then a dot. A diamond, or an arrow with a bar at the back, means it is late.',
    ],
  },
  {
    slug: 'pourquoi-plusieurs-lignes-25',
    title: 'Why there is more than one line 25',
    summary: 'A number is not always enough.',
    paragraphs: [
      'Each operator numbers its own lines, and the same network can use a number again in another area. There is a line 25 near Liège, another one near Dinant and another one near Charleroi.',
      'This is why the number always comes with the operator, the route and, if needed, the area. For trains, “IC” or “S1” is a type of service: it is the destination that counts.',
      `When you follow a line in ${APP_NAME}, you follow that exact route, never all the lines with the same number.`,
    ],
  },
  {
    slug: 'd-ou-viennent-les-donnees',
    title: 'Where the data comes from',
    summary: 'From the antenna of the vehicle to your screen.',
    paragraphs: [
      'Many vehicles record their position. Their operator publishes it as open data, with the timetables and the alerts.',
      `The ${APP_NAME} server reads this data. When an operator announces a passing time, that is the one shown. Otherwise, the server compares the position with the timetable and makes its own estimate.`,
      'The page of a stop says where each time comes from.',
      'The age of each position is shown. Old data turns grey, then disappears from the map after ten minutes.',
      'A time followed by “scheduled” comes from the timetable, with no information from the vehicle.',
    ],
  },
  {
    slug: 'pourquoi-le-bus-saute',
    title: 'Why a vehicle “jumps”',
    summary: 'What happens between two readings.',
    paragraphs: [
      'A measured position arrives every fifteen to thirty seconds. Between two readings, the app slides the vehicle from the old position to the new one.',
      'It never guesses what comes next: the picture is therefore up to thirty seconds behind, but it does not show a vehicle where it is not yet.',
      'If two readings are more than 800 metres apart, the vehicle is moved in one go. A tunnel or a loss of network is enough.',
    ],
  },
  {
    slug: 'naissance-d-un-retard',
    title: 'How a delay begins',
    summary: 'It grows and shrinks from stop to stop.',
    paragraphs: [
      'A delay often starts with something small: a traffic light, many people getting on, roadworks. It adds to the delay of the previous stop.',
      'It can also shrink: the timetable has a little slack, and a vehicle that is early waits.',
      'The app rounds the delay down. Announcing more delay than there really is would make people miss their departure.',
    ],
  },
  {
    slug: 'une-journee-du-reseau',
    title: 'A day on the networks',
    summary: 'The morning peak, the quiet hours, the last departure.',
    paragraphs: [
      'On school days, the networks are busiest early in the morning, around 7:40. They then empty, and fill up again when classes end.',
      'Open “Past” on the map and choose the speed 60×: an hour goes by in a minute.',
      'Past positions show neither a speed nor a vehicle that can be identified. They help to understand the service, not to follow a driver.',
    ],
  },
  {
    slug: 'e-comme-express',
    title: 'E for Express',
    summary: 'Long distance, few stops.',
    paragraphs: [
      'On the Walloon network, bus lines with a number that starts with E connect distant towns with few stops on the way.',
      'They do not always use the same platforms as local lines. Check the platform on the page of the stop.',
    ],
  },
];
