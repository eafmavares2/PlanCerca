import { formatNumber, formatShortLocalDate, getLocalDateString, parseDateSafe } from './format';

export const normalizeExerciseName = (name) =>
  String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

export const estimateOneRepMax = (kg, reps) => {
  const w = Number(kg || 0);
  const r = Number(reps || 0);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return w * (1 + Math.min(r, 30) / 30);
};

export const formatDurationClock = (totalSeconds) => {
  const sec = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${minutes}:${pad(seconds)}`;
};

export const formatDurationShort = (totalSeconds) => {
  const sec = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  if (sec < 60) return `${sec}s`;
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes} min`;
};

export const formatVolumeCompact = (volumeKg) => {
  const v = Number(volumeKg || 0);
  if (v >= 10000) return `${(v / 1000).toFixed(1)} t`;
  return `${formatNumber(Math.round(v))} kg`;
};

export const formatRelativeDate = (isoTimestamp) => {
  const date = parseDateSafe(isoTimestamp);
  if (!date) return '';

  const todayStr = getLocalDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterdayDate);

  const dateStr = getLocalDateString(date);
  if (dateStr === todayStr) return 'Hoy';
  if (dateStr === yesterdayStr) return 'Ayer';
  return formatShortLocalDate(isoTimestamp, { includeYearIfDifferent: true });
};

export const getBestSet = (sets = []) => {
  const workSets = sets.filter((s) => s?.type !== 'W');
  const pool = workSets.length > 0 ? workSets : sets;
  let best = null;
  let bestScore = -1;

  for (const s of pool) {
    const kg = Number(s?.kg || 0);
    const reps = Number(s?.reps || 0);
    const score = estimateOneRepMax(kg, reps) || reps * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = { kg, reps, type: s?.type || 'N' };
    }
  }
  return best;
};

const toTime = (value) => parseDateSafe(value)?.getTime() || 0;

const sortWorkoutsDesc = (workouts = []) =>
  [...workouts].sort((a, b) => toTime(b.created_at) - toTime(a.created_at));

const sortWorkoutsAsc = (workouts = []) =>
  [...workouts].sort((a, b) => toTime(a.created_at) - toTime(b.created_at));

export const getPreviousExerciseData = (exerciseName, workouts = []) => {
  const target = normalizeExerciseName(exerciseName);
  if (!target) return null;

  const sorted = sortWorkoutsDesc(workouts);
  for (const w of sorted) {
    const log = Array.isArray(w.exercises_log) ? w.exercises_log : [];
    const found = log.find((ex) => normalizeExerciseName(ex?.name) === target);
    if (found && Array.isArray(found.sets) && found.sets.length > 0) {
      return {
        date: w.created_at,
        notes: found.notes || '',
        sets: found.sets.map((s) => ({
          type: s?.type || 'N',
          kg: Number(s?.kg || 0),
          reps: Number(s?.reps || 0),
          label:
            Number(s?.kg || 0) > 0
              ? `${Number(s?.kg || 0)}×${Number(s?.reps || 0)}`
              : `${Number(s?.reps || 0)} reps`,
        })),
      };
    }
  }
  return null;
};

export const buildHistoricalPRsMap = (workouts = []) => {
  const map = {};
  for (const w of workouts) {
    const log = Array.isArray(w.exercises_log) ? w.exercises_log : [];
    for (const ex of log) {
      const key = normalizeExerciseName(ex?.name);
      if (!key) continue;
      if (!map[key]) {
        map[key] = { maxWeight: 0, max1RM: 0, maxSetVolume: 0, maxReps: 0, hasHistory: false };
      }
      const sets = Array.isArray(ex.sets) ? ex.sets : [];
      for (const s of sets) {
        if (s?.type === 'W') continue;
        const kg = Number(s?.kg || 0);
        const reps = Number(s?.reps || 0);
        if (reps <= 0) continue;

        map[key].hasHistory = true;
        if (reps > map[key].maxReps) map[key].maxReps = reps;

        if (kg <= 0) continue;
        if (kg > map[key].maxWeight) map[key].maxWeight = kg;
        const orm = estimateOneRepMax(kg, reps);
        if (orm > map[key].max1RM) map[key].max1RM = orm;
        const vol = kg * reps;
        if (vol > map[key].maxSetVolume) map[key].maxSetVolume = vol;
      }
    }
  }
  return map;
};

