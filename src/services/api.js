import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
} from './secureStorage';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 12000;

export const TOKEN_KEY = 'fityav_token';
export const REFRESH_TOKEN_KEY = 'fityav_refresh_token';
export const USER_KEY = 'fityav_user';

let onUnauthorizedHandler = null;
let refreshPromise = null;
let sessionVersion = 0;
let activeSessionFlag = false;

export const setOnUnauthorized = (handler) => {
  onUnauthorizedHandler = handler;
};

export const hasActiveSession = () => activeSessionFlag;

const ensureApiUrl = () => {
  if (!API_URL) {
    throw new Error(
      'Falta EXPO_PUBLIC_API_URL en el archivo .env (ej. http://TU_IP:5000/api).'
    );
  }
};

const persistSessionInternal = async ({ access_token, refresh_token, user }) => {
  if (access_token) await setSecureItem(TOKEN_KEY, access_token);
  if (refresh_token) {
    await setSecureItem(REFRESH_TOKEN_KEY, refresh_token);
  }
  if (!refresh_token) {
    await deleteSecureItem(REFRESH_TOKEN_KEY);
  }
  if (user) {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  }
  activeSessionFlag = Boolean(access_token);
};

export const saveSession = async ({ access_token, refresh_token = null, user }) => {
  sessionVersion += 1;
  await persistSessionInternal({ access_token, refresh_token, user });
};

export const updateStoredUser = async (partialUser = {}) => {
  const raw = await AsyncStorage.getItem(USER_KEY);
  let current = {};
  if (raw) {
    try {
      current = JSON.parse(raw) || {};
    } catch {
      current = {};
    }
  }
  const nextUser = {
    ...current,
    ...partialUser,
    ...(current.user_metadata || partialUser.user_metadata
      ? {
          user_metadata: {
            ...(current.user_metadata || {}),
            ...(partialUser.user_metadata || {}),
          },
        }
      : {}),
  };
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
  return nextUser;
};

export const getStoredSession = async () => {
  const [accessToken, refreshToken, rawUser] = await Promise.all([
    getSecureItem(TOKEN_KEY),
    getSecureItem(REFRESH_TOKEN_KEY),
    AsyncStorage.getItem(USER_KEY),
  ]);
  if (!accessToken || !rawUser) {
    activeSessionFlag = false;
    return null;
  }
  try {
    const parsedUser = JSON.parse(rawUser);
    activeSessionFlag = true;
    return {
      access_token: accessToken,
      refresh_token: refreshToken || null,
      user: parsedUser,
    };
  } catch {
    await clearSession();
    return null;
  }
};

export const clearSession = async () => {
  sessionVersion += 1;
  activeSessionFlag = false;
  await Promise.all([
    deleteSecureItem(TOKEN_KEY),
    deleteSecureItem(REFRESH_TOKEN_KEY),
    AsyncStorage.removeItem(USER_KEY),
  ]);
};

const fetchWithTimeout = async (
  url,
  options = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
  fetchImpl = fetch
) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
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
};

