import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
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
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { ExercisePickerOverlay } from '../components/ExercisePickerModal';
import { REST_OPTIONS, SET_TYPES, WORKOUT_TEMPLATES } from '../data/exercises-catalog';
import { actualizarRegistro, crearRegistro, eliminarRegistro } from '../services/api';
import { parseDecimal, parseInteger } from '../utils/format';
import {
  annotateWorkoutsWithPRs,
  buildExerciseProgressList,
  formatDurationShort,
  formatRelativeDate,
  formatVolumeCompact,
  getBestSet,
  getLastPerformedForRoutine,
  getWeeklyActivity,
} from '../utils/strengthStats';
import ActiveWorkoutScreen from './ActiveWorkoutScreen';
import { notificarUnaVez } from '../utils/notificaciones';

const WEEKDAY_SHORT = {
  0: 'D',
  1: 'L',
  2: 'M',
  3: 'M',
  4: 'J',
  5: 'V',
  6: 'S',
};

const parseDayMeta = (dateStr, fallbackLabel) => {
  const match = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return {
      dayNumber: '',
      shortLabel: fallbackLabel === 'X' ? 'M' : fallbackLabel || '',
    };
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const weekday = new Date(year, month, day).getDay();
  return {
    dayNumber: String(day),
    shortLabel: WEEKDAY_SHORT[weekday] || fallbackLabel || '',
  };
};

