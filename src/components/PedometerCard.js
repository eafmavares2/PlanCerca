import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { formatNumber } from '../utils/format';

export function PedometerCard({
  steps,
  goal,
  distanceKm,
  caloriesBurned,
  progressPercent,
  sensorMode,
  sensorError,
  syncError,
  permissionDenied,
  onAddManualSteps,
  onOpenSettings,
  compact = false,
  onOpenCardio,
}) {
  const safeGoal = goal > 0 ? goal : DEFAULT_GOALS.steps;

  const getSensorLabel = () => {
    if (sensorMode === 'checking') return 'Iniciando sensores de movimiento...';
    if (sensorMode === 'hardware') return 'Podómetro activo (mientras la app está abierta)';
    if (sensorMode === 'accelerometer') return 'Acelerómetro activo (mientras la app está abierta)';
    if (Platform.OS === 'web') return 'Modo manual (navegador web)';
    if (permissionDenied) return 'Permiso de actividad física desactivado';
    return sensorError || 'Modo manual activo';
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleGroup}>
          <View style={styles.iconBox}>
            <Ionicons name="footsteps-outline" size={20} color="#00E676" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Podómetro diario</Text>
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
          <TouchableOpacity
            style={styles.manualBtn}
            onPress={() => onAddManualSteps(250)}
            accessibilityRole="button"
            accessibilityLabel="Sumar 250 pasos manualmente"
          >
            <Ionicons name="add" size={14} color="#121212" />
            <Text style={styles.manualBtnText}>250 pasos</Text>
          </TouchableOpacity>
        )}
      </View>

      {permissionDenied && onOpenSettings ? (
        <TouchableOpacity
          style={styles.permissionBanner}
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Abrir ajustes del dispositivo"
        >
          <Ionicons name="settings-outline" size={15} color="#FFD166" />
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
        <Text style={styles.stepsGoal}>
          / {formatNumber(safeGoal)} pasos ({progressPercent}%)
        </Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{distanceKm} km</Text>
          <Text style={styles.metricLabel}>Distancia est.</Text>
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
    backgroundColor: '#1E1E1E',
    borderColor: '#2E3531',
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
    marginBottom: 14,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#173326',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  sensorStatus: { color: '#9AE6B4', fontSize: 11, marginTop: 2 },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#332914',
    borderColor: '#665022',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 10,
  },
  permissionText: { color: '#FFD166', fontSize: 12, fontWeight: '600', flex: 1 },
  syncWarning: { color: '#FF8A80', fontSize: 11, marginTop: 8 },
  linkBadge: { backgroundColor: '#173326', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  linkBadgeText: { color: '#00E676', fontSize: 11, fontWeight: '700' },
  manualBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#00E676',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  manualBtnText: { color: '#121212', fontSize: 11, fontWeight: '700' },
  counterRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 14 },
  stepsNumber: { color: '#FFF', fontSize: 28, fontWeight: '700' },
  stepsGoal: { color: '#AAA', fontSize: 13 },
  progressTrack: { height: 8, backgroundColor: '#121412', borderRadius: 4, overflow: 'hidden', marginTop: 10 },
  progressFill: { height: '100%', backgroundColor: '#00E676', borderRadius: 4 },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2B302D',
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricValue: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  metricLabel: { color: '#88938C', fontSize: 11, marginTop: 2 },
  divider: { width: 1, height: 24, backgroundColor: '#2B302D' },
});