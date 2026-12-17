export const ACTIVITY_META = {
  walking: {
    label: 'Caminata',
    shortLabel: 'caminata',
    icon: 'walk',
    color: '#38BDF8',
    stepsPerKm: 1320,
  },
  running: {
    label: 'Carrera',
    shortLabel: 'carrera',
    icon: 'fitness',
    color: '#F59E0B',
    stepsPerKm: 1050,
  },
  cycling: {
    label: 'Paseo en bicicleta',
    shortLabel: 'paseo en bicicleta',
    icon: 'bicycle',
    color: '#00E676',
    stepsPerKm: 0,
  },
};

export const IDLE_GAP_MS = 4 * 60 * 1000; // 4 min sin moverse = termina la sesión
const MIN_DURATION_MIN = 3; // Ignora desplazamientos menores a 3 min
const MIN_DISTANCE_KM = 0.12; // Ignora desplazamientos menores a 120 m
const MAX_ACCURACY_M = 35; // Descarta puntos GPS imprecisos
const MAX_CYCLING_KMH = 28; // > 28 km/h sostenido se descarta como vehículo

const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineMeters(a, b) {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

// Formato local YYYY-MM-DD (evita desfases UTC en la noche)
export function getDayKey(timestampMs) {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDayHeader(dayKey) {
  const now = new Date();
  const todayKey = getDayKey(now.getTime());
  if (dayKey === todayKey) return 'Hoy';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey === getDayKey(yesterday.getTime())) return 'Ayer';

  const [y, m, d] = dayKey.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${days[dateObj.getDay()]}, ${d} ${months[m - 1]}`;
}

// Formato consistente en todos los Android ("5:18 p. m.")
export function formatTimeEs(timestampMs) {
  const d = new Date(timestampMs);
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'p. m.' : 'a. m.';
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${suffix}`;
}

export function buildSessionTitle(type, startTimestampMs) {
  const meta = ACTIVITY_META[type] || ACTIVITY_META.walking;
  const d = new Date(startTimestampMs);
  const totalMin = d.getHours() * 60 + d.getMinutes();

  if (totalMin >= 300 && totalMin < 720) {
    return `${meta.shortLabel} en la mañana`;
  }
  if (totalMin >= 720 && totalMin <= 870) {
    return type === 'walking'
      ? 'caminata a la hora del almuerzo'
      : `${meta.shortLabel} al mediodía`;
  }
  if (totalMin > 870 && totalMin < 1140) {
    return `${meta.shortLabel} a la tarde`;
  }
  return type === 'cycling'
    ? 'paseo en bicicleta en la noche'
    : `${meta.shortLabel} nocturna`;
}

export function calculateCardioPoints(type, durationMin, avgSpeedKmh = 0) {
  if (durationMin <= 0) return 0;

  if (type === 'running') {
    return Math.round(durationMin * 2);
  }
  if (type === 'cycling') {
    const rate = avgSpeedKmh >= 20 ? 1.5 : 1;
    return Math.round(durationMin * rate);
  }
  // Caminata: solo pasos/ritmo vivo suman puntos cardio como en Google Fit
  if (avgSpeedKmh >= 5.2) return Math.round(durationMin);
  if (avgSpeedKmh >= 4.2) return Math.round(durationMin * 0.45);
  return 0;
}

export function formatSessionSubtitle(session) {
  const parts = [];
  if (session.distanceKm >= 0.05) {
    const distStr = session.distanceKm.toFixed(2).replace(/\.?0+$/, '');
    parts.push(`${distStr} km en ${session.durationMin} min`);
  } else {
    parts.push(`${session.durationMin} min`);
  }
  if (session.cardioPoints > 0) {
    parts.push(`${session.cardioPoints} puntos`);
  }
  return parts;
}

export function formatPendingSubtitle(session) {
  const distStr =
    session.distanceKm >= 0.05
      ? session.distanceKm.toFixed(1).replace(/\.0$/, '')
      : '0';
  return `${formatTimeEs(session.startedAt)} • ${distStr} km en ${session.durationMin} min`;
}

function classifyCluster(points) {
  if (points.length < 2) return null;

  let totalMeters = 0;
  const segSpeeds = [];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const dtHours = (curr.timestamp - prev.timestamp) / 3600000;
    const dMeters = haversineMeters(prev, curr);
    totalMeters += dMeters;

    if (dtHours > 0) {
      const speedKmh = dMeters / 1000 / dtHours;
      // Ignora saltos imposibles de GPS (> 60 km/h)
      if (speedKmh > 0.5 && speedKmh < 60) {
        segSpeeds.push(speedKmh);
      }
    }
  }

  const startedAt = points[0].timestamp;
  const endedAt = points[points.length - 1].timestamp;
  const durationMin = Math.max(1, Math.round((endedAt - startedAt) / 60000));
  const distanceKm = Number((totalMeters / 1000).toFixed(2));
  const avgSpeedKmh = durationMin > 0 ? distanceKm / (durationMin / 60) : 0;
  const medSpeed = segSpeeds.length ? median(segSpeeds) : avgSpeedKmh;

  if (durationMin < MIN_DURATION_MIN || distanceKm < MIN_DISTANCE_KM) {
    return null;
  }
  if (medSpeed > MAX_CYCLING_KMH) {
    return null; // Descartar traslado en bus o automóvil
  }

  let type = 'walking';
  let needsConfirm = false;

  if (medSpeed >= 12.2) {
    type = 'cycling';
    needsConfirm = true; // Igual que Google Fit: confirma sesiones detectadas en bici
  } else if (medSpeed >= 7.2) {
    type = 'running';
    needsConfirm = medSpeed >= 10.5; // Zona ambigua entre trote rápido y bici suave
  } else if (medSpeed >= 1.5) {
    type = 'walking';
    needsConfirm = false;
  } else {
    return null;
  }

  const cardioPoints = calculateCardioPoints(type, durationMin, medSpeed);
  const steps = Math.round(distanceKm * (ACTIVITY_META[type].stepsPerKm || 0));

  // Reduce el arreglo de ruta guardado (máximo 60 puntos para no saturar memoria)
  const stride = Math.max(1, Math.ceil(points.length / 60));
  const compactRoute = points
    .filter((_, idx) => idx % stride === 0 || idx === points.length - 1)
    .map((pt) => ({ lat: pt.lat, lng: pt.lng }));

  return {
    id: `auto_${startedAt}`,
    type,
    title: buildSessionTitle(type, startedAt),
    startedAt,
    endedAt,
    durationMin,
    distanceKm,
    avgSpeedKmh: Number(medSpeed.toFixed(1)),
    cardioPoints,
    estimatedSteps: steps,
    route: compactRoute,
    source: 'auto',
    status: needsConfirm ? 'pending' : 'confirmed',
  };
}

