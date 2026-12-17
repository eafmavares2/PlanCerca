import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import {
  buildSessionTitle,
  calculateCardioPoints,
  processBufferedPoints,
  ACTIVITY_META,
} from '../utils/activityClassifier';

export const BACKGROUND_ACTIVITY_TASK = 'DIARIO_AUTO_ACTIVITY_TASK';

const BUFFER_KEY = '@diario_gps_buffer_v1';
const SESSIONS_KEY = '@diario_sessions_v1';
const ENABLED_KEY = '@diario_auto_enabled_v1';

async function readJson(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key, value) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

function mergeSessions(existing, incoming) {
  const result = [...existing];
  for (const s of incoming) {
    // Evita duplicados si ya existe una sesión a menos de 2 min de distancia
    const dup = result.some((e) => Math.abs(e.startedAt - s.startedAt) < 120000);
    if (!dup) result.push(s);
  }
  return result.sort((a, b) => b.startedAt - a.startedAt);
}

export async function processAndPersistSessions({ forceFlush = false } = {}) {
  const buffer = await readJson(BUFFER_KEY, []);
  if (!buffer.length) {
    const sessions = await readJson(SESSIONS_KEY, []);
    return { sessions, activeSession: null };
  }

  const { completedSessions, remainingBuffer, activeSession } = processBufferedPoints(
    buffer,
    { forceFlush }
  );

  await writeJson(BUFFER_KEY, remainingBuffer);

  let sessions = await readJson(SESSIONS_KEY, []);
  if (completedSessions.length > 0) {
    sessions = mergeSessions(sessions, completedSessions);
    await writeJson(SESSIONS_KEY, sessions);
  }

  return { sessions, activeSession };
}

// IMPORTANTE: defineTask debe llamarse en el alcance global del módulo (fuera de React).
try {
  if (!TaskManager.isTaskDefined(BACKGROUND_ACTIVITY_TASK)) {
    TaskManager.defineTask(BACKGROUND_ACTIVITY_TASK, async ({ data, error }) => {
      if (error || !data?.locations?.length) return;

      const incoming = data.locations.map((loc) => ({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? 15,
        timestamp: loc.timestamp || Date.now(),
      }));

      const buffer = await readJson(BUFFER_KEY, []);
      // Límite de seguridad: mantiene hasta 1,500 puntos recientes en buffer
      const nextBuffer = [...buffer, ...incoming].slice(-1500);
      await writeJson(BUFFER_KEY, nextBuffer);

      await processAndPersistSessions({ forceFlush: false });
    });
  }
} catch {
  // Evita fallos en entornos web o Expo Go donde TaskManager no está disponible
}

export async function loadDiarySessions() {
  return readJson(SESSIONS_KEY, []);
}

export async function getAutoTrackingStatus() {
  const savedEnabled = await readJson(ENABLED_KEY, false);
  let supported = false;
  let running = false;
  let foregroundGranted = false;
  let backgroundGranted = false;

  try {
    supported = await TaskManager.isAvailableAsync();
    const fg = await Location.getForegroundPermissionsAsync();
    foregroundGranted = fg.status === 'granted';
    const bg = await Location.getBackgroundPermissionsAsync();
    backgroundGranted = bg.status === 'granted';
    if (supported) {
      running = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_ACTIVITY_TASK);
    }
  } catch {
    supported = false;
  }

  return {
    supported,
    savedEnabled,
    running,
    foregroundGranted,
    backgroundGranted,
  };
}

export async function enableAutoTracking() {
  const supported = await TaskManager.isAvailableAsync().catch(() => false);
  if (!supported) {
    return { ok: false, reason: 'unsupported_env' };
  }

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return { ok: false, reason: 'foreground_denied' };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    return { ok: false, reason: 'background_denied' };
  }

  const already = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_ACTIVITY_TASK);
  if (!already) {
    await Location.startLocationUpdatesAsync(BACKGROUND_ACTIVITY_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 15000,
      distanceInterval: 10,
      deferredUpdatesInterval: 60000, // Agrupa entregas para ahorrar batería en Android
      deferredUpdatesDistance: 25,
      showsBackgroundLocationIndicator: false,
      foregroundService: {
        notificationTitle: 'Diario activo',
        notificationBody: 'Detectando caminatas y paseos en bicicleta automáticamente.',
        notificationColor: '#00E676',
        killServiceOnDestroy: false,
      },
    });
  }

  await writeJson(ENABLED_KEY, true);
  return { ok: true };
}

