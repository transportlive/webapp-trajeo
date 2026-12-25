/** Names of stops, destinations and lines: the ones of the server, to the same in the language of the reader. */
let names: ReadonlyMap<string, string> = new Map();

export function setPlaceNames(next: ReadonlyMap<string, string>) {
  names = next;
}

/**
 * How a stop, a destination or a line is called in the language of the app, when its operator says so. Only for
 * what is shown or said: what is stored, compared or sent keeps the name of the server.
 */
export const placeName = (name: string): string => names.get(name) ?? name;
