import { ApiError } from '@/api/client';
import { session } from '@/api/session';
import { useStore } from '@/lib/store';
import type { AccountKind } from '@/models/user';

/** Null without an account. A server that does not say gives plain accounts. */
export const useKind = (): AccountKind | null => useStore(session, ({ user }) => (user ? (user.kind ?? 'user') : null));

export const ownsBoards = (kind: AccountKind | null) => kind === 'merchant' || kind === 'administration';

/** 403 is about the password just typed. A 401 would be about the session. */
export const wrongPassword = (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === 'invalid_credentials';
