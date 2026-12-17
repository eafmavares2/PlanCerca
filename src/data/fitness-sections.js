export const DEFAULT_GOALS = {
  steps: 8000,
  waterMl: 2500,
  activeMinutes: 45,
};

export const GOAL_LIMITS = {
  steps: { min: 1000, max: 100000 },
  waterMl: { min: 500, max: 15000 },
  activeMinutes: { min: 5, max: 480 },
};

export const resolveGoals = (profile) => {
  const steps = Number(profile?.daily_step_goal);
  const waterMl = Number(profile?.daily_water_goal_ml);
  const activeMinutes = Number(profile?.daily_active_minutes_goal);

  return {
    steps:
      Number.isFinite(steps) &&
      steps >= GOAL_LIMITS.steps.min &&
      steps <= GOAL_LIMITS.steps.max
        ? Math.round(steps)
        : DEFAULT_GOALS.steps,
    waterMl:
      Number.isFinite(waterMl) &&
      waterMl >= GOAL_LIMITS.waterMl.min &&
      waterMl <= GOAL_LIMITS.waterMl.max
        ? Math.round(waterMl)
        : DEFAULT_GOALS.waterMl,
    activeMinutes:
      Number.isFinite(activeMinutes) &&
      activeMinutes >= GOAL_LIMITS.activeMinutes.min &&
      activeMinutes <= GOAL_LIMITS.activeMinutes.max
        ? Math.round(activeMinutes)
        : DEFAULT_GOALS.activeMinutes,
  };
};

export const HOME_TABS = [
  { id: 'home', label: 'Inicio', shortLabel: 'Inicio', icon: 'grid-outline' },
  { id: 'strength', label: 'Fuerza', shortLabel: 'Fuerza', icon: 'barbell-outline' },
  { id: 'cardio', label: 'Cardio', shortLabel: 'Cardio', icon: 'pulse-outline' },
  { id: 'diary', label: 'Diario', shortLabel: 'Diario', icon: 'book-outline' },
  {
    id: 'nutrition_hydration',
    label: 'Nutrición y Agua',
    shortLabel: 'Nutrición',
    icon: 'nutrition-outline',
  },
];

export const SECTION_DETAILS = {
  strength: 'Controla ejercicios, series, repeticiones y volumen total levantado.',
  cardio: 'Registra sesiones cardiovasculares y monitorea tus pasos diarios.',
  diary: 'Consulta tus caminatas y recorridos, y registra actividad automáticamente o a mano.',
  nutrition_hydration: 'Gestiona tus comidas, proteínas, calorías y meta diaria de agua.',
};