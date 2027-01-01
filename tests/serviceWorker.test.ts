import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const code = readFileSync(join(__dirname, '../public/sw.js'), 'utf8');

/** The worker, outside of a browser. */
function start(pages: { postMessage: jest.Mock; focus: jest.Mock }[] = []) {
  const handlers: Record<string, (event: any) => void> = {};
  const showNotification = jest.fn(async () => {});
  const openWindow = jest.fn(async () => {});
  const self = {
    addEventListener: (name: string, handler: (event: any) => void) => (handlers[name] = handler),
    registration: { showNotification },
    clients: { matchAll: async () => pages, openWindow, claim: jest.fn() },
    skipWaiting: jest.fn(),
  };
  vm.runInNewContext(code, { self });
  const fire = async (name: string, event: object) => {
    let work: Promise<unknown> | undefined;
    handlers[name]!({ ...event, waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  };
  const tap = (data: unknown) => fire('notificationclick', { notification: { close: jest.fn(), data } });
  return { handlers, showNotification, openWindow, fire, tap };
}

describe('service worker', () => {
  it('never stands between the app and the network', () => {
    expect(Object.keys(start().handlers).sort()).toEqual(['activate', 'install', 'notificationclick', 'push']);
    expect(code).not.toMatch(/caches|indexedDB|importScripts/);
  });
  it('shows a message, and something even when it cannot read it', async () => {
    const { fire, showNotification } = start();
    await fire('push', { data: { json: () => ({ title: 'T', body: 'B', data: { type: 'commute', alertId: 'a1' } }) } });
    expect(showNotification).toHaveBeenLastCalledWith('T', expect.objectContaining({ body: 'B', tag: 'commute-a1', renotify: true }));
    await fire('push', { data: { json: () => JSON.parse('{') } });
    await fire('push', { data: null });
    expect(showNotification).toHaveBeenCalledTimes(3);
  });
  it('only opens pages of this site', async () => {
    const { tap, openWindow } = start();
    for (const data of [{ type: 'commute', alertId: 'a1' }, { type: 'commute', alertId: '../../evil' }, { routeId: '//evil.example' }, { stopId: 'tec:1' }, null]) await tap(data);
    expect(openWindow.mock.calls.flat()).toEqual(['/board/alerts/a1', '/following', '/line/%2F%2Fevil.example', '/stop/tec%3A1', '/following']);
  });
  it('gives the message to an open page, which keeps its session', async () => {
    const page = { postMessage: jest.fn(), focus: jest.fn() };
    const { tap, openWindow } = start([page]);
    await tap({ type: 'commute', alertId: 'a1' });
    expect(page.postMessage).toHaveBeenCalledWith({ type: 'notification', data: { type: 'commute', alertId: 'a1' } });
    expect(page.focus).toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });
});
