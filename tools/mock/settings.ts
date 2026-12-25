import { REFRESH_SECONDS } from './simulation.ts';

export const PORT = Number(process.env.PORT ?? 8090);
export const PHOTOS = process.env.MOCK_PHOTOS !== '0';
export const TERMS = '2026-12';
export const V11 = process.env.MOCK_V11 !== '0';
/** Who can be watched in the past: `all`, `general` (no zone film) or `none`. */
export const FILM = process.env.MOCK_FILM ?? 'all';
/** `none` is a server without the traffic layer, `first` its first days. */
export const TRAFFIC = process.env.MOCK_TRAFFIC ?? 'all';
/** `none` is a server that sends no e-mail. */
export const MAIL = process.env.MOCK_MAIL !== 'none';
export const HISTORY_SECONDS = 30 * 86_400;

export const now = () => Math.floor(Date.now() / 1000);
export const feedTime = () => Math.floor(now() / REFRESH_SECONDS) * REFRESH_SECONDS;
