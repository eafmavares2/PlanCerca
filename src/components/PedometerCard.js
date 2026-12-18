import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { COLORS, RADIUS } from '../theme/theme';
import { formatNumber } from '../utils/format';

export function PedometerCard({
  steps = 0,
  goal = DEFAULT_GOALS.steps,
  distanceKm = 0,
  caloriesBurned = 0,
  progressPercent = 0,
  sensorMode,
  sensorError,
  syncError,
  permissionDenied,
  syncedFromCardio = false,
  onOpenSettings,
  compact = false,
  onOpenCardio,
}) {
  const safeGoal = goal > 0 ? goal : DEFAULT_GOALS.steps;
  const safePercent = Math.min(100, Math.max(0, Math.round(Number(progressPercent || 0))));

  const getSensorLabel = () => {
    if (sensorMode === 'checking') return 'Iniciando sensores de movimiento...';
    if (sensorMode === 'hardware') return 'Podómetro del teléfono activo';
    if (sensorMode === 'accelerometer') return 'Acelerómetro activo (app abierta)';
    if (Platform.OS === 'web') return 'Sincronizado con tus registros diarios';
    if (permissionDenied) return 'Permiso de actividad física desactivado';
    return sensorError || 'Sincronizado con tu registro diario';
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleGroup}>
          <View style={styles.iconBox}>
            <Ionicons name="footsteps-outline" size={20} color={COLORS.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pasos diarios</Text>
            <Text style={styles.sensorStatus}>{getSensorLabel()}</Text>
          </View>
        </View>

        {compact && onOpenCardio ? (
          <TouchableOpacity
            style={styles.linkBadge}
            onPress={onOpenCardio}
            accessibilityRole="button"
            accessibilityLabel="Ver sección Cardio"
          >
            <Text style={styles.linkBadgeText}>Ver Cardio</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.statusBadge, safePercent >= 100 && styles.statusBadgeDone]}>
            <Text style={[styles.statusBadgeText, safePercent >= 100 && styles.statusBadgeTextDone]}>
              {safePercent}%
            </Text>
          </View>
        )}
      </View>

      {syncedFromCardio ? (
        <View style={styles.syncPill}>
          <Ionicons name="sync-outline" size={13} color={COLORS.accent} />
          <Text style={styles.syncPillText}>
            Incluye pasos estimados de tus sesiones de hoy
          </Text>
        </View>
      ) : null}

      {permissionDenied && onOpenSettings ? (
        <TouchableOpacity
          style={styles.permissionBanner}
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Abrir ajustes del dispositivo"
        >
          <Ionicons name="settings-outline" size={15} color={COLORS.amber} />
          <Text style={styles.permissionText}>
            Activa el permiso de actividad física en Ajustes
          </Text>
        </TouchableOpacity>
      ) : null}

      {syncError ? (
        <Text style={styles.syncWarning} numberOfLines={2}>
          Sin sincronizar: {syncError}
        </Text>
      ) : null}

      <View style={styles.counterRow}>
        <Text style={styles.stepsNumber}>{formatNumber(steps)}</Text>
        <Text style={styles.stepsGoal}>/ {formatNumber(safeGoal)} pasos</Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${safePercent}%` }]} />
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{distanceKm} km</Text>
          <Text style={styles.metricLabel}>Distancia</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{formatNumber(caloriesBurned)} kcal</Text>
          <Text style={styles.metricLabel}>Gasto est.</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{formatNumber(Math.max(0, safeGoal - steps))}</Text>
          <Text style={styles.metricLabel}>Restantes</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 12,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm + 2,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  sensorStatus: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 2 },
  statusBadge: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeDone: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  statusBadgeText: { color: COLORS.accent, fontSize: 12, fontWeight: '800' },
  statusBadgeTextDone: { color: COLORS.textInverse },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  syncPillText: { color: '#9AE6B4', fontSize: 11.5, fontWeight: '600', flex: 1 },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amberBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 10,
  },
  permissionText: { color: COLORS.amber, fontSize: 12, fontWeight: '600', flex: 1 },
  syncWarning: { color: COLORS.dangerText, fontSize: 11.5, marginTop: 8 },
  linkBadge: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  linkBadgeText: { color: COLORS.accent, fontSize: 11.5, fontWeight: '700' },
  counterRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 14 },
  stepsNumber: { color: COLORS.text, fontSize: 30, fontWeight: '800' },
  stepsGoal: { color: COLORS.textMuted, fontSize: 13.5, fontWeight: '600' },
  progressTrack: {
    height: 9,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', backgroundColor: COLORS.accent, borderRadius: RADIUS.pill },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricValue: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  metricLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  divider: { width: 1, height: 24, backgroundColor: COLORS.border },
});