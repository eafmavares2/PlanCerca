import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_GOALS, GOAL_LIMITS, resolveGoals } from '../data/fitness-sections';
import {
  actualizarPerfil,
  crearMedida,
  eliminarAvatar,
  eliminarMedida,
  obtenerMedidas,
  obtenerPerfil,
  subirAvatar,
} from '../services/api';
import {
  DEFAULT_NOTIF_PREFS,
  guardarPreferenciasNotificaciones,
  inicializarNotificaciones,
  notificarAhora,
  obtenerPreferenciasNotificaciones,
  programarTemporizador,
} from '../utils/notificaciones';

const KG_TO_LB = 2.20462;

const GOALS = [
  { key: 'lose_fat', label: 'Bajar grasa' },
  { key: 'maintain', label: 'Mantener' },
  { key: 'gain_muscle', label: 'Ganar músculo' },
  { key: 'endurance', label: 'Resistencia' },
];

const ACTIVITY_LEVELS = [
  { key: 'sedentary', label: 'Sedentario' },
  { key: 'light', label: 'Ligero' },
  { key: 'moderate', label: 'Moderado' },
  { key: 'active', label: 'Activo' },
  { key: 'athlete', label: 'Atleta' },
];

const SEX_OPTIONS = [
  { key: 'male', label: 'Masculino' },
  { key: 'female', label: 'Femenino' },
  { key: 'other', label: 'Otro' },
];

const BODY_MEASURE_FIELDS = [
  { key: 'chest_cm', label: 'Pecho', suffix: ' cm' },
  { key: 'waist_cm', label: 'Cintura', suffix: ' cm' },
  { key: 'hip_cm', label: 'Cadera', suffix: ' cm' },
  { key: 'arm_cm', label: 'Brazo', suffix: ' cm' },
  { key: 'thigh_cm', label: 'Muslo', suffix: ' cm' },
  { key: 'calf_cm', label: 'Pantorrilla', suffix: ' cm' },
  { key: 'neck_cm', label: 'Cuello', suffix: ' cm' },
];

const GOAL_LABEL = Object.fromEntries(GOALS.map((g) => [g.key, g.label]));
const ACTIVITY_LABEL = Object.fromEntries(ACTIVITY_LEVELS.map((a) => [a.key, a.label]));
const SEX_LABEL = Object.fromEntries(SEX_OPTIONS.map((s) => [s.key, s.label]));

const WEEKDAY_CHIPS = [
  { key: 2, label: 'L' },
  { key: 3, label: 'M' },
  { key: 4, label: 'M' },
  { key: 5, label: 'J' },
  { key: 6, label: 'V' },
  { key: 7, label: 'S' },
  { key: 1, label: 'D' },
];

const formatHourMin = (hora, minuto) =>
  `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;

const parseDecimal = (text) => {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (!clean) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : NaN;
};

const parseInteger = (text) => {
  const clean = String(text ?? '').trim();
  if (!clean) return null;
  if (!/^\d+$/.test(clean)) return NaN;
  return Number(clean);
};

const toUnitValue = (weightKg, unit) => {
  if (weightKg == null) return null;
  const num = Number(weightKg);
  if (!Number.isFinite(num)) return null;
  return unit === 'lb' ? num * KG_TO_LB : num;
};

const formatWeight = (weightKg, unit) => {
  const val = toUnitValue(weightKg, unit);
  return val == null ? '—' : `${val.toFixed(1)} ${unit}`;
};

const formatSignedDelta = (deltaKg, unit) => {
  const val = toUnitValue(deltaKg, unit);
  if (val == null) return null;
  if (Math.abs(val) < 0.05) return `0.0 ${unit} vs anterior`;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)} ${unit} vs anterior`;
};

const formatDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatShortDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
};

