import type { AccountKind } from './user';

/** All that an admin sees of an account. */
export interface AccountSummary {
  id: string;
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
  /** Null when the account is gone. */
  adminName: string | null;
  account: string;
  accountName: string | null;
  /** `kind:merchant`, `suspended`, `reactivated`, `deleted`, `request:accepted`, … */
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
  activeAccounts: number;
  requests: number;
  errors: number;
  mostLiveConnections: number;
  mostDisplays: number;
}

/** Totals only: nothing here is about one person. */
export interface UsageStatistics {
  accounts: { total: number; byKind: Record<AccountKind, number>; suspended: number; moderators: number };
  waitingRequests: number;
  boards: number;
  displayLinks: number;
  apiTokens: number;
  liveConnections: number;
  displays: number;
  days: UsageDay[];
}
