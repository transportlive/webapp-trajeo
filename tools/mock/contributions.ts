import type { Contribution, ContributionList } from '../../src/models/contribution.ts';
import { requireAccount } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf, pageOf } from './http.ts';
import { now } from './settings.ts';

const DAY = 86_400;
const base = (id: string, days: number) => ({ id, state: 'new' as const, createdAt: now() - days * DAY, decidedAt: null, expiresAt: now() + (183 - days) * DAY, note: '' });
const HOSTILE = '<img src=x onerror="document.title=\'broken\'"> javascript:alert(1)';

/** Invented people. One of them tries to put code in the page. */
const requests: Contribution[] = [
  { ...base('demo-1', 1), kind: 'person', name: 'exemple-camille', github: 'exemple-camille', language: 'fr', wishes: ['translation', 'testing'], languages: ['fr', 'nl'], email: null, message: 'Bonjour,\nje peux relire les textes en néerlandais et essayer l’app avec un lecteur d’écran.' },
  { ...base('demo-2', 3), kind: 'institution', name: 'Université d’Exemple', organisation: 'Université d’Exemple', language: 'en', sector: 'university', contact: 'Dominique Exemple', request: 'data', email: 'dominique@example.org', message: 'We study punctuality in Belgium and would like to discuss the data.' },
  { ...base('demo-3', 5), kind: 'person', name: 'exemple-robot', github: 'exemple-robot', language: 'nl', wishes: [], languages: [], email: 'robot@example.org', message: HOSTILE },
];

export async function contributionRoutes({ request, path, params }: Call): Promise<Answer | undefined> {
  if (path[1] !== 'moderation' || path[2] !== 'contributions') return undefined;
  if (requireAccount(request).user.role !== 'moderator') throw new Failure(403, 'forbidden');
  if (!path[3]) {
    const state = params.get('state');
    const found = requests.filter((item) => !state || item.state === state);
    const items = found.map(({ id, kind, name, state: current, createdAt }) => ({ id, kind, name, state: current, createdAt }));
    const list: ContributionList = { ...pageOf(items, params), waiting: requests.filter((item) => item.state === 'new').length };
    return { json: list };
  }
  const index = requests.findIndex(({ id }) => id === path[3]);
  const item = requests[index];
  if (!item) throw new Failure(404, 'not_found');
  if (request.method === 'DELETE') {
    requests.splice(index, 1);
    return { status: 204 };
  }
  if (request.method === 'PATCH') {
    const { state, note } = await jsonOf(request);
    if (note !== undefined) item.note = String(note).trim();
    if (state !== undefined && state !== item.state) {
      item.state = state;
      item.decidedAt = state === 'new' ? null : now();
      item.expiresAt = state === 'new' ? item.createdAt + 183 * DAY : now() + 365 * DAY;
    }
  }
  return { json: item };
}
