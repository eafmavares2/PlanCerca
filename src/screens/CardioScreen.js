import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PedometerCard } from '../components/PedometerCard';
import { actualizarRegistro, crearRegistro, eliminarRegistro } from '../services/api';
import { COLORS, RADIUS } from '../theme/theme';
import {
  formatNumber,
  formatShortLocalDate,
  getLocalDateString,
  isSameLocalDate,
  parseStrictDecimal,
  parseStrictInteger,
} from '../utils/format';
import {
  computeDailyActivityMetrics,
  estimateStepsFromCardioRecords,
  isStepBasedCardio,
  kmToSteps,
} from '../utils/steps';

const INTENSITIES = ['Baja', 'Media', 'Alta'];

export default function CardioScreen({
  records = [],
  onRefresh,
  refreshing = false,
  onPullRefresh,
  today: todayProp,
  pedometer = {},
}) {
  const today = todayProp || getLocalDateString();

  const [modalMode, setModalMode] = useState(null);
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);

  const [activityName, setActivityName] = useState('');
  const [durationMin, setDurationMin] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [calories, setCalories] = useState('');
  const [intensity, setIntensity] = useState('Media');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const dailyMetrics = computeDailyActivityMetrics({
    pedometer,
    cardioRecords: records,
    today,
  });

  const totalMinutesAll = records.reduce((sum, r) => sum + Number(r.duration_min || 0), 0);
  const totalDistanceAll = records.reduce((sum, r) => sum + Number(r.distance_km || 0), 0);
  const totalCaloriesAll = records.reduce((sum, r) => sum + Number(r.calories || 0), 0);

  const closeModal = () => {
    setModalMode(null);
    setEditingRecord(null);
    setRecordToDelete(null);
    setFormError('');
  };

  const openCreate = () => {
    setEditingRecord(null);
    setActivityName('');
    setDurationMin('');
    setDistanceKm('');
    setCalories('');
    setIntensity('Media');
    setNotes('');
    setFormError('');
    setModalMode('form');
  };

  const openEdit = (item) => {
    setEditingRecord(item);
    setActivityName(item.activity_name || '');
    setDurationMin(String(item.duration_min ?? ''));
    setDistanceKm(String(item.distance_km ?? ''));
    setCalories(String(item.calories ?? ''));
    setIntensity(INTENSITIES.includes(item.intensity) ? item.intensity : 'Media');
    setNotes(item.notes || '');
    setFormError('');
    setModalMode('form');
  };

  const handleSave = async () => {
    const cleanName = activityName.trim();
    const minRes = parseStrictInteger(durationMin);
    const kmRes = parseStrictDecimal(distanceKm);
    const kcalRes = parseStrictInteger(calories);

    if (!cleanName) {
      setFormError('Escribe el nombre de la actividad.');
      return;
    }

    if (!minRes.valid || !kmRes.valid || !kcalRes.valid) {
      setFormError('Usa solo números válidos (minutos y calorías sin decimales).');
      return;
    }

    if (minRes.value <= 0 || kmRes.value < 0 || kcalRes.value < 0) {
      setFormError('Ingresa una duración mayor a 0 y valores no negativos.');
      return;
    }

    const payload = {
      activity_name: cleanName,
      duration_min: minRes.value,
      distance_km: Math.round(kmRes.value * 100) / 100,
      calories: kcalRes.value,
      intensity,
      notes: notes.trim(),
    };

    try {
      setSaving(true);
      setFormError('');
      let projectedRecords;
      const targetIsToday = editingRecord
        ? isSameLocalDate(editingRecord.created_at, today)
        : true;

      if (editingRecord) {
        await actualizarRegistro('cardio_records', editingRecord.id, payload);
        projectedRecords = records.map((r) =>
          r.id === editingRecord.id ? { ...r, ...payload } : r
        );
      } else {
        await crearRegistro('cardio_records', payload);
        projectedRecords = [...records, { ...payload, created_at: new Date().toISOString() }];
      }

      if (targetIsToday && isStepBasedCardio(payload.activity_name) && payload.distance_km > 0) {
        const projectedSteps = estimateStepsFromCardioRecords(projectedRecords, today);
        if (projectedSteps > 0) {
          pedometer?.syncStepsAtLeast?.(projectedSteps);
        }
      }

      await onRefresh();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar la sesión de cardio.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!recordToDelete) return;
    try {
      setSaving(true);
      setFormError('');
      await eliminarRegistro('cardio_records', recordToDelete.id);
      await onRefresh();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo eliminar la sesión de cardio.');
    } finally {
      setSaving(false);
    }
  };

  const renderItem = ({ item }) => {
    const isToday = isSameLocalDate(item.created_at, today);
    const dateLabel = isToday
      ? 'Hoy'
      : formatShortLocalDate(item.created_at, { includeYearIfDifferent: true });
    const estSteps = isStepBasedCardio(item.activity_name) ? kmToSteps(item.distance_km) : 0;

    return (
      <View style={styles.recordCard}>
        <View style={styles.recordCopy}>
          <View style={styles.badgeRow}>
            <Text style={styles.intensityBadge}>Intensidad {item.intensity}</Text>
            {dateLabel ? <Text style={styles.dateBadge}>{dateLabel}</Text> : null}
            <Text style={styles.kcalBadge}>{formatNumber(item.calories)} kcal</Text>
            {isToday && estSteps > 0 ? (
              <Text style={styles.syncBadge}>{formatNumber(estSteps)} pasos</Text>
            ) : null}
          </View>
          <Text style={styles.recordTitle}>{item.activity_name}</Text>
          <Text style={styles.recordMetrics}>
            {formatNumber(item.duration_min)} min · {item.distance_km} km
          </Text>
          {item.notes ? <Text style={styles.recordNotes}>{item.notes}</Text> : null}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => openEdit(item)}
            accessibilityRole="button"
            accessibilityLabel={`Editar ${item.activity_name}`}
          >
            <Ionicons name="create-outline" size={19} color={COLORS.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              setRecordToDelete(item);
              setFormError('');
              setModalMode('delete');
            }}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${item.activity_name}`}
          >
            <Ionicons name="trash-outline" size={19} color={COLORS.dangerText} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Cardio y Pasos</Text>
          <Text style={styles.subtitle}>Pasos diarios sincronizados con tus sesiones.</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openCreate}
          accessibilityRole="button"
          accessibilityLabel="Agregar sesión de cardio"
        >
          <Ionicons name="add" size={20} color={COLORS.textInverse} />
          <Text style={styles.addBtnText}>Sesión</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={records}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20, flexGrow: 1 }}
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
        ListHeaderComponent={
          <View>
            <PedometerCard
              steps={dailyMetrics.steps}
              goal={dailyMetrics.goal}
              distanceKm={dailyMetrics.stepDistanceKm}
              caloriesBurned={dailyMetrics.stepCaloriesBurned}
              progressPercent={dailyMetrics.stepProgressPercent}
              sensorMode={pedometer.sensorMode}
              sensorError={pedometer.sensorError}
              syncError={pedometer.syncError}
              permissionDenied={pedometer.permissionDenied}
              syncedFromCardio={dailyMetrics.syncedFromCardio}
              onOpenSettings={pedometer.openDeviceSettings}
            />

            <View style={styles.statsCard}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{formatNumber(dailyMetrics.todayCardioMin)} min</Text>
                <Text style={styles.statLabel}>Cardio hoy</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{dailyMetrics.combinedDistanceKm} km</Text>
                <Text style={styles.statLabel}>Distancia hoy</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statValue}>
                  {formatNumber(dailyMetrics.combinedBurnedCalories)}
                </Text>
                <Text style={styles.statLabel}>Kcal hoy</Text>
              </View>
            </View>

            <View style={styles.allTimeStrip}>
              <Text style={styles.allTimeText}>
                Histórico: {records.length} sesiones · {formatNumber(totalMinutesAll)} min ·{' '}
                {totalDistanceAll.toFixed(1)} km · {formatNumber(totalCaloriesAll)} kcal
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="pulse-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Sin sesiones de cardio</Text>
            <Text style={styles.emptyDesc}>
              Agrega una caminata, carrera o ciclismo para sincronizar tu actividad diaria.
            </Text>
          </View>
        }
      />

      <Modal visible={modalMode !== null} transparent animationType="fade" onRequestClose={closeModal}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.backdrop}>
            {modalMode === 'delete' ? (
              <View style={styles.panel}>
                <Text style={styles.modalTitle}>Eliminar sesión</Text>
                <Text style={styles.modalDesc}>
                  ¿Quieres eliminar “{recordToDelete?.activity_name}”?
                </Text>
                {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={closeModal} disabled={saving}>
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={saving}>
                    <Text style={styles.deleteText}>{saving ? 'Eliminando...' : 'Eliminar'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.panel}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  <Text style={styles.modalTitle}>
                    {editingRecord ? 'Editar sesión cardio' : 'Nueva sesión cardio'}
                  </Text>

                  <Text style={styles.label}>Actividad</Text>
                  <TextInput
                    style={styles.input}
                    value={activityName}
                    onChangeText={(value) => {
                      setActivityName(value);
                      setFormError('');
                    }}
                    placeholder="Ej. Caminata / Trote / Bicicleta"
                    placeholderTextColor={COLORS.textMuted}
                  />

                  <Text style={styles.label}>Intensidad</Text>
                  <View style={styles.chipRow}>
                    {INTENSITIES.map((item) => (
                      <TouchableOpacity
                        key={item}
                        style={[styles.chip, intensity === item && styles.chipActive]}
                        onPress={() => setIntensity(item)}
                      >
                        <Text style={[styles.chipText, intensity === item && styles.chipTextActive]}>
                          {item}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.rowInputs}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Minutos</Text>
                      <TextInput
                        style={styles.input}
                        value={durationMin}
                        onChangeText={(value) => {
                          setDurationMin(value);
                          setFormError('');
                        }}
                        placeholder="30"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Km</Text>
                      <TextInput
                        style={styles.input}
                        value={distanceKm}
                        onChangeText={(value) => {
                          setDistanceKm(value);
                          setFormError('');
                        }}
                        placeholder="4.5"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Kcal</Text>
                      <TextInput
                        style={styles.input}
                        value={calories}
                        onChangeText={(value) => {
                          setCalories(value);
                          setFormError('');
                        }}
                        placeholder="250"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Notas (opcional)</Text>
                  <TextInput
                    style={styles.input}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Ej. Ritmo constante 5:40/km"
                    placeholderTextColor={COLORS.textMuted}
                  />

                  {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                  <View style={styles.modalActions}>
                    <TouchableOpacity style={styles.cancelBtn} onPress={closeModal} disabled={saving}>
                      <Text style={styles.cancelText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                      <Text style={styles.saveText}>{saving ? 'Guardando...' : 'Guardar'}</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addBtnText: { color: COLORS.textInverse, fontSize: 13, fontWeight: '800' },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    marginBottom: 8,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statValue: { color: COLORS.accent, fontSize: 15.5, fontWeight: '800' },
  statLabel: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 26, backgroundColor: COLORS.accentBorder },
  allTimeStrip: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  allTimeText: { color: COLORS.textMuted, fontSize: 11.5, fontWeight: '600', textAlign: 'center' },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 10,
  },
  recordCopy: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  intensityBadge: {
    color: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
    borderRadius: 6,
    fontSize: 10.5,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dateBadge: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 6,
    fontSize: 10.5,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  kcalBadge: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 6,
    fontSize: 10.5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  syncBadge: {
    color: COLORS.blue,
    backgroundColor: COLORS.blueSoft,
    borderRadius: 6,
    fontSize: 10.5,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  recordTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '700' },
  recordMetrics: { color: COLORS.accent, fontSize: 13, fontWeight: '700' },
  recordNotes: { color: COLORS.textMuted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 4 },
  iconBtn: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  emptyDesc: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.backdrop },
  panel: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 20,
    maxHeight: '90%',
  },
  modalTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800', marginBottom: 14 },
  modalDesc: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    color: COLORS.text,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accent },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: COLORS.accent },
  rowInputs: { flexDirection: 'row', gap: 8 },
  errorText: { color: COLORS.dangerText, fontSize: 13, marginBottom: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  saveBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  saveText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
  deleteBtn: {
    backgroundColor: COLORS.dangerSolid,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  deleteText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
});