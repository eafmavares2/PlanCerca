export const MUSCLE_GROUPS = [
  'Todos',
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Brazos',
  'Core',
];

export const REST_OPTIONS = [
  { label: 'Off', seconds: 0 },
  { label: '30s', seconds: 30 },
  { label: '60s', seconds: 60 },
  { label: '90s', seconds: 90 },
  { label: '2m', seconds: 120 },
  { label: '2m30', seconds: 150 },
  { label: '3m', seconds: 180 },
];

export const SET_TYPES = {
  N: {
    code: 'N',
    label: 'Normal',
    shortLabel: 'N',
    description: 'Serie efectiva de trabajo',
    color: '#00E676',
    bg: '#173326',
  },
  W: {
    code: 'W',
    label: 'Calentamiento',
    shortLabel: 'W',
    description: 'No cuenta para PRs ni volumen efectivo',
    color: '#FFD166',
    bg: '#332914',
  },
  D: {
    code: 'D',
    label: 'Drop Set',
    shortLabel: 'D',
    description: 'Serie descendente bajando peso',
    color: '#38BDF8',
    bg: '#132B3A',
  },
  F: {
    code: 'F',
    label: 'Al fallo',
    shortLabel: 'F',
    description: 'Llevada al límite técnico',
    color: '#FF8A80',
    bg: '#3A1816',
  },
};

export const EXERCISES_CATALOG = [
  // Pecho
  { name: 'Press de Banca', muscle_group: 'Pecho', equipment: 'Barra' },
  { name: 'Press de Banca con Mancuernas', muscle_group: 'Pecho', equipment: 'Mancuernas' },
  { name: 'Press Inclinado con Mancuernas', muscle_group: 'Pecho', equipment: 'Mancuernas' },
  { name: 'Press Inclinado con Barra', muscle_group: 'Pecho', equipment: 'Barra' },
  { name: 'Aperturas con Mancuernas', muscle_group: 'Pecho', equipment: 'Mancuernas' },
  { name: 'Cruce en Polea', muscle_group: 'Pecho', equipment: 'Polea' },
  { name: 'Flexiones', muscle_group: 'Pecho', equipment: 'Peso corporal' },
  { name: 'Fondos en Paralelas', muscle_group: 'Pecho', equipment: 'Peso corporal' },

  // Espalda
  { name: 'Dominadas', muscle_group: 'Espalda', equipment: 'Peso corporal' },
  { name: 'Jalón al Pecho', muscle_group: 'Espalda', equipment: 'Polea' },
  { name: 'Remo con Barra', muscle_group: 'Espalda', equipment: 'Barra' },
  { name: 'Remo con Mancuerna', muscle_group: 'Espalda', equipment: 'Mancuernas' },
  { name: 'Remo Sentado en Polea', muscle_group: 'Espalda', equipment: 'Polea' },
  { name: 'Peso Muerto', muscle_group: 'Espalda', equipment: 'Barra' },
  { name: 'Pull-over en Polea', muscle_group: 'Espalda', equipment: 'Polea' },

  // Piernas
  { name: 'Sentadilla', muscle_group: 'Piernas', equipment: 'Barra' },
  { name: 'Sentadilla Goblet', muscle_group: 'Piernas', equipment: 'Mancuernas' },
  { name: 'Sentadilla Búlgara', muscle_group: 'Piernas', equipment: 'Mancuernas' },
  { name: 'Prensa de Pierna', muscle_group: 'Piernas', equipment: 'Máquina' },
  { name: 'Peso Muerto Rumano', muscle_group: 'Piernas', equipment: 'Mancuernas' },
  { name: 'Zancadas', muscle_group: 'Piernas', equipment: 'Mancuernas' },
  { name: 'Extensión de Cuádriceps', muscle_group: 'Piernas', equipment: 'Máquina' },
  { name: 'Curl Femoral', muscle_group: 'Piernas', equipment: 'Máquina' },
  { name: 'Hip Thrust', muscle_group: 'Piernas', equipment: 'Barra' },
  { name: 'Elevación de Gemelos', muscle_group: 'Piernas', equipment: 'Mancuernas' },

  // Hombros
  { name: 'Press Militar', muscle_group: 'Hombros', equipment: 'Mancuernas' },
  { name: 'Press Militar con Barra', muscle_group: 'Hombros', equipment: 'Barra' },
  { name: 'Elevaciones Laterales', muscle_group: 'Hombros', equipment: 'Mancuernas' },
  { name: 'Pájaros Posteriores', muscle_group: 'Hombros', equipment: 'Mancuernas' },
  { name: 'Face Pull', muscle_group: 'Hombros', equipment: 'Polea' },
  { name: 'Encogimientos de Trapecio', muscle_group: 'Hombros', equipment: 'Mancuernas' },

  // Brazos
  { name: 'Curl de Bíceps', muscle_group: 'Brazos', equipment: 'Mancuernas' },
  { name: 'Curl Martillo', muscle_group: 'Brazos', equipment: 'Mancuernas' },
  { name: 'Curl con Barra', muscle_group: 'Brazos', equipment: 'Barra' },
  { name: 'Extensión de Tríceps en Polea', muscle_group: 'Brazos', equipment: 'Polea' },
  { name: 'Press Francés', muscle_group: 'Brazos', equipment: 'Mancuernas' },
  { name: 'Extensión Trasnuca', muscle_group: 'Brazos', equipment: 'Mancuernas' },

  // Core
  { name: 'Plancha Abdominal', muscle_group: 'Core', equipment: 'Peso corporal' },
  { name: 'Crunch Abdominal', muscle_group: 'Core', equipment: 'Peso corporal' },
  { name: 'Elevación de Piernas', muscle_group: 'Core', equipment: 'Peso corporal' },
  { name: 'Rueda Abdominal', muscle_group: 'Core', equipment: 'Peso corporal' },
];

