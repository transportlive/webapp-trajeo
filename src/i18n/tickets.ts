/**
 * The names of the tickets come from the server, in French, with the prices. They follow a few patterns;
 * any other name is shown as the operator writes it.
 */
const WORDS = {
  nl: {
    trips: (count: string) => `${count} ${count === '1' ? 'rit' : 'ritten'}`,
    day: '1 dag',
    pass: (who: string, time: string) => `Abonnement ${who}, ${time}`,
    month: '1 maand',
    year: '1 jaar',
    ages: (ages: string) => `${ages} jaar`,
    andOver: (age: string) => `${age} jaar en ouder`,
    reduced: 'verhoogde tegemoetkoming',
  },
  en: {
    trips: (count: string) => `${count} ${count === '1' ? 'journey' : 'journeys'}`,
    day: '1 day',
    pass: (who: string, time: string) => `Season ticket ${who}, ${time}`,
    month: '1 month',
    year: '1 year',
    ages: (ages: string) => `age ${ages}`,
    andOver: (age: string) => `age ${age} and over`,
    reduced: 'reduced rate (BIM)',
  },
};

export function ticketName(name: string, language: keyof typeof WORDS): string {
  const words = WORDS[language];
  const trips = /^(\d+) voyages?$/.exec(name);
  if (trips) return words.trips(trips[1]);
  if (name === '1 jour') return words.day;
  const pass = /^Abonnement (?:(\d+-\d+) ans|(\d+) ans et plus|(BIM)), 1 (mois|an)$/.exec(name);
  if (!pass) return name;
  const [, ages, over, , time] = pass;
  return words.pass(ages ? words.ages(ages) : over ? words.andOver(over) : words.reduced, time === 'an' ? words.year : words.month);
}