const formatBirthDate = (dateStr) => {
  if (!dateStr) return '—';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const getInitials = (name, username) => {
  const source = String(name || username || 'FY').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'FY';
};

const getBmiColor = (label) => {
  if (label === 'Normal') return '#00E676';
  if (label === 'Bajo peso') return '#4FC3F7';
  if (label === 'Sobrepeso') return '#FFB74D';
  return '#FF8A80';
};

export default function ProfileScreen({ navigation, session, onLogout, onUserUpdated }) {
  const fallbackEmail = session?.user?.email || '';
  const fallbackName =
    session?.user?.name ||
    session?.user?.user_metadata?.full_name ||
    fallbackEmail.split('@')[0] ||
    'deportista';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [email, setEmail] = useState(fallbackEmail);
  const [profile, setProfile] = useState(null);
  const [latest, setLatest] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [history, setHistory] = useState([]);

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [measureModalVisible, setMeasureModalVisible] = useState(false);

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    username: '',
    bio: '',
    birth_date: '',
    height_cm: '',
    target_weight: '',
    sex: '',
    goal: 'maintain',
    activity_level: 'moderate',
    weight_unit: 'kg',
    daily_step_goal: String(DEFAULT_GOALS.steps),
    daily_water_goal_ml: String(DEFAULT_GOALS.waterMl),
    daily_active_minutes_goal: String(DEFAULT_GOALS.activeMinutes),
  });

  const [measureForm, setMeasureForm] = useState({
    weight: '',
    body_fat_pct: '',
    muscle_mass_kg: '',
    chest_cm: '',
    waist_cm: '',
    hip_cm: '',
    arm_cm: '',
    thigh_cm: '',
    calf_cm: '',
    neck_cm: '',
    notes: '',
  });

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

  const unit = profile?.weight_unit || 'kg';
  const dailyGoals = useMemo(() => resolveGoals(profile), [profile]);
  const [notifPrefs, setNotifPrefs] = useState(DEFAULT_NOTIF_PREFS);
  const [updatingNotifs, setUpdatingNotifs] = useState(false);

  useEffect(() => {
    obtenerPreferenciasNotificaciones().then(setNotifPrefs).catch(() => {});
  }, []);

  const aplicarCambioNotif = async (cambios) => {
    if (updatingNotifs) return;
    setUpdatingNotifs(true);
    try {
      if (cambios.activas === true) {
        const permitido = await inicializarNotificaciones({ solicitarPermiso: true });
        if (!permitido) {
          Alert.alert(
            'Permiso requerido',
            'Activa las notificaciones de FitYav en los ajustes de tu teléfono.'
          );
          return;
        }
      }
      const guardadas = await guardarPreferenciasNotificaciones(cambios);
      setNotifPrefs(guardadas);
    } finally {
      setUpdatingNotifs(false);
    }
  };

  const toggleDiaEntrenamiento = (dia) => {
    const existe = notifPrefs.diasEntrenamiento.includes(dia);
    const siguientes = existe
      ? notifPrefs.diasEntrenamiento.filter((d) => d !== dia)
      : [...notifPrefs.diasEntrenamiento, dia];
    aplicarCambioNotif({ diasEntrenamiento: siguientes });
  };

  const cambiarHoraEntrenamiento = (deltaMinutos) => {
    const total =
      (notifPrefs.horaEntrenamiento * 60 +
        notifPrefs.minutoEntrenamiento +
        deltaMinutos +
        1440) %
      1440;
    aplicarCambioNotif({
      horaEntrenamiento: Math.floor(total / 60),
      minutoEntrenamiento: total % 60,
    });
  };

  const probarNotificacion = async () => {
    const permitido = await inicializarNotificaciones({ solicitarPermiso: true });
    if (!permitido) {
      Alert.alert(
        'Permiso requerido',
        'Activa las notificaciones de FitYav en los ajustes de tu teléfono.'
      );
      return;
    }
    const ok = await programarTemporizador({
      id: 'prueba-fityav',
      titulo: 'FitYav',
      cuerpo: 'Las notificaciones están funcionando correctamente.',
      segundos: 5,
      data: { pantalla: 'home' },
      ignorarPreferencia: true,
    });
    if (ok) {
      Alert.alert(
        'Prueba programada',
        'Minimiza la app: recibirás un aviso en 5 segundos.'
      );
    }
  };

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setLoading(true);
        setLoadError('');
      }
      const [profileRes, listRes] = await Promise.all([
        obtenerPerfil(),
        obtenerMedidas(30),
      ]);
      const data = profileRes?.data || {};
      setEmail(data.email || fallbackEmail);
      setProfile(data.profile || null);
      setLatest(data.latest_measurement || null);
      setMetrics(data.metrics || null);
      setHistory(listRes?.data || []);
      setLoadError('');
    } catch (error) {
      const msg = error.message || 'No se pudo cargar tu perfil.';
      if (!silent) {
        setLoadError(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [fallbackEmail]);

  useEffect(() => {
    loadAll({ silent: false });
  }, [loadAll]);

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadAll({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadAll]);

  const pickAndUploadAvatar = async (source) => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Permiso necesario',
            'Activa el permiso de cámara para tomar tu foto de perfil.'
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Permiso necesario',
            'Activa el permiso de galería para elegir una foto de perfil.'
          );
          return;
        }
      }

      const pickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      };

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(pickerOptions)
          : await ImagePicker.launchImageLibraryAsync(pickerOptions);

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        Alert.alert('Imagen muy pesada', 'Elige una foto menor a 5 MB.');
        return;
      }

      setUploadingAvatar(true);
      const response = await subirAvatar(asset);
      const newUrl = response?.data?.avatar_url || null;

      setAvatarFailed(false);
      setProfile((prev) => (prev ? { ...prev, avatar_url: newUrl } : prev));
      if (onUserUpdated) {
        await onUserUpdated({ avatar_url: newUrl });
      }
    } catch (error) {
      Alert.alert('No se pudo subir', error.message || 'Intenta nuevamente.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      await eliminarAvatar();
      setAvatarFailed(false);
      setProfile((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      if (onUserUpdated) {
        await onUserUpdated({ avatar_url: null });
      }
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo eliminar la foto.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAvatarPress = () => {
    if (uploadingAvatar) return;
    const options = [
      { text: 'Elegir de la galería', onPress: () => pickAndUploadAvatar('gallery') },
      { text: 'Tomar foto', onPress: () => pickAndUploadAvatar('camera') },
    ];
    if (profile?.avatar_url) {
      options.push({
        text: 'Eliminar foto',
        style: 'destructive',
        onPress: handleRemoveAvatar,
      });
    }
    options.push({ text: 'Cancelar', style: 'cancel' });
    Alert.alert('Foto de perfil', '¿Qué deseas hacer?', options);
  };

  const openEditProfile = () => {
    const activeUnit = profile?.weight_unit || 'kg';
    const rawTargetKg = profile?.target_weight_kg;
    const formattedTarget =
      rawTargetKg != null
        ? activeUnit === 'lb'
          ? (Number(rawTargetKg) * KG_TO_LB).toFixed(1)
          : String(Number(rawTargetKg))
        : '';
    const currentGoals = resolveGoals(profile);

    setProfileForm({
      full_name: profile?.full_name || fallbackName || '',
      username: profile?.username || '',
      bio: profile?.bio || '',
      birth_date: profile?.birth_date ? String(profile.birth_date).slice(0, 10) : '',
      height_cm: profile?.height_cm != null ? String(Number(profile.height_cm)) : '',
      target_weight: formattedTarget,
      sex: profile?.sex || '',
      goal: profile?.goal || 'maintain',
      activity_level: profile?.activity_level || 'moderate',
      weight_unit: activeUnit,
      daily_step_goal: String(currentGoals.steps),
      daily_water_goal_ml: String(currentGoals.waterMl),
      daily_active_minutes_goal: String(currentGoals.activeMinutes),
    });
    setEditModalVisible(true);
  };

  const handleUnitToggle = (nextUnit) => {
    setProfileForm((prev) => {
      if (prev.weight_unit === nextUnit) return prev;
      const parsed = parseDecimal(prev.target_weight);
      let converted = prev.target_weight;
      if (parsed != null && !Number.isNaN(parsed) && parsed > 0) {
        const nextVal = nextUnit === 'lb' ? parsed * KG_TO_LB : parsed / KG_TO_LB;
        converted = nextVal.toFixed(1);
      }
      return { ...prev, weight_unit: nextUnit, target_weight: converted };
    });
  };

  const handleSaveProfile = async () => {
    const trimmedName = profileForm.full_name.trim();
    if (trimmedName.length < 2) {
      Alert.alert('Nombre requerido', 'Ingresa un nombre de al menos 2 caracteres.');
      return;
    }

    const birthDateClean = profileForm.birth_date.trim();
    if (birthDateClean && !/^\d{4}-\d{2}-\d{2}$/.test(birthDateClean)) {
      Alert.alert('Fecha inválida', 'Usa el formato AAAA-MM-DD (ejemplo: 2003-05-14).');
      return;
    }

    const heightVal = parseDecimal(profileForm.height_cm);
    if (Number.isNaN(heightVal) || (heightVal !== null && (heightVal < 80 || heightVal > 250))) {
      Alert.alert('Estatura inválida', 'Ingresa un valor en cm entre 80 y 250.');
      return;
    }

    const rawTarget = parseDecimal(profileForm.target_weight);
    if (Number.isNaN(rawTarget)) {
      Alert.alert('Peso objetivo inválido', 'Ingresa un número válido para tu peso objetivo.');
      return;
    }

    let targetWeightKg = null;
    if (rawTarget !== null) {
      targetWeightKg =
        profileForm.weight_unit === 'lb'
          ? Number((rawTarget / KG_TO_LB).toFixed(2))
          : Number(rawTarget.toFixed(2));
      if (targetWeightKg < 25 || targetWeightKg > 350) {
        Alert.alert(
          'Peso objetivo fuera de rango',
          `Debe estar entre ${profileForm.weight_unit === 'lb' ? '55 y 771 lb' : '25 y 350 kg'}.`
        );
        return;
      }
    }

    const stepsGoal = parseInteger(profileForm.daily_step_goal);
    if (
      stepsGoal == null ||
      Number.isNaN(stepsGoal) ||
      stepsGoal < GOAL_LIMITS.steps.min ||
      stepsGoal > GOAL_LIMITS.steps.max
    ) {
      Alert.alert(
        'Meta de pasos inválida',
        `Ingresa un número entero entre ${GOAL_LIMITS.steps.min} y ${GOAL_LIMITS.steps.max}.`
      );
      return;
    }

    const waterGoal = parseInteger(profileForm.daily_water_goal_ml);
    if (
      waterGoal == null ||
      Number.isNaN(waterGoal) ||
      waterGoal < GOAL_LIMITS.waterMl.min ||
      waterGoal > GOAL_LIMITS.waterMl.max
    ) {
      Alert.alert(
        'Meta de agua inválida',
        `Ingresa un número entero entre ${GOAL_LIMITS.waterMl.min} y ${GOAL_LIMITS.waterMl.max} ml.`
      );
      return;
    }

    const activeGoal = parseInteger(profileForm.daily_active_minutes_goal);
    if (
      activeGoal == null ||
      Number.isNaN(activeGoal) ||
      activeGoal < GOAL_LIMITS.activeMinutes.min ||
      activeGoal > GOAL_LIMITS.activeMinutes.max
    ) {
      Alert.alert(
        'Meta de minutos activos inválida',
        `Ingresa un número entero entre ${GOAL_LIMITS.activeMinutes.min} y ${GOAL_LIMITS.activeMinutes.max} min.`
      );
      return;
    }

    setSaving(true);
    try {
      const response = await actualizarPerfil({
        full_name: trimmedName,
        username: profileForm.username.trim().toLowerCase() || null,
        bio: profileForm.bio.trim() || null,
        birth_date: birthDateClean || null,
        height_cm: heightVal,
        target_weight_kg: targetWeightKg,
        sex: profileForm.sex || null,
        goal: profileForm.goal,
        activity_level: profileForm.activity_level,
        weight_unit: profileForm.weight_unit,
        daily_step_goal: stepsGoal,
        daily_water_goal_ml: waterGoal,
        daily_active_minutes_goal: activeGoal,
      });
      const saved = response?.data || {};
      setEditModalVisible(false);
      if (onUserUpdated) {
        await onUserUpdated({ name: saved.full_name || trimmedName });
      }
      await loadAll({ silent: true });
    } catch (error) {
      Alert.alert('No se pudo guardar', error.message || 'Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const openNewMeasurement = () => {
    setMeasureForm({
      weight: '',
      body_fat_pct: '',
      muscle_mass_kg: '',
      chest_cm: '',
      waist_cm: '',
      hip_cm: '',
      arm_cm: '',
      thigh_cm: '',
      calf_cm: '',
      neck_cm: '',
      notes: '',
    });
    setMeasureModalVisible(true);
  };

  const handleSaveMeasurement = async () => {
    const rawWeight = parseDecimal(measureForm.weight);
    if (rawWeight == null || Number.isNaN(rawWeight) || rawWeight <= 0) {
      Alert.alert('Peso requerido', `Ingresa tu peso actual en ${unit}.`);
      return;
    }

    const weightKg =
      unit === 'lb'
        ? Number((rawWeight / KG_TO_LB).toFixed(2))
        : Number(rawWeight.toFixed(2));

    if (weightKg < 20 || weightKg > 400) {
      Alert.alert(
        'Peso fuera de rango',
        `Ingresa un valor entre ${unit === 'lb' ? '44 y 881 lb' : '20 y 400 kg'}.`
      );
      return;
    }

    const payload = {
      weight_kg: weightKg,
      notes: measureForm.notes.trim(),
    };

    const rawMuscle = parseDecimal(measureForm.muscle_mass_kg);
    if (Number.isNaN(rawMuscle)) {
      Alert.alert('Dato inválido', 'La masa muscular debe ser un número válido.');
      return;
    }
    if (rawMuscle != null) {
      payload.muscle_mass_kg =
        unit === 'lb'
          ? Number((rawMuscle / KG_TO_LB).toFixed(2))
          : Number(rawMuscle.toFixed(2));
    }

    const optionalFields = ['body_fat_pct', ...BODY_MEASURE_FIELDS.map((f) => f.key)];
    for (const key of optionalFields) {
      const val = parseDecimal(measureForm[key]);
      if (Number.isNaN(val)) {
        Alert.alert('Dato inválido', 'Revisa que todas las medidas sean números válidos.');
        return;
      }
      if (val != null) payload[key] = val;
    }

    setSaving(true);
    try {
      await crearMedida(payload);
      setMeasureModalVisible(false);
      await loadAll({ silent: true });
      notificarAhora({
        id: 'medida-guardada',
        titulo: 'Medición registrada',
        cuerpo: `Peso guardado: ${formatWeight(weightKg, unit)}.`,
        data: { pantalla: 'Profile' },
      }).catch(() => {});
    } catch (error) {
      Alert.alert('No se pudo registrar', error.message || 'Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (id) => {
    Alert.alert(
      'Eliminar registro',
      '¿Seguro que quieres borrar esta medición del historial?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await eliminarMedida(id);
              await loadAll({ silent: true });
            } catch (error) {
              Alert.alert('Error', error.message || 'No se pudo eliminar.');
            }
          },
        },
      ]
    );
  };

  const confirmLogout = () => {
    const performLogout = async () => {
      if (loggingOut) return;
      setLoggingOut(true);
      try {
        await onLogout?.();
      } catch (error) {
        console.error('No se pudo completar el cierre de sesión:', error);
      } finally {
        setLoggingOut(false);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('¿Seguro que deseas salir de tu cuenta en FitYav?')) {
        void performLogout();
      }
      return;
    }

    Alert.alert(
      'Cerrar sesión',
      '¿Seguro que deseas salir de tu cuenta en FitYav?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Salir',
          style: 'destructive',
          onPress: () => void performLogout(),
        },
      ]
    );
  };

  const openPlanRecalculation = () => {
    navigation.navigate('Home', { openOnboarding: true });
  };

  const chartPoints = useMemo(() => {
    if (history.length < 2) return [];
    const slice = [...history].slice(0, 8).reverse();
    const values = slice.map((item) => toUnitValue(item.weight_kg, unit) || 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;

    return slice.map((item, idx) => {
      const val = values[idx];
      const heightPct = span < 0.05 ? 65 : 26 + ((val - min) / span) * 74;
      return {
        id: item.id,
        value: val,
        label: formatShortDate(item.recorded_at),
        heightPct,
        isLatest: idx === slice.length - 1,
      };
    });
  }, [history, unit]);

  const displayName = profile?.full_name || fallbackName;
  const deltaText = formatSignedDelta(metrics?.weight_delta_kg, unit);
  const bmi = metrics?.bmi;
  const distanceToGoalKg = metrics?.distance_to_goal_kg;
  const goalDistanceText = useMemo(() => {
    if (distanceToGoalKg == null) return null;
    const val = toUnitValue(distanceToGoalKg, unit);
    if (val == null) return null;
    if (Math.abs(val) < 0.1) return 'En tu meta';
    const prefix = val > 0 ? 'Faltan -' : 'Por debajo ';
    return `${prefix}${Math.abs(val).toFixed(1)} ${unit}`;
  }, [distanceToGoalKg, unit]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Volver"
          >
            <Ionicons name="arrow-back" size={20} color="#FFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Mi perfil</Text>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={openEditProfile}
            disabled={loading || Boolean(loadError)}
            accessibilityRole="button"
            accessibilityLabel="Editar perfil"
          >
            <Ionicons name="create-outline" size={20} color="#00E676" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#00E676" />
            <Text style={styles.mutedText}>Cargando tu perfil...</Text>
          </View>
        ) : loadError ? (
          <View style={styles.centerBox}>
            <Ionicons name="cloud-offline-outline" size={44} color="#FF8A80" />
            <Text style={styles.errorTitle}>No se pudo cargar el perfil</Text>
            <Text style={styles.errorText}>{loadError}</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={() => loadAll({ silent: false })}>
              <Text style={styles.primaryButtonText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handlePullRefresh}
                tintColor="#00E676"
                colors={['#00E676']}
              />
            }
          >
            {/* Identidad */}
            <View style={styles.card}>
              <View style={styles.profileTop}>
                <TouchableOpacity
                  style={styles.avatarWrapper}
                  onPress={handleAvatarPress}
                  disabled={uploadingAvatar}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Cambiar foto de perfil"
                >
                  <View style={styles.avatar}>
                    {profile?.avatar_url && !avatarFailed ? (
                      <Image
                        source={{ uri: profile.avatar_url }}
                        style={styles.avatarImage}
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : (
                      <Text style={styles.avatarText}>
                        {getInitials(displayName, profile?.username)}
                      </Text>
                    )}
                    {uploadingAvatar ? (
                      <View style={styles.avatarLoadingOverlay}>
                        <ActivityIndicator size="small" color="#00E676" />
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.cameraBadge}>
                    <Ionicons name="camera" size={12} color="#121212" />
                  </View>
                </TouchableOpacity>

                <View style={styles.identityText}>
                  <Text style={styles.nameText} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={styles.usernameText} numberOfLines={1}>
                    {profile?.username ? `@${profile.username}` : email}
                  </Text>
                  {profile?.username && email ? (
                    <Text style={styles.emailSub} numberOfLines={1}>
                      {email}
                    </Text>
                  ) : null}
                </View>
              </View>

              {profile?.bio ? <Text style={styles.bioText}>{profile.bio}</Text> : null}

              <View style={styles.badgeRow}>
                <View style={styles.badgeGreen}>
                  <Text style={styles.badgeGreenText}>
                    {GOAL_LABEL[profile?.goal] || 'Mantener'}
                  </Text>
                </View>
                <View style={styles.badgeDark}>
                  <Text style={styles.badgeDarkText}>
                    {ACTIVITY_LABEL[profile?.activity_level] || 'Moderado'}
                  </Text>
                </View>
                {metrics?.age != null ? (
                  <View style={styles.badgeDark}>
                    <Text style={styles.badgeDarkText}>{metrics.age} años</Text>
                  </View>
                ) : null}
                {profile?.sex ? (
                  <View style={styles.badgeDark}>
                    <Text style={styles.badgeDarkText}>{SEX_LABEL[profile.sex]}</Text>
                  </View>
                ) : null}
              </View>

              <TouchableOpacity style={styles.secondaryButton} onPress={openEditProfile}>
                <Ionicons name="person-outline" size={16} color="#FFF" />
                <Text style={styles.secondaryButtonText}>Personalizar perfil</Text>
              </TouchableOpacity>
            </View>

            {/* Resumen corporal */}
            <Text style={styles.sectionTitle}>Datos corporales</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>PESO ACTUAL</Text>
                <Text style={styles.statValue}>{formatWeight(latest?.weight_kg, unit)}</Text>
                {deltaText ? <Text style={styles.statHint}>{deltaText}</Text> : null}
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>ESTATURA</Text>
                <Text style={styles.statValue}>
                  {profile?.height_cm != null ? `${Number(profile.height_cm).toFixed(0)} cm` : '—'}
                </Text>
                <Text style={styles.statHint}>
                  Nac.: {formatBirthDate(profile?.birth_date)}
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>IMC</Text>
                <Text style={styles.statValue}>{bmi ? bmi.value.toFixed(1) : '—'}</Text>
                {bmi ? (
                  <Text style={[styles.statHint, { color: getBmiColor(bmi.label), fontWeight: '700' }]}>
                    {bmi.label}
                  </Text>
                ) : (
                  <Text style={styles.statHint}>Requiere peso y estatura</Text>
                )}
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statLabel}>PESO OBJETIVO</Text>
                <Text style={styles.statValue}>
                  {formatWeight(profile?.target_weight_kg, unit)}
                </Text>
                <Text style={styles.statHint}>
                  {goalDistanceText || 'Configúralo en tu perfil'}
                </Text>
              </View>
            </View>

            {/* Composición y metabolismo */}
            <View style={styles.card}>
              <View style={styles.miniMetricsRow}>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>% Grasa</Text>
                  <Text style={styles.miniValue}>
                    {latest?.body_fat_pct != null
                      ? `${Number(latest.body_fat_pct).toFixed(1)}%`
                      : '—'}
                  </Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>Músculo</Text>
                  <Text style={styles.miniValue}>
                    {formatWeight(latest?.muscle_mass_kg, unit)}
                  </Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>TMB / Mant.</Text>
                  <Text style={styles.miniValue}>
                    {metrics?.bmr && metrics?.tdee ? `${metrics.tdee} kcal` : '—'}
                  </Text>
                </View>
              </View>
              {metrics?.bmr && metrics?.tdee ? (
                <Text style={styles.footNote}>
                  Metabolismo basal estimado: {metrics.bmr} kcal/día · Mantenimiento ({ACTIVITY_LABEL[profile?.activity_level] || 'Moderado'}): {metrics.tdee} kcal/día.
                </Text>
              ) : (
                <Text style={styles.footNote}>
                  Completa peso, estatura, fecha de nacimiento y sexo (masculino o femenino) para calcular tu gasto energético estimado.
                </Text>
              )}
            </View>

            {/* Metas diarias conectadas al Dashboard */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitleNoMargin}>Metas diarias</Text>
              <TouchableOpacity style={styles.editInlineBtn} onPress={openPlanRecalculation}>
                <Text style={styles.editInlineBtnText}>Recalcular plan</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.card}>
              <View style={styles.miniMetricsRow}>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>Pasos</Text>
                  <Text style={styles.miniValue}>{dailyGoals.steps}</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>Agua</Text>
                  <Text style={styles.miniValue}>{dailyGoals.waterMl} ml</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniLabel}>Activos</Text>
                  <Text style={styles.miniValue}>{dailyGoals.activeMinutes} min</Text>
                </View>
              </View>
              <Text style={styles.footNote}>
                Estas metas se sincronizan con Inicio, Cardio, Diario y Nutrición y Agua.
              </Text>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitleNoMargin}>Notificaciones</Text>
              <TouchableOpacity style={styles.editInlineBtn} onPress={probarNotificacion}>
                <Text style={styles.editInlineBtnText}>Probar (5s)</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.card}>
              <View style={styles.notifSwitchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.notifTitle}>Recordatorios activos</Text>
                  <Text style={styles.notifSub}>
                    Agua, comidas, Diario, metas diarias y descanso de series.
                  </Text>
                </View>
                <Switch
                  value={notifPrefs.activas}
                  disabled={updatingNotifs}
                  onValueChange={(val) => aplicarCambioNotif({ activas: val })}
                  trackColor={{ false: '#333', true: '#173326' }}
                  thumbColor={notifPrefs.activas ? '#00E676' : '#888'}
                />
              </View>

              {notifPrefs.activas ? (
                <>
                  <Text style={styles.notifLabel}>Días de entrenamiento</Text>
                  <View style={styles.dayChipRow}>
                    {WEEKDAY_CHIPS.map((d) => {
                      const active = notifPrefs.diasEntrenamiento.includes(d.key);
                      return (
                        <TouchableOpacity
                          key={d.key}
                          style={[styles.dayChip, active && styles.dayChipActive]}
                          onPress={() => toggleDiaEntrenamiento(d.key)}
                        >
                          <Text
                            style={[
                              styles.dayChipText,
                              active && styles.dayChipTextActive,
                            ]}
                          >
                            {d.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.timeStepperRow}>
                    <Text style={styles.notifLabelNoMargin}>Hora de entreno</Text>
                    <View style={styles.timeControls}>
                      <TouchableOpacity
                        style={styles.timeStepBtn}
                        onPress={() => cambiarHoraEntrenamiento(-30)}
                      >
                        <Ionicons name="remove" size={16} color="#FFF" />
                      </TouchableOpacity>
                      <Text style={styles.timeValue}>
                        {formatHourMin(
                          notifPrefs.horaEntrenamiento,
                          notifPrefs.minutoEntrenamiento
                        )}
                      </Text>
                      <TouchableOpacity
                        style={styles.timeStepBtn}
                        onPress={() => cambiarHoraEntrenamiento(30)}
                      >
                        <Ionicons name="add" size={16} color="#FFF" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <Text style={styles.footNote}>
                    Fijos: agua (10:00, 14:00, 18:00) · comidas (13:00, 19:30) · Diario (21:00) · medidas (Dom 09:00).
                  </Text>
                </>
              ) : (
                <Text style={styles.footNote}>
                  Las notificaciones están pausadas en este dispositivo.
                </Text>
              )}
            </View>

            {/* Evolución de peso */}
            {chartPoints.length >= 2 ? (
              <>
                <Text style={styles.sectionTitle}>Evolución de peso ({unit})</Text>
                <View style={styles.card}>
                  <View style={styles.chartRow}>
                    {chartPoints.map((pt) => (
                      <View key={pt.id} style={styles.chartBarCol}>
                        <Text style={[styles.chartValue, pt.isLatest && styles.chartValueLatest]}>
                          {pt.value.toFixed(1)}
                        </Text>
                        <View style={styles.chartTrack}>
                          <View
                            style={[
                              styles.chartBar,
                              { height: `${pt.heightPct}%` },
                              pt.isLatest && styles.chartBarLatest,
                            ]}
                          />
                        </View>
                        <Text style={styles.chartDate} numberOfLines={1}>
                          {pt.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </>
            ) : null}

            {/* Medidas corporales */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitleNoMargin}>Medidas corporales</Text>
              <TouchableOpacity style={styles.addBtn} onPress={openNewMeasurement}>
                <Ionicons name="add" size={16} color="#121212" />
                <Text style={styles.addBtnText}>Registrar</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.card}>
              <View style={styles.measuresGrid}>
                {BODY_MEASURE_FIELDS.map((m) => {
                  const val = latest?.[m.key];
                  return (
                    <View key={m.key} style={styles.measureCell}>
                      <Text style={styles.measureLabel}>{m.label}</Text>
                      <Text style={styles.measureValue}>
                        {val != null ? `${Number(val).toFixed(1)}${m.suffix}` : '—'}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text style={styles.footNote}>
                {latest
                  ? `Último registro: ${formatDate(latest.recorded_at)}`
                  : 'Aún no registras medidas. Toca "+ Registrar" para guardar tu peso y medidas.'}
              </Text>
            </View>

            {/* Historial */}
            <Text style={styles.sectionTitle}>Historial reciente</Text>
            <View style={styles.card}>
              {history.length === 0 ? (
                <Text style={styles.mutedText}>Todavía no hay mediciones guardadas.</Text>
              ) : (
                history.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[styles.historyRow, idx > 0 && styles.historyDivider]}
                  >
                    <View style={styles.historyInfo}>
                      <Text style={styles.historyWeight}>
                        {formatWeight(item.weight_kg, unit)}
                        {item.body_fat_pct != null ? `  ·  ${item.body_fat_pct}% grasa` : ''}
                        {item.waist_cm != null ? `  ·  Cintura ${item.waist_cm} cm` : ''}
                      </Text>
                      <Text style={styles.historyMeta}>
                        {formatDate(item.recorded_at)}
                        {item.notes ? `  ·  ${item.notes}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => confirmDelete(item.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="trash-outline" size={18} color="#FF8A80" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* Cerrar sesión */}
            <TouchableOpacity
              style={[styles.logoutBtn, loggingOut && { opacity: 0.6 }]}
              onPress={confirmLogout}
              disabled={loggingOut}
            >
              {loggingOut ? (
                <ActivityIndicator size="small" color="#FF8A80" />
              ) : (
                <Ionicons name="log-out-outline" size={18} color="#FF8A80" />
              )}
              <Text style={styles.logoutBtnText}>
                {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      {/* Modal: Editar perfil y metas diarias */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Personalizar perfil</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={22} color="#AAA" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>Nombre completo *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. Joel Arias"
                placeholderTextColor="#666"
                value={profileForm.full_name}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, full_name: v }))}
              />

              <Text style={styles.inputLabel}>Alias de usuario (opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. joel_fit"
                placeholderTextColor="#666"
                autoCapitalize="none"
                value={profileForm.username}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, username: v }))}
              />

              <Text style={styles.inputLabel}>Bio o meta personal (opcional)</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                placeholder="Ej. Entrenando fuerza en casa y mejorando resistencia"
                placeholderTextColor="#666"
                multiline
                maxLength={200}
                value={profileForm.bio}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, bio: v }))}
              />

              <Text style={styles.inputLabel}>Fecha de nacimiento (AAAA-MM-DD)</Text>
              <TextInput
                style={styles.input}
                placeholder="2003-05-14"
                placeholderTextColor="#666"
                value={profileForm.birth_date}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, birth_date: v }))}
              />

              <Text style={styles.inputLabel}>Unidad de peso</Text>
              <View style={styles.chipRow}>
                {['kg', 'lb'].map((u) => (
                  <TouchableOpacity
                    key={u}
                    style={[styles.chip, profileForm.weight_unit === u && styles.chipActive]}
                    onPress={() => handleUnitToggle(u)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        profileForm.weight_unit === u && styles.chipTextActive,
                      ]}
                    >
                      {u.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.doubleInputRow}>
                <View style={styles.halfInput}>
                  <Text style={styles.inputLabel}>Estatura (cm)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="175"
                    placeholderTextColor="#666"
                    keyboardType="decimal-pad"
                    value={profileForm.height_cm}
                    onChangeText={(v) => setProfileForm((p) => ({ ...p, height_cm: v }))}
                  />
                </View>
                <View style={styles.halfInput}>
                  <Text style={styles.inputLabel}>
                    Peso objetivo ({profileForm.weight_unit})
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder={profileForm.weight_unit === 'kg' ? '70.0' : '154.0'}
                    placeholderTextColor="#666"
                    keyboardType="decimal-pad"
                    value={profileForm.target_weight}
                    onChangeText={(v) => setProfileForm((p) => ({ ...p, target_weight: v }))}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Sexo</Text>
              <View style={styles.chipRow}>
                {SEX_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.chip, profileForm.sex === opt.key && styles.chipActive]}
                    onPress={() => setProfileForm((p) => ({ ...p, sex: opt.key }))}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        profileForm.sex === opt.key && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Objetivo</Text>
              <View style={styles.chipRow}>
                {GOALS.map((g) => (
                  <TouchableOpacity
                    key={g.key}
                    style={[styles.chip, profileForm.goal === g.key && styles.chipActive]}
                    onPress={() => setProfileForm((p) => ({ ...p, goal: g.key }))}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        profileForm.goal === g.key && styles.chipTextActive,
                      ]}
                    >
                      {g.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Nivel de actividad</Text>
              <View style={styles.chipRow}>
                {ACTIVITY_LEVELS.map((a) => (
                  <TouchableOpacity
                    key={a.key}
                    style={[
                      styles.chip,
                      profileForm.activity_level === a.key && styles.chipActive,
                    ]}
                    onPress={() => setProfileForm((p) => ({ ...p, activity_level: a.key }))}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        profileForm.activity_level === a.key && styles.chipTextActive,
                      ]}
                    >
                      {a.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButtonModal, saving && styles.disabledBtn]}
                onPress={handleSaveProfile}
                disabled={saving}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? 'Guardando...' : 'Guardar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Registrar nueva medición */}
      <Modal visible={measureModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nueva medición</Text>
              <TouchableOpacity onPress={() => setMeasureModalVisible(false)}>
                <Ionicons name="close" size={22} color="#AAA" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>Peso ({unit}) *</Text>
              <TextInput
                style={styles.input}
                placeholder={
                  latest?.weight_kg != null
                    ? `Último: ${formatWeight(latest.weight_kg, unit)}`
                    : unit === 'kg'
                    ? '72.5'
                    : '160.0'
                }
                placeholderTextColor="#666"
                keyboardType="decimal-pad"
                value={measureForm.weight}
                onChangeText={(v) => setMeasureForm((p) => ({ ...p, weight: v }))}
              />

              <View style={styles.doubleInputRow}>
                <View style={styles.halfInput}>
                  <Text style={styles.inputLabel}>% Grasa</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Opcional"
                    placeholderTextColor="#666"
                    keyboardType="decimal-pad"
                    value={measureForm.body_fat_pct}
                    onChangeText={(v) => setMeasureForm((p) => ({ ...p, body_fat_pct: v }))}
                  />
                </View>
                <View style={styles.halfInput}>
                  <Text style={styles.inputLabel}>Músculo ({unit})</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Opcional"
                    placeholderTextColor="#666"
                    keyboardType="decimal-pad"
                    value={measureForm.muscle_mass_kg}
                    onChangeText={(v) => setMeasureForm((p) => ({ ...p, muscle_mass_kg: v }))}
                  />
                </View>
              </View>

              <Text style={styles.modalSubheading}>Medidas en cm (opcionales)</Text>
              <View style={styles.measuresInputGrid}>
                {BODY_MEASURE_FIELDS.map((m) => (
                  <View key={m.key} style={styles.halfInput}>
                    <Text style={styles.inputLabel}>{m.label} (cm)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="—"
                      placeholderTextColor="#666"
                      keyboardType="decimal-pad"
                      value={measureForm[m.key]}
                      onChangeText={(v) => setMeasureForm((p) => ({ ...p, [m.key]: v }))}
                    />
                  </View>
                ))}
              </View>

              <Text style={styles.inputLabel}>Nota (opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. En ayunas"
                placeholderTextColor="#666"
                maxLength={300}
                value={measureForm.notes}
                onChangeText={(v) => setMeasureForm((p) => ({ ...p, notes: v }))}
              />
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setMeasureModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButtonModal, saving && styles.disabledBtn]}
                onPress={handleSaveMeasurement}
                disabled={saving}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? 'Guardando...' : 'Registrar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121212' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  mutedText: { color: '#AAA', fontSize: 13 },
  errorTitle: { color: '#FFF', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorText: { color: '#FF8A80', fontSize: 13, textAlign: 'center' },
  scrollContent: { paddingBottom: 32 },

  card: {
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrapper: { position: 'relative' },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#173326',
    borderWidth: 1.5,
    borderColor: '#00E676',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#00E676',
    borderWidth: 2,
    borderColor: '#1C1C1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#00E676', fontSize: 22, fontWeight: '800' },
  identityText: { flex: 1 },
  nameText: { color: '#FFF', fontSize: 20, fontWeight: '700' },
  usernameText: { color: '#00E676', fontSize: 13, fontWeight: '600', marginTop: 2 },
  emailSub: { color: '#888', fontSize: 12, marginTop: 2 },
  bioText: { color: '#D4D4D4', fontSize: 13, lineHeight: 19, marginTop: 12 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  badgeGreen: {
    backgroundColor: '#173326',
    borderWidth: 1,
    borderColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeGreenText: { color: '#00E676', fontSize: 12, fontWeight: '700' },
  badgeDark: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeDarkText: { color: '#E0E0E0', fontSize: 12, fontWeight: '600' },

  secondaryButton: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2A2A2A',
    borderRadius: 10,
    paddingVertical: 11,
  },
  secondaryButtonText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 6, marginBottom: 10 },
  sectionTitleNoMargin: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
  },
  editInlineBtn: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editInlineBtnText: { color: '#00E676', fontSize: 12, fontWeight: '700' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addBtnText: { color: '#121212', fontSize: 13, fontWeight: '800' },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 14,
  },
  statCard: {
    width: '48.2%',
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 12,
    padding: 14,
  },
  statLabel: { color: '#888', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  statValue: { color: '#FFF', fontSize: 21, fontWeight: '800', marginTop: 5 },
  statHint: { color: '#AAA', fontSize: 11, marginTop: 4 },

  miniMetricsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  miniMetric: { flex: 1 },
  miniLabel: { color: '#888', fontSize: 12 },
  miniValue: { color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 3 },
  footNote: { color: '#888', fontSize: 12, lineHeight: 17, marginTop: 12 },
  notifSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  notifTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  notifSub: { color: '#888', fontSize: 12, marginTop: 2 },
  notifLabel: {
    color: '#CCC',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 14,
    marginBottom: 8,
  },
  notifLabelNoMargin: { color: '#CCC', fontSize: 12, fontWeight: '600' },
  dayChipRow: { flexDirection: 'row', gap: 6 },
  dayChip: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#2A2A2A',
    borderWidth: 1,
    borderColor: '#363636',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipActive: { backgroundColor: '#00E676', borderColor: '#00E676' },
  dayChipText: { color: '#E0E0E0', fontSize: 12, fontWeight: '700' },
  dayChipTextActive: { color: '#121212', fontWeight: '800' },
  timeStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  timeControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#2A2A2A',
    borderWidth: 1,
    borderColor: '#3A3A3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeValue: {
    color: '#00E676',
    fontSize: 16,
    fontWeight: '800',
    minWidth: 50,
    textAlign: 'center',
  },

  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 128,
    gap: 6,
  },
  chartBarCol: { flex: 1, alignItems: 'center', height: '100%' },
  chartValue: { color: '#AAA', fontSize: 10, fontWeight: '600', marginBottom: 4 },
  chartValueLatest: { color: '#00E676', fontWeight: '800' },
  chartTrack: {
    flex: 1,
    width: '72%',
    justifyContent: 'flex-end',
    backgroundColor: '#141414',
    borderRadius: 6,
    overflow: 'hidden',
  },
  chartBar: { width: '100%', backgroundColor: '#2E4A3B', borderRadius: 6 },
  chartBarLatest: { backgroundColor: '#00E676' },
  chartDate: { color: '#888', fontSize: 9, marginTop: 5 },

  measuresGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  measureCell: { width: '33.33%' },
  measureLabel: { color: '#888', fontSize: 12 },
  measureValue: { color: '#FFF', fontSize: 15, fontWeight: '700', marginTop: 2 },

  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 10,
  },
  historyDivider: { borderTopWidth: 1, borderTopColor: '#2A2A2A' },
  historyInfo: { flex: 1 },
  historyWeight: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  historyMeta: { color: '#999', fontSize: 12, marginTop: 2 },

  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#3A1816',
    borderWidth: 1,
    borderColor: '#5C2522',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
  },
  logoutBtnText: { color: '#FF8A80', fontSize: 15, fontWeight: '700' },

  primaryButton: {
    backgroundColor: '#00E676',
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 8,
  },
  primaryButtonText: { color: '#121212', fontSize: 14, fontWeight: '800' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#1C1C1C',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    padding: 18,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  modalSubheading: { color: '#00E676', fontSize: 13, fontWeight: '700', marginTop: 16 },
  inputLabel: { color: '#CCC', fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFF',
    fontSize: 14,
  },
  inputMultiline: { minHeight: 68, textAlignVertical: 'top' },
  doubleInputRow: { flexDirection: 'row', gap: 10 },
  measuresInputGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  halfInput: { width: '48.2%' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: '#00E676' },
  chipText: { color: '#E0E0E0', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#121212', fontWeight: '800' },

  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelButton: {
    flex: 1,
    backgroundColor: '#2A2A2A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelButtonText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  primaryButtonModal: {
    flex: 1,
    backgroundColor: '#00E676',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  disabledBtn: { opacity: 0.6 },
});