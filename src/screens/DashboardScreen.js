import { Ionicons } from '@expo/vector-icons';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ActivityRingsCard } from '../components/ActivityRingsCard';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { formatNumber, getLocalDateString, isSameLocalDate } from '../utils/format';

const STEP_CARDIO_REGEX = /(camin|trot|corr|run|walk|jog|senderis|hik|marat|paso)/i;

export default function DashboardScreen({
  sections,
  strengthWorkouts = [],
  cardioRecords = [],
  wellnessRecords = [],
  pedometer,
  today: todayProp,
  waterGoal = DEFAULT_GOALS.waterMl,
  activeGoal = DEFAULT_GOALS.activeMinutes,
  refreshing = false,
  onPullRefresh,
  onSelectSection,
}) {
  const today = todayProp || getLocalDateString();

  const todayWorkouts = strengthWorkouts.filter((w) => isSameLocalDate(w.created_at, today));
  const todayCardio = cardioRecords.filter((r) => isSameLocalDate(r.created_at, today));
  const todayWellness = wellnessRecords.filter((r) => isSameLocalDate(r.created_at, today));

  const todayStrengthMin = Math.round(
    todayWorkouts.reduce((sum, w) => sum + Number(w.duration_seconds || 0), 0) / 60
  );
  const todayCardioMin = todayCardio.reduce((sum, r) => sum + Number(r.duration_min || 0), 0);
  const todayWaterMl = todayWellness.reduce((sum, r) => sum + Number(r.water_ml || 0), 0);
  const todayFoodCalories = todayWellness.reduce((sum, r) => sum + Number(r.calories || 0), 0);

  // Evitar doble conteo cuando una caminata/carrera manual se hizo con el teléfono encima.
  const stepCardio = todayCardio.filter((r) => STEP_CARDIO_REGEX.test(r.activity_name || ''));
  const nonStepCardio = todayCardio.filter((r) => !STEP_CARDIO_REGEX.test(r.activity_name || ''));

  const stepCardioKm = stepCardio.reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  const stepCardioCalories = stepCardio.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const nonStepCardioKm = nonStepCardio.reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  const nonStepCardioCalories = nonStepCardio.reduce((sum, r) => sum + Number(r.calories || 0), 0);

  const combinedDistanceKm = Number(
    (Math.max(pedometer.distanceKm, stepCardioKm) + nonStepCardioKm).toFixed(2)
  );
  const combinedBurnedCalories =
    Math.max(pedometer.caloriesBurned, stepCardioCalories) + nonStepCardioCalories;
  const combinedActiveMinutes = todayCardioMin + todayStrengthMin;

  const totalVolumeKg = strengthWorkouts.reduce(
    (sum, w) => sum + Number(w.total_volume_kg || 0),
    0
  );

  const statsBySection = {
    strength: {
      count: strengthWorkouts.length,
      highlight: `${formatNumber(Math.round(totalVolumeKg))} kg acumulados`,
    },
    cardio: {
      count: cardioRecords.length,
      highlight: `${todayCardioMin} min hoy · ${formatNumber(pedometer.steps)} pasos`,
    },
    diary: {
      count: 0,
      highlight: 'Seguimiento GPS y rutas',
    },
    nutrition_hydration: {
      count: todayWellness.length,
      highlight: `${formatNumber(todayWaterMl)} ml agua · ${formatNumber(todayFoodCalories)} kcal hoy`,
    },
  };

  const renderSection = ({ item }) => {
    const stat = statsBySection[item.id] ?? { count: 0, highlight: 'Sin datos' };
    const countLabel =
      item.id === 'diary'
        ? 'Seguimiento'
        : item.id === 'nutrition_hydration'
          ? `${stat.count} hoy`
          : `${stat.count} registros`;

    return (
      <TouchableOpacity
        style={styles.sectionCard}
        onPress={() => onSelectSection(item.id)}
        accessibilityRole="button"
        accessibilityLabel={`Abrir sección ${item.label}`}
      >
        <View style={styles.sectionIcon}>
          <Ionicons name={item.icon} size={22} color="#00E676" />
        </View>
        <View style={styles.sectionCopy}>
          <Text style={styles.sectionTitle}>{item.label}</Text>
          <Text style={styles.sectionDescription}>{item.description}</Text>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionCount}>{countLabel}</Text>
            <Text style={styles.sectionHighlight}>{stat.highlight}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={19} color="#88938C" />
      </TouchableOpacity>
    );
  };

  return (
    <FlatList
      data={sections}
      keyExtractor={(item) => item.id}
      renderItem={renderSection}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onPullRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullRefresh}
            tintColor="#00E676"
            colors={['#00E676']}
          />
        ) : undefined
      }
      ListHeaderComponent={
        <View>
          <Text style={styles.eyebrow}>PLAN DE BIENESTAR</Text>
          <ActivityRingsCard
            steps={pedometer.steps}
            stepGoal={pedometer.goal}
            waterMl={todayWaterMl}
            waterGoal={waterGoal}
            activeMinutes={combinedActiveMinutes}
            activeGoal={activeGoal}
            distanceKm={combinedDistanceKm}
            totalCalories={combinedBurnedCalories}
            onAddManualSteps={pedometer.addManualSteps}
            onOpenCardio={() => onSelectSection('cardio')}
          />
          <Text style={styles.listHeading}>MÓDULOS Y ESTADÍSTICAS</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 16 },
  eyebrow: { color: '#9AE6B4', fontSize: 11, fontWeight: '700', marginBottom: 8 },
  listHeading: { color: '#88938C', fontSize: 11, fontWeight: '700', marginTop: 4, marginBottom: 10 },
  sectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1E1E1E',
    borderColor: '#2B302D',
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 10,
    padding: 14,
  },
  sectionIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1C2821',
    borderRadius: 10,
  },
  sectionCopy: { flex: 1, gap: 4 },
  sectionTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  sectionDescription: { color: '#AAA', fontSize: 12, lineHeight: 17 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  sectionCount: {
    color: '#9AE6B4',
    backgroundColor: '#173326',
    borderRadius: 5,
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sectionHighlight: { color: '#D5DDD8', fontSize: 11, fontWeight: '600', paddingVertical: 2 },
});
