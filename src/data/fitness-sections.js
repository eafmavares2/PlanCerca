export const DEFAULT_GOALS = {
  steps: 8000,
  waterMl: 2500,
  activeMinutes: 45,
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
