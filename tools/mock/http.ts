import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Bbox } from '../../src/lib/geo.ts';

export class Failure extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

/** One request, already taken apart. */
export interface Call {
  request: IncomingMessage;
  /** Method and path. */
  key: string;
  path: string[];
  params: URLSearchParams;
}
export type Answer = { status?: number; json?: unknown; bytes?: Uint8Array; type?: string; etag?: string };

export const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const parseBbox = (text: string | null): Bbox | null => {
  if (!text) return null;
  const values = text.split(',').map(Number);
  if (values.length !== 4 || values.some(Number.isNaN)) throw new Failure(400, 'bad_request');
  return values as Bbox;
};
export const parseRoutes = (text: string | null) => (text ? new Set(text.split(',')) : null);

export function pageOf<T>(items: T[], params: URLSearchParams) {
  const start = Number(params.get('cursor') ?? 0);
  const limit = Math.min(200, Number(params.get('limit') ?? 50));
  return { items: items.slice(start, start + limit), nextCursor: start + limit < items.length ? String(start + limit) : null };
}

export async function rawBodyOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 12_000_000) throw new Failure(413, 'payload_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export const jsonOf = async (request: IncomingMessage): Promise<any> => {
  try {
    return JSON.parse((await rawBodyOf(request)).toString() || '{}');
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(400, 'bad_request');
  }
};

export const inside = ([west, south, east, north]: Bbox, { lat, lon }: { lat: number; lon: number }) => lon >= west && lon <= east && lat >= south && lat <= north;
export const hash = (text: string) => createHash('sha256').update(text).digest().readUInt32LE(0);
