import { getSecureItem, setSecureItem } from './secureStorage';
import { API_URL_CACHE_KEY, normalizeApiBaseUrl } from './apiConfiguration';

export async function getCachedApiBaseUrl() {
  try {
    const value = await getSecureItem(API_URL_CACHE_KEY);
    return normalizeApiBaseUrl(value);
  } catch (error) {
    console.warn('No se pudo leer la URL de API almacenada:', error);
    return null;
  }
}

export async function cacheApiBaseUrl(value) {
  const normalized = normalizeApiBaseUrl(value);
  if (!normalized) return;
  try {
    await setSecureItem(API_URL_CACHE_KEY, normalized);
  } catch (error) {
    console.warn('No se pudo guardar la URL de API:', error);
  }
}
