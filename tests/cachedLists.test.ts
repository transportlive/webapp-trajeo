import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/api';
import { cachedList } from '@/features/cachedList';
import { carriers, loadCarriers } from '@/features/carriers';
import { loadRoutes, network } from '@/features/network';

const answer = <T,>(body: T, etag = '"new"') => ({ status: 200, headers: new Headers({ ETag: etag }), body });
const cut = '{"etag":"\\"old\\"","list":{"ver';

afterEach(() => jest.restoreAllMocks());

describe('a list kept on the device', () => {
  const setup = (reply = answer({ items: ['fresh'] })) => {
    const shown: string[][] = [];
    const ask = jest.fn(async () => reply);
    return { shown, ask, load: cachedList('list', ask, ({ items }: { items: string[] }) => shown.push([...items])) };
  };

  it('is shown first, and replaced only when its tag changed', async () => {
    await AsyncStorage.setItem('list', '{"etag":"\\"new\\"","list":{"items":["kept"]}}');
    const { shown, ask, load } = setup();
    await load();
    expect(ask).toHaveBeenCalledWith('"new"');
    expect(shown).toEqual([['kept']]);
  });

  // Cut by a full disk, or written by a version of the app that kept something else.
  it.each([cut, '{"etag":"\\"new\\"","other":1}', 'null'])('is dropped when it cannot be read: %s', async (stored) => {
    await AsyncStorage.setItem('list', stored);
    const { shown, ask, load } = setup();
    await load();
    expect(ask).toHaveBeenCalledWith(null);
    expect(shown).toEqual([['fresh']]);
    expect(JSON.parse((await AsyncStorage.getItem('list'))!)).toEqual({ etag: '"new"', list: { items: ['fresh'] } });
  });

  it('never keeps the lines and the carriers from coming', async () => {
    const route = { index: 0, id: 'r', shortName: '1', longName: 'A', color: null, textColor: null, type: 3 };
    await AsyncStorage.setItem('navibee.routes', cut);
    await AsyncStorage.setItem('navibee.carriers', cut);
    jest.spyOn(api, 'routes').mockResolvedValue(answer({ version: 'v', items: [route] }));
    jest.spyOn(api, 'carriers').mockResolvedValue(answer({ items: [{ id: 'c' }] }) as never);
    await Promise.all([loadRoutes(), loadCarriers()]);
    expect(network.get().byId.get('r')).toEqual(route);
    expect(carriers.get().byId.has('c')).toBe(true);
  });
});