/**
 * Convierte puntos GPS acumulados en sesiones completadas.
 * Mantiene en remainingBuffer el último bloque si todavía sigue en progreso.
 */
export function processBufferedPoints(rawPoints, { now = Date.now(), forceFlush = false } = {}) {
  const valid = [...rawPoints]
    .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng) && pt.timestamp)
    .filter((pt) => !pt.accuracy || pt.accuracy <= MAX_ACCURACY_M)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (valid.length === 0) {
    return { completedSessions: [], remainingBuffer: [], activeSession: null };
  }

  // 1. Filtra deriva GPS cuando estás quieto
  const moved = [valid[0]];
  for (let i = 1; i < valid.length; i++) {
    const prev = moved[moved.length - 1];
    const curr = valid[i];
    const minMoveM = Math.max(8, Math.min(22, (curr.accuracy || 10) * 0.5));
    if (haversineMeters(prev, curr) >= minMoveM) {
      moved.push(curr);
    }
  }

  // 2. Separa en sesiones cuando el tiempo entre movimientos supera IDLE_GAP_MS
  const clusters = [];
  let current = [moved[0]];
  for (let i = 1; i < moved.length; i++) {
    const prev = moved[i - 1];
    const curr = moved[i];
    if (curr.timestamp - prev.timestamp > IDLE_GAP_MS) {
      clusters.push(current);
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  clusters.push(current);

  const completedSessions = [];
  let remainingBuffer = [];
  let activeSession = null;

  for (let i = 0; i < clusters.length; i++) {
    const cluster = clusters[i];
    const isLast = i === clusters.length - 1;
    const lastTs = cluster[cluster.length - 1].timestamp;

    if (isLast && !forceFlush && now - lastTs < IDLE_GAP_MS) {
      remainingBuffer = cluster;
      activeSession = classifyCluster(cluster);
      continue;
    }

    const session = classifyCluster(cluster);
    if (session) completedSessions.push(session);
  }

  return { completedSessions, remainingBuffer, activeSession };
}