export async function disableAutoTracking() {
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_ACTIVITY_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_ACTIVITY_TASK);
    }
  } catch {
    // Sin tarea activa
  }
  await writeJson(ENABLED_KEY, false);
}

// Alternativa ligera cuando la app está abierta (ej. pruebas en Expo Go)
export async function startForegroundFallback(onUpdate) {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return null;

  return Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 12000,
      distanceInterval: 10,
    },
    async (loc) => {
      const pt = {
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? 15,
        timestamp: loc.timestamp || Date.now(),
      };
      const buffer = await readJson(BUFFER_KEY, []);
      await writeJson(BUFFER_KEY, [...buffer, pt].slice(-1500));
      const updated = await processAndPersistSessions({ forceFlush: false });
      onUpdate?.(updated);
    }
  );
}

export async function confirmSession(id) {
  const sessions = await readJson(SESSIONS_KEY, []);
  const next = sessions.map((s) => (s.id === id ? { ...s, status: 'confirmed' } : s));
  await writeJson(SESSIONS_KEY, next);
  return next;
}

export async function updateSessionType(id, newType) {
  const sessions = await readJson(SESSIONS_KEY, []);
  const next = sessions.map((s) => {
    if (s.id !== id) return s;
    const speed = s.durationMin > 0 ? s.distanceKm / (s.durationMin / 60) : 0;
    const effectiveSpeed =
      newType === 'walking' ? Math.min(speed || 4.8, 6.8) : speed || (newType === 'cycling' ? 15 : 9);
    const cardioPoints = calculateCardioPoints(newType, s.durationMin, effectiveSpeed);
    const steps = Math.round(s.distanceKm * (ACTIVITY_META[newType]?.stepsPerKm || 0));
    return {
      ...s,
      type: newType,
      title: buildSessionTitle(newType, s.startedAt),
      cardioPoints,
      estimatedSteps: steps,
      status: 'confirmed',
    };
  });
  await writeJson(SESSIONS_KEY, next);
  return next;
}

export async function deleteSession(id) {
  const sessions = await readJson(SESSIONS_KEY, []);
  const next = sessions.filter((s) => s.id !== id);
  await writeJson(SESSIONS_KEY, next);
  return next;
}

export async function saveManualSession({ type, durationMin, distanceKm = 0, startedAt = Date.now() }) {
  const safeDur = Math.max(1, Number(durationMin) || 1);
  const safeDist = Math.max(0, Number(distanceKm) || 0);
  const avgSpeed = safeDist > 0 ? safeDist / (safeDur / 60) : type === 'cycling' ? 15 : type === 'running' ? 9 : 4.8;
  const cardioPoints = calculateCardioPoints(type, safeDur, avgSpeed);
  const steps = Math.round(safeDist * (ACTIVITY_META[type]?.stepsPerKm || 0));

  const session = {
    id: `manual_${Date.now()}`,
    type,
    title: buildSessionTitle(type, startedAt),
    startedAt,
    endedAt: startedAt + safeDur * 60000,
    durationMin: safeDur,
    distanceKm: Number(safeDist.toFixed(2)),
    avgSpeedKmh: Number(avgSpeed.toFixed(1)),
    cardioPoints,
    estimatedSteps: steps,
    route: [],
    source: 'manual',
    status: 'confirmed',
  };

  const sessions = await readJson(SESSIONS_KEY, []);
  const next = mergeSessions(sessions, [session]);
  await writeJson(SESSIONS_KEY, next);
  return next;
}