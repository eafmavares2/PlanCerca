import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { getExerciseAnimation } from '../data/exercise-animations';
import { EXERCISES_CATALOG, MUSCLE_GROUPS } from '../data/exercises-catalog';
import { COLORS, RADIUS } from '../theme/theme';
import { normalizeExerciseName } from '../utils/strengthStats';
import { ExerciseAnimation } from './ExerciseAnimation';

function PreviewCard({
  exercise,
  onClose,
  onSelect,
  onPrev,
  onNext,
  showBackLabel = false,
}) {
  const [playing, setPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);

  useEffect(() => {
    setPlaying(true);
    setSlowMo(false);
  }, [exercise?.name]);

  if (!exercise) return null;
  const info = getExerciseAnimation(exercise.name, exercise.muscle_group);

  return (
    <View style={styles.previewPanel}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.previewScrollContent}
      >
        <View style={styles.previewHeader}>
          {showBackLabel ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={onClose}
              accessibilityLabel="Volver a la lista"
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.text} />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.previewTitle} numberOfLines={2}>
              {exercise.name}
            </Text>
            <Text style={styles.previewMeta}>
              {exercise.muscle_group} · {exercise.equipment || 'General'}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.stageCenter}>
          <ExerciseAnimation
            name={exercise.name}
            muscleGroup={exercise.muscle_group}
            width={280}
            height={200}
            playing={playing}
            speed={slowMo ? 0.5 : 1}
            showGuide
          />
        </View>

        <View style={styles.controlsRow}>
          {onPrev ? (
            <TouchableOpacity style={styles.navIconBtn} onPress={onPrev}>
              <Ionicons name="chevron-back" size={18} color={COLORS.text} />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => setPlaying((prev) => !prev)}
          >
            <Ionicons
              name={playing ? 'pause' : 'play'}
              size={15}
              color={COLORS.textInverse}
            />
            <Text style={styles.controlBtnText}>
              {playing ? 'Pausar' : 'Reproducir'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.speedBtn, slowMo && styles.speedBtnActive]}
            onPress={() => setSlowMo((prev) => !prev)}
          >
            <Text style={[styles.speedBtnText, slowMo && styles.speedBtnTextActive]}>
              {slowMo ? '0.5× Lento' : '1× Normal'}
            </Text>
          </TouchableOpacity>

          {onNext ? (
            <TouchableOpacity style={styles.navIconBtn} onPress={onNext}>
              <Ionicons name="chevron-forward" size={18} color={COLORS.text} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.musclesBox}>
          <Text style={styles.muscleLine}>
            <Text style={styles.muscleLabel}>Principal: </Text>
            {info.primary}
          </Text>
          <Text style={styles.muscleLine}>
            <Text style={styles.muscleLabel}>Secundario: </Text>
            {info.secondary}
          </Text>
        </View>

        <View style={styles.tipsBox}>
          <Text style={styles.tipsHeading}>TÉCNICA CLAVE</Text>
          {(info.tips || []).map((tip, idx) => (
            <Text key={`tip-${idx}`} style={styles.tipItem}>
              • {tip}
            </Text>
          ))}
        </View>

        <View style={styles.previewActions}>
          {onSelect ? (
            <TouchableOpacity
              style={styles.addFromPreviewBtn}
              onPress={() => onSelect(exercise)}
            >
              <Ionicons name="add-circle" size={18} color={COLORS.textInverse} />
              <Text style={styles.addFromPreviewText}>Elegir ejercicio</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.addFromPreviewBtn} onPress={onClose}>
              <Text style={styles.addFromPreviewText}>Entendido</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

export function ExercisePreviewOverlay({
  exercise,
  onClose,
  onSelect,
  onPrev,
  onNext,
}) {
  if (!exercise) return null;

  return (
    <Modal
      visible={Boolean(exercise)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <PreviewCard
          exercise={exercise}
          onClose={onClose}
          onSelect={onSelect}
          onPrev={onPrev}
          onNext={onNext}
        />
      </View>
    </Modal>
  );
}

export function ExercisePickerOverlay({
  visible,
  title = 'Agregar ejercicio',
  recentNames = [],
  onSelect,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('Todos');
  const [previewIndex, setPreviewIndex] = useState(null);

  const recentSet = useMemo(
    () => new Set(recentNames.map((n) => normalizeExerciseName(n))),
    [recentNames]
  );

  const filtered = useMemo(() => {
    const q = normalizeExerciseName(search);
    return EXERCISES_CATALOG.filter((ex) => {
      if (muscleFilter !== 'Todos' && ex.muscle_group !== muscleFilter) return false;
      if (!q) return true;
      return (
        normalizeExerciseName(ex.name).includes(q) ||
        normalizeExerciseName(ex.equipment).includes(q)
      );
    }).sort((a, b) => {
      if (q) return 0;
      const aRec = recentSet.has(normalizeExerciseName(a.name)) ? 0 : 1;
      const bRec = recentSet.has(normalizeExerciseName(b.name)) ? 0 : 1;
      return aRec - bRec;
    });
  }, [search, muscleFilter, recentSet]);

  if (!visible) return null;

  const trimmed = search.trim();
  const exactExists =
    trimmed.length > 0 &&
    EXERCISES_CATALOG.some(
      (ex) => normalizeExerciseName(ex.name) === normalizeExerciseName(trimmed)
    );

  const handlePick = (item) => {
    setPreviewIndex(null);
    setSearch('');
    setMuscleFilter('Todos');
    onSelect(item);
  };

  const handleClose = () => {
    setPreviewIndex(null);
    setSearch('');
    setMuscleFilter('Todos');
    onClose();
  };

  const previewExercise =
    previewIndex !== null && filtered[previewIndex] ? filtered[previewIndex] : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (previewExercise) {
          setPreviewIndex(null);
        } else {
          handleClose();
        }
      }}
    >
      <View style={styles.modalBackdrop}>
        {previewExercise ? (
          <PreviewCard
            exercise={previewExercise}
            showBackLabel
            onClose={() => setPreviewIndex(null)}
            onSelect={handlePick}
            onPrev={
              filtered.length > 1
                ? () =>
                    setPreviewIndex((i) => (i - 1 + filtered.length) % filtered.length)
                : null
            }
            onNext={
              filtered.length > 1
                ? () => setPreviewIndex((i) => (i + 1) % filtered.length)
                : null
            }
          />
        ) : (
          <View style={styles.panel}>
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Ionicons name="search" size={17} color={COLORS.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={(val) => {
                  setSearch(val);
                  setPreviewIndex(null);
                }}
                placeholder="Buscar ejercicio o equipo..."
                placeholderTextColor={COLORS.textMuted}
                autoCorrect={false}
              />
              {search.length > 0 ? (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsRow}
            >
              {MUSCLE_GROUPS.map((m) => {
                const active = muscleFilter === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setMuscleFilter(m);
                      setPreviewIndex(null);
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {trimmed.length > 0 && !exactExists ? (
              <TouchableOpacity
                style={styles.customBtn}
                onPress={() =>
                  handlePick({
                    name: trimmed,
                    muscle_group: muscleFilter === 'Todos' ? 'General' : muscleFilter,
                    equipment: 'Personalizado',
                  })
                }
              >
                <Ionicons name="add-circle" size={20} color={COLORS.accent} />
                <Text style={styles.customBtnText}>Crear “{trimmed}”</Text>
              </TouchableOpacity>
            ) : null}

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.name}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Text style={styles.emptyText}>
                    Sin resultados en el catálogo. Escribe un nombre arriba para crearlo.
                  </Text>
                </View>
              }
              renderItem={({ item, index }) => {
                const isRecent = recentSet.has(normalizeExerciseName(item.name));
                return (
                  <View style={styles.row}>
                    <TouchableOpacity
                      onPress={() => setPreviewIndex(index)}
                      accessibilityLabel={`Ver animación de ${item.name}`}
                    >
                      <ExerciseAnimation
                        name={item.name}
                        muscleGroup={item.muscle_group}
                        width={68}
                        height={50}
                        playing={false}
                        poseOverride={0.85}
                        showGuide={false}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.rowInfo}
                      onPress={() => handlePick(item)}
                    >
                      <Text style={styles.rowName}>{item.name}</Text>
                      <Text style={styles.rowMeta}>
                        {item.muscle_group} · {item.equipment}
                        {isRecent ? ' · Reciente' : ''}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.previewBtn}
                      onPress={() => setPreviewIndex(index)}
                      accessibilityLabel="Ver animación y técnica"
                    >
                      <Ionicons
                        name="play-circle-outline"
                        size={22}
                        color={COLORS.blue}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.pickBtn}
                      onPress={() => handlePick(item)}
                      accessibilityLabel={`Agregar ${item.name}`}
                    >
                      <Ionicons name="add" size={20} color={COLORS.accent} />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  panel: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    flexShrink: 0,
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  closeBtn: { padding: 4 },
  backBtn: { padding: 4, marginRight: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
    flexShrink: 0,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 14, paddingVertical: 0 },
  chipsScroll: {
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 40,
    marginBottom: 10,
  },
  chipsRow: {
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 34,
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accent },
  chipText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  chipTextActive: { color: COLORS.accent },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 8,
    flexShrink: 0,
  },
  customBtnText: { color: COLORS.accent, fontSize: 14, fontWeight: '700', flex: 1 },
  list: { flexShrink: 1 },
  listContent: { paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowInfo: { flex: 1 },
  rowName: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  rowMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  previewBtn: { padding: 4 },
  pickBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  previewPanel: {
    width: '100%',
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  previewScrollContent: {
    padding: 16,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
  },
  previewTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  previewMeta: { color: '#9AE6B4', fontSize: 12, marginTop: 2 },
  stageCenter: { alignItems: 'center', marginBottom: 12 },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  navIconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  controlBtnText: { color: COLORS.textInverse, fontSize: 13, fontWeight: '800' },
  speedBtn: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  speedBtnActive: { backgroundColor: COLORS.blueSoft, borderColor: COLORS.blue },
  speedBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  speedBtnTextActive: { color: COLORS.blue },
  musclesBox: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 3,
    marginBottom: 10,
  },
  muscleLine: { color: COLORS.textSecondary, fontSize: 12 },
  muscleLabel: { color: COLORS.accent, fontWeight: '700' },
  tipsBox: { gap: 4, marginBottom: 14 },
  tipsHeading: { color: COLORS.textMuted, fontSize: 10, fontWeight: '800', marginBottom: 2 },
  tipItem: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
  previewActions: { flexDirection: 'row' },
  addFromPreviewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm + 2,
    paddingVertical: 12,
  },
  addFromPreviewText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
});