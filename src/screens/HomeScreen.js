import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_GOALS,
  HOME_TABS,
  resolveGoals,
} from '../data/fitness-sections';
import OnboardingModal from '../components/OnboardingModal';
import { useStepCounter } from '../hooks/useStepCounter';
import { obtenerDashboard, obtenerMedidas, obtenerPerfil } from '../services/api';
import { COLORS, RADIUS, TEXT_SIZE } from '../theme/theme';
import { getLocalDateString, showAlert } from '../utils/format';
import { buildNutritionTargetsFromProfile } from '../utils/nutritionTargets';
import { computeDailyActivityMetrics } from '../utils/steps';
import {
  notificarUnaVez,
  programarRecordatoriosFitYav,
} from '../utils/notificaciones';

import CardioScreen from './CardioScreen';
import { DiarioScreen } from './DiarioScreen';
import DashboardScreen from './DashboardScreen';
import NutritionHydrationScreen from './NutritionHydrationScreen';
import StrengthScreen from './StrengthScreen';
import WeightScreen from './WeightScreen';
import { requestStartupPermissions } from '../utils/permissions';

const getInitials = (name) => {
  const parts = String(name || 'FY').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'FY';
};

export default function HomeScreen({ navigation, route, session }) {
  const userId = session?.user?.id;

  const [selectedTabId, setSelectedTabId] = useState('home');
  const [today, setToday] = useState(() => getLocalDateString());
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshError, setRefreshError] = useState('');

  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(undefined);
  const [profileRecord, setProfileRecord] = useState(null);
  const [latestMeasurement, setLatestMeasurement] = useState(null);
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [dailyGoals, setDailyGoals] = useState(() => ({ ...DEFAULT_GOALS }));

  const [strengthRoutines, setStrengthRoutines] = useState([]);
  const [strengthWorkouts, setStrengthWorkouts] = useState([]);
  const [cardioRecords, setCardioRecords] = useState([]);
  const [wellnessRecords, setWellnessRecords] = useState([]);
  const [initialStepLog, setInitialStepLog] = useState(undefined);
  const [weightHistory, setWeightHistory] = useState([]);
  const [weightUnit, setWeightUnit] = useState('kg');
  const [weightModalMode, setWeightModalMode] = useState(null);
  const [returnToWeightDetail, setReturnToWeightDetail] = useState(false);

  const hasLoadedOnceRef = useRef(false);
  const lastLoadedDateRef = useRef(today);
  const selectedTabRef = useRef(selectedTabId);
  const permissionsRequestedRef = useRef(false);
  const routeParamsRef = useRef(route?.params);
  routeParamsRef.current = route?.params;

  useEffect(() => {
    if (permissionsRequestedRef.current) return;
    permissionsRequestedRef.current = true;
    const timeoutId = setTimeout(() => {
      requestStartupPermissions()
        .then(() => programarRecordatoriosFitYav())
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timeoutId);
  }, []);

  const abrirDestinoNotificacion = useCallback(
    (respuesta) => {
      const pantalla =
        respuesta?.notification?.request?.content?.data?.pantalla;
      if (!pantalla) return;
      const alias = {
        nutricion: 'nutrition_hydration',
        diario: 'diary',
        fuerza: 'strength',
        inicio: 'home',
      };
      const destino = alias[pantalla] || pantalla;
      if (destino === 'Profile') {
        navigation?.navigate('Profile');
      } else if (HOME_TABS.some((tab) => tab.id === destino)) {
        setSelectedTabId(destino);
      } else if (destino === 'cardio') {
        setSelectedTabId('cardio');
      }
      Notifications.clearLastNotificationResponse?.();
    },
    [navigation]
  );

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const ultima = Notifications.getLastNotificationResponse?.();
    if (ultima) {
      abrirDestinoNotificacion(ultima);
    }
    const sub =
      Notifications.addNotificationResponseReceivedListener(
        abrirDestinoNotificacion
      );
    return () => sub.remove();
  }, [abrirDestinoNotificacion]);

  const pedometer = useStepCounter(userId, initialStepLog, dailyGoals.steps);

  const userName =
    profileDisplayName ||
    session?.user?.name ||
    session?.user?.user_metadata?.full_name ||
    session?.user?.email?.split('@')[0] ||
    'deportista';

  const avatarUrl =
    profileAvatarUrl !== undefined
      ? profileAvatarUrl
      : session?.user?.avatar_url || null;

  useEffect(() => {
    selectedTabRef.current = selectedTabId;
  }, [selectedTabId]);

  useEffect(() => {
    if (session?.user?.avatar_url !== undefined) {
      setAvatarFailed(false);
      setProfileAvatarUrl(session.user.avatar_url ?? null);
    }
  }, [session?.user?.avatar_url]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  const applyProfilePayload = useCallback((profileData) => {
    const profileObj = profileData?.profile;
    if (!profileObj) return;
    setProfileRecord(profileObj);
    setLatestMeasurement(profileData?.latest_measurement ?? null);
    setDailyGoals(resolveGoals(profileObj));
    if (profileObj.full_name) {
      setProfileDisplayName(profileObj.full_name);
    }
    setAvatarFailed(false);
    setProfileAvatarUrl(profileObj.avatar_url ?? null);
    setWeightUnit(profileObj.weight_unit === 'lb' ? 'lb' : 'kg');
  }, []);

  const loadAllModules = useCallback(
    async ({ silent = hasLoadedOnceRef.current } = {}) => {
      if (!userId) {
        setLoadError('No se encontraron los datos del usuario.');
        setInitialLoading(false);
        return;
      }

      try {
        if (!silent) {
          setInitialLoading(true);
          setLoadError('');
        } else {
          setRefreshError('');
        }

        const currentDate = getLocalDateString();
        const [dashResult, profileResult, measuresResult] = await Promise.allSettled([
          obtenerDashboard(currentDate),
          obtenerPerfil(),
          obtenerMedidas(365),
        ]);

        if (dashResult.status === 'rejected') {
          throw dashResult.reason;
        }

        const payload = dashResult.value?.data || {};

        setToday(currentDate);
        lastLoadedDateRef.current = currentDate;
        setStrengthRoutines(payload.strength_routines ?? []);
        setStrengthWorkouts(payload.strength_workouts ?? []);
        setCardioRecords(payload.cardio_records ?? []);
        setWellnessRecords(payload.nutrition_hydration_records ?? []);
        setInitialStepLog(payload.daily_step_log ?? null);

        if (profileResult.status === 'fulfilled') {
          const profileData = profileResult.value?.data;
          applyProfilePayload(profileData);
          if (profileData?.latest_measurement) {
            setLatestMeasurement(profileData.latest_measurement);
          } else if (measuresResult.status === 'fulfilled') {
            setLatestMeasurement(measuresResult.value?.data?.[0] ?? null);
          }

          if (!hasLoadedOnceRef.current) {
            const profileObj = profileData?.profile;
            const newestMeasure =
              profileData?.latest_measurement ??
              (measuresResult.status === 'fulfilled' ? measuresResult.value?.data?.[0] : null);
            const isProfileComplete = Boolean(
              profileObj?.full_name &&
                profileObj?.birth_date &&
                profileObj?.height_cm &&
                profileObj?.sex &&
                newestMeasure?.weight_kg
            );
            const onboardingKey = `fityav_onboarding_done_${userId}`;
            if (isProfileComplete) {
              setOnboardingVisible(false);
              AsyncStorage.setItem(onboardingKey, '1').catch((error) =>
                console.error('No se pudo guardar el estado del onboarding:', error)
              );
            } else {
              const onboardingDone = await AsyncStorage.getItem(onboardingKey);
              setOnboardingVisible(onboardingDone !== '1');
            }
          }
        }

        if (measuresResult.status === 'fulfilled') {
          setWeightHistory(measuresResult.value?.data ?? []);
        }

        hasLoadedOnceRef.current = true;
        setLoadError('');
      } catch (error) {
        const msg =
          error?.message ||
          'No se pudieron cargar tus registros. Verifica la conexión con el servidor.';
        if (!silent) {
          setLoadError(msg);
        } else {
          setRefreshError(msg);
        }
      } finally {
        if (!silent) setInitialLoading(false);
      }
    },
    [userId, applyProfilePayload]
  );

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    setInitialStepLog(undefined);
    setDailyGoals({ ...DEFAULT_GOALS });
    setProfileDisplayName('');
    setProfileAvatarUrl(undefined);
    setProfileRecord(null);
    setLatestMeasurement(null);
    setOnboardingVisible(false);
    setAvatarFailed(false);
    loadAllModules({ silent: false });
  }, [loadAllModules]);

  const refreshWeightHistory = useCallback(async () => {
    try {
      const res = await obtenerMedidas(365);
      const history = res?.data ?? [];
      setWeightHistory(history);
      setLatestMeasurement(history[0] ?? null);
      setRefreshError('');
    } catch (error) {
      setRefreshError(error?.message || 'No se pudo actualizar el historial de peso.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!hasLoadedOnceRef.current || !userId) return;
      let active = true;
      Promise.allSettled([obtenerPerfil(), obtenerMedidas(365)]).then(
        ([profileRes, measuresRes]) => {
          if (!active) return;
          if (profileRes.status === 'fulfilled') {
            applyProfilePayload(profileRes.value?.data);
          }
          if (measuresRes.status === 'fulfilled') {
            const history = measuresRes.value?.data ?? [];
            setWeightHistory(history);
            setLatestMeasurement(
              history[0] ?? profileRes.value?.data?.latest_measurement ?? null
            );
          }
          if (routeParamsRef.current?.openOnboarding === true) {
            setOnboardingVisible(true);
            navigation.setParams({ openOnboarding: false });
          }
        }
      );
      return () => {
        active = false;
      };
    }, [userId, applyProfilePayload, navigation])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      const nowDate = getLocalDateString();
      if (nowDate !== lastLoadedDateRef.current) {
        setToday(nowDate);
        setInitialStepLog(undefined);
        loadAllModules({ silent: true });
      }
    });
    return () => subscription.remove();
  }, [loadAllModules]);

  const effectivePedometer = useMemo(
    () => (pedometer ? { ...pedometer, goal: dailyGoals.steps } : pedometer),
    [pedometer, dailyGoals.steps]
  );

  const nutritionTargets = useMemo(
    () => buildNutritionTargetsFromProfile(profileRecord, latestMeasurement),
    [profileRecord, latestMeasurement]
  );

  const handleOnboardingSkip = useCallback(async () => {
    try {
      await AsyncStorage.setItem(`fityav_onboarding_done_${userId}`, '1');
      setOnboardingVisible(false);
    } catch (error) {
      console.error('No se pudo guardar el estado del onboarding:', error);
      showAlert('No se pudo omitir', 'Inténtalo nuevamente.');
    }
  }, [userId]);

  const handleOnboardingComplete = useCallback(async () => {
    try {
      await AsyncStorage.setItem(`fityav_onboarding_done_${userId}`, '1');
      setOnboardingVisible(false);
      await loadAllModules({ silent: true });
    } catch (error) {
      console.error('No se pudo finalizar el onboarding:', error);
      showAlert('No se pudo finalizar', 'Tu perfil se guardó, pero no se pudo cerrar el asistente.');
    }
  }, [userId, loadAllModules]);

  const syncedMetrics = useMemo(
    () =>
      computeDailyActivityMetrics({
        pedometer: effectivePedometer,
        cardioRecords,
        strengthWorkouts,
        today,
      }),
    [effectivePedometer, cardioRecords, strengthWorkouts, today]
  );

  useEffect(() => {
    if (initialLoading || !hasLoadedOnceRef.current) return;
    if (!dailyGoals.steps || syncedMetrics.steps < dailyGoals.steps) return;
    notificarUnaVez({
      clave: `meta-pasos-${today}`,
      id: `meta-pasos-${today}`,
      titulo: 'Meta de pasos cumplida',
      cuerpo: `Llegaste a ${syncedMetrics.steps.toLocaleString('es-EC')} pasos hoy. Buen trabajo.`,
      data: { pantalla: 'home' },
    }).catch(() => {});
  }, [initialLoading, dailyGoals.steps, syncedMetrics.steps, today]);

  const activeTabId = selectedTabId === 'cardio' ? 'diary' : selectedTabId;
  const activeTab = HOME_TABS.find((tab) => tab.id === activeTabId) ?? HOME_TABS[0];

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          selectedTabRef.current !== 'strength' &&
          Math.abs(dx) > 45 &&
          Math.abs(dx) > Math.abs(dy) * 2.5,
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) < 75) return;
          setSelectedTabId((currentId) => {
            const currentTabId = currentId === 'cardio' ? 'diary' : currentId;
            const currentIndex = HOME_TABS.findIndex((tab) => tab.id === currentTabId);
            const nextIndex = Math.max(
              0,
              Math.min(HOME_TABS.length - 1, currentIndex + (dx < 0 ? 1 : -1))
            );
            return HOME_TABS[nextIndex].id;
          });
        },
      }),
    []
  );

  const refreshSilently = useCallback(() => loadAllModules({ silent: true }), [loadAllModules]);

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadAllModules({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadAllModules]);

  const renderActiveScreen = () => {
    if (initialLoading) {
      return (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.loaderText}>Sincronizando tus estadísticas...</Text>
        </View>
      );
    }

    if (loadError) {
      return (
        <View style={styles.loaderBox}>
          <Ionicons name="cloud-offline-outline" size={45} color={COLORS.dangerText} />
          <Text style={styles.errorTitle}>No se pudieron cargar los datos</Text>
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadAllModules({ silent: false })}
          >
            <Text style={styles.retryButtonText}>Intentar nuevamente</Text>
          </TouchableOpacity>
        </View>
      );
    }

    switch (selectedTabId) {
      case 'strength':
        return (
          <StrengthScreen
            routines={strengthRoutines}
            workouts={strengthWorkouts}
            onRefresh={refreshSilently}
            refreshing={refreshing}
          />
        );
      case 'diary':
      case 'cardio':
        return (
          <View style={styles.diaryContent}>
            <View style={styles.diaryModeRow}>
              {[
                { id: 'diary', label: 'Diario' },
                { id: 'cardio', label: 'Cardio' },
              ].map((mode) => {
                const isActive = selectedTabId === mode.id;
                return (
                  <TouchableOpacity
                    key={mode.id}
                    style={[styles.diaryModeButton, isActive && styles.diaryModeButtonActive]}
                    onPress={() => setSelectedTabId(mode.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text style={[styles.diaryModeText, isActive && styles.diaryModeTextActive]}>
                      {mode.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.diaryModeContent}>
              {selectedTabId === 'cardio' ? (
                <CardioScreen
                  records={cardioRecords}
                  onRefresh={refreshSilently}
                  refreshing={refreshing}
                  onPullRefresh={handlePullRefresh}
                  today={today}
                  pedometer={effectivePedometer}
                />
              ) : (
                <DiarioScreen
                  todaySteps={syncedMetrics.steps}
                  stepGoal={dailyGoals.steps}
                />
              )}
            </View>
          </View>
        );
      case 'nutrition_hydration':
        return (
          <NutritionHydrationScreen
            records={wellnessRecords}
            onRefresh={refreshSilently}
            refreshing={refreshing}
            onPullRefresh={handlePullRefresh}
            today={today}
            waterGoal={dailyGoals.waterMl}
            nutritionTargets={nutritionTargets}
          />
        );
      default:
        return (
          <DashboardScreen
            strengthWorkouts={strengthWorkouts}
            cardioRecords={cardioRecords}
            wellnessRecords={wellnessRecords}
            pedometer={effectivePedometer}
            today={today}
            waterGoal={dailyGoals.waterMl}
            activeGoal={dailyGoals.activeMinutes}
            weightHistory={weightHistory}
            weightUnit={weightUnit}
            nutritionTargets={nutritionTargets}
            onOpenWeightDetail={() => {
              setReturnToWeightDetail(false);
              setWeightModalMode('detail');
            }}
            onOpenAddWeight={() => {
              setReturnToWeightDetail(false);
              setWeightModalMode('add');
            }}
            refreshing={refreshing}
            onPullRefresh={handlePullRefresh}
            onSelectSection={setSelectedTabId}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.userInfo}
            onPress={() => navigation?.navigate('Profile')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil de usuario"
          >
            <View style={styles.avatarWrapper}>
              <View style={styles.avatar}>
                {avatarUrl && !avatarFailed ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={styles.avatarImage}
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <Text style={styles.avatarText}>{getInitials(userName)}</Text>
                )}
              </View>
              <View style={styles.avatarBadge}>
                <Ionicons name="person" size={9} color={COLORS.textInverse} />
              </View>
            </View>
            <View style={styles.greetingGroup}>
              <Text style={styles.greeting} numberOfLines={1}>
                {activeTab.shortLabel || activeTab.label}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {refreshError ? (
          <TouchableOpacity style={styles.refreshBanner} onPress={refreshSilently}>
            <Text style={styles.refreshBannerText} numberOfLines={2}>
              {refreshError} (toca para reintentar)
            </Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.screenContent} {...panResponder.panHandlers}>
          {renderActiveScreen()}
        </View>

        <View style={styles.bottomBar}>
          {HOME_TABS.map((tab) => {
            const isActive =
              selectedTabId === tab.id || (selectedTabId === 'cardio' && tab.id === 'diary');
            return (
              <TouchableOpacity
                key={tab.id}
                style={styles.tabButton}
                onPress={() => setSelectedTabId(tab.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={tab.label}
              >
                <Ionicons
                  name={tab.icon}
                  size={20}
                  color={isActive ? COLORS.accent : COLORS.textMuted}
                />
                <Text
                  style={[styles.tabLabel, isActive && styles.tabLabelActive]}
                  numberOfLines={1}
                >
                  {tab.shortLabel || tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <WeightScreen
        mode={weightModalMode}
        returnToDetail={returnToWeightDetail}
        history={weightHistory}
        unit={weightUnit}
        onClose={() => {
          setReturnToWeightDetail(false);
          setWeightModalMode(null);
        }}
        onOpenAdd={() => {
          setReturnToWeightDetail(true);
          setWeightModalMode('add');
        }}
        onBackToDetail={() => {
          setReturnToWeightDetail(false);
          setWeightModalMode('detail');
        }}
        onSaved={refreshWeightHistory}
      />
      <OnboardingModal
        visible={onboardingVisible}
        defaultName={userName}
        initialProfile={profileRecord}
        initialWeightKg={latestMeasurement?.weight_kg}
        onComplete={handleOnboardingComplete}
        onSkip={handleOnboardingSkip}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  userInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  avatarWrapper: { position: 'relative' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    borderWidth: 1.5,
    borderColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: COLORS.accent, fontSize: 16, fontWeight: '800' },
  greetingGroup: { flex: 1 },
  greeting: { color: COLORS.text, fontSize: TEXT_SIZE.title, fontWeight: '800' },
  refreshBanner: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  refreshBannerText: { color: COLORS.dangerText, fontSize: 12, fontWeight: '600' },
  screenContent: { flex: 1 },
  diaryContent: { flex: 1 },
  diaryModeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 3,
    marginBottom: 10,
  },
  diaryModeButton: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: RADIUS.sm },
  diaryModeButtonActive: { backgroundColor: COLORS.accentSoft },
  diaryModeText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  diaryModeTextActive: { color: COLORS.accent },
  diaryModeContent: { flex: 1 },
  loaderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  loaderText: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  errorTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorText: { color: COLORS.dangerText, fontSize: 13, textAlign: 'center' },
  retryButton: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 12,
  },
  retryButtonText: { color: COLORS.textInverse, fontWeight: '800', fontSize: 14 },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginHorizontal: -20,
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 4,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  tabLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: COLORS.accent },
});