const parseJsonSafe = async (response) => {
  if (response.status === 204 || response.status === 205) return null;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const triggerLogout = async (expectedVersion) => {
  if (expectedVersion !== undefined && expectedVersion !== sessionVersion) {
    return;
  }
  await clearSession();
  if (onUnauthorizedHandler) {
    onUnauthorizedHandler();
  }
};

const refreshAccessToken = async () => {
  if (refreshPromise) return refreshPromise;

  const startedVersion = sessionVersion;

  refreshPromise = (async () => {
    const refreshToken = await getSecureItem(REFRESH_TOKEN_KEY);
    if (sessionVersion !== startedVersion) {
      throw new Error('La sesión cambió durante la renovación.');
    }
    if (!refreshToken) {
      await triggerLogout(startedVersion);
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    }

    const response = await fetchWithTimeout(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (sessionVersion !== startedVersion) {
      throw new Error('La sesión cambió durante la renovación.');
    }

    const result = await parseJsonSafe(response);

    if (!response.ok || !result?.access_token) {
      if (
        response.status === 400 ||
        response.status === 401 ||
        response.status === 403 ||
        response.status === 404
      ) {
        await triggerLogout(startedVersion);
        throw new Error(
          response.status === 404
            ? 'El servidor no expone /auth/refresh. Inicia sesión nuevamente.'
            : 'Tu sesión expiró. Inicia sesión nuevamente.'
        );
      }
      throw new Error(result?.message || 'No se pudo renovar la sesión.');
    }

    if (sessionVersion !== startedVersion) {
      throw new Error('La sesión cambió durante la renovación.');
    }

    await persistSessionInternal({
      access_token: result.access_token,
      refresh_token: result.refresh_token || refreshToken,
      user: result.user,
    });

    return result.access_token;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
};

export const apiRequest = async (endpoint, method = 'GET', data = null, options = {}) => {
  ensureApiUrl();
  const {
    skipAuth = false,
    _isRetry = false,
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = options;
  const requestVersion = sessionVersion;
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;

  const headers = isFormData ? {} : { 'Content-Type': 'application/json' };
  if (!skipAuth) {
    const token = await getSecureItem(TOKEN_KEY);
    if (!token || requestVersion !== sessionVersion) {
      throw new Error('No hay una sesión activa.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetchWithTimeout(
    `${API_URL}${endpoint}`,
    {
      method,
      headers,
      ...(data !== null
        ? { body: isFormData ? data : JSON.stringify(data) }
        : {}),
    },
    timeoutMs
  );

  if (response.status === 401 && !skipAuth && !_isRetry) {
    if (requestVersion !== sessionVersion || !activeSessionFlag) {
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    }
    await refreshAccessToken();
    if (requestVersion !== sessionVersion || !activeSessionFlag) {
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    }
    return apiRequest(endpoint, method, data, { ...options, _isRetry: true });
  }

  const result = await parseJsonSafe(response);

  if (!response.ok) {
    throw new Error(result?.message || `Error del servidor (HTTP ${response.status})`);
  }

  const contentLength = response.headers.get('content-length');
  if (response.status === 204 || response.status === 205 || (!result && contentLength === '0')) {
    return { success: true, data: null };
  }

  if (!result) {
    throw new Error('El servidor devolvió una respuesta inesperada.');
  }

  return result;
};

const appendImageToFormData = async (formData, fieldName, asset, baseName = 'image') => {
  const isDataUri = typeof asset.uri === 'string' && asset.uri.startsWith('data:');
  const isBlobUri = typeof asset.uri === 'string' && asset.uri.startsWith('blob:');
  const uriTail =
    asset.uri && !isDataUri ? asset.uri.split('?')[0].split('/').pop() : '';
  const rawName = asset.fileName || uriTail || `${baseName}.jpg`;
  const lower = rawName.toLowerCase();

  let mimeType = asset.mimeType || asset.file?.type || '';
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    if (lower.endsWith('.png')) mimeType = 'image/png';
    else if (lower.endsWith('.webp')) mimeType = 'image/webp';
    else mimeType = 'image/jpeg';
  }

  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const fileName = lower.match(/\.(jpe?g|png|webp)$/) ? rawName : `${baseName}.${ext}`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (asset.file) {
      formData.append(fieldName, asset.file, fileName);
    } else if (isBlobUri || isDataUri) {
      const blob = await (await fetch(asset.uri)).blob();
      formData.append(fieldName, blob, fileName);
    } else {
      formData.append(fieldName, {
        uri: asset.uri,
        name: fileName,
        type: mimeType,
      });
    }
  } else {
    formData.append(fieldName, {
      uri: asset.uri,
      name: fileName,
      type: mimeType,
    });
  }
};

export const iniciarSesion = (email, password) =>
  apiRequest('/auth/login', 'POST', { email, password }, { skipAuth: true });

export const registrarUsuario = (name, email, password) =>
  apiRequest('/auth/register', 'POST', { name, email, password }, { skipAuth: true });

export const obtenerDashboard = (dateStr) => {
  const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
  return apiRequest(`/records/dashboard${query}`);
};

export const obtenerRegistros = (tabla, params = {}) => {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  ).toString();
  return apiRequest(`/records/${tabla}${query ? `?${query}` : ''}`);
};

export const crearRegistro = (tabla, datos) => apiRequest(`/records/${tabla}`, 'POST', datos);

export const actualizarRegistro = (tabla, id, datos) =>
  apiRequest(`/records/${tabla}/${id}`, 'PUT', datos);

export const eliminarRegistro = (tabla, id) =>
  apiRequest(`/records/${tabla}/${id}`, 'DELETE');

export const obtenerCatalogoAlimentos = () =>
  obtenerRegistros('food_catalog', { limit: 500 });

export const crearAlimentoCatalogo = (datos) =>
  crearRegistro('food_catalog', datos);

export const actualizarAlimentoCatalogo = (id, datos) =>
  actualizarRegistro('food_catalog', id, datos);

export const eliminarAlimentoCatalogo = (id) =>
  eliminarRegistro('food_catalog', id);

export const analizarFotoComida = async (asset) => {
  const formData = new FormData();
  await appendImageToFormData(formData, 'photo', asset, 'meal');
  return apiRequest('/records/nutrition/analyze-photo', 'POST', formData, { timeoutMs: 35000 });
};

export const obtenerPerfil = () => apiRequest('/profile');

export const actualizarPerfil = (datos) => apiRequest('/profile', 'PUT', datos);

export const obtenerMedidas = (limit = 30) =>
  apiRequest(`/profile/measurements?limit=${encodeURIComponent(limit)}`);

export const crearMedida = (datos) => apiRequest('/profile/measurements', 'POST', datos);

export const eliminarMedida = (id) =>
  apiRequest(`/profile/measurements/${encodeURIComponent(id)}`, 'DELETE');

export const subirAvatar = async (asset) => {
  const formData = new FormData();
  await appendImageToFormData(formData, 'avatar', asset, 'avatar');
  return apiRequest('/profile/avatar', 'POST', formData, { timeoutMs: 25000 });
};

export const eliminarAvatar = () => apiRequest('/profile/avatar', 'DELETE');

export const cerrarSesionServidor = async () => {
  const refreshToken = await getSecureItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return;
  try {
    await apiRequest('/auth/logout', 'POST', { refresh_token: refreshToken });
  } catch {}
};

export const buscarAlimentosCatalogo = (q = '') =>
  obtenerRegistros('food_catalog', { q, limit: 100 });

export default apiRequest;