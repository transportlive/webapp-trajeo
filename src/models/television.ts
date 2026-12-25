/** A television connected to a board with the code that it showed. */
export interface Television {
  id: string;
  name: string;
  createdAt: number;
  /** A day, not a time. Null: it never showed its board. */
  lastUsedDate: string | null;
  /** It shows its board now. */
  on: boolean;
}

/** For a television: the code to show, and the secret that alone receives what the code opens. */
export interface OpenedTelevision {
  code: string;
  secret: string;
  expiresIn: number;
}

/** What is known of a television before it is connected. */
export interface FoundTelevision {
  code: string;
  waitingSince: number;
  /** On the same internet connection as the person who typed its code. */
  sameNetwork: boolean;
}
