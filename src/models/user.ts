export interface User {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'moderator';
  createdAt: number;
  termsVersion: string;
  gamification: boolean;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}
