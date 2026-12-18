import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { CARD_SURFACE, COLORS, RADIUS, TEXT_SIZE } from '../theme/theme';
import { formatNumber } from '../utils/format';

const RINGS_CONFIG = [
  { key: 'steps', radius: 68, strokeWidth: 11, color: COLORS.accent, trackColor: '#152A1F' },
  { key: 'water', radius: 53, strokeWidth: 11, color: COLORS.blue, trackColor: '#142633' },
  { key: 'active', radius: 38, strokeWidth: 11, color: COLORS.orange, trackColor: '#2E2212' },
];

export function ActivityRingsCard({
  steps = 0,
  stepGoal = DEFAULT_GOALS.steps,
  waterMl = 0,
  waterGoal = DEFAULT_GOALS.waterMl,
  activeMinutes = 0,
  activeGoal = DEFAULT_GOALS.activeMinutes,
  distanceKm = 0,
  totalCalories = 0,
  syncedFromCardio = false,
  onOpenCardio,
}) {
  const size = 160;
  const center = size / 2;

  const safeStepGoal = stepGoal > 0 ? stepGoal : 1;
  const safeWaterGoal = waterGoal > 0 ? waterGoal : 1;
  const safeActiveGoal = activeGoal > 0 ? activeGoal : 1;

  const stepPct = Math.min(100, Math.round((steps / safeStepGoal) * 100));
  const waterPct = Math.min(100, Math.round((waterMl / safeWaterGoal) * 100));
  const activePct = Math.min(100, Math.round((activeMinutes / safeActiveGoal) * 100));

  const progressByKey = {
    steps: Math.min(1, Math.max(0, steps / safeStepGoal)),
    water: Math.min(1, Math.max(0, waterMl / safeWaterGoal)),
    active: Math.min(1, Math.max(0, activeMinutes / safeActiveGoal)),
  };

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={onOpenCardio ? 0.85 : 1}
      onPress={onOpenCardio}
      disabled={!onOpenCardio}
      accessibilityRole={onOpenCardio ? 'button' : 'none'}
      accessibilityLabel="Ver actividad y pasos en Cardio"
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.cardTitle}>Actividad de hoy</Text>
          {syncedFromCardio ? (
            <Text style={styles.syncHint}>Sincronizado con sesiones de cardio</Text>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          <View style={[styles.pctBadge, stepPct >= 100 && styles.pctBadgeDone]}>
            <Text style={[styles.pctText, stepPct >= 100 && styles.pctTextDone]}>
              {stepPct >= 100 ? 'Meta lograda' : `${stepPct}% pasos`}
            </Text>
          </View>
          {onOpenCardio ? (
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          ) : null}
        </View>
      </View>

      <View style={styles.mainRow}>
        <View style={styles.ringContainer}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <G transform={`rotate(-90 ${center} ${center})`}>
              {RINGS_CONFIG.map((ring) => {
                const circumference = 2 * Math.PI * ring.radius;
                const progress = progressByKey[ring.key];
                const strokeDashoffset = circumference * (1 - progress);

                return (
                  <G key={ring.key}>
                    <Circle
                      cx={center}
                      cy={center}
                      r={ring.radius}
                      stroke={ring.trackColor}
                      strokeWidth={ring.strokeWidth}
                      fill="none"
                    />
                    {progress > 0 ? (
                      <Circle
                        cx={center}
                        cy={center}
                        r={ring.radius}
                        stroke={ring.color}
                        strokeWidth={ring.strokeWidth}
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        fill="none"
                      />
                    ) : null}
                  </G>
                );
              })}
            </G>
          </Svg>

          <View style={styles.centerOverlay} pointerEvents="none">
            <Text style={styles.centerMainNumber}>{formatNumber(steps)}</Text>
            <Text style={styles.centerSubLabel}>pasos</Text>
          </View>
        </View>

        <View style={styles.legendColumn}>
          <View style={styles.legendItem}>
            <View style={styles.legendHeader}>
              <View style={[styles.dot, { backgroundColor: COLORS.accent }]} />
              <Text style={styles.legendTitle}>Pasos</Text>
              <Text style={[styles.legendPct, { color: COLORS.accent }]}>{stepPct}%</Text>
            </View>
            <Text style={styles.legendValue}>
              {formatNumber(steps)}{' '}
              <Text style={styles.legendGoal}>/ {formatNumber(stepGoal)}</Text>
            </Text>
          </View>

          <View style={styles.legendItem}>
            <View style={styles.legendHeader}>
              <View style={[styles.dot, { backgroundColor: COLORS.blue }]} />
              <Text style={styles.legendTitle}>Agua</Text>
              <Text style={[styles.legendPct, { color: COLORS.blue }]}>{waterPct}%</Text>
            </View>
            <Text style={styles.legendValue}>
              {formatNumber(waterMl)}{' '}
              <Text style={styles.legendGoal}>/ {formatNumber(waterGoal)} ml</Text>
            </Text>
          </View>

          <View style={styles.legendItem}>
            <View style={styles.legendHeader}>
              <View style={[styles.dot, { backgroundColor: COLORS.orange }]} />
              <Text style={styles.legendTitle}>Activo</Text>
              <Text style={[styles.legendPct, { color: COLORS.orange }]}>{activePct}%</Text>
            </View>
            <Text style={styles.legendValue}>
              {formatNumber(activeMinutes)}{' '}
              <Text style={styles.legendGoal}>/ {formatNumber(activeGoal)} min</Text>
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.bottomMetrics}>
        <View style={styles.metricCol}>
          <Text style={styles.metricNumber}>{formatNumber(totalCalories)}</Text>
          <Text style={styles.metricLabel}>kcal quemadas</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCol}>
          <Text style={styles.metricNumber}>{distanceKm} km</Text>
          <Text style={styles.metricLabel}>distancia hoy</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCol}>
          <Text style={styles.metricNumber}>
            {formatNumber(Math.max(0, stepGoal - steps))}
          </Text>
          <Text style={styles.metricLabel}>pasos restantes</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    ...CARD_SURFACE,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: { color: COLORS.text, fontSize: TEXT_SIZE.title, fontWeight: '700' },
  syncHint: { color: COLORS.accent, fontSize: 11, fontWeight: '600', marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pctBadge: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pctBadgeDone: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  pctText: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
  pctTextDone: { color: COLORS.textInverse },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringContainer: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  centerOverlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  centerMainNumber: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  centerSubLabel: { color: COLORS.textMuted, fontSize: 10.5, fontWeight: '600' },
  legendColumn: { flex: 1, gap: 11 },
  legendItem: { gap: 2 },
  legendHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendTitle: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', flex: 1 },
  legendPct: { fontSize: 11, fontWeight: '700' },
  legendValue: { color: COLORS.text, fontSize: 14, fontWeight: '700', paddingLeft: 14 },
  legendGoal: { color: COLORS.textMuted, fontSize: 11.5, fontWeight: '500' },
  bottomMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metricCol: { flex: 1, alignItems: 'center' },
  metricNumber: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  metricLabel: { color: COLORS.textMuted, fontSize: 10.5, marginTop: 2 },
  metricDivider: { width: 1, height: 24, backgroundColor: COLORS.border },
});