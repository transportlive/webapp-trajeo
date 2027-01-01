/** Only the names that are not the same in this language. */
export interface PlaceNames {
  language: string;
  /** The name used everywhere else in the API, then the one of this language. */
  names: Record<string, string>;
}
