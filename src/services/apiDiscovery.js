import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import {
  API_HEALTH_TIMEOUT_MS,
  buildApiCandidates,
  getConfiguredApiBaseUrl,
} from './apiConfiguration';
import { cacheApiBaseUrl, getCachedApiBaseUrl } from './apiUrlCache';

const isHealthy = async (baseUrl) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_HEALTH_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return true;
    const payload = await response.json();
    return payload?.success !== false;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
};

async function getLinkingUrl() {
  try {
    return await Linking.getInitialURL();
  } catch {
    return null;
  }
}

export async function discoverApiBaseUrl({ exclude = [] } = {}) {
  const [cachedUrl, linkingUrl] = await Promise.all([
    getCachedApiBaseUrl(),
    getLinkingUrl(),
  ]);
  const candidates = buildApiCandidates({
    cachedUrl,
    expoHost: Constants.expoConfig?.hostUri,
    linkingUrl,
    environmentUrl: getConfiguredApiBaseUrl(),
  }).filter((candidate) => !exclude.includes(candidate));

  const checks = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      healthy: await isHealthy(candidate),
    }))
  );
  const winner = checks.find((check) => check.healthy)?.candidate;
  const selected = winner || getConfiguredApiBaseUrl();
  if (winner) await cacheApiBaseUrl(winner);
  return selected;
}
