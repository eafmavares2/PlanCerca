import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_GOALS,
  HOME_TABS,
  SECTION_DETAILS,
  resolveGoals,
} from '../data/fitness-sections';
import { useStepCounter } from '../hooks/useStepCounter';
import { obtenerDashboard, obtenerPerfil } from '../services/api';
import { getLocalDateString } from '../utils/format';

import CardioScreen from './CardioScreen';
import { DiarioScreen } from './DiarioScreen';
import DashboardScreen from './DashboardScreen';
import NutritionHydrationScreen from './NutritionHydrationScreen';
import StrengthScreen from './StrengthScreen';

const SECTIONS = HOME_TABS.filter((tab) => tab.id !== 'home').map((tab) => ({
  ...tab,
  description: SECTION_DETAILS[tab.id],
}));

const getInitials = (name) => {
  const parts = String(name || 'FY').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'FY';
};

export default function HomeScreen({ navigation, session, onLogout }) {
  const userId = session?.user?.id;

  const [selectedTabId, setSelectedTabId] = useState('home');
  const [today, setToday] = useState(() => getLocalDateString());
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshError, setRefreshError] = useState('');

  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(undefined);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [dailyGoals, setDailyGoals] = useState(() => ({ ...DEFAULT_GOALS }));

  const [strengthRoutines, setStrengthRoutines] = useState([]);
  const [strengthWorkouts, setStrengthWorkouts] = useState([]);
  const [cardioRecords, setCardioRecords] = useState([]);
  const [wellnessRecords, setWellnessRecords] = useState([]);
  const [initialStepLog, setInitialStepLog] = useState(undefined);

  const hasLoadedOnceRef = useRef(false);
  const lastLoadedDateRef = useRef(today);
  const selectedTabRef = useRef(selectedTabId);
  const pedometer = useStepCounter(userId, initialStepLog);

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
    setDailyGoals(resolveGoals(profileObj));
    if (profileObj.full_name) {
      setProfileDisplayName(profileObj.full_name);
    }
    setAvatarFailed(false);
    setProfileAvatarUrl(profileObj.avatar_url ?? null);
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
        const [dashResult, profileResult] = await Promise.allSettled([
          obtenerDashboard(currentDate),
          obtenerPerfil(),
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
          applyProfilePayload(profileResult.value?.data);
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
    setAvatarFailed(false);
    loadAllModules({ silent: false });
  }, [loadAllModules]);

  // Al regresar de Mi perfil, sincroniza metas diarias, nombre y foto sin recargar todo el dashboard.
  useFocusEffect(
    useCallback(() => {
      if (!hasLoadedOnceRef.current || !userId) return;
      let active = true;
      obtenerPerfil()
        .then((profileRes) => {
          if (active) applyProfilePayload(profileRes?.data);
        })
        .catch(() => {
          // Conserva los valores en memoria si falla el refresco silencioso.
        });
      return () => {
        active = false;
      };
    }, [userId, applyProfilePayload])
  );

  // Refrescar automáticamente si cruza la medianoche mientras la app vuelve de segundo plano.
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

  const activeTab = HOME_TABS.find((tab) => tab.id === selectedTabId) ?? HOME_TABS[0];

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // En Fuerza existen carruseles horizontales (Plantillas y Progreso);
        // desactivar el swipe lateral ahí evita cambiar de pestaña por accidente.
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          selectedTabRef.current !== 'strength' &&
          Math.abs(dx) > 45 &&
          Math.abs(dx) > Math.abs(dy) * 2.5,
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) < 75) return;
          setSelectedTabId((currentId) => {
            const currentIndex = HOME_TABS.findIndex((tab) => tab.id === currentId);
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
          <ActivityIndicator size="large" color="#00E676" />
          <Text style={styles.loaderText}>Sincronizando tus estadísticas...</Text>
        </View>
      );
    }

    if (loadError) {
      return (
        <View style={styles.loaderBox}>
          <Ionicons name="cloud-offline-outline" size={45} color="#FF8A80" />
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
      case 'cardio':
        return (
          <CardioScreen
            records={cardioRecords}
            onRefresh={refreshSilently}
            refreshing={refreshing}
            onPullRefresh={handlePullRefresh}
            today={today}
            pedometer={effectivePedometer}
          />
        );
      case 'diary':
        return (
          <DiarioScreen
            todaySteps={effectivePedometer.steps}
            stepGoal={dailyGoals.steps}
          />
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
          />
        );
      default:
        return (
          <DashboardScreen
            sections={SECTIONS}
            strengthWorkouts={strengthWorkouts}
            cardioRecords={cardioRecords}
            wellnessRecords={wellnessRecords}
            pedometer={effectivePedometer}
            today={today}
            waterGoal={dailyGoals.waterMl}
            activeGoal={dailyGoals.activeMinutes}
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
                <Ionicons name="person" size={9} color="#121212" />
              </View>
            </View>
            <View style={styles.greetingGroup}>
              <Text style={styles.greeting} numberOfLines={1}>
                {selectedTabId === 'home' ? `Hola, ${userName}` : activeTab.label}
              </Text>
              <Text style={styles.subGreeting}>
                {selectedTabId === 'home'
                  ? 'Resumen de hoy · Toca para tu perfil'
                  : 'Estadísticas y registros'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={onLogout}
            accessibilityRole="button"
            accessibilityLabel="Cerrar sesión"
          >
            <Text style={styles.logoutText}>Salir</Text>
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
            const isActive = selectedTabId === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={styles.tabButton}
                onPress={() => setSelectedTabId(tab.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={tab.label}
              >
                <Ionicons name={tab.icon} size={20} color={isActive ? '#00E676' : '#888'} />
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121212' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  userInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  avatarWrapper: { position: 'relative' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#173326',
    borderWidth: 1,
    borderColor: '#00E676',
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
    backgroundColor: '#00E676',
    borderWidth: 1.5,
    borderColor: '#121212',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#00E676', fontSize: 16, fontWeight: '800' },
  greetingGroup: { flex: 1 },
  greeting: { color: '#FFF', fontSize: 19, fontWeight: '700' },
  subGreeting: { color: '#AAA', fontSize: 12, marginTop: 2 },
  logoutButton: { backgroundColor: '#2A2A2A', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9 },
  logoutText: { color: '#FF8A80', fontSize: 13, fontWeight: '700' },
  refreshBanner: { backgroundColor: '#3A1816', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  refreshBannerText: { color: '#FF8A80', fontSize: 12, fontWeight: '600' },
  screenContent: { flex: 1 },
  loaderBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20 },
  loaderText: { color: '#AAA', fontSize: 13, textAlign: 'center' },
  errorTitle: { color: '#FFF', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorText: { color: '#FF8A80', fontSize: 13, textAlign: 'center' },
  retryButton: { backgroundColor: '#00E676', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 12, marginTop: 12 },
  retryButtonText: { color: '#121212', fontWeight: '700', fontSize: 14 },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
    marginHorizontal: -20,
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 4,
  },
  tabButton: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4 },
  tabLabel: { color: '#888', fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: '#00E676' },
});