export const WORKOUT_TEMPLATES = [
  {
    key: 'tpl-fullbody-db',
    name: 'Full Body Mancuernas',
    focus: 'Cuerpo completo',
    exercises: [
      {
        name: 'Sentadilla Goblet',
        muscle_group: 'Piernas',
        equipment: 'Mancuernas',
        rest_seconds: 90,
        sets: [
          { type: 'N', kg: '16', reps: '12' },
          { type: 'N', kg: '16', reps: '12' },
          { type: 'N', kg: '16', reps: '12' },
        ],
      },
      {
        name: 'Press de Banca con Mancuernas',
        muscle_group: 'Pecho',
        equipment: 'Mancuernas',
        rest_seconds: 90,
        sets: [
          { type: 'N', kg: '14', reps: '10' },
          { type: 'N', kg: '14', reps: '10' },
          { type: 'N', kg: '14', reps: '10' },
        ],
      },
      {
        name: 'Remo con Mancuerna',
        muscle_group: 'Espalda',
        equipment: 'Mancuernas',
        rest_seconds: 90,
        sets: [
          { type: 'N', kg: '14', reps: '12' },
          { type: 'N', kg: '14', reps: '12' },
          { type: 'N', kg: '14', reps: '12' },
        ],
      },
      {
        name: 'Press Militar',
        muscle_group: 'Hombros',
        equipment: 'Mancuernas',
        rest_seconds: 60,
        sets: [
          { type: 'N', kg: '10', reps: '10' },
          { type: 'N', kg: '10', reps: '10' },
          { type: 'N', kg: '10', reps: '10' },
        ],
      },
    ],
  },
  {
    key: 'tpl-upper',
    name: 'Upper A (Torso)',
    focus: 'Pecho · Espalda · Brazos',
    exercises: [
      {
        name: 'Press Inclinado con Mancuernas',
        muscle_group: 'Pecho',
        equipment: 'Mancuernas',
        rest_seconds: 120,
        sets: [
          { type: 'W', kg: '10', reps: '12' },
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
        ],
      },
      {
        name: 'Remo con Mancuerna',
        muscle_group: 'Espalda',
        equipment: 'Mancuernas',
        rest_seconds: 90,
        sets: [
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
        ],
      },
      {
        name: 'Elevaciones Laterales',
        muscle_group: 'Hombros',
        equipment: 'Mancuernas',
        rest_seconds: 60,
        sets: [
          { type: 'N', kg: '8', reps: '15' },
          { type: 'N', kg: '8', reps: '15' },
          { type: 'N', kg: '8', reps: '15' },
        ],
      },
      {
        name: 'Curl de Bíceps',
        muscle_group: 'Brazos',
        equipment: 'Mancuernas',
        rest_seconds: 60,
        sets: [
          { type: 'N', kg: '10', reps: '12' },
          { type: 'N', kg: '10', reps: '12' },
        ],
      },
      {
        name: 'Extensión Trasnuca',
        muscle_group: 'Brazos',
        equipment: 'Mancuernas',
        rest_seconds: 60,
        sets: [
          { type: 'N', kg: '10', reps: '12' },
          { type: 'N', kg: '10', reps: '12' },
        ],
      },
    ],
  },
  {
    key: 'tpl-lower',
    name: 'Lower A (Pierna)',
    focus: 'Cuádriceps · Femoral · Core',
    exercises: [
      {
        name: 'Sentadilla Búlgara',
        muscle_group: 'Piernas',
        equipment: 'Mancuernas',
        rest_seconds: 120,
        sets: [
          { type: 'N', kg: '10', reps: '10' },
          { type: 'N', kg: '10', reps: '10' },
          { type: 'N', kg: '10', reps: '10' },
        ],
      },
      {
        name: 'Peso Muerto Rumano',
        muscle_group: 'Piernas',
        equipment: 'Mancuernas',
        rest_seconds: 120,
        sets: [
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
          { type: 'N', kg: '16', reps: '10' },
        ],
      },
      {
        name: 'Zancadas',
        muscle_group: 'Piernas',
        equipment: 'Mancuernas',
        rest_seconds: 90,
        sets: [
          { type: 'N', kg: '10', reps: '12' },
          { type: 'N', kg: '10', reps: '12' },
        ],
      },
      {
        name: 'Elevación de Gemelos',
        muscle_group: 'Piernas',
        equipment: 'Mancuernas',
        rest_seconds: 60,
        sets: [
          { type: 'N', kg: '16', reps: '15' },
          { type: 'N', kg: '16', reps: '15' },
          { type: 'N', kg: '16', reps: '15' },
        ],
      },
    ],
  },
];