export const annotateWorkoutsWithPRs = (workouts = []) => {
  const asc = sortWorkoutsAsc(workouts);
  const runningBest = {};
  const prById = {};

  for (const w of asc) {
    const log = Array.isArray(w.exercises_log) ? w.exercises_log : [];
    const workoutPRs = [];

    for (const ex of log) {
      const key = normalizeExerciseName(ex?.name);
      if (!key) continue;
      const hadHistory = Boolean(runningBest[key]);
      if (!runningBest[key]) {
        runningBest[key] = { maxWeight: 0, max1RM: 0, maxSetVolume: 0, maxReps: 0 };
      }

      let sessionMaxWeight = 0;
      let sessionMax1RM = 0;
      let sessionMaxSetVol = 0;
      let sessionMaxReps = 0;

      for (const s of Array.isArray(ex.sets) ? ex.sets : []) {
        if (s?.type === 'W') continue;
        const kg = Number(s?.kg || 0);
        const reps = Number(s?.reps || 0);
        if (reps <= 0) continue;

        sessionMaxReps = Math.max(sessionMaxReps, reps);
        if (kg <= 0) continue;
        sessionMaxWeight = Math.max(sessionMaxWeight, kg);
        sessionMax1RM = Math.max(sessionMax1RM, estimateOneRepMax(kg, reps));
        sessionMaxSetVol = Math.max(sessionMaxSetVol, kg * reps);
      }

      if (hadHistory) {
        const achieved = [];
        if (sessionMaxWeight > runningBest[key].maxWeight) achieved.push('Mayor peso');
        if (sessionMax1RM > runningBest[key].max1RM + 0.05) achieved.push('1RM est.');
        if (sessionMaxSetVol > runningBest[key].maxSetVolume) achieved.push('Vol. serie');
        if (
          sessionMaxWeight === 0 &&
          runningBest[key].maxWeight === 0 &&
          sessionMaxReps > runningBest[key].maxReps
        ) {
          achieved.push('Más reps');
        }
        if (achieved.length > 0) {
          workoutPRs.push({
            exerciseName: ex.name,
            types: achieved,
            maxWeight: sessionMaxWeight,
            maxReps: sessionMaxReps,
            max1RM: Math.round(sessionMax1RM * 10) / 10,
          });
        }
      }

      runningBest[key].maxWeight = Math.max(runningBest[key].maxWeight, sessionMaxWeight);
      runningBest[key].max1RM = Math.max(runningBest[key].max1RM, sessionMax1RM);
      runningBest[key].maxSetVolume = Math.max(runningBest[key].maxSetVolume, sessionMaxSetVol);
      runningBest[key].maxReps = Math.max(runningBest[key].maxReps, sessionMaxReps);
    }

    prById[String(w.id)] = workoutPRs;
  }

  return sortWorkoutsDesc(workouts).map((w) => ({
    ...w,
    prDetails: prById[String(w.id)] || [],
    prCount: (prById[String(w.id)] || []).length,
  }));
};

export const getLastPerformedForRoutine = (routine, workouts = []) => {
  if (!routine) return null;
  const targetName = normalizeExerciseName(routine.name);
  const sorted = sortWorkoutsDesc(workouts);
  return (
    sorted.find(
      (w) =>
        (w.routine_id !== null &&
          w.routine_id !== undefined &&
          String(w.routine_id) === String(routine.id)) ||
        normalizeExerciseName(w.routine_name) === targetName
    ) || null
  );
};

