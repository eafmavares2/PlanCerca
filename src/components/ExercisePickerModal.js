import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { getExerciseAnimation } from '../data/exercise-animations';
import { EXERCISES_CATALOG, MUSCLE_GROUPS } from '../data/exercises-catalog';
import { normalizeExerciseName } from '../utils/strengthStats';
import { ExerciseAnimation } from './ExerciseAnimation';

export function ExercisePreviewOverlay({
  exercise,
  onClose,
  onSelect,
  onPrev,
  onNext,
}) {
  const [playing, setPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);

  if (!exercise) return null;
  const info = getExerciseAnimation(exercise.name, exercise.muscle_group);

  return (
    <View style={styles.previewBackdrop}>
      <View style={styles.previewPanel}>
        <View style={styles.previewHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.previewTitle} numberOfLines={2}>
              {exercise.name}
            </Text>
            <Text style={styles.previewMeta}>
              {exercise.muscle_group} · {exercise.equipment || 'General'}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color="#D5DDD8" />
          </TouchableOpacity>
        </View>

        <View style={styles.stageCenter}>
          <ExerciseAnimation
            name={exercise.name}
            muscleGroup={exercise.muscle_group}
            width={286}
            height={208}
            playing={playing}
            speed={slowMo ? 0.5 : 1}
            showGuide
          />
        </View>

        <View style={styles.controlsRow}>
          {onPrev ? (
            <TouchableOpacity style={styles.navIconBtn} onPress={onPrev}>
              <Ionicons name="chevron-back" size={18} color="#FFF" />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => setPlaying((prev) => !prev)}
          >
            <Ionicons name={playing ? 'pause' : 'play'} size={15} color="#121212" />
            <Text style={styles.controlBtnText}>{playing ? 'Pausar' : 'Reproducir'}</Text>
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
              <Ionicons name="chevron-forward" size={18} color="#FFF" />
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
              <Ionicons name="add-circle" size={18} color="#121212" />
              <Text style={styles.addFromPreviewText}>Elegir ejercicio</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.addFromPreviewBtn} onPress={onClose}>
              <Text style={styles.addFromPreviewText}>Entendido</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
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
    <View style={styles.overlay}>
      <View style={styles.panel}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
            <Ionicons name="close" size={22} color="#D5DDD8" />
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color="#88938C" />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={(val) => {
              setSearch(val);
              setPreviewIndex(null);
            }}
            placeholder="Buscar ejercicio o equipo..."
            placeholderTextColor="#77858F"
            autoCorrect={false}
          />
          {search.length > 0 ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color="#77858F" />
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
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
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
              <Ionicons name="add-circle" size={20} color="#00E676" />
              <Text style={styles.customBtnText}>Crear “{trimmed}”</Text>
            </TouchableOpacity>
          ) : null}

          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                Sin resultados en el catálogo. Escribe un nombre arriba para crearlo.
              </Text>
            </View>
          ) : (
            filtered.map((item, idx) => {
              const isRecent = recentSet.has(normalizeExerciseName(item.name));
              return (
                <View key={item.name} style={styles.row}>
                  <TouchableOpacity
                    onPress={() => setPreviewIndex(idx)}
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

                  <TouchableOpacity style={styles.rowInfo} onPress={() => handlePick(item)}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    <Text style={styles.rowMeta}>
                      {item.muscle_group} · {item.equipment}
                      {isRecent ? ' · Reciente' : ''}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.previewBtn}
                    onPress={() => setPreviewIndex(idx)}
                    accessibilityLabel="Ver animación y técnica"
                  >
                    <Ionicons name="play-circle-outline" size={22} color="#38BDF8" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.pickBtn}
                    onPress={() => handlePick(item)}
                    accessibilityLabel={`Agregar ${item.name}`}
                  >
                    <Ionicons name="add" size={20} color="#00E676" />
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <ExercisePreviewOverlay
        exercise={previewExercise}
        onClose={() => setPreviewIndex(null)}
        onSelect={handlePick}
        onPrev={
          filtered.length > 1
            ? () => setPreviewIndex((i) => (i - 1 + filtered.length) % filtered.length)
            : null
        }
        onNext={
          filtered.length > 1
            ? () => setPreviewIndex((i) => (i + 1) % filtered.length)
            : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    padding: 16,
    zIndex: 50,
  },
  panel: {
    backgroundColor: '#181B19',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  closeBtn: { padding: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#121412',
    borderColor: '#3A433D',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: '#FFF', fontSize: 14, paddingVertical: 0 },
  chipsScroll: { flexGrow: 0, marginBottom: 10 },
  chipsRow: { gap: 6, paddingRight: 8 },
  chip: {
    backgroundColor: '#121412',
    borderColor: '#2E3531',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: '#173326', borderColor: '#00E676' },
  chipText: { color: '#AAA', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#00E676' },
  list: { flexGrow: 0 },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#173326',
    borderColor: '#00E676',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 8,
  },
  customBtnText: { color: '#00E676', fontSize: 14, fontWeight: '700', flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#252A27',
  },
  rowInfo: { flex: 1 },
  rowName: { color: '#FFF', fontSize: 13.5, fontWeight: '700' },
  rowMeta: { color: '#88938C', fontSize: 11, marginTop: 2 },
  previewBtn: { padding: 4 },
  pickBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#173326',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { color: '#88938C', fontSize: 13, textAlign: 'center' },

  // Visor animado
  previewBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    padding: 16,
    zIndex: 70,
  },
  previewPanel: {
    backgroundColor: '#181B19',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
  },
  previewTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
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
    borderRadius: 8,
    backgroundColor: '#252A27',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  controlBtnText: { color: '#121212', fontSize: 13, fontWeight: '800' },
  speedBtn: {
    backgroundColor: '#121412',
    borderColor: '#3A433D',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  speedBtnActive: { backgroundColor: '#132B3A', borderColor: '#38BDF8' },
  speedBtnText: { color: '#D5DDD8', fontSize: 12, fontWeight: '700' },
  speedBtnTextActive: { color: '#38BDF8' },
  musclesBox: {
    backgroundColor: '#121412',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 3,
    marginBottom: 10,
  },
  muscleLine: { color: '#E1E9E3', fontSize: 12 },
  muscleLabel: { color: '#00E676', fontWeight: '700' },
  tipsBox: { gap: 4, marginBottom: 14 },
  tipsHeading: { color: '#88938C', fontSize: 10, fontWeight: '700', marginBottom: 2 },
  tipItem: { color: '#C4CCC7', fontSize: 12, lineHeight: 17 },
  previewActions: { flexDirection: 'row' },
  addFromPreviewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#00E676',
    borderRadius: 9,
    paddingVertical: 12,
  },
  addFromPreviewText: { color: '#121212', fontSize: 14, fontWeight: '800' },
});