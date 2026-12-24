export type FollowKind = 'route' | 'stop';

export interface Notify {
  alerts: boolean;
  delayMinutes: number | null;
  /** 1 = Monday. */
  days: number[];
  from: string | null;
  to: string | null;
}

export interface Favorite {
  kind: FollowKind;
  id: string;
  notify: Notify;
  createdAt: number;
}
