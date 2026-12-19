import {
  buildApiCandidates,
  normalizeApiBaseUrl,
  toLocalApiBaseUrl,
} from '@/services/apiConfiguration';

describe('API URL configuration', () => {
  it('orders cached, Expo host, local, and configured candidates', () => {
    expect(
      buildApiCandidates({
        cachedUrl: 'https://cached.example/api/',
        expoHost: '192.168.1.20:8081',
        linkingUrl: 'exp://192.168.1.21:8081/--/',
        environmentUrl: 'https://api.example/api',
      })
    ).toEqual([
      'https://cached.example/api',
      'http://192.168.1.20:8000/api',
      'http://192.168.1.21:8000/api',
      'http://localhost:8000/api',
      'http://127.0.0.1:8000/api',
      'http://10.0.2.2:8000/api',
      'http://10.0.3.2:8000/api',
      'https://api.example/api',
    ]);
  });

  it('normalizes valid API URLs and ignores invalid ones', () => {
    expect(normalizeApiBaseUrl(' https://api.example/api/// ')).toBe(
      'https://api.example/api'
    );
    expect(normalizeApiBaseUrl('not-a-url')).toBeNull();
    expect(toLocalApiBaseUrl('exp://192.168.1.30:8081/--/')).toBe(
      'http://192.168.1.30:8000/api'
    );
    expect(toLocalApiBaseUrl('fityav://')).toBeNull();
  });
});