export const getWeeklyActivity = (workouts = []) => {
  const trainedDates = new Set(
    workouts
      .map((w) => {
        const parsed = parseDateSafe(w.created_at);
        return parsed ? getLocalDateString(parsed) : null;
      })
      .filter(Boolean)
  );

  const now = new Date();
  const todayStr = getLocalDateString(now);
  const jsDay = now.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;

  const labels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const days = labels.map((label, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset + idx);
    const dateStr = getLocalDateString(d);
    return {
      label,
      dateStr,
      trained: trainedDates.has(dateStr),
      isToday: dateStr === todayStr,
    };
  });

  const weekCount = days.filter((d) => d.trained).length;

  const getMondayKey = (d) => {
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
    return getLocalDateString(monday);
  };

  const trainedWeeks = new Set(
    workouts
      .map((w) => {
        const parsed = parseDateSafe(w.created_at);
        return parsed ? getMondayKey(parsed) : null;
      })
      .filter(Boolean)
  );

  let streakWeeks = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset);
  if (!trainedWeeks.has(getLocalDateString(cursor))) {
    cursor.setDate(cursor.getDate() - 7);
  }
  while (trainedWeeks.has(getLocalDateString(cursor))) {
    streakWeeks += 1;
    cursor.setDate(cursor.getDate() - 7);
  }

  return { days, weekCount, streakWeeks };
};

export const buildExerciseProgressList = (workouts = []) => {
  const asc = sortWorkoutsAsc(workouts);
  const byKey = {};
  const dateCountByKey = {};

  for (const w of asc) {
    const log = Array.isArray(w.exercises_log) ? w.exercises_log : [];
    const baseDateLabel = formatShortLocalDate(w.created_at, { includeYearIfDifferent: true });

    for (const ex of log) {
      const key = normalizeExerciseName(ex?.name);
      if (!key) continue;
      const sets = Array.isArray(ex.sets) ? ex.sets : [];
      // No contar series de calentamiento como series efectivas en las gráficas.
      const workSets = sets.filter((s) => s?.type !== 'W');
      if (workSets.length === 0) continue;

      let maxWeight = 0;
      let maxReps = 0;
      let best1RM = 0;
      let bestSetVolume = 0;
      let totalVolume = 0;

      for (const s of workSets) {
        const kg = Number(s?.kg || 0);
        const reps = Number(s?.reps || 0);
        const vol = kg * reps;
        totalVolume += vol;
        if (kg > maxWeight) maxWeight = kg;
        if (reps > maxReps) maxReps = reps;
        if (vol > bestSetVolume) bestSetVolume = vol;
        best1RM = Math.max(best1RM, estimateOneRepMax(kg, reps));
      }

      if (!byKey[key]) {
        byKey[key] = {
          key,
          name: ex.name,
          muscle_group: ex.muscle_group || 'General',
          bestWeight: 0,
          bestReps: 0,
          best1RM: 0,
          bestSetVolume: 0,
          isBodyweight: true,
          points: [],
        };
        dateCountByKey[key] = {};
      }

      dateCountByKey[key][baseDateLabel] = (dateCountByKey[key][baseDateLabel] || 0) + 1;
      const sessionIndexOnDate = dateCountByKey[key][baseDateLabel];
      const dateLabel =
        sessionIndexOnDate > 1 ? `${baseDateLabel} #${sessionIndexOnDate}` : baseDateLabel;

      const bestSet = getBestSet(workSets);
      if (maxWeight > 0) byKey[key].isBodyweight = false;
      byKey[key].bestWeight = Math.max(byKey[key].bestWeight, maxWeight);
      byKey[key].bestReps = Math.max(byKey[key].bestReps, maxReps);
      byKey[key].best1RM = Math.max(byKey[key].best1RM, Math.round(best1RM * 10) / 10);
      byKey[key].bestSetVolume = Math.max(byKey[key].bestSetVolume, bestSetVolume);
      byKey[key].points.push({
        id: `${w.id}-${byKey[key].points.length}`,
        dateLabel,
        maxWeight,
        maxReps,
        best1RM: Math.round(best1RM * 10) / 10,
        totalVolume: Math.round(totalVolume),
        bestSetLabel: bestSet
          ? bestSet.kg > 0
            ? `${bestSet.kg} kg × ${bestSet.reps}`
            : `${bestSet.reps} reps`
          : '-',
      });
    }
  }

  return Object.values(byKey).sort((a, b) => b.points.length - a.points.length);
};