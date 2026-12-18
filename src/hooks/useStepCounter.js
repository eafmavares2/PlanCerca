import { Accelerometer, Pedometer } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { crearRegistro, hasActiveSession, obtenerRegistros } from '../services/api';
import { getLocalDateString } from '../utils/format';
import { stepsToKcal, stepsToKm } from '../utils/steps';

const DEFAULT_STEP_GOAL = DEFAULT_GOALS.steps;
const CONFIRMATION_STEPS = 4;
const MIN_STEP_INTERVAL_MS = 350;
const MAX_STEP_INTERVAL_MS = 1300;
const SYNC_DEBOUNCE_MS = 3000;

export function useStepCounter(userId, initialStepLog, goalOverride) {
  const [steps, setSteps] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_STEP_GOAL);
  const [sensorMode, setSensorMode] = useState('checking');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [sensorError, setSensorError] = useState('');
  const [syncError, setSyncError] = useState('');

  const isMountedRef = useRef(true);
  const activeUserIdRef = useRef(userId);
  const activeDateRef = useRef(getLocalDateString());
  const hydratedDateRef = useRef(null);
  const baseStepsRef = useRef(0);
  const sessionStepsRef = useRef(0);
  const latestStepsRef = useRef(0);
  const pendingMinStepsRef = useRef(0);
  const lastHardwareStepsRef = useRef(0);
  const goalRef = useRef(DEFAULT_STEP_GOAL);
  const syncTimeoutRef = useRef(null);
  const pendingSyncRef = useRef(false);
  const hardwareConfirmedRef = useRef(false);
  const accelStartedRef = useRef(false);
  const pedometerSubRef = useRef(null);
  const checkingPermRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  const clearPendingSync = useCallback(() => {
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    pendingSyncRef.current = false;
  }, []);

  const sendStepsToBackend = useCallback(
    async (stepDate, stepCount, stepGoal, expectedUserId) => {
      if (!expectedUserId || !hasActiveSession()) return;
      try {
        await crearRegistro('daily_step_logs', {
          step_date: stepDate,
          steps: Math.max(0, Math.round(stepCount)),
          goal: stepGoal > 0 ? Math.round(stepGoal) : DEFAULT_STEP_GOAL,
        });
        if (isMountedRef.current && activeUserIdRef.current === expectedUserId) {
          setSyncError('');
        }
      } catch (error) {
        if (
          isMountedRef.current &&
          activeUserIdRef.current === expectedUserId &&
          hasActiveSession()
        ) {
          setSyncError(error.message || 'No se pudieron sincronizar tus pasos.');
        }
      }
    },
    []
  );

  const flushSync = useCallback(() => {
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    if (
      !pendingSyncRef.current ||
      !userId ||
      !hasActiveSession() ||
      hydratedDateRef.current !== activeDateRef.current
    ) {
      pendingSyncRef.current = false;
      return;
    }
    pendingSyncRef.current = false;
    sendStepsToBackend(activeDateRef.current, latestStepsRef.current, goalRef.current, userId);
  }, [userId, sendStepsToBackend]);

  const scheduleSyncToBackend = useCallback(
    (nextSteps) => {
      latestStepsRef.current = nextSteps;
      if (!userId || !hasActiveSession()) return;
      if (hydratedDateRef.current !== activeDateRef.current) return;

      pendingSyncRef.current = true;
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);

      const targetUserId = userId;
      syncTimeoutRef.current = setTimeout(() => {
        pendingSyncRef.current = false;
        syncTimeoutRef.current = null;
        if (activeUserIdRef.current !== targetUserId || !hasActiveSession()) return;
        sendStepsToBackend(
          activeDateRef.current,
          latestStepsRef.current,
          goalRef.current,
          targetUserId
        );
      }, SYNC_DEBOUNCE_MS);
    },
    [userId, sendStepsToBackend]
  );

  const ensureCurrentDate = useCallback(() => {
    const today = getLocalDateString();
    if (activeDateRef.current === today) return today;

    if (pendingSyncRef.current) {
      flushSync();
    }

    activeDateRef.current = today;
    hydratedDateRef.current = today;
    baseStepsRef.current = 0;
    sessionStepsRef.current = 0;
    latestStepsRef.current = 0;
    pendingMinStepsRef.current = 0;
    if (!hardwareConfirmedRef.current) {
      lastHardwareStepsRef.current = 0;
    }
    if (isMountedRef.current) {
      setSteps(0);
    }
    return today;
  }, [flushSync]);

  useEffect(() => {
    const nextGoal = Number(goalOverride ?? initialStepLog?.goal);
    if (Number.isFinite(nextGoal) && nextGoal > 0) {
      const rounded = Math.round(nextGoal);
      if (rounded !== goalRef.current) {
        goalRef.current = rounded;
        setGoal(rounded);
      }
    }
  }, [goalOverride, initialStepLog?.goal]);

  useEffect(() => {
    clearPendingSync();
    hydratedDateRef.current = null;
    activeDateRef.current = getLocalDateString();
    baseStepsRef.current = 0;
    sessionStepsRef.current = 0;
    latestStepsRef.current = 0;
    pendingMinStepsRef.current = 0;
    lastHardwareStepsRef.current = 0;
    goalRef.current = DEFAULT_STEP_GOAL;
    hardwareConfirmedRef.current = false;
    accelStartedRef.current = false;
    setSteps(0);
    setGoal(DEFAULT_STEP_GOAL);
    setPermissionDenied(false);
    setSensorError('');
    setSyncError('');
  }, [userId, clearPendingSync]);

  useEffect(() => {
    if (!userId || initialStepLog === undefined) return;
    const today = getLocalDateString();

    if (hydratedDateRef.current === today) {
      if (initialStepLog && initialStepLog.step_date === today) {
        const serverSteps = Math.max(0, Math.round(Number(initialStepLog.steps || 0)));
        if (serverSteps > latestStepsRef.current) {
          baseStepsRef.current = Math.max(0, serverSteps - sessionStepsRef.current);
          latestStepsRef.current = serverSteps;
          setSteps(serverSteps);
        }
      }
      return;
    }

    hydratedDateRef.current = today;
    activeDateRef.current = today;

    const savedSteps =
      initialStepLog && initialStepLog.step_date === today
        ? Math.max(0, Math.round(Number(initialStepLog.steps || 0)))
        : 0;
    baseStepsRef.current = savedSteps;
    let merged = savedSteps + sessionStepsRef.current;

    if (pendingMinStepsRef.current > merged) {
      merged = pendingMinStepsRef.current;
      baseStepsRef.current = Math.max(0, merged - sessionStepsRef.current);
      pendingMinStepsRef.current = 0;
      latestStepsRef.current = merged;
      setSteps(merged);
      scheduleSyncToBackend(merged);
    } else {
      pendingMinStepsRef.current = 0;
      latestStepsRef.current = merged;
      setSteps(merged);
    }

    const logGoal = Number(goalOverride ?? initialStepLog?.goal);
    if (Number.isFinite(logGoal) && logGoal > 0) {
      goalRef.current = Math.round(logGoal);
      setGoal(Math.round(logGoal));
    }
  }, [userId, initialStepLog, goalOverride, scheduleSyncToBackend]);

  useEffect(() => {
    if (!userId || initialStepLog !== undefined) return;
    let isMounted = true;

    const loadStandalone = async () => {
      try {
        const today = getLocalDateString();
        const response = await obtenerRegistros('daily_step_logs', { date: today, limit: 1 });
        if (!isMounted || hydratedDateRef.current === today) return;

        hydratedDateRef.current = today;
        const savedLog = response?.data?.[0];
        const savedSteps = Math.max(0, Math.round(Number(savedLog?.steps || 0)));
        baseStepsRef.current = savedSteps;
        let merged = savedSteps + sessionStepsRef.current;

        if (pendingMinStepsRef.current > merged) {
          merged = pendingMinStepsRef.current;
          baseStepsRef.current = Math.max(0, merged - sessionStepsRef.current);
          pendingMinStepsRef.current = 0;
          latestStepsRef.current = merged;
          setSteps(merged);
          scheduleSyncToBackend(merged);
        } else {
          pendingMinStepsRef.current = 0;
          latestStepsRef.current = merged;
          setSteps(merged);
        }

        const logGoal = Number(goalOverride ?? savedLog?.goal);
        if (Number.isFinite(logGoal) && logGoal > 0) {
          goalRef.current = Math.round(logGoal);
          setGoal(Math.round(logGoal));
        }
      } catch (error) {
        if (isMounted) setSyncError(error.message || 'No se pudieron cargar tus pasos.');
      }
    };

    loadStandalone();
    return () => {
      isMounted = false;
    };
  }, [userId, initialStepLog, goalOverride, scheduleSyncToBackend]);

  const attachHardwareWatcher = useCallback(async () => {
    if (pedometerSubRef.current || Platform.OS === 'web') return;
    const available = await Pedometer.isAvailableAsync();
    if (!available || !isMountedRef.current) return;

    pedometerSubRef.current = Pedometer.watchStepCount((result) => {
      if (!isMountedRef.current || result.steps <= 0) return;

      ensureCurrentDate();
      if (!hardwareConfirmedRef.current) {
        hardwareConfirmedRef.current = true;
        lastHardwareStepsRef.current = result.steps;
        sessionStepsRef.current = Math.max(sessionStepsRef.current, result.steps);
        setSensorMode('hardware');
      } else {
        const delta = result.steps - lastHardwareStepsRef.current;
        if (delta > 0) {
          lastHardwareStepsRef.current = result.steps;
          sessionStepsRef.current += delta;
        } else if (result.steps < lastHardwareStepsRef.current) {
          lastHardwareStepsRef.current = result.steps;
        }
      }

      const total = baseStepsRef.current + sessionStepsRef.current;
      setSteps(total);
      scheduleSyncToBackend(total);
    });
  }, [ensureCurrentDate, scheduleSyncToBackend]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        flushSync();
        return;
      }

      if (nextState === 'active') {
        ensureCurrentDate();
        if (Platform.OS === 'web' || pedometerSubRef.current || checkingPermRef.current) return;
        checkingPermRef.current = true;
        try {
          let granted = false;
          if (Platform.OS === 'android' && Platform.Version >= 29) {
            granted = await PermissionsAndroid.check(
              PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION
            );
          } else {
            const { status } = await Pedometer.getPermissionsAsync();
            granted = status === 'granted';
          }
          if (!isMountedRef.current) return;
          setPermissionDenied(!granted);
          if (granted) {
            await attachHardwareWatcher();
          }
        } catch {
        } finally {
          checkingPermRef.current = false;
        }
      }
    });
    return () => subscription.remove();
  }, [flushSync, ensureCurrentDate, attachHardwareWatcher]);

  useEffect(() => {
    let accelSub = null;
    let fallbackTimer = null;
    let isMounted = true;

    if (Platform.OS === 'web') {
      setSensorMode('manual');
      return () => {
        isMounted = false;
        clearPendingSync();
      };
    }

    try {
      Accelerometer.setUpdateInterval(40);
      let gravity = 1.0;
      let smoothedSignal = 0;
      let currentPeak = 0;
      let currentValley = 0;
      let inPeakPhase = false;
      let lastCandidateTime = 0;
      let consecutiveCandidates = 0;

      accelSub = Accelerometer.addListener(({ x, y, z }) => {
        if (!isMounted) return;
        if (!accelStartedRef.current) {
          accelStartedRef.current = true;
          setSensorMode((prev) => (prev === 'hardware' ? 'hardware' : 'accelerometer'));
        }
        if (hardwareConfirmedRef.current) return;

        const magnitude = Math.sqrt(x * x + y * y + z * z);
        gravity = gravity * 0.92 + magnitude * 0.08;
        const rawDynamic = magnitude - gravity;
        smoothedSignal = smoothedSignal * 0.6 + rawDynamic * 0.4;

        if (smoothedSignal > 0.2) {
          inPeakPhase = true;
          if (smoothedSignal > currentPeak) currentPeak = smoothedSignal;
        }

        if (inPeakPhase && smoothedSignal < -0.08) {
          if (smoothedSignal < currentValley) currentValley = smoothedSignal;

          const waveAmplitude = currentPeak - currentValley;
          const now = Date.now();
          const elapsed = now - lastCandidateTime;

          if (waveAmplitude > 0.3 && elapsed >= MIN_STEP_INTERVAL_MS) {
            consecutiveCandidates = elapsed <= MAX_STEP_INTERVAL_MS ? consecutiveCandidates + 1 : 1;
            lastCandidateTime = now;

            if (consecutiveCandidates >= CONFIRMATION_STEPS) {
              ensureCurrentDate();
              sessionStepsRef.current +=
                consecutiveCandidates === CONFIRMATION_STEPS ? CONFIRMATION_STEPS : 1;
              const total = baseStepsRef.current + sessionStepsRef.current;
              setSteps(total);
              scheduleSyncToBackend(total);
            }
          }

          inPeakPhase = false;
          currentPeak = 0;
          currentValley = 0;
        }
      });
    } catch (err) {
      if (isMounted) {
        setSensorError(err?.message || 'No se pudo iniciar el acelerómetro.');
      }
    }

    const initHardwarePedometer = async () => {
      try {
        let granted = false;
        if (Platform.OS === 'android' && Platform.Version >= 29) {
          const res = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION
          );
          granted = res === PermissionsAndroid.RESULTS.GRANTED;
        } else {
          const { status } = await Pedometer.requestPermissionsAsync();
          granted = status === 'granted';
        }

        if (!isMounted) return;
        setPermissionDenied(!granted);
        if (!granted) return;

        await attachHardwareWatcher();
      } catch {
      }
    };

    initHardwarePedometer();

    fallbackTimer = setTimeout(() => {
      if (isMounted && !accelStartedRef.current && !hardwareConfirmedRef.current) {
        setSensorMode('manual');
      }
    }, 2500);

    return () => {
      isMounted = false;
      if (pedometerSubRef.current) {
        pedometerSubRef.current.remove();
        pedometerSubRef.current = null;
      }
      if (accelSub) accelSub.remove();
      if (fallbackTimer) clearTimeout(fallbackTimer);
      clearPendingSync();
    };
  }, [userId, ensureCurrentDate, scheduleSyncToBackend, attachHardwareWatcher, clearPendingSync]);

  const syncStepsAtLeast = useCallback(
    (targetSteps) => {
      const target = Math.max(0, Math.round(Number(targetSteps || 0)));
      if (target <= 0) return;

      const today = ensureCurrentDate();
      if (hydratedDateRef.current !== today) {
        pendingMinStepsRef.current = Math.max(pendingMinStepsRef.current, target);
        return;
      }

      const currentTotal = baseStepsRef.current + sessionStepsRef.current;
      if (target <= currentTotal) return;

      baseStepsRef.current = Math.max(0, target - sessionStepsRef.current);
      latestStepsRef.current = target;
      setSteps(target);
      scheduleSyncToBackend(target);
    },
    [ensureCurrentDate, scheduleSyncToBackend]
  );

  const openDeviceSettings = useCallback(() => {
    Linking.openSettings();
  }, []);

  const safeGoal = goal > 0 ? goal : DEFAULT_STEP_GOAL;
  const distanceKm = stepsToKm(steps);
  const caloriesBurned = stepsToKcal(steps);
  const progressPercent = Math.min(100, Math.round((steps / safeGoal) * 100));

  return {
    steps,
    goal: safeGoal,
    distanceKm,
    caloriesBurned,
    progressPercent,
    sensorMode,
    sensorAvailable: sensorMode === 'hardware' || sensorMode === 'accelerometer',
    permissionDenied,
    sensorError,
    syncError,
    syncStepsAtLeast,
    openDeviceSettings,
  };
}