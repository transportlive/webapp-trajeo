import { patterns, routes, stations } from './data.ts';

/** Words of the names of this fixture that have a well-known form in the other language. */
const WORDS: Record<string, [RegExp, string][]> = {
  nl: [
    [/\bNamur\b/g, 'Namen'],
    [/\bGare d'Autobus\b/gi, 'Busstation'],
    [/\bGare Centrale\b/gi, 'Centraal Station'],
    [/\bGare\b/gi, 'Station'],
    [/\b[EÉ]glise\b/gi, 'Kerk'],
    [/\bH[oô]pital\b/gi, 'Ziekenhuis'],
  ],
  en: [
    [/\bGare d'Autobus\b/gi, 'Bus Station'],
    [/\bGare Centrale\b/gi, 'Central Station'],
    [/\bGare\b/gi, 'Station'],
  ],
};

/** As the operators do it: only the names that change. */
export function namesIn(language: string): Record<string, string> {
  const all = [...[...stations.values()].map(({ name }) => name), ...routes.map(({ longName }) => longName), ...patterns.map(({ headsign }) => headsign)];
  const changed = [...new Set(all)].map((name): [string, string] => [name, (WORDS[language] ?? []).reduce((text, [from, to]) => text.replace(from, to), name)]);
  return Object.fromEntries(changed.filter(([from, to]) => from !== to).sort());
}
