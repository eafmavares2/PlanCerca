export const API_URL_CACHE_KEY = 'fityav_api_base_url';
export const API_HEALTH_TIMEOUT_MS = 1500;
export const API_REQUEST_TIMEOUT_MS = 12000;
export const LOCAL_API_BASE_URL = 'http://localhost:8000/api';

const configuredApiUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim();

export const getConfiguredApiBaseUrl = () =>
  normalizeApiBaseUrl(configuredApiUrl) || LOCAL_API_BASE_URL;

export function normalizeApiBaseUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+(?:\/.*)?$/i.test(trimmed)) return null;
  return trimmed;
}

export function toLocalApiBaseUrl(host) {
  if (typeof host !== 'string' || !host.trim()) return null;
  const candidate = host.trim().includes('://') ? host.trim() : `http://${host.trim()}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname || !/^[a-z\d.-]+$/i.test(parsed.hostname)) return null;
    return `http://${parsed.hostname}:8000/api`;
  } catch {
    return null;
  }
}

export function buildApiCandidates({
  cachedUrl,
  expoHost,
  linkingUrl,
  environmentUrl,
} = {}) {
  const localHosts = [
    toLocalApiBaseUrl(expoHost),
    toLocalApiBaseUrl(linkingUrl),
    'http://localhost:8000/api',
    'http://127.0.0.1:8000/api',
    'http://10.0.2.2:8000/api',
    'http://10.0.3.2:8000/api',
  ];
  return Array.from(
    new Set(
      [
        normalizeApiBaseUrl(cachedUrl),
        ...localHosts,
        normalizeApiBaseUrl(environmentUrl),
      ].filter(Boolean)
    )
  );
}
