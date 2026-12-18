import { Ionicons } from '@expo/vector-icons';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ActivityRingsCard } from '../components/ActivityRingsCard';
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { WeightHomeCard } from './WeightScreen';
import { CARD_SURFACE, COLORS, RADIUS, TEXT_SIZE } from '../theme/theme';
import {
  formatNumber,
  formatReadableDate,
  getLocalDateString,
  isSameLocalDate,
} from '../utils/format';
import { computeDailyActivityMetrics } from '../utils/steps';

export default function DashboardScreen({
  strengthWorkouts = [],
  cardioRecords = [],
  wellnessRecords = [],
  pedometer = {},
  today: todayProp,
  waterGoal = DEFAULT_GOALS.waterMl,
  activeGoal = DEFAULT_GOALS.activeMinutes,
  weightHistory = [],
  weightUnit = 'kg',
  nutritionTargets,
  onOpenWeightDetail,
  onOpenAddWeight,
  refreshing = false,
  onPullRefresh,
  onSelectSection,
}) {
  const today = todayProp || getLocalDateString();
  const dateLabel = formatReadableDate(today);

  const metrics = computeDailyActivityMetrics({
    pedometer,
    cardioRecords,
    strengthWorkouts,
    today,
  });

  const todayWellness = wellnessRecords.filter((r) => isSameLocalDate(r.created_at, today));
  const todayWaterMl = todayWellness.reduce((sum, r) => sum + Number(r.water_ml || 0), 0);
  const todayFoodCalories = todayWellness.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const todayProteinG = Number(
    todayWellness.reduce((sum, r) => sum + Number(r.protein_g || 0), 0).toFixed(1)
  );
  const todayCarbsG = Number(
    todayWellness.reduce((sum, r) => sum + Number(r.carbs_g || 0), 0).toFixed(1)
  );
  const todayFatG = Number(
    todayWellness.reduce((sum, r) => sum + Number(r.fat_g || 0), 0).toFixed(1)
  );
  const calorieGoal =
    Number(nutritionTargets?.calories) > 0 ? Number(nutritionTargets.calories) : 2000;
  const calorieProgress = Math.min(100, Math.round((todayFoodCalories / calorieGoal) * 100));

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onPullRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullRefresh}
            tintColor={COLORS.accent}
            colors={[COLORS.accent]}
          />
        ) : undefined
      }
    >
      <View style={styles.topBanner}>
        <Text style={styles.dateTitle}>{dateLabel}</Text>
        <View style={styles.sessionsPill}>
          <Ionicons name="flame-outline" size={14} color={COLORS.orange} />
          <Text style={styles.sessionsPillText}>
            {metrics.todayWorkouts.length + metrics.todayCardio.length} act. hoy
          </Text>
        </View>
      </View>

      <ActivityRingsCard
        steps={metrics.steps}
        stepGoal={metrics.goal}
        waterMl={todayWaterMl}
        waterGoal={waterGoal}
        activeMinutes={metrics.combinedActiveMinutes}
        activeGoal={activeGoal}
        distanceKm={metrics.combinedDistanceKm}
        totalCalories={metrics.combinedBurnedCalories}
        syncedFromCardio={metrics.syncedFromCardio}
        onOpenCardio={() => onSelectSection('cardio')}
      />

      <WeightHomeCard
        history={weightHistory}
        unit={weightUnit}
        onOpenDetail={onOpenWeightDetail}
        onOpenAdd={onOpenAddWeight}
      />

      <TouchableOpacity
        style={styles.nutritionCard}
        activeOpacity={0.85}
        onPress={() => onSelectSection('nutrition_hydration')}
      >
        <View style={styles.nutritionHeader}>
          <Text style={styles.nutritionTitle}>Nutrición</Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </View>

        <View style={styles.nutritionProgressRow}>
          <Text style={styles.nutritionProgressText}>
            {formatNumber(todayFoodCalories)} / {formatNumber(calorieGoal)} kcal
          </Text>
          <Text style={styles.nutritionProgressText}>{calorieProgress}%</Text>
        </View>
        <View style={styles.nutritionProgressTrack}>
          <View style={[styles.nutritionProgressFill, { width: `${calorieProgress}%` }]} />
        </View>

        <View style={styles.waterSummaryRow}>
          <Text style={styles.waterSummaryLabel}>Agua</Text>
          <Text style={styles.waterSummaryValue}>
            {formatNumber(todayWaterMl)} / {formatNumber(waterGoal)} ml
          </Text>
        </View>

        <View style={styles.macrosRow}>
          <View style={styles.macroPill}>
            <Text style={[styles.macroValue, { color: COLORS.accent }]}>{todayProteinG} g</Text>
            <Text style={styles.macroLabel}>Proteína</Text>
          </View>
          <View style={styles.macroPill}>
            <Text style={[styles.macroValue, { color: COLORS.purple }]}>{todayCarbsG} g</Text>
            <Text style={styles.macroLabel}>Carbos</Text>
          </View>
          <View style={styles.macroPill}>
            <Text style={[styles.macroValue, { color: COLORS.amber }]}>{todayFatG} g</Text>
            <Text style={styles.macroLabel}>Grasas</Text>
          </View>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 20 },
  topBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dateTitle: { color: COLORS.text, fontSize: TEXT_SIZE.title, fontWeight: '800', marginTop: 2 },
  sessionsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.orangeSoft,
    borderColor: '#5C3C1A',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sessionsPillText: { color: COLORS.orange, fontSize: 11.5, fontWeight: '700' },
  nutritionCard: {
    ...CARD_SURFACE,
    marginBottom: 14,
  },
  nutritionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  nutritionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  nutritionProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  nutritionProgressText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  nutritionProgressTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceInput,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 12,
  },
  nutritionProgressFill: { height: '100%', backgroundColor: COLORS.accent, borderRadius: 3 },
  waterSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  waterSummaryLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  waterSummaryValue: { color: COLORS.blue, fontSize: 14, fontWeight: '800' },
  macrosRow: { flexDirection: 'row', gap: 8 },
  macroPill: {
    flex: 1,
    paddingVertical: 4,
    alignItems: 'center',
  },
  macroValue: { fontSize: 14, fontWeight: '800' },
  macroLabel: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
});