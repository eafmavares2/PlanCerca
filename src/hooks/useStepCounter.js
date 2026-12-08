
import { Accelerometer, Pedometer } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import {
  obtenerRegistros,
  crearRegistro,
  actualizarRegistro,
} from '../services/api';

const DEFAULT_STEP_GOAL = 8000;
const CONFIRMATION_STEPS = 4;
const MIN_STEP_INTERVAL_MS = 350;
const MAX_STEP_INTERVAL_MS = 1300;

const getTodayDateString = () => new Date().toISOString().split('T')[0];

export function useStepCounter(userId) {
  const [steps, setSteps] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_STEP_GOAL);
  const [sensorMode, setSensorMode] = useState('checking');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [sensorError, setSensorError] = useState('');

  const baseStepsRef = useRef(0);
  const sessionStepsRef = useRef(0);
  const latestStepsRef = useRef(0);
  const goalRef = useRef(DEFAULT_STEP_GOAL);
  const syncTimeoutRef = useRef(null);
  const hardwareConfirmedRef = useRef(false);
  const accelStartedRef = useRef(false);
  const savedRecordIdRef = useRef(null);

  // Guardar los pasos diarios mediante el backend Flask.
  const scheduleSyncToBackend = useCallback(
    (nextSteps) => {
      latestStepsRef.current = nextSteps;

      if (!userId) return;

      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }

      syncTimeoutRef.current = setTimeout(async () => {
        try {
          const today = getTodayDateString();

          const recordData = {
            step_date: today,
            steps: latestStepsRef.current,
            goal: goalRef.current,
          };

          if (savedRecordIdRef.current) {
            await actualizarRegistro(
              'daily_step_logs',
              savedRecordIdRef.current,
              recordData
            );
          } else {
            const response = await crearRegistro(
              'daily_step_logs',
              recordData
            );

            const newRecord = response?.data;

            if (newRecord?.id) {
              savedRecordIdRef.current = newRecord.id;
            }
          }
        } catch (error) {
          console.error('Error sincronizando pasos:', error.message);
        }
      }, 3000);
    },
    [userId]
  );

  useEffect(() => {
    let pedometerSub = null;
    let accelSub = null;
    let fallbackTimer = null;
    let isMounted = true;

    // Cargar los pasos guardados del día desde Flask.
    const loadSavedSteps = async () => {
      if (!userId) return;

      try {
        const response = await obtenerRegistros('daily_step_logs');

        if (!isMounted) return;

        const records = response?.data ?? [];
        const today = getTodayDateString();

        const savedLog = records.find(
          (record) => record.step_date === today
        );

        const savedSteps = savedLog?.steps ?? 0;

        savedRecordIdRef.current = savedLog?.id ?? null;
        baseStepsRef.current = savedSteps;

        const mergedTotal = savedSteps + sessionStepsRef.current;

        latestStepsRef.current = mergedTotal;
        setSteps(mergedTotal);

        if (savedLog?.goal) {
          goalRef.current = savedLog.goal;
          setGoal(savedLog.goal);
        }
      } catch (error) {
        console.error('Error cargando pasos:', error.message);
      }
    };

    loadSavedSteps();

    if (Platform.OS === 'web') {
      setSensorMode('manual');

      return () => {
        isMounted = false;
      };
    }

    // Acelerómetro con filtro de onda y confirmación de cadencia.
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

          setSensorMode((prev) =>
            prev === 'hardware' ? 'hardware' : 'accelerometer'
          );
        }

        if (hardwareConfirmedRef.current) return;

        const magnitude = Math.sqrt(x * x + y * y + z * z);

        gravity = gravity * 0.92 + magnitude * 0.08;

        const rawDynamic = magnitude - gravity;
        smoothedSignal = smoothedSignal * 0.6 + rawDynamic * 0.4;

        // Detectar el pico positivo.
        if (smoothedSignal > 0.2) {
          inPeakPhase = true;

          if (smoothedSignal > currentPeak) {
            currentPeak = smoothedSignal;
          }
        }

        // Detectar el valle posterior al paso.
        if (inPeakPhase && smoothedSignal < -0.08) {
          if (smoothedSignal < currentValley) {
            currentValley = smoothedSignal;
          }

          const waveAmplitude = currentPeak - currentValley;
          const now = Date.now();
          const elapsed = now - lastCandidateTime;

          if (waveAmplitude > 0.3 && elapsed >= MIN_STEP_INTERVAL_MS) {
            if (elapsed <= MAX_STEP_INTERVAL_MS) {
              consecutiveCandidates += 1;
            } else {
              consecutiveCandidates = 1;
            }

            lastCandidateTime = now;

            if (consecutiveCandidates === CONFIRMATION_STEPS) {
              sessionStepsRef.current += CONFIRMATION_STEPS;

              const total =
                baseStepsRef.current + sessionStepsRef.current;

              setSteps(total);
              scheduleSyncToBackend(total);
            } else if (consecutiveCandidates > CONFIRMATION_STEPS) {
              sessionStepsRef.current += 1;

              const total =
                baseStepsRef.current + sessionStepsRef.current;

              setSteps(total);
              scheduleSyncToBackend(total);
            }
          }

          // Reiniciar el ciclo.
          inPeakPhase = false;
          currentPeak = 0;
          currentValley = 0;
        }
      });
    } catch (err) {
      setSensorError(
        err?.message || 'No se pudo iniciar el acelerómetro.'
      );
    }

    // Intentar conectar el podómetro por hardware.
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

        const available = await Pedometer.isAvailableAsync();

        if (!available || !isMounted) return;

        pedometerSub = Pedometer.watchStepCount((result) => {
          if (result.steps > 0 && isMounted) {
            hardwareConfirmedRef.current = true;
            sessionStepsRef.current = result.steps;

            setSensorMode('hardware');

            const total =
              baseStepsRef.current + sessionStepsRef.current;

            setSteps(total);
            scheduleSyncToBackend(total);
          }
        });
      } catch {
        // El acelerómetro permanece como respaldo.
      }
    };

    initHardwarePedometer();

    fallbackTimer = setTimeout(() => {
      if (
        isMounted &&
        !accelStartedRef.current &&
        !hardwareConfirmedRef.current
      ) {
        setSensorMode('manual');
      }
    }, 2500);

    return () => {
      isMounted = false;

      if (pedometerSub) pedometerSub.remove();
      if (accelSub) accelSub.remove();
      if (fallbackTimer) clearTimeout(fallbackTimer);

      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
    };
  }, [userId, scheduleSyncToBackend]);

  // Agregar pasos manualmente.
  const addManualSteps = (amount) => {
    baseStepsRef.current = Math.max(
      0,
      baseStepsRef.current + amount
    );

    const total = baseStepsRef.current + sessionStepsRef.current;

    setSteps(total);
    scheduleSyncToBackend(total);
  };

  // Abrir configuración del dispositivo.
  const openDeviceSettings = () => {
    Linking.openSettings();
  };

  const distanceKm = Number((steps * 0.00075).toFixed(2));
  const caloriesBurned = Math.round(steps * 0.04);
  const progressPercent = Math.min(
    100,
    Math.round((steps / goal) * 100)
  );

  return {
    steps,
    goal,
    distanceKm,
    caloriesBurned,
    progressPercent,
    sensorMode,
    sensorAvailable:
      sensorMode === 'hardware' || sensorMode === 'accelerometer',
    permissionDenied,
    sensorError,
    addManualSteps,
    openDeviceSettings,
  };
}
