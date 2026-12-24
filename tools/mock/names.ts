/** Names as the server gives them, from those of the operator: "LIEGE Gare - Quai 4" is platform 4 of "Liege Gare". */

/** Written small inside a name. */
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'lez', 'sous', 'et', 'au', 'aux', 'sur', 'en']);
const isCapital = (word: string) => /\p{Lu}/u.test(word) && !/\p{Ll}/u.test(word);

const readable = (word: string) =>
  word
    .toLowerCase()
    .replace(/[\p{L}\d]+/gu, (part, at: number) => ((at > 0 && SMALL.has(part)) || /^[dl]$/.test(part) ? part : part[0].toUpperCase() + part.slice(1)));

/** The town is what the operator writes in capitals at the start. Null when there is none. */
export function townOf(raw: string): string | null {
  const words = raw.split(' ');
  // A short word in capitals after the first one is an acronym: "ATH SNCB".
  const end = words.findIndex((word, at) => !isCapital(word) || (at > 0 && word.length < 5 && !SMALL.has(word.toLowerCase())));
  const town = words.slice(0, end < 0 ? undefined : end).map((word, at) => (at > 0 && SMALL.has(word.toLowerCase()) ? word.toLowerCase() : readable(word)));
  return town.length ? town.join(' ') : null;
}

export function readableName(raw: string): string {
  const town = townOf(raw);
  return town ? [town, ...raw.split(' ').slice(town.split(' ').length)].join(' ') : raw;
}

export function splitPlatform(name: string): { name: string; platform: string | null } {
  const found = /^(.+?)[\s-]+(?:perron\/)?quai (\d\w{0,2}|[A-Z])(?: \(.*\))?$/i.exec(name);
  return found ? { name: found[1], platform: found[2] } : { name, platform: null };
}
