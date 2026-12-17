import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ExercisePickerOverlay,
  ExercisePreviewOverlay,
} from '../components/ExercisePickerModal';
import { REST_OPTIONS, SET_TYPES } from '../data/exercises-catalog';
import { crearRegistro } from '../services/api';
import { parseDecimal, parseInteger } from '../utils/format';
import {
  buildExerciseProgressList,
  formatDurationClock,
  getPreviousExerciseData,
} from '../utils/strengthStats';

const SET_TYPE_ORDER = ['N', 'W', 'D', 'F'];
const REST_VALUES = REST_OPTIONS.map((o) => o.seconds);

const makeId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const formatRestLabel = (seconds) => {
  if (!seconds || seconds <= 0) return 'Off';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m > 0 && s > 0) return `${m}m ${s}s`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

const buildInitialExercises = (routine, workouts = []) => {
  if (!routine?.exercises || !Array.isArray(routine.exercises)) return [];

  return routine.exercises.map((ex, exIndex) => {
    const prevData = getPreviousExerciseData(ex.name, workouts);
    const rawSets =
      Array.isArray(ex.sets) && ex.sets.length > 0
        ? ex.sets
        : [{ type: 'N', kg: '20', reps: '10' }];

    return {
      id: ex.id || `ex-${Date.now()}-${exIndex}`,
      name: ex.name,
      muscle_group: ex.muscle_group || 'General',
      equipment: ex.equipment || 'General',
      rest_seconds: Number.isFinite(Number(ex.rest_seconds))
        ? Number(ex.rest_seconds)
        : 90,
      notes: ex.notes || '',
      previousNote: prevData?.notes || '',
      sets: rawSets.map((s, setIndex) => {
        const setType = SET_TYPES[s?.type] ? s.type : 'N';
        const prevMatch = prevData?.sets?.[setIndex] || null;
        return {
          id: `set-${Date.now()}-${exIndex}-${setIndex}`,
          type: setType,
          previous: prevMatch ? prevMatch.label : '-',
          kg: String(s?.kg ?? '0'),
          reps: String(s?.reps ?? '0'),
          completed: false,
        };
      }),
    };
  });
};

