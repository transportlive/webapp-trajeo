import { isSafeApiAddress } from '@/lib/apiAddress';

describe('address of the API', () => {
  it.each(['https://api.example.org', 'https://localhost:8443'])('accepts %s everywhere', (address) => {
    expect(isSafeApiAddress(address, false)).toBe(true);
  });
  it.each(['http://localhost:8080', 'http://127.0.0.1:8080', 'http://10.0.2.2:8080', 'http://192.168.1.20:8080', 'http://172.16.0.4', 'http://my-mac.local:8080', 'http://[::1]:8080'])(
    'accepts %s in development only',
    (address) => {
      expect(isSafeApiAddress(address, true)).toBe(true);
      expect(isSafeApiAddress(address, false)).toBe(false);
    },
  );
  it.each(['', 'api.example.org', 'http://api.example.org', 'http://172.32.0.1', 'http://localhost.example.org', 'http://10.example.org', 'http://localhost@example.org', 'ftp://localhost'])(
    'never accepts "%s"',
    (address) => {
      expect(isSafeApiAddress(address, true)).toBe(false);
    },
  );
});
