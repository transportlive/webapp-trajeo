/** What an account is for. Moderating is something else: see `role`. */
export type AccountKind = 'user' | 'merchant' | 'administration' | 'admin';

export interface User {
  id: string;
  /** Empty when its owner took it back from this account. */
  email: string;
  displayName: string;
  role: 'user' | 'moderator';
  /** Left out by an older server: a plain account. */
  kind?: AccountKind;
  createdAt: number;
  termsVersion: string;
  gamification: boolean;
  /** Left out by an older server. */
  emailVerified?: boolean;
  /** Of the e-mails. */
  language?: 'fr' | 'nl' | 'en';
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}