export default function ActiveWorkoutScreen({
  visible,
  routine,
  workouts = [],
  onClose,
  onWorkoutFinished,
}) {
  const [workoutTitle, setWorkoutTitle] = useState('Entrenamiento libre');
  const [exercises, setExercises] = useState([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedWorkout, setSavedWorkout] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewExercise, setPreviewExercise] = useState(null);

  // Temporizador de descanso basado en timestamp real (preciso aunque se minimice la app)
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restExerciseName, setRestExerciseName] = useState('');
  const startTimeRef = useRef(Date.now());
  const restEndAtRef = useRef(null);

  const recentExerciseNames = useMemo(
    () => buildExerciseProgressList(workouts).slice(0, 10).map((e) => e.name),
    [workouts]
  );

  useEffect(() => {
    if (!visible) return undefined;

    startTimeRef.current = Date.now();
    restEndAtRef.current = null;
    setElapsedSeconds(0);
    setRestSecondsLeft(0);
    setRestExerciseName('');
    setStatusError('');
    setConfirmDiscard(false);
    setPickerOpen(false);
    setPreviewExercise(null);
    setSavedWorkout(false);
    setWorkoutTitle(routine?.name || 'Entrenamiento libre');
    setExercises(buildInitialExercises(routine, workouts));

    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      if (restEndAtRef.current !== null) {
        const left = Math.max(0, Math.ceil((restEndAtRef.current - Date.now()) / 1000));
        setRestSecondsLeft(left);
        if (left === 0) {
          restEndAtRef.current = null;
          setRestExerciseName('');
        }
      }
    }, 500);

    return () => clearInterval(timer);
    // Se reinicia únicamente al abrir/cambiar de rutina
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, routine]);

  const startRestTimer = (seconds, exerciseName) => {
    if (!seconds || seconds <= 0) {
      restEndAtRef.current = null;
      setRestSecondsLeft(0);
      setRestExerciseName('');
      return;
    }
    restEndAtRef.current = Date.now() + seconds * 1000;
    setRestSecondsLeft(seconds);
    setRestExerciseName(exerciseName || '');
  };

  const adjustRestTimer = (deltaSeconds) => {
    if (restEndAtRef.current === null) return;
    const nextEnd = restEndAtRef.current + deltaSeconds * 1000;
    const left = Math.max(0, Math.ceil((nextEnd - Date.now()) / 1000));
    if (left <= 0) {
      restEndAtRef.current = null;
      setRestSecondsLeft(0);
      setRestExerciseName('');
      return;
    }
    restEndAtRef.current = nextEnd;
    setRestSecondsLeft(left);
  };

  const skipRestTimer = () => {
    restEndAtRef.current = null;
    setRestSecondsLeft(0);
    setRestExerciseName('');
  };

  const completedSets = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );

  // El volumen efectivo excluye series de calentamiento (type === 'W'), igual que strengthStats.js
  const effectiveVolumeKg = exercises.reduce(
    (acc, ex) =>
      acc +
      ex.sets.reduce((setSum, s) => {
        if (!s.completed || s.type === 'W') return setSum;
        return setSum + Math.max(0, parseDecimal(s.kg)) * Math.max(0, parseInteger(s.reps));
      }, 0),
    0
  );

  const updateExerciseField = (exerciseId, field, value) => {
    setExercises((prev) =>
      prev.map((ex) => (ex.id === exerciseId ? { ...ex, [field]: value } : ex))
    );
  };

  const cycleExerciseRest = (exerciseId) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const pos = REST_VALUES.indexOf(ex.rest_seconds);
        const nextSec = REST_VALUES[(pos + 1) % REST_VALUES.length];
        return { ...ex, rest_seconds: nextSec };
      })
    );
  };

  const updateSetField = (exerciseId, setId, field, value) => {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id !== exerciseId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, [field]: value } : s)),
            }
      )
    );
  };

  const cycleSetType = (exerciseId, setId) => {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id !== exerciseId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => {
                if (s.id !== setId) return s;
                const idx = SET_TYPE_ORDER.indexOf(s.type);
                const nextType = SET_TYPE_ORDER[(idx + 1) % SET_TYPE_ORDER.length];
                return { ...s, type: nextType };
              }),
            }
      )
    );
  };

  const toggleSetCompleted = (exerciseId, setId) => {
    setStatusError('');
    let completedNow = false;
    let targetExercise = null;

    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s;
            completedNow = !s.completed;
            targetExercise = ex;
            return { ...s, completed: completedNow };
          }),
        };
      })
    );

    if (completedNow && targetExercise && targetExercise.rest_seconds > 0) {
      startRestTimer(targetExercise.rest_seconds, targetExercise.name);
    }
  };

  const addSetToExercise = (exerciseId) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        const prevData = getPreviousExerciseData(ex.name, workouts);
        const nextIndex = ex.sets.length;
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: makeId('set'),
              type: lastSet?.type === 'W' ? 'N' : lastSet?.type || 'N',
              previous: prevData?.sets?.[nextIndex]?.label || '-',
              kg: lastSet ? lastSet.kg : '20',
              reps: lastSet ? lastSet.reps : '10',
              completed: false,
            },
          ],
        };
      })
    );
  };

  const removeSetFromExercise = (exerciseId, setId) => {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id !== exerciseId
          ? ex
          : { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
      )
    );
  };

  const removeExercise = (exerciseId) => {
    setExercises((prev) => prev.filter((ex) => ex.id !== exerciseId));
  };

  const handleAddExercise = (picked) => {
    if (!picked?.name) return;
    const prevData = getPreviousExerciseData(picked.name, workouts);
    const defaultKg = prevData?.sets?.[0]?.kg ?? 20;
    const defaultReps = prevData?.sets?.[0]?.reps ?? 10;

    setExercises((prev) => [
      ...prev,
      {
        id: makeId('ex'),
        name: picked.name,
        muscle_group: picked.muscle_group || 'General',
        equipment: picked.equipment || 'General',
        rest_seconds: 90,
        notes: '',
        previousNote: prevData?.notes || '',
        sets: [
          {
            id: makeId('set'),
            type: 'N',
            previous: prevData?.sets?.[0]?.label || '-',
            kg: String(defaultKg),
            reps: String(defaultReps),
            completed: false,
          },
        ],
      },
    ]);
    setPickerOpen(false);
  };

  const handleRequestClose = () => {
    if (saving) return;
    if (previewExercise) {
      setPreviewExercise(null);
      return;
    }
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    setConfirmDiscard(true);
  };

  const handleFinishWorkout = async () => {
    if (saving) return;

    if (savedWorkout) {
      await onWorkoutFinished?.();
      onClose();
      return;
    }

    if (completedSets === 0) {
      setStatusError('Marca al menos una serie con ✓ antes de terminar.');
      return;
    }

    setSaving(true);
    setStatusError('');
    skipRestTimer();

    const exercisesLog = exercises
      .map((ex) => ({
        name: ex.name,
        muscle_group: ex.muscle_group,
        equipment: ex.equipment || 'General',
        rest_seconds: Number.isFinite(Number(ex.rest_seconds))
          ? Number(ex.rest_seconds)
          : 90,
        notes: (ex.notes || '').trim(),
        sets: ex.sets
          .filter((s) => s.completed)
          .map((s) => ({
            type: SET_TYPES[s.type] ? s.type : 'N',
            kg: Math.max(0, parseDecimal(s.kg)),
            reps: Math.max(0, parseInteger(s.reps)),
          })),
      }))
      .filter((ex) => ex.sets.length > 0);

    try {
      await crearRegistro('strength_workouts', {
        routine_id: routine?.id ?? null,
        routine_name: workoutTitle.trim() || 'Entrenamiento libre',
        duration_seconds: elapsedSeconds,
        total_volume_kg: Math.round(effectiveVolumeKg * 100) / 100,
        completed_sets: completedSets,
        exercises_log: exercisesLog,
      });
      setSavedWorkout(true);
    } catch (error) {
      setSaving(false);
      setStatusError(
        `Error al guardar: ${error.message || 'No se pudo guardar el entrenamiento.'}`
      );
      return;
    }

    try {
      await onWorkoutFinished?.();
    } catch {
      // Ya se persistió en backend; no se re-crea si el refresco falla
    } finally {
      setSaving(false);
      onClose();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleRequestClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.topBar}>
            <View style={styles.backGroup}>
              <TouchableOpacity
                onPress={handleRequestClose}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Minimizar o descartar entrenamiento"
              >
                <Ionicons name="chevron-down" size={24} color="#FFF" />
              </TouchableOpacity>
              <TextInput
                style={styles.titleInput}
                value={workoutTitle}
                onChangeText={setWorkoutTitle}
                placeholder="Nombre del entrenamiento"
                placeholderTextColor="#77858F"
                maxLength={120}
              />
            </View>

            <TouchableOpacity
              style={[styles.finishBtn, saving && { opacity: 0.7 }]}
              onPress={handleFinishWorkout}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#121212" />
              ) : (
                <Text style={styles.finishBtnText}>Terminar</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.liveStatsBar}>
            <View style={styles.liveStatItem}>
              <Text style={styles.liveStatLabel}>Duración</Text>
              <Text style={styles.liveStatHighlight}>
                {formatDurationClock(elapsedSeconds)}
              </Text>
            </View>
            <View style={styles.liveStatItem}>
              <Text style={styles.liveStatLabel}>Vol. efectivo</Text>
              <Text style={styles.liveStatValue}>
                {Math.round(effectiveVolumeKg).toLocaleString()} kg
              </Text>
            </View>
            <View style={styles.liveStatItem}>
              <Text style={styles.liveStatLabel}>Series</Text>
              <Text style={styles.liveStatValue}>{completedSets}</Text>
            </View>
          </View>

          {restSecondsLeft > 0 ? (
            <View style={styles.restBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.restLabel} numberOfLines={1}>
                  Descanso · {restExerciseName || 'Siguiente serie'}
                </Text>
                <Text style={styles.restTime}>{formatDurationClock(restSecondsLeft)}</Text>
              </View>
              <TouchableOpacity
                style={styles.restActionBtn}
                onPress={() => adjustRestTimer(-15)}
              >
                <Text style={styles.restActionText}>-15s</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.restActionBtn}
                onPress={() => adjustRestTimer(15)}
              >
                <Text style={styles.restActionText}>+15s</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.restSkipBtn} onPress={skipRestTimer}>
                <Text style={styles.restSkipText}>Omitir</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {statusError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{statusError}</Text>
            </View>
          ) : null}

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {exercises.length === 0 ? (
              <View style={styles.emptyWorkoutBox}>
                <Ionicons name="barbell-outline" size={34} color="#77858F" />
                <Text style={styles.emptyWorkoutTitle}>Entrenamiento vacío</Text>
                <Text style={styles.emptyWorkoutDesc}>
                  Agrega ejercicios desde el catálogo para registrar series, pesos y tiempos de descanso.
                </Text>
              </View>
            ) : (
              exercises.map((exercise) => {
                let workIndex = 0;
                return (
                  <View key={exercise.id} style={styles.exerciseBlock}>
                    <View style={styles.exerciseHeader}>
                      <TouchableOpacity
                        style={styles.exerciseIcon}
                        onPress={() => setPreviewExercise(exercise)}
                        accessibilityLabel={`Ver técnica de ${exercise.name}`}
                      >
                        <Ionicons name="play" size={16} color="#00E676" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => setPreviewExercise(exercise)}
                      >
                        <Text style={styles.exerciseName}>{exercise.name}</Text>
                        <Text style={styles.exerciseMuscle}>
                          {exercise.muscle_group} · {exercise.equipment || 'General'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.restBadgeBtn}
                        onPress={() => cycleExerciseRest(exercise.id)}
                        accessibilityLabel="Cambiar tiempo de descanso"
                      >
                        <Ionicons name="timer-outline" size={13} color="#38BDF8" />
                        <Text style={styles.restBadgeText}>
                          {formatRestLabel(exercise.rest_seconds)}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.removeExBtn}
                        onPress={() => removeExercise(exercise.id)}
                        accessibilityLabel={`Eliminar ${exercise.name}`}
                      >
                        <Ionicons name="trash-outline" size={18} color="#FF8A80" />
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      style={styles.notesInput}
                      value={exercise.notes}
                      onChangeText={(val) => updateExerciseField(exercise.id, 'notes', val)}
                      placeholder={
                        exercise.previousNote
                          ? `Nota anterior: ${exercise.previousNote}`
                          : 'Agregar nota (agarre, tempo, RPE)...'
                      }
                      placeholderTextColor="#6E7A73"
                      maxLength={160}
                    />

                    <View style={styles.tableHeader}>
                      <Text style={[styles.colHeader, styles.colSet]}>SERIE</Text>
                      <Text style={[styles.colHeader, styles.colPrev]}>ANTERIOR</Text>
                      <Text style={[styles.colHeader, styles.colInput]}>KG</Text>
                      <Text style={[styles.colHeader, styles.colInput]}>REPS</Text>
                      <View style={styles.colCheck}>
                        <Ionicons name="checkmark" size={15} color="#88938C" />
                      </View>
                      <View style={styles.colDelete} />
                    </View>

                    {exercise.sets.map((setItem) => {
                      const meta = SET_TYPES[setItem.type] || SET_TYPES.N;
                      const displayLabel =
                        setItem.type === 'N' ? String(++workIndex) : meta.shortLabel;

                      return (
                        <View
                          key={setItem.id}
                          style={[styles.setRow, setItem.completed && styles.setRowCompleted]}
                        >
                          <TouchableOpacity
                            style={styles.colSet}
                            onPress={() => cycleSetType(exercise.id, setItem.id)}
                            accessibilityLabel={`Tipo de serie: ${meta.label}. Toca para cambiar`}
                          >
                            <View
                              style={[
                                styles.setNumberBadge,
                                {
                                  backgroundColor: setItem.completed ? '#173326' : meta.bg,
                                  borderColor: setItem.type !== 'N' ? meta.color : 'transparent',
                                  borderWidth: setItem.type !== 'N' ? 1 : 0,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.setNumberText,
                                  {
                                    color:
                                      setItem.type !== 'N'
                                        ? meta.color
                                        : setItem.completed
                                        ? '#00E676'
                                        : '#FFF',
                                  },
                                ]}
                              >
                                {displayLabel}
                              </Text>
                            </View>
                          </TouchableOpacity>

                          <Text style={[styles.prevText, styles.colPrev]} numberOfLines={1}>
                            {setItem.previous}
                          </Text>

                          <View style={styles.colInput}>
                            <TextInput
                              style={[styles.numInput, setItem.completed && styles.numInputDone]}
                              value={setItem.kg}
                              onChangeText={(val) =>
                                updateSetField(exercise.id, setItem.id, 'kg', val)
                              }
                              keyboardType="decimal-pad"
                              selectTextOnFocus
                            />
                          </View>

                          <View style={styles.colInput}>
                            <TextInput
                              style={[styles.numInput, setItem.completed && styles.numInputDone]}
                              value={setItem.reps}
                              onChangeText={(val) =>
                                updateSetField(exercise.id, setItem.id, 'reps', val)
                              }
                              keyboardType="numeric"
                              selectTextOnFocus
                            />
                          </View>

                          <TouchableOpacity
                            style={[styles.checkBtn, setItem.completed && styles.checkBtnDone]}
                            onPress={() => toggleSetCompleted(exercise.id, setItem.id)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: setItem.completed }}
                          >
                            <Ionicons
                              name="checkmark"
                              size={18}
                              color={setItem.completed ? '#121212' : '#77858F'}
                            />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.colDelete}
                            onPress={() => removeSetFromExercise(exercise.id, setItem.id)}
                            accessibilityLabel="Eliminar serie"
                          >
                            <Ionicons name="close" size={16} color="#77858F" />
                          </TouchableOpacity>
                        </View>
                      );
                    })}

                    <TouchableOpacity
                      style={styles.addSetBtn}
                      onPress={() => addSetToExercise(exercise.id)}
                    >
                      <Ionicons name="add" size={16} color="#FFF" />
                      <Text style={styles.addSetBtnText}>Agregar Serie</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}

            <TouchableOpacity
              style={styles.addExerciseBtn}
              onPress={() => setPickerOpen(true)}
            >
              <Ionicons name="add-circle-outline" size={20} color="#00E676" />
              <Text style={styles.addExerciseBtnText}>Agregar Ejercicio del Catálogo</Text>
            </TouchableOpacity>
          </ScrollView>

          <ExercisePickerOverlay
            visible={pickerOpen}
            title="Agregar ejercicio"
            recentNames={recentExerciseNames}
            onSelect={handleAddExercise}
            onClose={() => setPickerOpen(false)}
          />

          <ExercisePreviewOverlay
            exercise={previewExercise}
            onClose={() => setPreviewExercise(null)}
          />

          {confirmDiscard ? (
            <View style={styles.overlayBackdrop}>
              <View style={styles.modalPanel}>
                <Text style={styles.modalTitle}>¿Descartar entrenamiento?</Text>
                <Text style={styles.modalDesc}>
                  Si sales sin presionar Terminar, el progreso de esta sesión no se guardará.
                </Text>
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setConfirmDiscard(false)}
                  >
                    <Text style={styles.cancelText}>Seguir entrenando</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.discardBtn}
                    onPress={() => {
                      setConfirmDiscard(false);
                      skipRestTimer();
                      onClose();
                    }}
                  >
                    <Text style={styles.discardText}>Descartar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121212' },
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#252926',
  },
  backGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  titleInput: { color: '#FFF', fontSize: 16, fontWeight: '700', flex: 1, paddingVertical: 4 },
  finishBtn: {
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  finishBtnText: { color: '#121212', fontSize: 14, fontWeight: '700' },
  liveStatsBar: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#181B19',
    borderBottomWidth: 1,
    borderBottomColor: '#252926',
  },
  liveStatItem: { flex: 1 },
  liveStatLabel: { color: '#88938C', fontSize: 11, fontWeight: '600', marginBottom: 2 },
  liveStatHighlight: { color: '#00E676', fontSize: 16, fontWeight: '700' },
  liveStatValue: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  restBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#132B3A',
    borderBottomWidth: 1,
    borderBottomColor: '#38BDF8',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  restLabel: { color: '#9CCCE3', fontSize: 11, fontWeight: '600' },
  restTime: { color: '#38BDF8', fontSize: 17, fontWeight: '800' },
  restActionBtn: {
    backgroundColor: '#1E3C4E',
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  restActionText: { color: '#E0F2FE', fontSize: 12, fontWeight: '700' },
  restSkipBtn: {
    backgroundColor: '#38BDF8',
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  restSkipText: { color: '#121212', fontSize: 12, fontWeight: '800' },
  errorBanner: { backgroundColor: '#3A1816', paddingHorizontal: 16, paddingVertical: 8 },
  errorBannerText: { color: '#FF8A80', fontSize: 12, fontWeight: '600' },
  scrollArea: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 36 },
  emptyWorkoutBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyWorkoutTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  emptyWorkoutDesc: { color: '#AAA', fontSize: 13, textAlign: 'center', maxWidth: 280 },
  exerciseBlock: {
    backgroundColor: '#1A1D1B',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  exerciseIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#173326',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseName: { color: '#00E676', fontSize: 15.5, fontWeight: '700' },
  exerciseMuscle: { color: '#88938C', fontSize: 11, marginTop: 1 },
  restBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#132B3A',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  restBadgeText: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
  removeExBtn: { padding: 5 },
  notesInput: {
    backgroundColor: '#121412',
    borderColor: '#2B322E',
    borderWidth: 1,
    borderRadius: 7,
    color: '#D5DDD8',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#262B28',
    marginBottom: 6,
  },
  colHeader: { color: '#88938C', fontSize: 10, fontWeight: '700', textAlign: 'center' },
  colSet: { width: 40, alignItems: 'center', justifyContent: 'center' },
  colPrev: { flex: 1, textAlign: 'center' },
  colInput: { width: 62, paddingHorizontal: 3 },
  colCheck: { width: 36, alignItems: 'center' },
  colDelete: { width: 24, alignItems: 'center', justifyContent: 'center' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 4,
  },
  setRowCompleted: { backgroundColor: '#152B20' },
  setNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: '#252A27',
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumberText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  prevText: { color: '#88938C', fontSize: 12 },
  numInput: {
    backgroundColor: '#121412',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 8,
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 6,
  },
  numInputDone: { borderColor: '#00E676', backgroundColor: '#12221A' },
  checkBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#252A27',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  checkBtnDone: { backgroundColor: '#00E676' },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#252A27',
    borderRadius: 8,
    paddingVertical: 9,
    marginTop: 8,
  },
  addSetBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  addExerciseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#173326',
    borderColor: '#00E676',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
  },
  addExerciseBtnText: { color: '#00E676', fontSize: 14, fontWeight: '700' },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.8)',
    zIndex: 90,
  },
  modalPanel: {
    backgroundColor: '#1B1E1C',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: { color: '#FFF', fontSize: 18, fontWeight: '700', marginBottom: 10 },
  modalDesc: { color: '#C4CCC7', fontSize: 14, lineHeight: 20, marginBottom: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: '#D2D8D4', fontSize: 14, fontWeight: '600' },
  discardBtn: {
    backgroundColor: '#B3261E',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  discardText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});