function ExerciseProgressChart({ points, metric = 'maxWeight' }) {
  const width = 300;
  const height = 156;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const recent = points.slice(-8);
  const values = recent.map((p) => Number(p[metric] || 0));
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const range = Math.max(maxVal - minVal, 1);

  const coords = recent.map((p, i) => {
    const x =
      recent.length === 1
        ? padLeft + chartW / 2
        : padLeft + (i / (recent.length - 1)) * chartW;
    const y = padTop + chartH - ((Number(p[metric] || 0) - minVal) / range) * chartH;
    return { x, y, val: Number(p[metric] || 0), dateLabel: p.dateLabel };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <View style={styles.chartWrap}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + chartH * (1 - ratio);
          const labelVal = Math.round(minVal + range * ratio);
          return (
            <Line
              key={`grid-${ratio}`}
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#262B28"
              strokeWidth={1}
            />
          );
        })}
        <SvgText x={padLeft - 6} y={padTop + 4} fill="#88938C" fontSize="9" textAnchor="end">
          {Math.round(maxVal)}
        </SvgText>
        <SvgText
          x={padLeft - 6}
          y={padTop + chartH + 3}
          fill="#88938C"
          fontSize="9"
          textAnchor="end"
        >
          {Math.round(minVal)}
        </SvgText>

        {coords.length > 1 ? (
          <Polyline
            points={polylinePoints}
            fill="none"
            stroke="#00E676"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {coords.map((c, idx) => (
          <Circle
            key={`pt-${idx}`}
            cx={c.x}
            cy={c.y}
            r={4}
            fill="#00E676"
            stroke="#121412"
            strokeWidth={1.5}
          />
        ))}

        {coords.map((c, idx) => {
          if (coords.length > 5 && idx !== 0 && idx !== coords.length - 1 && idx % 2 !== 0) {
            return null;
          }
          return (
            <SvgText
              key={`lbl-${idx}`}
              x={c.x}
              y={height - 8}
              fill="#88938C"
              fontSize="9"
              textAnchor="middle"
            >
              {c.dateLabel}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}

export default function StrengthScreen({ routines = [], workouts = [], onRefresh }) {
  const [activeTab, setActiveTab] = useState('train'); // 'train' | 'history' | 'progress'
  const [activeWorkoutVisible, setActiveWorkoutVisible] = useState(false);
  const [selectedRoutine, setSelectedRoutine] = useState(null);

  // Constructor de rutinas
  const [builderVisible, setBuilderVisible] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState(null);
  const [routineName, setRoutineName] = useState('');
  const [draftExercises, setDraftExercises] = useState([]);
  const [builderPickerOpen, setBuilderPickerOpen] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [savingRoutine, setSavingRoutine] = useState(false);

  // Confirmaciones y detalle
  const [routineToDelete, setRoutineToDelete] = useState(null);
  const [deletingRoutine, setDeletingRoutine] = useState(false);
  const [workoutDetail, setWorkoutDetail] = useState(null);
  const [workoutToDelete, setWorkoutToDelete] = useState(null);
  const [deletingWorkout, setDeletingWorkout] = useState(false);
  const [savingTemplateKey, setSavingTemplateKey] = useState(null);

  // Progreso
  const [selectedProgressKey, setSelectedProgressKey] = useState(null);
  const [progressMetric, setProgressMetric] = useState('maxWeight'); // 'maxWeight' | 'best1RM' | 'totalVolume'

  const annotatedWorkouts = useMemo(() => annotateWorkoutsWithPRs(workouts), [workouts]);
  const weekly = useMemo(() => getWeeklyActivity(workouts), [workouts]);
  const progressList = useMemo(() => buildExerciseProgressList(workouts), [workouts]);

  const seenWorkoutIdsRef = useRef(new Set(workouts.map((w) => String(w.id))));

  useEffect(() => {
    const ahora = Date.now();
    for (const w of annotatedWorkouts) {
      const wid = String(w.id);
      if (seenWorkoutIdsRef.current.has(wid)) continue;
      seenWorkoutIdsRef.current.add(wid);
      const createdMs = new Date(w.created_at).getTime();
      const esReciente =
        Number.isFinite(createdMs) && ahora - createdMs < 10 * 60 * 1000;
      if (esReciente && w.prCount > 0) {
        notificarUnaVez({
          clave: `pr-logro-${wid}`,
          id: `pr-logro-${wid}`,
          titulo: 'Nuevo récord personal',
          cuerpo: `Lograste ${w.prCount} ${w.prCount === 1 ? 'PR' : 'PRs'} en ${w.routine_name}.`,
          data: { pantalla: 'strength' },
        }).catch(() => {});
      }
    }
  }, [annotatedWorkouts]);

  const recentExerciseNames = useMemo(
    () => progressList.slice(0, 10).map((e) => e.name),
    [progressList]
  );

  const totalVolume = useMemo(
    () => workouts.reduce((sum, w) => sum + Number(w.total_volume_kg || 0), 0),
    [workouts]
  );
  const totalSeries = useMemo(
    () => workouts.reduce((sum, w) => sum + Number(w.completed_sets || 0), 0),
    [workouts]
  );

  const activeProgressItem =
    progressList.find((e) => e.key === selectedProgressKey) || progressList[0] || null;

  // --- Acciones del constructor de rutinas ---
  const openCreateRoutine = () => {
    setEditingRoutine(null);
    setRoutineName('');
    setDraftExercises([]);
    setBuilderError('');
    setBuilderPickerOpen(false);
    setBuilderVisible(true);
  };

  const openEditRoutine = (routine) => {
    setEditingRoutine(routine);
    setRoutineName(routine.name || '');
    setDraftExercises(
      (routine.exercises || []).map((ex, i) => ({
        id: ex.id || `draft-${i}`,
        name: ex.name,
        muscle_group: ex.muscle_group || 'General',
        equipment: ex.equipment || 'General',
        rest_seconds: Number.isFinite(Number(ex.rest_seconds)) ? Number(ex.rest_seconds) : 90,
        notes: ex.notes || '',
        numSets: String(ex.sets?.length || 3),
        reps: String(ex.sets?.[0]?.reps ?? 10),
        kg: String(ex.sets?.[0]?.kg ?? 20),
      }))
    );
    setBuilderError('');
    setBuilderPickerOpen(false);
    setBuilderVisible(true);
  };

  const addDraftExercise = (picked) => {
    setDraftExercises((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: picked.name,
        muscle_group: picked.muscle_group || 'General',
        equipment: picked.equipment || 'General',
        rest_seconds: 90,
        notes: '',
        numSets: '3',
        reps: '10',
        kg: '20',
      },
    ]);
    setBuilderPickerOpen(false);
    setBuilderError('');
  };

  const updateDraftField = (id, field, value) => {
    setDraftExercises((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const moveDraftExercise = (id, dir) => {
    setDraftExercises((prev) => {
      const idx = prev.findIndex((x) => x.id === id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(next, 0, moved);
      return copy;
    });
  };

  const cycleDraftRest = (id) => {
    const allowed = REST_OPTIONS.map((o) => o.seconds);
    setDraftExercises((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const pos = allowed.indexOf(item.rest_seconds);
        const nextSec = allowed[(pos + 1) % allowed.length];
        return { ...item, rest_seconds: nextSec };
      })
    );
  };

  const removeDraftExercise = (id) => {
    setDraftExercises((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveRoutine = async () => {
    const cleanName = routineName.trim();
    if (!cleanName) {
      setBuilderError('Escribe un nombre para la rutina (ej. Lower A, Upper B).');
      return;
    }
    if (draftExercises.length === 0) {
      setBuilderError('Agrega al menos un ejercicio desde el catálogo.');
      return;
    }

    const exercisesPayload = draftExercises.map((ex) => {
      const count = Math.max(1, Math.min(12, parseInteger(ex.numSets) || 3));
      const repsVal = Math.max(1, parseInteger(ex.reps) || 10);
      const kgVal = Math.max(0, parseDecimal(ex.kg));
      return {
        id: ex.id,
        name: ex.name,
        muscle_group: ex.muscle_group,
        equipment: ex.equipment,
        rest_seconds: ex.rest_seconds,
        notes: (ex.notes || '').trim(),
        sets: Array.from({ length: count }, () => ({
          type: 'N',
          kg: String(kgVal),
          reps: String(repsVal),
        })),
      };
    });

    try {
      setSavingRoutine(true);
      setBuilderError('');
      const payload = { name: cleanName, exercises: exercisesPayload };

      if (editingRoutine) {
        await actualizarRegistro('strength_routines', editingRoutine.id, payload);
      } else {
        await crearRegistro('strength_routines', payload);
      }

      await onRefresh();
      setBuilderVisible(false);
      setEditingRoutine(null);
    } catch (error) {
      setBuilderError(error.message || 'No se pudo guardar la rutina.');
    } finally {
      setSavingRoutine(false);
    }
  };

  const handleDuplicateRoutine = async (routine) => {
    try {
      await crearRegistro('strength_routines', {
        name: `${routine.name} (copia)`.slice(0, 120),
        exercises: routine.exercises || [],
      });
      await onRefresh();
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo duplicar la rutina.');
    }
  };

  const handleSaveTemplateAsRoutine = async (tpl) => {
    if (savingTemplateKey) return;
    try {
      setSavingTemplateKey(tpl.key);
      await crearRegistro('strength_routines', {
        name: tpl.name,
        exercises: tpl.exercises,
      });
      await onRefresh();
      Alert.alert('Rutina guardada', `“${tpl.name}” ya está en Mis rutinas.`);
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo guardar la plantilla.');
    } finally {
      setSavingTemplateKey(null);
    }
  };

  const handleSaveWorkoutAsRoutine = async (workout) => {
    const log = Array.isArray(workout?.exercises_log) ? workout.exercises_log : [];
    if (log.length === 0) {
      Alert.alert('Sin ejercicios', 'Este entrenamiento no tiene ejercicios detallados.');
      return;
    }

    try {
      const exercises = log.map((ex, idx) => ({
        id: `tpl-${Date.now()}-${idx}`,
        name: ex.name,
        muscle_group: ex.muscle_group || 'General',
        equipment: ex.equipment || 'General',
        rest_seconds: Number.isFinite(Number(ex.rest_seconds)) ? Number(ex.rest_seconds) : 90,
        notes: ex.notes || '',
        sets: (ex.sets || []).map((s) => ({
          type: SET_TYPES[s?.type] ? s.type : 'N',
          kg: String(s?.kg ?? 0),
          reps: String(s?.reps ?? 10),
        })),
      }));

      await crearRegistro('strength_routines', {
        name: workout.routine_name || 'Rutina guardada',
        exercises,
      });
      await onRefresh();
      setWorkoutDetail(null);
      setActiveTab('train');
      Alert.alert('Listo', 'Se creó una rutina con los ejercicios de este entrenamiento.');
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo guardar como rutina.');
    }
  };

  const handleDeleteRoutine = async () => {
    if (!routineToDelete || deletingRoutine) return;
    try {
      setDeletingRoutine(true);
      await eliminarRegistro('strength_routines', routineToDelete.id);
      setRoutineToDelete(null);
      await onRefresh();
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo eliminar la rutina.');
    } finally {
      setDeletingRoutine(false);
    }
  };

  const handleDeleteWorkout = async () => {
    if (!workoutToDelete || deletingWorkout) return;
    try {
      setDeletingWorkout(true);
      await eliminarRegistro('strength_workouts', workoutToDelete.id);
      if (workoutDetail?.id === workoutToDelete.id) setWorkoutDetail(null);
      setWorkoutToDelete(null);
      await onRefresh();
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo eliminar el entrenamiento.');
    } finally {
      setDeletingWorkout(false);
    }
  };

  // --- Renderizadores ---
  const renderRoutineCard = ({ item }) => {
    const exerciseList = Array.isArray(item.exercises) ? item.exercises : [];
    const totalRoutineSets = exerciseList.reduce(
      (sum, ex) => sum + (Array.isArray(ex.sets) ? ex.sets.length : 1),
      0
    );
    const muscleTags = Array.from(
      new Set(exerciseList.map((ex) => ex.muscle_group).filter((m) => m && m !== 'General'))
    ).slice(0, 3);
    const lastWorkout = getLastPerformedForRoutine(item, workouts);

    const summary = exerciseList
      .map((ex) => `${ex.name} (${ex.sets?.length ?? 1}×${ex.sets?.[0]?.reps ?? 10})`)
      .join(', ');

    return (
      <View style={styles.routineCard}>
        <View style={styles.routineHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.routineTitle}>{item.name}</Text>
            <Text style={styles.routineMeta}>
              {exerciseList.length} ejercicios · {totalRoutineSets} series
              {lastWorkout ? ` · Última: ${formatRelativeDate(lastWorkout.created_at)}` : ''}
            </Text>
          </View>
          <View style={styles.routineIconRow}>
            <TouchableOpacity
              style={styles.smallIconBtn}
              onPress={() => handleDuplicateRoutine(item)}
              accessibilityLabel="Duplicar rutina"
            >
              <Ionicons name="copy-outline" size={17} color="#9FB0A6" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallIconBtn}
              onPress={() => openEditRoutine(item)}
              accessibilityLabel="Editar rutina"
            >
              <Ionicons name="create-outline" size={18} color="#B8C7D2" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallIconBtn}
              onPress={() => setRoutineToDelete(item)}
              accessibilityLabel="Eliminar rutina"
            >
              <Ionicons name="trash-outline" size={18} color="#FF8A80" />
            </TouchableOpacity>
          </View>
        </View>

        {muscleTags.length > 0 ? (
          <View style={styles.tagRow}>
            {muscleTags.map((tag) => (
              <Text key={tag} style={styles.muscleTag}>
                {tag}
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={styles.routineSummary} numberOfLines={2}>
          {summary || 'Sin ejercicios configurados'}
        </Text>

        <TouchableOpacity
          style={styles.startRoutineBtn}
          onPress={() => {
            setSelectedRoutine(item);
            setActiveWorkoutVisible(true);
          }}
        >
          <Ionicons name="play" size={15} color="#121212" />
          <Text style={styles.startRoutineBtnText}>Empezar Rutina</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderHistoryCard = ({ item }) => {
    const log = Array.isArray(item.exercises_log) ? item.exercises_log : [];

    return (
      <TouchableOpacity
        style={styles.historyCard}
        activeOpacity={0.8}
        onPress={() => setWorkoutDetail(item)}
      >
        <View style={styles.historyTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.historyTitle}>{item.routine_name}</Text>
            <Text style={styles.historyDate}>{formatRelativeDate(item.created_at)}</Text>
          </View>
          {item.prCount > 0 ? (
            <View style={styles.prBadge}>
              <Ionicons name="trophy" size={12} color="#FFD166" />
              <Text style={styles.prBadgeText}>
                {item.prCount} {item.prCount === 1 ? 'PR' : 'PRs'}
              </Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={styles.smallIconBtn}
            onPress={() => setWorkoutToDelete(item)}
            accessibilityLabel="Eliminar entrenamiento"
          >
            <Ionicons name="trash-outline" size={17} color="#FF8A80" />
          </TouchableOpacity>
        </View>

        <View style={styles.historyMetricsRow}>
          <View style={styles.historyMetric}>
            <Text style={styles.historyMetricLbl}>Tiempo</Text>
            <Text style={styles.historyMetricVal}>
              {formatDurationShort(item.duration_seconds)}
            </Text>
          </View>
          <View style={styles.historyMetric}>
            <Text style={styles.historyMetricLbl}>Volumen</Text>
            <Text style={styles.historyMetricVal}>
              {formatVolumeCompact(item.total_volume_kg)}
            </Text>
          </View>
          <View style={styles.historyMetric}>
            <Text style={styles.historyMetricLbl}>Series</Text>
            <Text style={styles.historyMetricVal}>{Number(item.completed_sets || 0)}</Text>
          </View>
        </View>

        {log.length > 0 ? (
          <View style={styles.historyExercises}>
            {log.slice(0, 3).map((ex, idx) => {
              const sets = Array.isArray(ex.sets) ? ex.sets : [];
              const best = getBestSet(sets);
              return (
                <Text key={`${ex.name}-${idx}`} style={styles.historyExLine} numberOfLines={1}>
                  {sets.length}× {ex.name}
                  {best ? ` · mejor ${best.kg} kg × ${best.reps}` : ''}
                </Text>
              );
            })}
            {log.length > 3 ? (
              <Text style={styles.historyMore}>+{log.length - 3} ejercicios más</Text>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderTrainTab = () => (
    <FlatList
      data={routines}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderRoutineCard}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={
        <View>
          {/* Consistencia semanal estilo Hevy */}
          <View style={styles.weeklyCard}>
            <View style={styles.weeklyTopRow}>
              <View>
                <Text style={styles.weeklyTitle}>Esta semana: {weekly.weekCount} entreno(s)</Text>
                <Text style={styles.weeklySub}>
                  {workouts.length} sesiones · {formatVolumeCompact(totalVolume)} · {totalSeries} series
                </Text>
              </View>
              <View style={styles.streakBadge}>
                <Ionicons name="flame-outline" size={14} color="#FF9800" />
                <Text style={styles.streakText}>
                  {weekly.streakWeeks} {weekly.streakWeeks === 1 ? 'sem' : 'sems'}
                </Text>
              </View>
            </View>

            <View style={styles.weekDaysRow}>
              {weekly.days.map((d) => {
                const meta = parseDayMeta(d.dateStr, d.label);
                return (
                  <View key={d.dateStr} style={styles.weekDayItem}>
                    <View
                      style={[
                        styles.weekDayCircle,
                        d.trained && styles.weekDayCircleDone,
                        d.isToday && !d.trained && styles.weekDayCircleToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.weekDayLabelInner,
                          d.trained && styles.weekDayLabelDone,
                          d.isToday && !d.trained && styles.weekDayLabelToday,
                        ]}
                      >
                        {meta.dayNumber || meta.shortLabel}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.weekDayCaption,
                        d.trained && styles.weekDayCaptionDone,
                        d.isToday && styles.weekDayCaptionToday,
                      ]}
                    >
                      {meta.shortLabel}
                    </Text>
                    {d.isToday ? (
                      <View style={styles.weekTodayDot} />
                    ) : (
                      <View style={styles.weekTodaySpacer} />
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          <TouchableOpacity
            style={styles.emptyStartBtn}
            onPress={() => {
              setSelectedRoutine(null);
              setActiveWorkoutVisible(true);
            }}
          >
            <Ionicons name="add-circle" size={20} color="#00E676" />
            <Text style={styles.emptyStartText}>Empezar Entrenamiento Vacío</Text>
          </TouchableOpacity>

          <View style={styles.routinesSectionHeader}>
            <Text style={styles.sectionTitle}>Mis rutinas ({routines.length})</Text>
            <TouchableOpacity style={styles.newRoutineBtn} onPress={openCreateRoutine}>
              <Ionicons name="add" size={16} color="#121212" />
              <Text style={styles.newRoutineBtnText}>Nueva Rutina</Text>
            </TouchableOpacity>
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="barbell-outline" size={28} color="#77858F" />
          <Text style={styles.emptyTitle}>Aún no tienes rutinas</Text>
          <Text style={styles.emptyDesc}>
            Crea una rutina personalizada o prueba una de las plantillas rápidas abajo.
          </Text>
        </View>
      }
      ListFooterComponent={
        <View style={styles.templatesSection}>
          <Text style={styles.templatesHeading}>PLANTILLAS RÁPIDAS</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templatesRow}
          >
            {WORKOUT_TEMPLATES.map((tpl) => (
              <View key={tpl.key} style={styles.templateCard}>
                <Text style={styles.templateTitle}>{tpl.name}</Text>
                <Text style={styles.templateFocus}>{tpl.focus}</Text>
                <Text style={styles.templateMeta}>{tpl.exercises.length} ejercicios</Text>
                <View style={styles.templateActions}>
                  <TouchableOpacity
                    style={styles.templateStartBtn}
                    onPress={() => {
                      setSelectedRoutine({ name: tpl.name, exercises: tpl.exercises });
                      setActiveWorkoutVisible(true);
                    }}
                  >
                    <Text style={styles.templateStartText}>Empezar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.templateSaveBtn}
                    disabled={savingTemplateKey === tpl.key}
                    onPress={() => handleSaveTemplateAsRoutine(tpl)}
                  >
                    <Text style={styles.templateSaveText}>
                      {savingTemplateKey === tpl.key ? '...' : '+ Guardar'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      }
    />
  );

  const renderHistoryTab = () => (
    <FlatList
      data={annotatedWorkouts}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderHistoryCard}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="calendar-outline" size={32} color="#77858F" />
          <Text style={styles.emptyTitle}>Sin entrenamientos guardados</Text>
          <Text style={styles.emptyDesc}>
            Completa tu primera sesión para ver tu historial, métricas y récords personales.
          </Text>
        </View>
      }
    />
  );

  const renderProgressTab = () => {
    if (progressList.length === 0) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="trending-up-outline" size={32} color="#77858F" />
          <Text style={styles.emptyTitle}>Aún no hay datos de progreso</Text>
          <Text style={styles.emptyDesc}>
            Registra entrenamientos con peso y repeticiones para ver la evolución de cada ejercicio.
          </Text>
        </View>
      );
    }

    const metricLabels = {
      maxWeight: { label: 'Peso máx', unit: 'kg' },
      best1RM: { label: '1RM est.', unit: 'kg' },
      totalVolume: { label: 'Volumen', unit: 'kg' },
    };

    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Text style={styles.progressSectionLabel}>SELECCIONA UN EJERCICIO</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.exerciseSelectRow}
        >
          {progressList.map((ex) => {
            const active = activeProgressItem?.key === ex.key;
            return (
              <TouchableOpacity
                key={ex.key}
                style={[styles.exerciseSelectChip, active && styles.exerciseSelectChipActive]}
                onPress={() => setSelectedProgressKey(ex.key)}
              >
                <Text
                  style={[
                    styles.exerciseSelectText,
                    active && styles.exerciseSelectTextActive,
                  ]}
                >
                  {ex.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {activeProgressItem ? (
          <>
            <View style={styles.progressCard}>
              <Text style={styles.progressExName}>{activeProgressItem.name}</Text>
              <Text style={styles.progressExSub}>
                {activeProgressItem.muscle_group} · {activeProgressItem.points.length} sesión(es)
              </Text>

              <View style={styles.prRecordsRow}>
                <View style={styles.prRecordBox}>
                  <Text style={styles.prRecordVal}>{activeProgressItem.bestWeight} kg</Text>
                  <Text style={styles.prRecordLbl}>Mayor peso</Text>
                </View>
                <View style={styles.prRecordDivider} />
                <View style={styles.prRecordBox}>
                  <Text style={styles.prRecordVal}>{activeProgressItem.best1RM} kg</Text>
                  <Text style={styles.prRecordLbl}>Mejor 1RM est.</Text>
                </View>
                <View style={styles.prRecordDivider} />
                <View style={styles.prRecordBox}>
                  <Text style={styles.prRecordVal}>{activeProgressItem.bestSetVolume} kg</Text>
                  <Text style={styles.prRecordLbl}>Vol. máx serie</Text>
                </View>
              </View>

              <View style={styles.metricToggleRow}>
                {Object.entries(metricLabels).map(([k, cfg]) => {
                  const active = progressMetric === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      style={[styles.metricToggleBtn, active && styles.metricToggleBtnActive]}
                      onPress={() => setProgressMetric(k)}
                    >
                      <Text
                        style={[
                          styles.metricToggleText,
                          active && styles.metricToggleTextActive,
                        ]}
                      >
                        {cfg.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ExerciseProgressChart points={activeProgressItem.points} metric={progressMetric} />
            </View>

            <Text style={styles.progressSectionLabel}>ÚLTIMAS SESIONES DEL EJERCICIO</Text>
            {[...activeProgressItem.points].reverse().slice(0, 8).map((pt) => (
              <View key={pt.id} style={styles.progressHistoryRow}>
                <Text style={styles.progressHistoryDate}>{pt.dateLabel}</Text>
                <Text style={styles.progressHistorySet}>{pt.bestSetLabel}</Text>
                <Text style={styles.progressHistoryVol}>{pt.totalVolume} kg vol.</Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    );
  };

  return (
    <View style={styles.screen}>
      {/* Selector superior estilo Hevy */}
      <View style={styles.segmented}>
        {[
          { id: 'train', label: 'Entrenar' },
          { id: 'history', label: `Historial (${workouts.length})` },
          { id: 'progress', label: 'Progreso' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setActiveTab(tab.id)}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === 'train'
        ? renderTrainTab()
        : activeTab === 'history'
        ? renderHistoryTab()
        : renderProgressTab()}

      {/* Pantalla de entrenamiento activo */}
      <ActiveWorkoutScreen
        visible={activeWorkoutVisible}
        routine={selectedRoutine}
        workouts={workouts}
        onClose={() => setActiveWorkoutVisible(false)}
        onWorkoutFinished={onRefresh}
      />

      {/* Modal constructor / editor de rutinas */}
      <Modal
        visible={builderVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBuilderVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.backdrop}>
            <View style={styles.panel}>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text style={styles.modalTitle}>
                  {editingRoutine ? 'Editar Rutina' : 'Nueva Rutina'}
                </Text>

                <Text style={styles.label}>Nombre de la rutina</Text>
                <TextInput
                  style={styles.input}
                  value={routineName}
                  onChangeText={setRoutineName}
                  placeholder="Ej. Upper A / Pierna Pesada"
                  placeholderTextColor="#77858F"
                />

                <TouchableOpacity
                  style={styles.pickExerciseBtn}
                  onPress={() => setBuilderPickerOpen(true)}
                >
                  <Ionicons name="add-circle-outline" size={20} color="#00E676" />
                  <Text style={styles.pickExerciseText}>Agregar ejercicio del catálogo</Text>
                </TouchableOpacity>

                {draftExercises.map((ex, idx) => (
                  <View key={ex.id} style={styles.draftCard}>
                    <View style={styles.draftHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.draftItemTitle}>
                          {idx + 1}. {ex.name}
                        </Text>
                        <Text style={styles.draftItemSub}>
                          {ex.muscle_group} · {ex.equipment}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.smallIconBtn}
                        onPress={() => cycleDraftRest(ex.id)}
                      >
                        <Text style={styles.draftRestBadge}>
                          {ex.rest_seconds ? `${ex.rest_seconds}s` : 'Off'}
                        </Text>
                      </TouchableOpacity>
                      {idx > 0 ? (
                        <TouchableOpacity
                          style={styles.smallIconBtn}
                          onPress={() => moveDraftExercise(ex.id, -1)}
                        >
                          <Ionicons name="chevron-up" size={17} color="#D5DDD8" />
                        </TouchableOpacity>
                      ) : null}
                      {idx < draftExercises.length - 1 ? (
                        <TouchableOpacity
                          style={styles.smallIconBtn}
                          onPress={() => moveDraftExercise(ex.id, 1)}
                        >
                          <Ionicons name="chevron-down" size={17} color="#D5DDD8" />
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.smallIconBtn}
                        onPress={() => removeDraftExercise(ex.id)}
                      >
                        <Ionicons name="close-circle" size={19} color="#FF8A80" />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.miniRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Series</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={ex.numSets}
                          onChangeText={(v) => updateDraftField(ex.id, 'numSets', v)}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Reps</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={ex.reps}
                          onChangeText={(v) => updateDraftField(ex.id, 'reps', v)}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniLabel}>Peso (kg)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={ex.kg}
                          onChangeText={(v) => updateDraftField(ex.id, 'kg', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                  </View>
                ))}

                {builderError ? <Text style={styles.errorText}>{builderError}</Text> : null}

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setBuilderVisible(false)}
                    disabled={savingRoutine}
                  >
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, savingRoutine && { opacity: 0.6 }]}
                    onPress={handleSaveRoutine}
                    disabled={savingRoutine}
                  >
                    <Text style={styles.saveText}>
                      {savingRoutine ? 'Guardando...' : 'Guardar Rutina'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>

            <ExercisePickerOverlay
              visible={builderPickerOpen}
              title="Elegir ejercicio"
              recentNames={recentExerciseNames}
              onSelect={addDraftExercise}
              onClose={() => setBuilderPickerOpen(false)}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal detalle completo de entrenamiento pasado */}
      <Modal
        visible={workoutDetail !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setWorkoutDetail(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            {workoutDetail ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detailHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>{workoutDetail.routine_name}</Text>
                    <Text style={styles.detailDate}>
                      {formatRelativeDate(workoutDetail.created_at)}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setWorkoutDetail(null)}>
                    <Ionicons name="close" size={24} color="#D5DDD8" />
                  </TouchableOpacity>
                </View>

                <View style={styles.detailStatsRow}>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatVal}>
                      {formatDurationShort(workoutDetail.duration_seconds)}
                    </Text>
                    <Text style={styles.detailStatLbl}>Duración</Text>
                  </View>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatVal}>
                      {Math.round(Number(workoutDetail.total_volume_kg || 0)).toLocaleString()} kg
                    </Text>
                    <Text style={styles.detailStatLbl}>Volumen</Text>
                  </View>
                  <View style={styles.detailStatBox}>
                    <Text style={styles.detailStatVal}>
                      {Number(workoutDetail.completed_sets || 0)}
                    </Text>
                    <Text style={styles.detailStatLbl}>Series</Text>
                  </View>
                </View>

                {workoutDetail.prDetails?.length > 0 ? (
                  <View style={styles.detailPRBox}>
                    <Text style={styles.detailPRHeading}>Récords personales logrados</Text>
                    {workoutDetail.prDetails.map((pr, idx) => (
                      <Text key={`${pr.exerciseName}-${idx}`} style={styles.detailPRLine}>
                        🏆 {pr.exerciseName} ({pr.types.join(', ')})
                      </Text>
                    ))}
                  </View>
                ) : null}

                {(workoutDetail.exercises_log || []).map((ex, idx) => (
                  <View key={`${ex.name}-${idx}`} style={styles.detailExCard}>
                    <Text style={styles.detailExName}>{ex.name}</Text>
                    {ex.notes ? <Text style={styles.detailExNote}>{ex.notes}</Text> : null}
                    {(ex.sets || []).map((s, sIdx) => {
                      const meta = SET_TYPES[s?.type] || SET_TYPES.N;
                      return (
                        <View key={`s-${sIdx}`} style={styles.detailSetRow}>
                          <Text style={[styles.detailSetType, { color: meta.color }]}>
                            {s?.type && s.type !== 'N' ? meta.shortLabel : sIdx + 1}
                          </Text>
                          <Text style={styles.detailSetText}>
                            {Number(s?.kg || 0)} kg × {Number(s?.reps || 0)} reps
                          </Text>
                          <Text style={styles.detailSetVol}>
                            {Math.round(Number(s?.kg || 0) * Number(s?.reps || 0))} kg
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ))}

                <TouchableOpacity
                  style={styles.saveAsRoutineBtn}
                  onPress={() => handleSaveWorkoutAsRoutine(workoutDetail)}
                >
                  <Ionicons name="bookmark-outline" size={17} color="#121212" />
                  <Text style={styles.saveAsRoutineText}>Guardar como rutina</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.detailDeleteBtn}
                  onPress={() => setWorkoutToDelete(workoutDetail)}
                >
                  <Text style={styles.detailDeleteText}>Eliminar entrenamiento</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Confirmar eliminar rutina */}
      <Modal
        visible={routineToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRoutineToDelete(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <Text style={styles.modalTitle}>Eliminar rutina</Text>
            <Text style={styles.modalDesc}>
              ¿Quieres eliminar la rutina “{routineToDelete?.name}”?
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setRoutineToDelete(null)}
                disabled={deletingRoutine}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteBtn, deletingRoutine && { opacity: 0.6 }]}
                onPress={handleDeleteRoutine}
                disabled={deletingRoutine}
              >
                <Text style={styles.deleteText}>
                  {deletingRoutine ? 'Eliminando...' : 'Eliminar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Confirmar eliminar entrenamiento */}
      <Modal
        visible={workoutToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setWorkoutToDelete(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <Text style={styles.modalTitle}>Eliminar entrenamiento</Text>
            <Text style={styles.modalDesc}>
              ¿Quieres eliminar el registro “{workoutToDelete?.routine_name}”?
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setWorkoutToDelete(null)}
                disabled={deletingWorkout}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteBtn, deletingWorkout && { opacity: 0.6 }]}
                onPress={handleDeleteWorkout}
                disabled={deletingWorkout}
              >
                <Text style={styles.deleteText}>
                  {deletingWorkout ? 'Eliminando...' : 'Eliminar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#1A1D1B',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
  },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 7 },
  segBtnActive: { backgroundColor: '#00E676' },
  segText: { color: '#9FB0A6', fontSize: 12, fontWeight: '700' },
  segTextActive: { color: '#121212' },

  // Semanal
  weeklyCard: {
    backgroundColor: '#1A1D1B',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  weeklyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  weeklyTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  weeklySub: { color: '#88938C', fontSize: 11, marginTop: 2 },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#332412',
    borderColor: '#FF9800',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  streakText: { color: '#FF9800', fontSize: 11, fontWeight: '800' },
  weekDaysRow: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDayItem: { alignItems: 'center', gap: 4, flex: 1 },
  weekDayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#252A27',
    borderWidth: 1,
    borderColor: '#323835',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDayCircleDone: { backgroundColor: '#00E676', borderColor: '#00E676' },
  weekDayCircleToday: { backgroundColor: '#173326', borderWidth: 1.5, borderColor: '#00E676' },
  weekDayLabelInner: { color: '#C4CCC7', fontSize: 12, fontWeight: '700' },
  weekDayLabelDone: { color: '#121212' },
  weekDayLabelToday: { color: '#00E676', fontWeight: '800' },
  weekDayCaption: { color: '#7D8982', fontSize: 11, fontWeight: '600' },
  weekDayCaptionDone: { color: '#E4EBE6' },
  weekDayCaptionToday: { color: '#00E676', fontWeight: '800' },
  weekTodayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#00E676', marginTop: 1 },
  weekTodaySpacer: { width: 4, height: 4, marginTop: 1 },

  emptyStartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1E1E1E',
    borderColor: '#00E676',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 13,
    marginBottom: 18,
  },
  emptyStartText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  routinesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  newRoutineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  newRoutineBtnText: { color: '#121212', fontSize: 12, fontWeight: '700' },

  // Tarjeta de rutina
  routineCard: {
    backgroundColor: '#1E1E1E',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  routineHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  routineTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  routineMeta: { color: '#88938C', fontSize: 11, marginTop: 2 },
  routineIconRow: { flexDirection: 'row', gap: 2 },
  smallIconBtn: { padding: 4 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  muscleTag: {
    color: '#9AE6B4',
    backgroundColor: '#173326',
    borderRadius: 5,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  routineSummary: { color: '#AAA', fontSize: 12, lineHeight: 17, marginBottom: 12 },
  startRoutineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingVertical: 11,
  },
  startRoutineBtnText: { color: '#121212', fontSize: 14, fontWeight: '700' },

  // Plantillas rápidas
  templatesSection: { marginTop: 8 },
  templatesHeading: { color: '#88938C', fontSize: 11, fontWeight: '700', marginBottom: 8 },
  templatesRow: { gap: 10, paddingRight: 8 },
  templateCard: {
    width: 210,
    backgroundColor: '#181B19',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  templateTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  templateFocus: { color: '#9AE6B4', fontSize: 11, marginTop: 3 },
  templateMeta: { color: '#88938C', fontSize: 11, marginTop: 4, marginBottom: 12 },
  templateActions: { flexDirection: 'row', gap: 6 },
  templateStartBtn: {
    flex: 1,
    backgroundColor: '#00E676',
    borderRadius: 7,
    paddingVertical: 7,
    alignItems: 'center',
  },
  templateStartText: { color: '#121212', fontSize: 12, fontWeight: '800' },
  templateSaveBtn: {
    flex: 1,
    backgroundColor: '#252A27',
    borderRadius: 7,
    paddingVertical: 7,
    alignItems: 'center',
  },
  templateSaveText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  // Historial
  historyCard: {
    backgroundColor: '#1E1E1E',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  historyTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  historyTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  historyDate: { color: '#88938C', fontSize: 11, marginTop: 2 },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#332914',
    borderColor: '#FFD166',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  prBadgeText: { color: '#FFD166', fontSize: 11, fontWeight: '800' },
  historyMetricsRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#2A2F2C',
    marginBottom: 8,
  },
  historyMetric: { flex: 1 },
  historyMetricLbl: { color: '#88938C', fontSize: 10, fontWeight: '600' },
  historyMetricVal: { color: '#FFF', fontSize: 14, fontWeight: '700', marginTop: 1 },
  historyExercises: { gap: 3 },
  historyExLine: { color: '#C4CCC7', fontSize: 12 },
  historyMore: { color: '#9AE6B4', fontSize: 11, fontWeight: '600', marginTop: 2 },

  // Progreso
  progressSectionLabel: { color: '#88938C', fontSize: 11, fontWeight: '700', marginBottom: 8 },
  exerciseSelectRow: { gap: 8, paddingBottom: 12 },
  exerciseSelectChip: {
    backgroundColor: '#1A1D1B',
    borderColor: '#2E3531',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  exerciseSelectChipActive: { backgroundColor: '#173326', borderColor: '#00E676' },
  exerciseSelectText: { color: '#AAA', fontSize: 12, fontWeight: '700' },
  exerciseSelectTextActive: { color: '#00E676' },
  progressCard: {
    backgroundColor: '#1A1D1B',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  progressExName: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  progressExSub: { color: '#88938C', fontSize: 12, marginTop: 2, marginBottom: 12 },
  prRecordsRow: {
    flexDirection: 'row',
    backgroundColor: '#121412',
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 12,
  },
  prRecordBox: { flex: 1, alignItems: 'center' },
  prRecordVal: { color: '#00E676', fontSize: 14, fontWeight: '800' },
  prRecordLbl: { color: '#88938C', fontSize: 10, marginTop: 2 },
  prRecordDivider: { width: 1, backgroundColor: '#262B28' },
  metricToggleRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  metricToggleBtn: {
    flex: 1,
    backgroundColor: '#121412',
    borderColor: '#2E3531',
    borderWidth: 1,
    borderRadius: 7,
    paddingVertical: 6,
    alignItems: 'center',
  },
  metricToggleBtnActive: { backgroundColor: '#173326', borderColor: '#00E676' },
  metricToggleText: { color: '#88938C', fontSize: 11, fontWeight: '700' },
  metricToggleTextActive: { color: '#00E676' },
  chartWrap: { alignItems: 'center', marginTop: 4 },
  progressHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1D1B',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  progressHistoryDate: { color: '#88938C', fontSize: 12, width: 52 },
  progressHistorySet: { color: '#FFF', fontSize: 13, fontWeight: '700', flex: 1 },
  progressHistoryVol: { color: '#9AE6B4', fontSize: 12, fontWeight: '600' },

  // Vacío y modales
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A1D1B',
    borderRadius: 12,
    padding: 24,
    gap: 6,
  },
  emptyTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  emptyDesc: { color: '#AAA', fontSize: 12, textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: 'rgba(0,0,0,0.8)' },
  panel: {
    backgroundColor: '#1B1E1C',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    maxHeight: '90%',
  },
  modalTitle: { color: '#FFF', fontSize: 19, fontWeight: '700', marginBottom: 10 },
  modalDesc: { color: '#C4CCC7', fontSize: 14, lineHeight: 20, marginBottom: 14 },
  label: { color: '#D5DDD8', fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: {
    backgroundColor: '#121412',
    borderColor: '#3A433D',
    borderWidth: 1,
    borderRadius: 8,
    color: '#FFF',
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  pickExerciseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#173326',
    borderColor: '#00E676',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
    marginBottom: 12,
  },
  pickExerciseText: { color: '#00E676', fontSize: 13, fontWeight: '700' },
  draftCard: {
    backgroundColor: '#121412',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  draftHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  draftItemTitle: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  draftItemSub: { color: '#88938C', fontSize: 11, marginTop: 1 },
  draftRestBadge: {
    color: '#38BDF8',
    backgroundColor: '#132B3A',
    borderRadius: 5,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  miniRow: { flexDirection: 'row', gap: 8 },
  miniLabel: { color: '#88938C', fontSize: 10, fontWeight: '600', marginBottom: 3 },
  miniInput: {
    backgroundColor: '#1A1D1B',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 7,
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 6,
  },
  errorText: { color: '#FF8A80', fontSize: 12, marginBottom: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: '#D2D8D4', fontSize: 14, fontWeight: '600' },
  saveBtn: { backgroundColor: '#00E676', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  saveText: { color: '#121212', fontSize: 14, fontWeight: '700' },
  deleteBtn: { backgroundColor: '#B3261E', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  deleteText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

  // Detalle de entrenamiento
  detailHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  detailDate: { color: '#88938C', fontSize: 12, marginTop: -6 },
  detailStatsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  detailStatBox: {
    flex: 1,
    backgroundColor: '#121412',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  detailStatVal: { color: '#00E676', fontSize: 14, fontWeight: '800' },
  detailStatLbl: { color: '#88938C', fontSize: 10, marginTop: 2 },
  detailPRBox: {
    backgroundColor: '#262112',
    borderColor: '#665022',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  detailPRHeading: { color: '#FFD166', fontSize: 12, fontWeight: '800', marginBottom: 4 },
  detailPRLine: { color: '#FFF', fontSize: 12, marginTop: 2 },
  detailExCard: {
    backgroundColor: '#121412',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  detailExName: { color: '#00E676', fontSize: 14, fontWeight: '700', marginBottom: 4 },
  detailExNote: { color: '#9FB0A6', fontSize: 11, fontStyle: 'italic', marginBottom: 6 },
  detailSetRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  detailSetType: { width: 28, fontSize: 12, fontWeight: '800' },
  detailSetText: { color: '#FFF', fontSize: 13, fontWeight: '600', flex: 1 },
  detailSetVol: { color: '#88938C', fontSize: 12 },
  saveAsRoutineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#00E676',
    borderRadius: 9,
    paddingVertical: 12,
    marginTop: 8,
  },
  saveAsRoutineText: { color: '#121212', fontSize: 14, fontWeight: '800' },
  detailDeleteBtn: { alignItems: 'center', paddingVertical: 12 },
  detailDeleteText: { color: '#FF8A80', fontSize: 13, fontWeight: '700' },
});