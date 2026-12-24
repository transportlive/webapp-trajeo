/** One route that a token opens, with its cost. */
export interface OpenEndpoint {
  method: string;
  path: string;
  units: number;
}

/** What the server offers to developers, the same for everyone. */
export interface DeveloperOffer {
  enabled: boolean;
  unitsPerMinute: number;
  unitsPerDay: number;
  tokensPerAccount: number;
  /** Lives to choose from, in days. */
  tokenDays: number[];
  endpoints: OpenEndpoint[];
}
