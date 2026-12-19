import { API_REQUEST_TIMEOUT_MS } from './apiConfiguration';
import { discoverApiBaseUrl } from './apiDiscovery';
import { cacheApiBaseUrl } from './apiUrlCache';

let activeApiBaseUrl = null;
let discoveryPromise = null;

export async function resolveApiBaseUrl({ force = false, exclude = [] } = {}) {
  if (!force && activeApiBaseUrl) return activeApiBaseUrl;
  if (discoveryPromise) return discoveryPromise;
  discoveryPromise = discoverApiBaseUrl({ exclude })
    .then((baseUrl) => {
      activeApiBaseUrl = baseUrl;
      return baseUrl;
    })
    .finally(() => {
      discoveryPromise = null;
    });
  return discoveryPromise;
}

export async function rememberApiBaseUrl(baseUrl) {
  activeApiBaseUrl = baseUrl;
  await cacheApiBaseUrl(baseUrl);
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al conectar con el servidor.');
    }
    const detail = error?.message ? ` (${error.message})` : '';
    console.warn('[API fetch error]', url, error);
    throw new Error(`No se pudo conectar con el servidor.${detail}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchApi(endpoint, options, timeoutMs = API_REQUEST_TIMEOUT_MS) {
  const baseUrl = await resolveApiBaseUrl();
  try {
    const response = await fetchWithTimeout(`${baseUrl}${endpoint}`, options, timeoutMs);
    void rememberApiBaseUrl(baseUrl);
    return response;
  } catch (initialError) {
    const nextBaseUrl = await resolveApiBaseUrl({
      force: true,
      exclude: [baseUrl],
    });
    if (nextBaseUrl === baseUrl) throw initialError;
    const response = await fetchWithTimeout(
      `${nextBaseUrl}${endpoint}`,
      options,
      timeoutMs
    );
    void rememberApiBaseUrl(nextBaseUrl);
    return response;
  }
}
