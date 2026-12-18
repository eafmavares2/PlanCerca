import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const CANAL_GENERAL = 'fityav-general';
const CLAVE_PREFS = 'fityav_notif_prefs_v1';
const CLAVE_UNAS_VECES = 'fityav_notif_once_v1';
const esCompatible = Platform.OS !== 'web';

export const DEFAULT_NOTIF_PREFS = {
  activas: true,
  diasEntrenamiento: [2, 3, 6, 7],
  horaEntrenamiento: 18,
  minutoEntrenamiento: 0,
};

if (esCompatible) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function limpiarPorId(id) {
  if (!id || !esCompatible) {
    return;
  }
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  await Notifications.dismissNotificationAsync(id).catch(() => {});
}

export async function obtenerPreferenciasNotificaciones() {
  try {
    const raw = await AsyncStorage.getItem(CLAVE_PREFS);
    if (!raw) {
      return { ...DEFAULT_NOTIF_PREFS };
    }
    const parsed = JSON.parse(raw);
    return {
      activas: typeof parsed?.activas === 'boolean' ? parsed.activas : true,
      diasEntrenamiento: Array.isArray(parsed?.diasEntrenamiento)
        ? parsed.diasEntrenamiento.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
        : [...DEFAULT_NOTIF_PREFS.diasEntrenamiento],
      horaEntrenamiento:
        Number.isInteger(parsed?.horaEntrenamiento) &&
        parsed.horaEntrenamiento >= 0 &&
        parsed.horaEntrenamiento <= 23
          ? parsed.horaEntrenamiento
          : DEFAULT_NOTIF_PREFS.horaEntrenamiento,
      minutoEntrenamiento:
        Number.isInteger(parsed?.minutoEntrenamiento) &&
        parsed.minutoEntrenamiento >= 0 &&
        parsed.minutoEntrenamiento <= 59
          ? parsed.minutoEntrenamiento
          : DEFAULT_NOTIF_PREFS.minutoEntrenamiento,
    };
  } catch {
    return { ...DEFAULT_NOTIF_PREFS };
  }
}

export async function guardarPreferenciasNotificaciones(cambios) {
  const actual = await obtenerPreferenciasNotificaciones();
  const siguientes = {
    ...actual,
    ...cambios,
  };
  await AsyncStorage.setItem(CLAVE_PREFS, JSON.stringify(siguientes)).catch(() => {});
  if (!siguientes.activas) {
    await cancelarTodasNotificaciones();
  } else {
    await programarRecordatoriosFitYav(siguientes);
  }
  return siguientes;
}

export async function inicializarNotificaciones({ solicitarPermiso = true } = {}) {
  if (!esCompatible) {
    return false;
  }
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL_GENERAL, {
        name: 'Recordatorios FitYav',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const actual = await Notifications.getPermissionsAsync();
    if (actual.granted) {
      return true;
    }
    if (!solicitarPermiso || actual.canAskAgain === false) {
      return false;
    }
    const solicitud = await Notifications.requestPermissionsAsync();
    return Boolean(solicitud.granted);
  } catch {
    return false;
  }
}

