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
import { DEFAULT_GOALS } from '../data/fitness-sections';
import { actualizarRegistro, crearRegistro, eliminarRegistro } from '../services/api';
import {
  formatNumber,
  formatShortLocalDate,
  getLocalDateString,
  isSameLocalDate,
  parseStrictDecimal,
  parseStrictInteger,
  showAlert,
} from '../utils/format';

const MEAL_TIMES = ['Desayuno', 'Almuerzo', 'Cena', 'Snack'];

export default function NutritionHydrationScreen({
  records = [],
  onRefresh,
  refreshing = false,
  onPullRefresh,
  today: todayProp,
  waterGoal = DEFAULT_GOALS.waterMl,
}) {
  const [modalMode, setModalMode] = useState(null);
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);

  const [entryType, setEntryType] = useState('nutrition');
  const [title, setTitle] = useState('');
  const [mealTime, setMealTime] = useState('Almuerzo');
  const [waterMl, setWaterMl] = useState('0');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);

  const today = todayProp || getLocalDateString();
  const safeWaterGoal = waterGoal > 0 ? waterGoal : DEFAULT_GOALS.waterMl;
  const todayRecords = records.filter((r) => isSameLocalDate(r.created_at, today));

  const totalWaterMl = todayRecords.reduce((sum, r) => sum + Number(r.water_ml || 0), 0);
  const totalCalories = todayRecords.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const totalProtein = todayRecords.reduce((sum, r) => sum + Number(r.protein_g || 0), 0);
  const waterPercent = Math.min(100, Math.round((totalWaterMl / safeWaterGoal) * 100));

  const quickAddWater = async (ml) => {
    if (quickSaving) return;
    try {
      setQuickSaving(true);
      await crearRegistro('nutrition_hydration_records', {
        entry_type: 'hydration',
        title: `Vaso de agua (${ml} ml)`,
        meal_time: 'Hidratación',
        water_ml: ml,
        calories: 0,
        protein_g: 0,
        notes: 'Registro rápido',
      });
      await onRefresh();
    } catch (error) {
      showAlert('Error', error.message || 'No se pudo registrar el consumo de agua.');
    } finally {
      setQuickSaving(false);
    }
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingRecord(null);
    setRecordToDelete(null);
    setFormError('');
  };

  const openCreate = () => {
    setEditingRecord(null);
    setEntryType('nutrition');
    setTitle('');
    setMealTime('Almuerzo');
    setWaterMl('0');
    setCalories('');
    setProteinG('');
    setNotes('');
    setFormError('');
    setModalMode('form');
  };

  const openEdit = (item) => {
    setEditingRecord(item);
    setEntryType(item.entry_type || 'nutrition');
    setTitle(item.title || '');
    setMealTime(MEAL_TIMES.includes(item.meal_time) ? item.meal_time : 'Almuerzo');
    setWaterMl(String(item.water_ml ?? 0));
    setCalories(String(item.calories ?? 0));
    setProteinG(String(item.protein_g ?? 0));
    setNotes(item.notes || '');
    setFormError('');
    setModalMode('form');
  };

  const handleSave = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Escribe el nombre del alimento o bebida.');
      return;
    }

    const waterRes = parseStrictInteger(waterMl);
    const kcalRes = parseStrictInteger(calories);
    const proteinRes = parseStrictDecimal(proteinG);

    if (!waterRes.valid || !kcalRes.valid || !proteinRes.valid) {
      setFormError('Usa solo números válidos (agua y calorías sin decimales).');
      return;
    }

    if (waterRes.value < 0 || kcalRes.value < 0 || proteinRes.value < 0) {
      setFormError('Los valores no pueden ser negativos.');
      return;
    }

    if (entryType === 'hydration' && waterRes.value <= 0) {
      setFormError('Ingresa una cantidad de agua mayor a 0 ml.');
      return;
    }

    if (
      entryType === 'nutrition' &&
      waterRes.value === 0 &&
      kcalRes.value === 0 &&
      proteinRes.value === 0
    ) {
      setFormError('Ingresa al menos calorías, proteína o agua mayor a 0.');
      return;
    }

    const payload = {
      entry_type: entryType,
      title: cleanTitle,
      meal_time: entryType === 'hydration' ? 'Hidratación' : mealTime,
      water_ml: waterRes.value,
      calories: kcalRes.value,
      protein_g: Math.round(proteinRes.value * 100) / 100,
      notes: notes.trim(),
    };

    try {
      setSaving(true);
      setFormError('');
      if (editingRecord) {
        await actualizarRegistro('nutrition_hydration_records', editingRecord.id, payload);
      } else {
        await crearRegistro('nutrition_hydration_records', payload);
      }
      await onRefresh();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!recordToDelete) return;
    try {
      setSaving(true);
      setFormError('');
      await eliminarRegistro('nutrition_hydration_records', recordToDelete.id);
      await onRefresh();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo eliminar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const renderItem = ({ item }) => {
    const isWater = item.entry_type === 'hydration';
    const isToday = isSameLocalDate(item.created_at, today);

    return (
      <View style={styles.recordCard}>
        <View style={styles.recordCopy}>
          <View style={styles.badgeRow}>
            <Text style={[styles.typeBadge, isWater && styles.waterBadge]}>
              {isWater ? 'Hidratación' : item.meal_time}
            </Text>
            {!isToday ? (
              <Text style={styles.dateBadge}>
                {formatShortLocalDate(item.created_at, { includeYearIfDifferent: true })}
              </Text>
            ) : null}
            {Number(item.water_ml) > 0 ? (
              <Text style={styles.metricBadge}>{formatNumber(item.water_ml)} ml</Text>
            ) : null}
            {isWater && Number(item.calories) > 0 ? (
              <Text style={styles.metricBadge}>{formatNumber(item.calories)} kcal</Text>
            ) : null}
          </View>

          <Text style={styles.recordTitle}>{item.title}</Text>
          {!isWater ? (
            <Text style={styles.recordMetrics}>
              {formatNumber(item.calories)} kcal · {item.protein_g} g proteína
            </Text>
          ) : null}
          {item.notes ? <Text style={styles.recordNotes}>{item.notes}</Text> : null}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => openEdit(item)}
            accessibilityRole="button"
            accessibilityLabel={`Editar ${item.title}`}
          >
            <Ionicons name="create-outline" size={19} color="#B8C7D2" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              setRecordToDelete(item);
              setFormError('');
              setModalMode('delete');
            }}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${item.title}`}
          >
            <Ionicons name="trash-outline" size={19} color="#FF8A80" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Nutrición y Agua</Text>
          <Text style={styles.subtitle}>Totales de hoy e historial.</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openCreate}
          accessibilityRole="button"
          accessibilityLabel="Agregar registro de nutrición o agua"
        >
          <Ionicons name="add" size={20} color="#121212" />
          <Text style={styles.addBtnText}>Registrar</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsCard}>
        <View style={styles.waterHeader}>
          <Text style={styles.waterTitle}>
            Meta de agua: {formatNumber(totalWaterMl)} / {formatNumber(safeWaterGoal)} ml (
            {waterPercent}%)
          </Text>
          <View style={styles.quickWaterRow}>
            <TouchableOpacity
              style={[styles.quickWaterBtn, quickSaving && { opacity: 0.5 }]}
              onPress={() => quickAddWater(250)}
              disabled={quickSaving}
              accessibilityRole="button"
              accessibilityLabel="Sumar 250 mililitros de agua"
            >
              <Text style={styles.quickWaterText}>+250 ml</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.quickWaterBtn, quickSaving && { opacity: 0.5 }]}
              onPress={() => quickAddWater(500)}
              disabled={quickSaving}
              accessibilityRole="button"
              accessibilityLabel="Sumar 500 mililitros de agua"
            >
              <Text style={styles.quickWaterText}>+500 ml</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${waterPercent}%` }]} />
        </View>

        <View style={styles.macroRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{formatNumber(totalCalories)} kcal</Text>
            <Text style={styles.statLabel}>Calorías hoy</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalProtein.toFixed(1)} g</Text>
            <Text style={styles.statLabel}>Proteínas hoy</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: '#38BDF8' }]}>
              {(totalWaterMl / 1000).toFixed(2)} L
            </Text>
            <Text style={styles.statLabel}>Litros hoy</Text>
          </View>
        </View>
      </View>

      <FlatList
        data={records}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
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
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="nutrition-outline" size={30} color="#77858F" />
            <Text style={styles.emptyTitle}>Sin registros aún</Text>
            <Text style={styles.emptyDesc}>Usa +250 ml o agrega tu primera comida.</Text>
          </View>
        }
      />

      <Modal visible={modalMode !== null} transparent animationType="slide" onRequestClose={closeModal}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.backdrop}>
            {modalMode === 'delete' ? (
              <View style={styles.panel}>
                <Text style={styles.modalTitle}>Eliminar registro</Text>
                <Text style={styles.modalDesc}>¿Quieres eliminar “{recordToDelete?.title}”?</Text>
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
                    {editingRecord ? 'Editar registro' : 'Nuevo registro'}
                  </Text>

                  <Text style={styles.label}>Tipo de registro</Text>
                  <View style={styles.chipRow}>
                    <TouchableOpacity
                      style={[styles.chip, entryType === 'nutrition' && styles.chipActive]}
                      onPress={() => {
                        setEntryType('nutrition');
                        setWaterMl('0');
                        setFormError('');
                      }}
                    >
                      <Text style={[styles.chipText, entryType === 'nutrition' && styles.chipTextActive]}>
                        Comida / Nutrición
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.chip, entryType === 'hydration' && styles.chipActive]}
                      onPress={() => {
                        setEntryType('hydration');
                        setWaterMl('500');
                        setCalories('0');
                        setProteinG('0');
                        setFormError('');
                      }}
                    >
                      <Text style={[styles.chipText, entryType === 'hydration' && styles.chipTextActive]}>
                        Bebida / Agua
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.label}>
                    {entryType === 'hydration' ? 'Bebida' : 'Alimento o comida'}
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={title}
                    onChangeText={(value) => {
                      setTitle(value);
                      setFormError('');
                    }}
                    placeholder={
                      entryType === 'hydration'
                        ? 'Ej. Botella de agua con electrolitos'
                        : 'Ej. Pechuga de pollo con arroz'
                    }
                    placeholderTextColor="#77858F"
                  />

                  {entryType === 'nutrition' ? (
                    <>
                      <Text style={styles.label}>Momento del día</Text>
                      <View style={styles.mealChipWrap}>
                        {MEAL_TIMES.map((m) => (
                          <TouchableOpacity
                            key={m}
                            style={[styles.mealChip, mealTime === m && styles.chipActive]}
                            onPress={() => setMealTime(m)}
                          >
                            <Text style={[styles.chipText, mealTime === m && styles.chipTextActive]}>
                              {m}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  ) : null}

                  <View style={styles.rowInputs}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Agua (ml)</Text>
                      <TextInput
                        style={styles.input}
                        value={waterMl}
                        onChangeText={(value) => {
                          setWaterMl(value);
                          setFormError('');
                        }}
                        placeholder="0"
                        placeholderTextColor="#77858F"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Calorías</Text>
                      <TextInput
                        style={styles.input}
                        value={calories}
                        onChangeText={(value) => {
                          setCalories(value);
                          setFormError('');
                        }}
                        placeholder="450"
                        placeholderTextColor="#77858F"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Proteína (g)</Text>
                      <TextInput
                        style={styles.input}
                        value={proteinG}
                        onChangeText={(value) => {
                          setProteinG(value);
                          setFormError('');
                        }}
                        placeholder="30"
                        placeholderTextColor="#77858F"
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Notas (opcional)</Text>
                  <TextInput
                    style={styles.input}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Ej. Post-entrenamiento"
                    placeholderTextColor="#77858F"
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
  title: { color: '#FFF', fontSize: 22, fontWeight: '700' },
  subtitle: { color: '#AAA', fontSize: 13, marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#00E676', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  addBtnText: { color: '#121212', fontSize: 13, fontWeight: '700' },
  statsCard: { backgroundColor: '#1C2821', borderColor: '#2B3E33', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 14 },
  waterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  waterTitle: { color: '#E1E9E3', fontSize: 12, fontWeight: '700', flex: 1 },
  quickWaterRow: { flexDirection: 'row', gap: 6 },
  quickWaterBtn: { backgroundColor: '#132B3A', borderColor: '#38BDF8', borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  quickWaterText: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
  progressTrack: { height: 8, backgroundColor: '#121412', borderRadius: 4, overflow: 'hidden', marginTop: 10, marginBottom: 12 },
  progressFill: { height: '100%', backgroundColor: '#38BDF8', borderRadius: 4 },
  macroRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 10, borderTopWidth: 1, borderTopColor: '#2B3E33' },
  statBox: { flex: 1, alignItems: 'center' },
  statValue: { color: '#00E676', fontSize: 15, fontWeight: '700' },
  statLabel: { color: '#C4CCC7', fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 24, backgroundColor: '#2B3E33' },
  recordCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E1E1E', borderColor: '#2B302D', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10 },
  recordCopy: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  typeBadge: { color: '#9AE6B4', backgroundColor: '#173326', borderRadius: 5, fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2 },
  waterBadge: { color: '#80D8FF', backgroundColor: '#132B3A' },
  dateBadge: { color: '#AAA', backgroundColor: '#252926', borderRadius: 5, fontSize: 11, fontWeight: '600', paddingHorizontal: 6, paddingVertical: 2 },
  metricBadge: { color: '#D5DDD8', backgroundColor: '#262B28', borderRadius: 5, fontSize: 11, paddingHorizontal: 7, paddingVertical: 2 },
  recordTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  recordMetrics: { color: '#00E676', fontSize: 13, fontWeight: '600' },
  recordNotes: { color: '#AAA', fontSize: 12 },
  actions: { flexDirection: 'row', gap: 4 },
  iconBtn: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  emptyTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  emptyDesc: { color: '#AAA', fontSize: 13, textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.78)' },
  panel: { backgroundColor: '#1B1E1C', borderColor: '#343A36', borderWidth: 1, borderRadius: 12, padding: 20, maxHeight: '90%' },
  modalTitle: { color: '#FFF', fontSize: 19, fontWeight: '700', marginBottom: 14 },
  modalDesc: { color: '#C4CCC7', fontSize: 14, lineHeight: 20 },
  label: { color: '#D5DDD8', fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { backgroundColor: '#121412', borderColor: '#3A433D', borderWidth: 1, borderRadius: 8, color: '#FFF', fontSize: 15, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12 },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  mealChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { flex: 1, alignItems: 'center', backgroundColor: '#121412', borderColor: '#3A433D', borderWidth: 1, borderRadius: 6, paddingVertical: 8 },
  mealChip: { minWidth: '47%', flexGrow: 1, alignItems: 'center', backgroundColor: '#121412', borderColor: '#3A433D', borderWidth: 1, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 8 },
  chipActive: { backgroundColor: '#173326', borderColor: '#00E676' },
  chipText: { color: '#AAA', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#00E676' },
  rowInputs: { flexDirection: 'row', gap: 8 },
  errorText: { color: '#FF8A80', fontSize: 13, marginBottom: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: '#D2D8D4', fontSize: 14, fontWeight: '600' },
  saveBtn: { backgroundColor: '#00E676', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  saveText: { color: '#121212', fontSize: 14, fontWeight: '700' },
  deleteBtn: { backgroundColor: '#B3261E', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  deleteText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});