import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_GOALS, HOME_TABS, SECTION_DETAILS } from '../data/fitness-sections';
import { useStepCounter } from '../hooks/useStepCounter';
import { obtenerDashboard } from '../services/api';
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
  const parts = String(name || 'PC').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'PC';
};

export default function HomeScreen({ session, onLogout }) {
  const userId = session?.user?.id;
  const userName =
    session?.user?.user_metadata?.full_name ||
    session?.user?.name ||
    session?.user?.email?.split('@')[0] ||
    'deportista';

  const [selectedTabId, setSelectedTabId] = useState('home');
  const [today, setToday] = useState(() => getLocalDateString());
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshError, setRefreshError] = useState('');

  const [strengthRoutines, setStrengthRoutines] = useState([]);
  const [strengthWorkouts, setStrengthWorkouts] = useState([]);
  const [cardioRecords, setCardioRecords] = useState([]);
  const [wellnessRecords, setWellnessRecords] = useState([]);
  const [initialStepLog, setInitialStepLog] = useState(undefined);

  const hasLoadedOnceRef = useRef(false);
  const lastLoadedDateRef = useRef(today);
  const selectedTabRef = useRef(selectedTabId);
  const pedometer = useStepCounter(userId, initialStepLog);

  useEffect(() => {
    selectedTabRef.current = selectedTabId;
  }, [selectedTabId]);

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
        const response = await obtenerDashboard(currentDate);
        const payload = response?.data || {};

        setToday(currentDate);
        lastLoadedDateRef.current = currentDate;
        setStrengthRoutines(payload.strength_routines ?? []);
        setStrengthWorkouts(payload.strength_workouts ?? []);
        setCardioRecords(payload.cardio_records ?? []);
        setWellnessRecords(payload.nutrition_hydration_records ?? []);
        setInitialStepLog(payload.daily_step_log ?? null);

        hasLoadedOnceRef.current = true;
        setLoadError('');
      } catch (error) {
        const msg =
          error.message ||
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
    [userId]
  );

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    setInitialStepLog(undefined);
    loadAllModules({ silent: false });
  }, [loadAllModules]);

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
            pedometer={pedometer}
          />
        );
      case 'diary':
        return (
          <DiarioScreen
            todaySteps={pedometer.steps}
            stepGoal={pedometer.goal}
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
            waterGoal={DEFAULT_GOALS.waterMl}
          />
        );
      default:
        return (
          <DashboardScreen
            sections={SECTIONS}
            strengthWorkouts={strengthWorkouts}
            cardioRecords={cardioRecords}
            wellnessRecords={wellnessRecords}
            pedometer={pedometer}
            today={today}
            waterGoal={DEFAULT_GOALS.waterMl}
            activeGoal={DEFAULT_GOALS.activeMinutes}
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
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(userName)}</Text>
            </View>
            <View style={styles.greetingGroup}>
              <Text style={styles.greeting} numberOfLines={1}>
                {selectedTabId === 'home' ? `Hola, ${userName}` : activeTab.label}
              </Text>
              <Text style={styles.subGreeting}>
                {selectedTabId === 'home'
                  ? 'Resumen de hoy y podómetro'
                  : 'Estadísticas y registros'}
              </Text>
            </View>
          </View>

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
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#173326',
    borderWidth: 1,
    borderColor: '#00E676',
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
