import type { AccountKind } from './user';

/** All that an admin sees of an account. */
export interface AccountSummary {
  id: string;
  /** Masked in a list, whole on the page of the account. */
  email: string;
  displayName: string;
  kind: AccountKind;
  moderator: boolean;
  createdAt: number;
  suspendedAt: number | null;
  /** How many, not which. */
  boards: number;
}

export interface AccountPage {
  items: AccountSummary[];
  nextCursor: string | null;
}

export interface LogEntry {
  at: number;
  /** Id of an account, or `operator` for a command of the server. */
  admin: string;
  /** The one of that day. */
  adminName: string | null;
  /** Empty for a line about no account. */
  account: string;
  /** Null when the account is gone. */
  accountName: string | null;
  /** `kind:merchant`, `suspended`, `reactivated`, `deleted`, `request:accepted`, `opened:12`, … */
  action: string;
  reason: string;
}

export interface LogPage {
  items: LogEntry[];
  nextCursor: string | null;
}

export interface AccountDetail {
  account: AccountSummary;
  log: LogEntry[];
}

export interface UsageDay {
  /** YYYY-MM-DD. */
  date: string;
  newAccounts: number;
  /** Null today: only whole days are counted. */
  activeAccounts: number | null;
  requests: number;
  errors: number;
  mostLiveConnections: number;
  mostDisplays: number;
}

/** Totals only: nothing here is about one person. */
export interface EmailShare {
  name: 'passwords' | 'confirmations' | 'notices';
  sent: number;
  most: number;
  isNearlyFull: boolean;
}

export interface UsageStatistics {
  accounts: { total: number; byKind: Record<AccountKind, number>; suspended: number; moderators: number };
  waitingRequests: number;
  boards: number;
  displayLinks: number;
  televisions: number;
  apiTokens: number;
  liveConnections: number;
  displays: number;
  /** Of the last 24 hours. Null when the service sends none, left out by an older server. */
  emails?: EmailShare[] | null;
  days: UsageDay[];
}