export async function notificarAhora({ id, titulo, cuerpo, data = {}, ignorarPreferencia = false }) {
  if (!esCompatible) {
    return false;
  }
  try {
    if (!ignorarPreferencia) {
      const prefs = await obtenerPreferenciasNotificaciones();
      if (!prefs.activas) {
        return false;
      }
    }
    const permitido = await inicializarNotificaciones({ solicitarPermiso: false });
    if (!permitido) {
      return false;
    }
    await limpiarPorId(id);
    await Notifications.scheduleNotificationAsync({
      ...(id ? { identifier: id } : {}),
      content: {
        title: titulo,
        body: cuerpo,
        data,
        sound: 'default',
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

export async function notificarUnaVez({ clave, id, titulo, cuerpo, data = {} }) {
  if (!esCompatible || !clave) {
    return false;
  }
  try {
    const raw = await AsyncStorage.getItem(CLAVE_UNAS_VECES);
    const registro = raw ? JSON.parse(raw) : {};
    if (registro[clave]) {
      return false;
    }
    const enviada = await notificarAhora({ id, titulo, cuerpo, data });
    if (!enviada) {
      return false;
    }
    const entradas = Object.entries({ ...registro, [clave]: Date.now() })
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 60);
    await AsyncStorage.setItem(CLAVE_UNAS_VECES, JSON.stringify(Object.fromEntries(entradas)));
    return true;
  } catch {
    return false;
  }
}

export async function programarTemporizador({
  id,
  titulo,
  cuerpo,
  segundos,
  data = {},
  ignorarPreferencia = false,
}) {
  if (!esCompatible || !segundos || segundos <= 0) {
    return false;
  }
  try {
    if (!ignorarPreferencia) {
      const prefs = await obtenerPreferenciasNotificaciones();
      if (!prefs.activas) {
        return false;
      }
    }
    const permitido = await inicializarNotificaciones({ solicitarPermiso: false });
    if (!permitido) {
      return false;
    }
    await limpiarPorId(id);
    await Notifications.scheduleNotificationAsync({
      ...(id ? { identifier: id } : {}),
      content: {
        title: titulo,
        body: cuerpo,
        data,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(segundos)),
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: CANAL_GENERAL } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function programarRecordatorioDiario({
  id,
  titulo,
  cuerpo,
  hora,
  minuto = 0,
  data = {},
}) {
  if (!esCompatible) {
    return false;
  }
  try {
    const permitido = await inicializarNotificaciones({ solicitarPermiso: false });
    if (!permitido) {
      return false;
    }
    await limpiarPorId(id);
    await Notifications.scheduleNotificationAsync({
      ...(id ? { identifier: id } : {}),
      content: {
        title: titulo,
        body: cuerpo,
        data,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: hora,
        minute: minuto,
        ...(Platform.OS === 'android' ? { channelId: CANAL_GENERAL } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function programarRecordatorioSemanal({
  id,
  titulo,
  cuerpo,
  diaSemana,
  hora,
  minuto = 0,
  data = {},
}) {
  if (!esCompatible) {
    return false;
  }
  try {
    const permitido = await inicializarNotificaciones({ solicitarPermiso: false });
    if (!permitido) {
      return false;
    }
    await limpiarPorId(id);
    await Notifications.scheduleNotificationAsync({
      ...(id ? { identifier: id } : {}),
      content: {
        title: titulo,
        body: cuerpo,
        data,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: diaSemana,
        hour: hora,
        minute: minuto,
        ...(Platform.OS === 'android' ? { channelId: CANAL_GENERAL } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function programarRecordatoriosFitYav(preferenciasOpcionales) {
  if (!esCompatible) {
    return false;
  }
  const prefs = preferenciasOpcionales || (await obtenerPreferenciasNotificaciones());
  if (!prefs.activas) {
    await cancelarTodasNotificaciones();
    return false;
  }

  const permitido = await inicializarNotificaciones({ solicitarPermiso: false });
  if (!permitido) {
    return false;
  }

  await limpiarPorId('comida-20');
  for (let dia = 1; dia <= 7; dia += 1) {
    await limpiarPorId(`entrenamiento-${dia}`);
  }

  const diarios = [
    {
      id: 'agua-10',
      hora: 10,
      minuto: 0,
      titulo: 'Hora de hidratarte',
      cuerpo: 'Registra un vaso de agua para avanzar en tu meta de hoy.',
      data: { pantalla: 'nutrition_hydration' },
    },
    {
      id: 'agua-14',
      hora: 14,
      minuto: 0,
      titulo: 'Hidratación de la tarde',
      cuerpo: 'No olvides tomar agua y anotarla en FitYav.',
      data: { pantalla: 'nutrition_hydration' },
    },
    {
      id: 'agua-18',
      hora: 18,
      minuto: 0,
      titulo: 'Último empujón de agua',
      cuerpo: 'Revisa cuánto te falta para completar tu hidratación diaria.',
      data: { pantalla: 'nutrition_hydration' },
    },
    {
      id: 'comida-13',
      hora: 13,
      minuto: 0,
      titulo: 'Registra tu almuerzo',
      cuerpo: 'Toma una foto o anota tu comida para controlar tus calorías.',
      data: { pantalla: 'nutrition_hydration' },
    },
    {
      id: 'comida-19-30',
      hora: 19,
      minuto: 30,
      titulo: 'Registra tu cena o snacks',
      cuerpo: 'Cierra el día al tanto de tus calorías y macros.',
      data: { pantalla: 'nutrition_hydration' },
    },
    {
      id: 'diario-noche',
      hora: 21,
      minuto: 0,
      titulo: 'Revisa tu Diario de hoy',
      cuerpo: 'Confirma tus caminatas o recorridos pendientes y mira tus pasos.',
      data: { pantalla: 'diary' },
    },
  ];

  for (const item of diarios) {
    await programarRecordatorioDiario(item);
  }

  for (const dia of prefs.diasEntrenamiento) {
    await programarRecordatorioSemanal({
      id: `entrenamiento-${dia}`,
      diaSemana: dia,
      hora: prefs.horaEntrenamiento,
      minuto: prefs.minutoEntrenamiento,
      titulo: 'Toca entrenar',
      cuerpo: 'Prepara tus mancuernas e inicia tu rutina en FitYav.',
      data: { pantalla: 'strength' },
    });
  }

  await programarRecordatorioSemanal({
    id: 'medidas-semanal',
    diaSemana: 1,
    hora: 9,
    minuto: 0,
    titulo: 'Check-in semanal',
    cuerpo: 'Registra tu peso y medidas corporales para seguir tu progreso.',
    data: { pantalla: 'Profile' },
  });

  return true;
}

export async function cancelarNotificacion(id) {
  await limpiarPorId(id);
}

export async function cancelarTodasNotificaciones() {
  if (!esCompatible) {
    return;
  }
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
}