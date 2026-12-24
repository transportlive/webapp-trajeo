/** The check of the API address, in the command that builds and in the workers it starts. */
const before = { argv: process.argv, env: process.env };
const EXPORT = ['node', 'expo', 'export', '--platform', 'web'];
const WORKER = ['node', 'jest-worker/build/workers/threadChild.js'];

function read(argv: string[], env: Record<string, string | undefined>) {
  process.argv = argv;
  process.env = { ...env } as NodeJS.ProcessEnv;
  jest.isolateModules(() => {
    jest.requireActual('../app.config');
  });
  return process.env;
}
afterEach(() => {
  process.argv = before.argv;
  process.env = before.env;
});

describe('the address of the API in a release', () => {
  it('may come later for the web image, and its workers follow the command', () => {
    const handedDown = read(EXPORT, { EXPO_PUBLIC_RUNTIME_API: '1' });
    expect(() => read(WORKER, { ...handedDown, NODE_ENV: 'production' })).not.toThrow();
  });
  it('is needed everywhere else', () => {
    expect(() => read(EXPORT, {})).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => read(WORKER, { NODE_ENV: 'production' })).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => read([...EXPORT, '--platform', 'ios'], { EXPO_PUBLIC_RUNTIME_API: '1' })).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => read(EXPORT, { EXPO_PUBLIC_API_URL: 'http://api.example.org' })).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => read(EXPORT, { EXPO_PUBLIC_API_URL: 'https://example.org/api' })).not.toThrow();
  });
});
