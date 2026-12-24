export interface ApiToken {
  id: string;
  name: string;
  /** First characters, to recognise it. */
  prefix: string;
  createdAt: number;
  expiresAt: number;
  expired: boolean;
  /** YYYY-MM-DD. */
  lastUsedDate: string | null;
}

/** The only answer that holds the secret. It never goes in the shared cache nor in a store. */
export interface CreatedToken extends ApiToken {
  token: string;
}

export interface ApiUsage {
  today: number;
  perDay: number;
  perMinute: number;
  resetsAt: number;
}

export interface ApiTokenList {
  items: ApiToken[];
  usage: ApiUsage;
}
