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
import { COLORS, RADIUS } from '../theme/theme';
import { formatNumber, parseDecimal, parseInteger } from '../utils/format';
import {
  buildExerciseProgressList,
  formatDurationClock,
  getPreviousExerciseData,
} from '../utils/strengthStats';
import {
  cancelarNotificacion,
  notificarAhora,
  programarTemporizador,
} from '../utils/notificaciones';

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, routine]);

  const startRestTimer = (seconds, exerciseName) => {
    if (!seconds || seconds <= 0) {
      restEndAtRef.current = null;
      setRestSecondsLeft(0);
      setRestExerciseName('');
      cancelarNotificacion('descanso-serie').catch(() => {});
      return;
    }
    restEndAtRef.current = Date.now() + seconds * 1000;
    setRestSecondsLeft(seconds);
    setRestExerciseName(exerciseName || '');
    programarTemporizador({
      id: 'descanso-serie',
      titulo: 'Descanso terminado',
      cuerpo: exerciseName
        ? `Siguiente serie de ${exerciseName}.`
        : 'Vuelve a FitYav para tu siguiente serie.',
      segundos: seconds,
      data: { pantalla: 'strength' },
    }).catch(() => {});
  };

  const adjustRestTimer = (deltaSeconds) => {
    if (restEndAtRef.current === null) return;
    const nextEnd = restEndAtRef.current + deltaSeconds * 1000;
    const left = Math.max(0, Math.ceil((nextEnd - Date.now()) / 1000));
    if (left <= 0) {
      restEndAtRef.current = null;
      setRestSecondsLeft(0);
      setRestExerciseName('');
      cancelarNotificacion('descanso-serie').catch(() => {});
      return;
    }
    restEndAtRef.current = nextEnd;
    setRestSecondsLeft(left);
    programarTemporizador({
      id: 'descanso-serie',
      titulo: 'Descanso terminado',
      cuerpo: restExerciseName
        ? `Siguiente serie de ${restExerciseName}.`
        : 'Vuelve a FitYav para tu siguiente serie.',
      segundos: left,
      data: { pantalla: 'strength' },
    }).catch(() => {});
  };

  const skipRestTimer = () => {
    restEndAtRef.current = null;
    setRestSecondsLeft(0);
    setRestExerciseName('');
    cancelarNotificacion('descanso-serie').catch(() => {});
  };

  const completedSets = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );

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
    const targetExercise = exercises.find((ex) => ex.id === exerciseId);
    const targetSet = targetExercise?.sets.find((s) => s.id === setId);
    const completedNow = Boolean(targetSet && !targetSet.completed);

    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === setId ? { ...s, completed: !s.completed } : s
          ),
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
      notificarAhora({
        id: 'rutina-completada',
        titulo: 'Entrenamiento guardado',
        cuerpo: `${workoutTitle.trim() || 'Entrenamiento libre'}: ${completedSets} series · ${formatNumber(Math.round(effectiveVolumeKg))} kg.`,
        data: { pantalla: 'strength' },
      }).catch(() => {});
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
                <Ionicons name="chevron-down" size={24} color={COLORS.text} />
              </TouchableOpacity>
              <TextInput
                style={styles.titleInput}
                value={workoutTitle}
                onChangeText={setWorkoutTitle}
                placeholder="Nombre del entrenamiento"
                placeholderTextColor={COLORS.textMuted}
                maxLength={120}
              />
            </View>

            <TouchableOpacity
              style={[styles.finishBtn, saving && { opacity: 0.7 }]}
              onPress={handleFinishWorkout}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={COLORS.textInverse} />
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
                {formatNumber(Math.round(effectiveVolumeKg))} kg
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
                <Ionicons name="barbell-outline" size={34} color={COLORS.textMuted} />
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
                        <Ionicons name="play" size={16} color={COLORS.accent} />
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
                        <Ionicons name="timer-outline" size={13} color={COLORS.blue} />
                        <Text style={styles.restBadgeText}>
                          {formatRestLabel(exercise.rest_seconds)}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.removeExBtn}
                        onPress={() => removeExercise(exercise.id)}
                        accessibilityLabel={`Eliminar ${exercise.name}`}
                      >
                        <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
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
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={160}
                    />

                    <View style={styles.tableHeader}>
                      <Text style={[styles.colHeader, styles.colSet]}>SERIE</Text>
                      <Text style={[styles.colHeader, styles.colPrev]}>ANTERIOR</Text>
                      <Text style={[styles.colHeader, styles.colInput]}>KG</Text>
                      <Text style={[styles.colHeader, styles.colInput]}>REPS</Text>
                      <View style={styles.colCheck}>
                        <Ionicons name="checkmark" size={15} color={COLORS.textMuted} />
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
                                  backgroundColor: setItem.completed ? COLORS.accentSoft : meta.bg,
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
                                        ? COLORS.accent
                                        : COLORS.text,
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
                              color={setItem.completed ? COLORS.textInverse : COLORS.textMuted}
                            />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.colDelete}
                            onPress={() => removeSetFromExercise(exercise.id, setItem.id)}
                            accessibilityLabel="Eliminar serie"
                          >
                            <Ionicons name="close" size={16} color={COLORS.textMuted} />
                          </TouchableOpacity>
                        </View>
                      );
                    })}

                    <TouchableOpacity
                      style={styles.addSetBtn}
                      onPress={() => addSetToExercise(exercise.id)}
                    >
                      <Ionicons name="add" size={16} color={COLORS.text} />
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
              <Ionicons name="add-circle-outline" size={20} color={COLORS.accent} />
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
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  titleInput: { color: COLORS.text, fontSize: 16, fontWeight: '700', flex: 1, paddingVertical: 4 },
  finishBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  finishBtnText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
  liveStatsBar: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  liveStatItem: { flex: 1 },
  liveStatLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600', marginBottom: 2 },
  liveStatHighlight: { color: COLORS.accent, fontSize: 16, fontWeight: '800' },
  liveStatValue: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  restBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.blueSoft,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.blue,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  restLabel: { color: '#9CCCE3', fontSize: 11, fontWeight: '600' },
  restTime: { color: COLORS.blue, fontSize: 17, fontWeight: '800' },
  restActionBtn: {
    backgroundColor: '#1E3C4E',
    borderRadius: RADIUS.sm - 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  restActionText: { color: '#E0F2FE', fontSize: 12, fontWeight: '700' },
  restSkipBtn: {
    backgroundColor: COLORS.blue,
    borderRadius: RADIUS.sm - 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  restSkipText: { color: COLORS.textInverse, fontSize: 12, fontWeight: '800' },
  errorBanner: { backgroundColor: COLORS.dangerSoft, paddingHorizontal: 16, paddingVertical: 8 },
  errorBannerText: { color: COLORS.dangerText, fontSize: 12, fontWeight: '600' },
  scrollArea: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 36 },
  emptyWorkoutBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyWorkoutTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  emptyWorkoutDesc: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 280 },
  exerciseBlock: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 14,
  },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  exerciseIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseName: { color: COLORS.accent, fontSize: 15.5, fontWeight: '700' },
  exerciseMuscle: { color: COLORS.textMuted, fontSize: 11, marginTop: 1 },
  restBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.blueSoft,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  restBadgeText: { color: COLORS.blue, fontSize: 11, fontWeight: '700' },
  removeExBtn: { padding: 5 },
  notesInput: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 7,
    color: COLORS.textSecondary,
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
    borderBottomColor: COLORS.border,
    marginBottom: 6,
  },
  colHeader: { color: COLORS.textMuted, fontSize: 10, fontWeight: '700', textAlign: 'center' },
  colSet: { width: 40, alignItems: 'center', justifyContent: 'center' },
  colPrev: { flex: 1, textAlign: 'center' },
  colInput: { width: 62, paddingHorizontal: 3 },
  colCheck: { width: 36, alignItems: 'center' },
  colDelete: { width: 24, alignItems: 'center', justifyContent: 'center' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    marginBottom: 4,
  },
  setRowCompleted: { backgroundColor: COLORS.accentSoft },
  setNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumberText: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  prevText: { color: COLORS.textMuted, fontSize: 12 },
  numInput: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 6,
  },
  numInputDone: { borderColor: COLORS.accent, backgroundColor: '#12221A' },
  checkBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  checkBtnDone: { backgroundColor: COLORS.accent },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 9,
    marginTop: 8,
  },
  addSetBtnText: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  addExerciseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingVertical: 12,
  },
  addExerciseBtnText: { color: COLORS.accent, fontSize: 14, fontWeight: '700' },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: COLORS.backdrop,
    zIndex: 110,
    elevation: 45,
  },
  modalPanel: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 20,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  modalDesc: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  discardBtn: {
    backgroundColor: COLORS.dangerSolid,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  discardText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
});