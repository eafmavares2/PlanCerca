import { DEFAULT_GOALS } from '../data/fitness-sections';
import { getLocalDateString, isSameLocalDate } from './format';

export const STEP_LENGTH_KM = 0.00075;
export const KCAL_PER_STEP = 0.04;
export const STEP_CARDIO_REGEX = /(camin|trot|corr|run|walk|jog|senderis|hik|marat|paso)/i;

export const isStepBasedCardio = (activityName = '') =>
  STEP_CARDIO_REGEX.test(String(activityName || ''));

export const kmToSteps = (distanceKm) => {
  const km = Number(distanceKm || 0);
  if (!Number.isFinite(km) || km <= 0) return 0;
  return Math.round(km / STEP_LENGTH_KM);
};

export const stepsToKm = (steps) => {
  const s = Number(steps || 0);
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Number((s * STEP_LENGTH_KM).toFixed(2));
};

export const stepsToKcal = (steps) => {
  const s = Number(steps || 0);
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Math.round(s * KCAL_PER_STEP);
};

export const estimateStepsFromCardioRecords = (cardioRecords = [], today = getLocalDateString()) => {
  const todayStepKm = cardioRecords
    .filter((r) => isSameLocalDate(r.created_at, today) && isStepBasedCardio(r.activity_name))
    .reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  return kmToSteps(todayStepKm);
};

export const computeDailyActivityMetrics = ({
  pedometer = {},
  cardioRecords = [],
  strengthWorkouts = [],
  today = getLocalDateString(),
}) => {
  const rawSteps = Math.max(0, Math.round(Number(pedometer.steps || 0)));
  const goal =
    Number(pedometer.goal) > 0 ? Math.round(Number(pedometer.goal)) : DEFAULT_GOALS.steps;

  const todayCardio = cardioRecords.filter((r) => isSameLocalDate(r.created_at, today));
  const todayWorkouts = strengthWorkouts.filter((w) => isSameLocalDate(w.created_at, today));

  const stepCardio = todayCardio.filter((r) => isStepBasedCardio(r.activity_name));
  const nonStepCardio = todayCardio.filter((r) => !isStepBasedCardio(r.activity_name));

  const stepCardioKm = stepCardio.reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  const stepCardioCalories = stepCardio.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const stepCardioMin = stepCardio.reduce((sum, r) => sum + Number(r.duration_min || 0), 0);

  const nonStepCardioKm = nonStepCardio.reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  const nonStepCardioCalories = nonStepCardio.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const nonStepCardioMin = nonStepCardio.reduce((sum, r) => sum + Number(r.duration_min || 0), 0);

  const cardioEstimatedSteps = kmToSteps(stepCardioKm);
  const syncedSteps = Math.max(rawSteps, cardioEstimatedSteps);
  const syncedFromCardio = cardioEstimatedSteps > rawSteps;

  const stepDistanceKm = stepsToKm(syncedSteps);
  const stepCaloriesBurned = stepsToKcal(syncedSteps);

  const combinedDistanceKm = Number(
    (Math.max(stepDistanceKm, stepCardioKm) + nonStepCardioKm).toFixed(2)
  );
  const combinedBurnedCalories =
    Math.max(stepCaloriesBurned, stepCardioCalories) + nonStepCardioCalories;

  const todayCardioMin = stepCardioMin + nonStepCardioMin;
  const todayStrengthMin = Math.round(
    todayWorkouts.reduce((sum, w) => sum + Number(w.duration_seconds || 0), 0) / 60
  );
  const combinedActiveMinutes = todayCardioMin + todayStrengthMin;
  const stepProgressPercent = Math.min(100, Math.round((syncedSteps / goal) * 100));

  return {
    todayCardio,
    todayWorkouts,
    steps: syncedSteps,
    goal,
    syncedFromCardio,
    cardioEstimatedSteps,
    stepDistanceKm,
    stepCaloriesBurned,
    stepProgressPercent,
    todayCardioMin,
    todayStrengthMin,
    combinedDistanceKm,
    combinedBurnedCalories,
    combinedActiveMinutes,
  };
};