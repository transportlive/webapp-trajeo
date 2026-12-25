export type RequestState = 'new' | 'accepted' | 'refused';

export interface AdministrationForm {
  organisation: string;
  /** Of the person in the organisation. */
  position: string;
  email: string;
  reason: string;
}

export interface AdministrationRequest extends AdministrationForm {
  createdAt: number;
  state: RequestState;
  decidedAt: number | null;
  /** What the admin wrote to the person. */
  answer: string;
}

export interface OwnAdministrationRequest {
  request: AdministrationRequest | null;
  /** When the account is old enough to ask; null when it is. */
  openFrom?: number | null;
}

/** For an admin. `id` is the one of the account. */
export interface AskedRequest extends AdministrationRequest {
  id: string;
  /** Another one for each request that a person sends. */
  requestId: string;
  displayName: string;
  /** Masked. */
  accountEmail: string;
}

export interface AskedList {
  items: AskedRequest[];
  nextCursor: string | null;
  waiting: number;
}
