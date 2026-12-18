import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import { FOOD_CATALOG_BASE } from '../data/food-catalog';
import {
  actualizarAlimentoCatalogo,
  actualizarRegistro,
  analizarFotoComida,
  buscarAlimentosCatalogo,
  crearAlimentoCatalogo,
  crearRegistro,
  eliminarAlimentoCatalogo,
  eliminarRegistro,
  obtenerCatalogoAlimentos,
} from '../services/api';
import { CARD_SURFACE, COLORS, RADIUS, TEXT_SIZE } from '../theme/theme';
import {
  formatNumber,
  getLocalDateString,
  isSameLocalDate,
  parseStrictDecimal,
  parseStrictInteger,
  showAlert,
} from '../utils/format';
import { notificarAhora, notificarUnaVez } from '../utils/notificaciones';

const MEAL_TIMES = ['Desayuno', 'Almuerzo', 'Cena', 'Snack'];
const PORTION_MULTIPLIERS = [0.5, 1, 1.5, 2];
const DEFAULT_NUTRITION_TARGETS = {
  calories: 2000,
  proteinG: 120,
  carbsG: 250,
  fatG: 65,
};

const round1 = (value) => Math.round(Number(value || 0) * 10) / 10;

const calorieArcPath = (startRatio, endRatio) => {
  if (endRatio <= startRatio) return '';
  const centerX = 120;
  const centerY = 90;
  const radius = 72;
  const pointAt = (ratio) => {
    const angle = Math.PI - Math.PI * ratio;
    return {
      x: centerX + radius * Math.cos(angle),
      y: centerY - radius * Math.sin(angle),
    };
  };
  const start = pointAt(startRatio);
  const end = pointAt(endRatio);
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
};

function CalorieGoalCard({ consumed, targets, protein, carbs, fat }) {
  const safeTargets = targets || DEFAULT_NUTRITION_TARGETS;
  const calorieGoal = Math.max(1, Number(safeTargets.calories) || DEFAULT_NUTRITION_TARGETS.calories);
  const maxScale = Math.round(calorieGoal * 1.35);
  const progress = Math.min(1, Math.max(0, consumed / maxScale));
  const lowerBound = Math.round(calorieGoal * 0.9);
  const upperBound = Math.round(calorieGoal * 1.1);
  const lowerRatio = lowerBound / maxScale;
  const upperRatio = upperBound / maxScale;
  const goalRatio = calorieGoal / maxScale;

  const pointAt = (ratio) => {
    const angle = Math.PI - Math.PI * ratio;
    return {
      x: 120 + 72 * Math.cos(angle),
      y: 90 - 72 * Math.sin(angle),
    };
  };

  const tickAt = (ratio) => {
    const angle = Math.PI - Math.PI * ratio;
    const inner = 66;
    const outer = 79;
    return {
      x1: 120 + inner * Math.cos(angle),
      y1: 90 - inner * Math.sin(angle),
      x2: 120 + outer * Math.cos(angle),
      y2: 90 - outer * Math.sin(angle),
    };
  };
  const inRange = consumed >= lowerBound && consumed <= upperBound;
  const isOver = consumed > upperBound;
  const statusColor =
    consumed === 0
      ? COLORS.textMuted
      : inRange
      ? COLORS.accent
      : isOver
      ? COLORS.dangerText
      : COLORS.blue;

  const statusText =
    consumed === 0
      ? 'Aún sin calorías registradas hoy'
      : inRange
      ? 'Dentro de tu rango objetivo'
      : isOver
      ? `Te pasaste por ${formatNumber(consumed - upperBound)} kcal`
      : `Te faltan ${formatNumber(lowerBound - consumed)} kcal para tu rango`;

  const indicator = pointAt(progress);
  const macroRows = [
    { key: 'protein', label: 'Proteína', value: protein, goal: safeTargets.proteinG, color: COLORS.accent },
    { key: 'carbs', label: 'Carbohidratos', value: carbs, goal: safeTargets.carbsG, color: COLORS.purple },
    { key: 'fat', label: 'Grasas', value: fat, goal: safeTargets.fatG, color: COLORS.amber },
  ];

  return (
    <View style={styles.calorieCard}>
      <View style={styles.cardHeadingRow}>
        <View>
          <Text style={styles.cardTitle}>Calorías de hoy</Text>
        </View>
        <Ionicons name="flame-outline" size={19} color={COLORS.orange} />
      </View>
      <View style={styles.gaugeWrap}>
        <Svg width={240} height={104} viewBox="0 0 240 104">
          <Path
            d={calorieArcPath(0, 1)}
            fill="none"
            stroke={COLORS.surfaceInput}
            strokeWidth="14"
            strokeLinecap="round"
          />
          <Path
            d={calorieArcPath(lowerRatio, upperRatio)}
            fill="none"
            stroke={COLORS.accentBorder}
            strokeWidth="14"
          />
          {consumed > 0 && progress >= 0.015 ? (
            <Path
              d={calorieArcPath(0, progress)}
              fill="none"
              stroke={statusColor}
              strokeWidth="14"
              strokeLinecap="round"
            />
          ) : null}
          {[lowerRatio, goalRatio, upperRatio].map((ratio, index) => {
            const tick = tickAt(ratio);
            return (
              <Line
                key={index}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke={index === 1 ? COLORS.text : COLORS.accent}
                strokeWidth="2"
              />
            );
          })}
          {consumed > 0 ? (
            <>
              <Circle
                cx={indicator.x}
                cy={indicator.y}
                r="8.5"
                fill={statusColor}
                stroke={COLORS.surface}
                strokeWidth="2.5"
              />
              {inRange ? (
                <Polyline
                  points={`${indicator.x - 3},${indicator.y} ${indicator.x - 0.8},${indicator.y + 2.3} ${indicator.x + 3.2},${indicator.y - 2.3}`}
                  fill="none"
                  stroke={COLORS.textInverse}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
            </>
          ) : null}
        </Svg>

        <View pointerEvents="none" style={styles.gaugeCenterOverlay}>
          <Text style={styles.gaugeValue}>{formatNumber(consumed)}</Text>
          <Text style={styles.gaugeUnit}>{`de ${formatNumber(calorieGoal)} kcal`}</Text>
        </View>
      </View>

      <View style={styles.gaugeEndsRow}>
        <Text style={styles.gaugeEndLabel}>0</Text>
        <Text style={styles.gaugeEndLabel}>{`${formatNumber(maxScale)} kcal`}</Text>
      </View>
      <Text style={[styles.gaugeStatusText, { color: statusColor }]}>{statusText}</Text>

      <View style={styles.rangeLabelsBox}>
        <View style={styles.rangeLabelItem}>
          <Text style={styles.rangeLabelCaption}>Mínimo</Text>
          <Text style={styles.rangeLabelValue}>{formatNumber(lowerBound)}</Text>
        </View>
        <View style={styles.rangeLabelDivider} />
        <View style={styles.rangeLabelItem}>
          <Text style={styles.rangeLabelCaption}>Máximo</Text>
          <Text style={styles.rangeLabelValue}>{formatNumber(upperBound)}</Text>
        </View>
      </View>

      {!targets ? (
        <Text style={styles.targetHint}>
          Meta general. Completa tu perfil para personalizarla.
        </Text>
      ) : null}
      <View style={styles.macroTargets}>
        {macroRows.map((macro) => {
          const goalValue = Math.max(1, Number(macro.goal) || 0);
          const percent = Math.min(100, Math.max(0, (macro.value / goalValue) * 100));
          return (
            <View key={macro.key} style={styles.macroTargetRow}>
              <View style={styles.macroTargetHeader}>
                <Text style={styles.macroTargetName}>{macro.label}</Text>
                <Text style={styles.macroTargetValue}>
                  {formatNumber(macro.value)} / {formatNumber(goalValue)} g
                </Text>
              </View>
              <View style={styles.macroTrack}>
                <View
                  style={[
                    styles.macroProgress,
                    {
                      width: `${percent}%`,
                      minWidth: macro.value > 0 ? 6 : 0,
                      backgroundColor: macro.color,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const stripMultiplierSuffix = (title) => {
  const match = String(title || '').match(/^(.*?)\s*\((\d+(?:[.,]\d+)?)×\)$/);
  if (!match) return { baseTitle: String(title || '').trim(), multiplier: 1 };
  const parsed = Number(match[2].replace(',', '.'));
  return {
    baseTitle: match[1].trim(),
    multiplier: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
  };
};

export default function NutritionHydrationScreen({
  records = [],
  onRefresh,
  refreshing = false,
  onPullRefresh,
  today: todayProp,
  waterGoal = DEFAULT_GOALS.waterMl,
  nutritionTargets,
}) {
  const [activeSubTab, setActiveSubTab] = useState('log');
  const [modalMode, setModalMode] = useState(null);
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [expandedRecordId, setExpandedRecordId] = useState(null);

  const [selectedFood, setSelectedFood] = useState(null);
  const [foodSearch, setFoodSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(true);
  const [portionText, setPortionText] = useState('1');
  const [mealTime, setMealTime] = useState('Almuerzo');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);

  const [userCatalog, setUserCatalog] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState('Todos');
  const [apiCatalogResults, setApiCatalogResults] = useState([]);
  const [apiCatalogError, setApiCatalogError] = useState('');

  const [editingCatalogItem, setEditingCatalogItem] = useState(null);
  const [catalogItemToDelete, setCatalogItemToDelete] = useState(null);
  const [catName, setCatName] = useState('');
  const [catCategory, setCatCategory] = useState('Almuerzo');
  const [catServingLabel, setCatServingLabel] = useState('1 porción');
  const [catServingGrams, setCatServingGrams] = useState('');
  const [catCalories, setCatCalories] = useState('');
  const [catProtein, setCatProtein] = useState('');
  const [catCarbs, setCatCarbs] = useState('');
  const [catFat, setCatFat] = useState('');

  const [aiPhotoUri, setAiPhotoUri] = useState('');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiSaveToCatalog, setAiSaveToCatalog] = useState(false);
  const [aiDishName, setAiDishName] = useState('');
  const [aiPortion, setAiPortion] = useState('');
  const [aiMealTime, setAiMealTime] = useState('Almuerzo');
  const [aiCalories, setAiCalories] = useState('');
  const [aiProtein, setAiProtein] = useState('');
  const [aiCarbs, setAiCarbs] = useState('');
  const [aiFat, setAiFat] = useState('');
  const [aiNotes, setAiNotes] = useState('');

  const today = todayProp || getLocalDateString();
  const safeWaterGoal = waterGoal > 0 ? waterGoal : DEFAULT_GOALS.waterMl;
  const todayRecords = records.filter((r) => isSameLocalDate(r.created_at, today));

  const totalWaterMl = todayRecords.reduce((sum, r) => sum + Number(r.water_ml || 0), 0);
  const totalCalories = todayRecords.reduce((sum, r) => sum + Number(r.calories || 0), 0);
  const totalProtein = round1(
    todayRecords.reduce((sum, r) => sum + Number(r.protein_g || 0), 0)
  );
  const totalCarbs = round1(
    todayRecords.reduce((sum, r) => sum + Number(r.carbs_g || 0), 0)
  );
  const totalFat = round1(
    todayRecords.reduce((sum, r) => sum + Number(r.fat_g || 0), 0)
  );
  const waterPercent = Math.min(100, Math.round((totalWaterMl / safeWaterGoal) * 100));

  const loadCatalog = useCallback(async () => {
    try {
      setCatalogLoading(true);
      setCatalogError('');
      const res = await obtenerCatalogoAlimentos();
      setUserCatalog(res?.data || []);
    } catch (error) {
      setCatalogError(error.message || 'No se pudo cargar tu catálogo personal.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const query = foodSearch.trim();
    if (!query) {
      setApiCatalogResults([]);
      setApiCatalogError('');
      return undefined;
    }

    let active = true;
    const timeoutId = setTimeout(async () => {
      try {
        const res = await buscarAlimentosCatalogo(query);
        if (!active) return;
        setApiCatalogResults(Array.isArray(res?.data) ? res.data : []);
        setApiCatalogError('');
      } catch (error) {
        if (!active) return;
        setApiCatalogResults([]);
        setApiCatalogError(error?.message || 'No se pudo buscar en el catálogo del servidor.');
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [foodSearch]);

  const allFoods = useMemo(() => {
    const mine = userCatalog.map((item) => ({ ...item, isUserOwned: true }));
    const api = apiCatalogResults.map((item) => ({ ...item, isUserOwned: false }));
    const base = FOOD_CATALOG_BASE.map((item) => ({ ...item, isUserOwned: false }));
    return [...api, ...mine, ...base];
  }, [apiCatalogResults, userCatalog]);

  const combinedCatalog = useMemo(() => {
    const q = normalizeText(catalogSearch);
    return allFoods.filter((item) => {
      if (catalogFilter !== 'Todos' && item.category !== catalogFilter) return false;
      if (!q) return true;
      return (
        normalizeText(item.name).includes(q) ||
        normalizeText(item.category).includes(q)
      );
    });
  }, [allFoods, catalogSearch, catalogFilter]);

  const dropdownFoods = useMemo(() => {
    const q = normalizeText(foodSearch);
    if (!q) return allFoods;
    return allFoods.filter(
      (item) =>
        normalizeText(item.name).includes(q) ||
        normalizeText(item.category).includes(q)
    );
  }, [allFoods, foodSearch]);

  const closeModal = () => {
    if (saving || aiAnalyzing) return;
    setModalMode(null);
    setEditingRecord(null);
    setRecordToDelete(null);
    setEditingCatalogItem(null);
    setCatalogItemToDelete(null);
    setSelectedFood(null);
    setFoodSearch('');
    setDropdownOpen(true);
    setPortionText('1');
    setAiPhotoUri('');
    setAiResult(null);
    setAiSaveToCatalog(false);
    setFormError('');
  };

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
        carbs_g: 0,
        fat_g: 0,
        notes: 'Registro rápido',
      });
      await onRefresh();
      const nuevoTotal = totalWaterMl + ml;
      if (nuevoTotal >= safeWaterGoal) {
        notificarUnaVez({
          clave: `meta-agua-${today}`,
          id: `meta-agua-${today}`,
          titulo: 'Meta de agua completada',
          cuerpo: `Alcanzaste tus ${formatNumber(safeWaterGoal)} ml diarios. Buen trabajo.`,
          data: { pantalla: 'nutrition_hydration' },
        }).catch(() => {});
      }
    } catch (error) {
      showAlert('Error', error.message || 'No se pudo registrar el consumo de agua.');
    } finally {
      setQuickSaving(false);
    }
  };

  const openCreateRecord = (prefillFood = null) => {
    setEditingRecord(null);
    setFormError('');
    setPortionText('1');
    if (prefillFood) {
      setSelectedFood(prefillFood);
      setFoodSearch(prefillFood.name || '');
      setDropdownOpen(false);
      setMealTime(MEAL_TIMES.includes(prefillFood.category) ? prefillFood.category : 'Almuerzo');
    } else {
      setSelectedFood(null);
      setFoodSearch('');
      setDropdownOpen(true);
      setMealTime('Almuerzo');
    }
    setModalMode('form');
  };

  const openEditRecord = (item) => {
    setEditingRecord(item);
    setFormError('');
    const { baseTitle, multiplier } = stripMultiplierSuffix(item.title);
    const normalizedBase = normalizeText(baseTitle);
    const matched = allFoods.find(
      (f) => normalizeText(f.name) === normalizedBase
    );

    if (matched) {
      setSelectedFood(matched);
      setFoodSearch(matched.name);
      setPortionText(String(multiplier));
    } else {
      setSelectedFood({
        id: `existing-${item.id}`,
        name: baseTitle || item.title,
        category: MEAL_TIMES.includes(item.meal_time) ? item.meal_time : 'Almuerzo',
        serving_label: 'Porción registrada',
        calories: Math.round(Number(item.calories || 0) / multiplier),
        protein_g: round1(Number(item.protein_g || 0) / multiplier),
        carbs_g: round1(Number(item.carbs_g || 0) / multiplier),
        fat_g: round1(Number(item.fat_g || 0) / multiplier),
        isUserOwned: false,
      });
      setFoodSearch(baseTitle || item.title);
      setPortionText(String(multiplier));
    }

    setMealTime(MEAL_TIMES.includes(item.meal_time) ? item.meal_time : 'Almuerzo');
    setDropdownOpen(false);
    setModalMode('form');
  };

  const parsedPortion = parseStrictDecimal(portionText);
  const validPortion =
    parsedPortion.valid && parsedPortion.value > 0 && parsedPortion.value <= 20;
  const effectiveMultiplier = validPortion ? parsedPortion.value : 1;

  const handleSaveFoodRecord = async () => {
    if (!selectedFood) {
      setFormError('Busca y selecciona un alimento de la lista desplegable.');
      setDropdownOpen(true);
      return;
    }

    if (!validPortion) {
      setFormError('Ingresa una porción válida entre 0.1 y 20.');
      return;
    }

    const mult = parsedPortion.value;
    const payload = {
      entry_type: 'nutrition',
      title: mult === 1 ? selectedFood.name : `${selectedFood.name} (${mult}×)`,
      meal_time: mealTime,
      water_ml: 0,
      calories: Math.round(Number(selectedFood.calories || 0) * mult),
      protein_g: round1(Number(selectedFood.protein_g || 0) * mult),
      carbs_g: round1(Number(selectedFood.carbs_g || 0) * mult),
      fat_g: round1(Number(selectedFood.fat_g || 0) * mult),
      notes: `${mult} × ${selectedFood.serving_label || '1 porción'}`,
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
      if (!editingRecord) {
        notificarAhora({
          id: 'comida-registrada',
          titulo: 'Comida registrada',
          cuerpo: `${payload.title}: ${formatNumber(payload.calories)} kcal (${mealTime}).`,
          data: { pantalla: 'nutrition_hydration' },
        }).catch(() => {});
      }
      setActiveSubTab('log');
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar la comida.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async () => {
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

  const openCreateCatalogItem = () => {
    setEditingCatalogItem(null);
    setCatName('');
    setCatCategory('Almuerzo');
    setCatServingLabel('1 porción');
    setCatServingGrams('');
    setCatCalories('');
    setCatProtein('');
    setCatCarbs('');
    setCatFat('');
    setFormError('');
    setModalMode('catalogForm');
  };

  const openEditCatalogItem = (item) => {
    setEditingCatalogItem(item);
    setCatName(item.name || '');
    setCatCategory(MEAL_TIMES.includes(item.category) ? item.category : 'Snack');
    setCatServingLabel(item.serving_label || '1 porción');
    setCatServingGrams(item.serving_grams ? String(item.serving_grams) : '');
    setCatCalories(String(item.calories ?? 0));
    setCatProtein(String(item.protein_g ?? 0));
    setCatCarbs(String(item.carbs_g ?? 0));
    setCatFat(String(item.fat_g ?? 0));
    setFormError('');
    setModalMode('catalogForm');
  };

  const handleSaveCatalogItem = async () => {
    const cleanName = catName.trim();
    if (cleanName.length < 2) {
      setFormError('Escribe al menos 2 caracteres para el nombre.');
      return;
    }

    const gramsRes = parseStrictDecimal(catServingGrams);
    const kcalRes = parseStrictInteger(catCalories);
    const pRes = parseStrictDecimal(catProtein);
    const cRes = parseStrictDecimal(catCarbs);
    const fRes = parseStrictDecimal(catFat);

    if (!gramsRes.valid || !kcalRes.valid || !pRes.valid || !cRes.valid || !fRes.valid) {
      setFormError('Usa solo números válidos (calorías sin decimales).');
      return;
    }

    if (
      kcalRes.value < 0 ||
      pRes.value < 0 ||
      cRes.value < 0 ||
      fRes.value < 0 ||
      (catServingGrams.trim() !== '' && gramsRes.value <= 0)
    ) {
      setFormError('Los valores deben ser positivos o 0.');
      return;
    }

    const payload = {
      name: cleanName,
      category: catCategory,
      serving_label: catServingLabel.trim() || '1 porción',
      serving_grams: catServingGrams.trim() === '' ? null : round1(gramsRes.value),
      calories: kcalRes.value,
      protein_g: round1(pRes.value),
      carbs_g: round1(cRes.value),
      fat_g: round1(fRes.value),
    };

    try {
      setSaving(true);
      setFormError('');
      if (editingCatalogItem) {
        await actualizarAlimentoCatalogo(editingCatalogItem.id, payload);
      } else {
        await crearAlimentoCatalogo(payload);
      }
      await loadCatalog();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar el alimento en tu catálogo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCatalogItem = async () => {
    if (!catalogItemToDelete) return;
    try {
      setSaving(true);
      setFormError('');
      await eliminarAlimentoCatalogo(catalogItemToDelete.id);
      await loadCatalog();
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo eliminar del catálogo.');
    } finally {
      setSaving(false);
    }
  };

  const openAiChooser = () => {
    setFormError('');
    setAiPhotoUri('');
    setAiResult(null);
    setAiSaveToCatalog(false);
    setModalMode('ai');
  };

  const runPhotoAnalysis = async (source) => {
    try {
      if (Platform.OS !== 'web') {
        if (source === 'camera') {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            showAlert(
              'Permiso requerido',
              'Activa el permiso de cámara para analizar tus comidas.'
            );
            return;
          }
        } else {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            showAlert(
              'Permiso requerido',
              'Activa el acceso a la galería para elegir una foto.'
            );
            return;
          }
        }
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
            });

      if (pickerResult.canceled || !pickerResult.assets?.[0]) return;

      const asset = pickerResult.assets[0];
      setAiPhotoUri(asset.uri || '');
      setAiResult(null);
      setFormError('');
      setAiAnalyzing(true);

      const response = await analizarFotoComida(asset);
      const data = response?.data;
      if (!data) {
        throw new Error('No se recibió el análisis nutricional.');
      }

      setAiResult(data);
      setAiDishName(data.dish_name || '');
      setAiPortion(data.estimated_portion || '1 porción');
      setAiMealTime(
        MEAL_TIMES.includes(data.suggested_meal_time)
          ? data.suggested_meal_time
          : 'Almuerzo'
      );
      setAiCalories(String(data.calories ?? 0));
      setAiProtein(String(data.protein_g ?? 0));
      setAiCarbs(String(data.carbs_g ?? 0));
      setAiFat(String(data.fat_g ?? 0));
      setAiNotes(data.notes || '');
      if (data.is_food) {
        notificarAhora({
          id: 'ia-comida-lista',
          titulo: 'Análisis de comida listo',
          cuerpo: `${data.dish_name || 'Plato detectado'}: ${formatNumber(data.calories ?? 0)} kcal estimadas.`,
          data: { pantalla: 'nutrition_hydration' },
        }).catch(() => {});
      }
    } catch (error) {
      setFormError(error.message || 'No se pudo analizar la foto con IA.');
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleSaveAiMeal = async () => {
    const cleanName = aiDishName.trim();
    if (!cleanName) {
      setFormError('Indica el nombre del plato.');
      return;
    }

    const kcalRes = parseStrictInteger(aiCalories);
    const pRes = parseStrictDecimal(aiProtein);
    const cRes = parseStrictDecimal(aiCarbs);
    const fRes = parseStrictDecimal(aiFat);

    if (!kcalRes.valid || !pRes.valid || !cRes.valid || !fRes.valid) {
      setFormError('Usa solo números válidos (calorías sin decimales).');
      return;
    }

    const mealPayload = {
      entry_type: 'nutrition',
      title: cleanName,
      meal_time: aiMealTime,
      water_ml: 0,
      calories: Math.max(0, kcalRes.value),
      protein_g: round1(Math.max(0, pRes.value)),
      carbs_g: round1(Math.max(0, cRes.value)),
      fat_g: round1(Math.max(0, fRes.value)),
      notes: [aiPortion.trim(), aiNotes.trim()].filter(Boolean).join(' · ').slice(0, 500),
    };

    try {
      setSaving(true);
      setFormError('');
      await crearRegistro('nutrition_hydration_records', mealPayload);

      if (aiSaveToCatalog) {
        try {
          await crearAlimentoCatalogo({
            name: cleanName.slice(0, 120),
            category: aiMealTime,
            serving_label: (aiPortion.trim() || '1 porción').slice(0, 60),
            serving_grams: null,
            calories: mealPayload.calories,
            protein_g: mealPayload.protein_g,
            carbs_g: mealPayload.carbs_g,
            fat_g: mealPayload.fat_g,
          });
          await loadCatalog();
        } catch {
          showAlert(
            'Comida registrada',
            'Se guardó en tu día, pero no se pudo añadir al catálogo personal.'
          );
        }
      }

      await onRefresh();
      notificarAhora({
        id: 'comida-registrada',
        titulo: 'Comida registrada',
        cuerpo: `${mealPayload.title}: ${formatNumber(mealPayload.calories)} kcal (${aiMealTime}).`,
        data: { pantalla: 'nutrition_hydration' },
      }).catch(() => {});
      setActiveSubTab('log');
      closeModal();
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar el plato analizado.');
    } finally {
      setSaving(false);
    }
  };

  const renderRecordItem = ({ item }) => {
    const isWater = item.entry_type === 'hydration';
    const expanded = String(expandedRecordId) === String(item.id);

    return (
      <View style={styles.foodEntryCard}>
        <TouchableOpacity
          style={styles.foodEntryMain}
          activeOpacity={0.78}
          onPress={() => setExpandedRecordId(expanded ? null : item.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${item.title}, ${expanded ? 'ocultar' : 'ver'} detalles`}
        >
          <View style={styles.foodEntryTopRow}>
            <Text style={styles.foodEntryTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.foodEntryKcal, isWater && styles.foodEntryWater]}>
              {isWater
                ? `${formatNumber(item.water_ml)} ml`
                : `${formatNumber(item.calories)} kcal`}
            </Text>
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={COLORS.textMuted}
            />
          </View>
          <Text style={styles.foodEntryMacros} numberOfLines={1}>
            {isWater
              ? 'Hidratación'
              : `P ${round1(item.protein_g)} g · C ${round1(item.carbs_g)} g · G ${round1(item.fat_g)} g`}
          </Text>
        </TouchableOpacity>

        {expanded ? (
          <View style={styles.foodEntryDetails}>
            {item.notes ? (
              <Text style={styles.foodEntryNotes}>Notas: {item.notes}</Text>
            ) : null}
            <View style={styles.actions}>
              {!isWater ? (
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => openEditRecord(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${item.title}`}
                >
                  <Ionicons name="create-outline" size={19} color={COLORS.textSecondary} />
                </TouchableOpacity>
              ) : null}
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
                <Ionicons name="trash-outline" size={19} color={COLORS.dangerText} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const renderCatalogItem = ({ item }) => (
    <TouchableOpacity
      style={styles.recordCard}
      activeOpacity={0.82}
      onPress={() => openCreateRecord(item)}
    >
      <View style={styles.recordCopy}>
        <View style={styles.badgeRow}>
          <Text style={styles.typeBadge}>{item.category}</Text>
          <Text style={styles.dateBadge}>{item.serving_label}</Text>
          {item.isUserOwned ? <Text style={styles.ownerBadge}>Mío</Text> : null}
        </View>
        <Text style={styles.recordTitle}>{item.name}</Text>
        <Text style={styles.recordMetrics}>
          {formatNumber(item.calories)} kcal · P {round1(item.protein_g)}g · C{' '}
          {round1(item.carbs_g)}g · G {round1(item.fat_g)}g
        </Text>
      </View>

      <View style={styles.actions}>
        {item.isUserOwned ? (
          <>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => openEditCatalogItem(item)}
            >
              <Ionicons name="create-outline" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => {
                setCatalogItemToDelete(item);
                setFormError('');
                setModalMode('catalogDelete');
              }}
            >
              <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
            </TouchableOpacity>
          </>
        ) : null}
        <TouchableOpacity
          style={styles.quickAddIconBtn}
          onPress={() => openCreateRecord(item)}
        >
          <Ionicons name="add" size={19} color={COLORS.textInverse} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.headerBlock}>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.aiHeaderBtn}
            onPress={openAiChooser}
            accessibilityRole="button"
            accessibilityLabel="Analizar comida con foto e IA"
          >
            <Ionicons name="camera-outline" size={18} color={COLORS.purple} />
            <Text style={styles.aiHeaderBtnText}>Foto IA</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={
              activeSubTab === 'catalog'
                ? openCreateCatalogItem
                : () => openCreateRecord(null)
            }
            accessibilityRole="button"
            accessibilityLabel="Agregar nuevo registro"
          >
            <Ionicons name="add" size={19} color={COLORS.textInverse} />
            <Text style={styles.addBtnText}>
              {activeSubTab === 'catalog' ? 'Alimento' : 'Registrar'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, activeSubTab === 'log' && styles.subTabBtnActive]}
          onPress={() => setActiveSubTab('log')}
        >
          <Text
            style={[
              styles.subTabText,
              activeSubTab === 'log' && styles.subTabTextActive,
            ]}
          >
            Hoy
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.subTabBtn,
            activeSubTab === 'catalog' && styles.subTabBtnActive,
          ]}
          onPress={() => setActiveSubTab('catalog')}
        >
          <Text
            style={[
              styles.subTabText,
              activeSubTab === 'catalog' && styles.subTabTextActive,
            ]}
          >
            Catálogo
          </Text>
        </TouchableOpacity>
      </View>

      {activeSubTab === 'log' ? (
        <FlatList
          data={todayRecords}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderRecordItem}
          contentContainerStyle={{ paddingBottom: 20, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              <CalorieGoalCard
                consumed={totalCalories}
                targets={nutritionTargets}
                protein={totalProtein}
                carbs={totalCarbs}
                fat={totalFat}
              />
              <View style={styles.waterCard}>
                <View style={styles.waterHeader}>
                  <Text style={styles.waterTitle}>
                    {formatNumber(totalWaterMl)} / {formatNumber(safeWaterGoal)} ml
                  </Text>
                  <View style={styles.quickWaterRow}>
                    <TouchableOpacity
                      style={[styles.quickWaterBtn, quickSaving && { opacity: 0.5 }]}
                      onPress={() => quickAddWater(250)}
                      disabled={quickSaving}
                    >
                      <Text style={styles.quickWaterText}>+250 ml</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.quickWaterBtn, quickSaving && { opacity: 0.5 }]}
                      onPress={() => quickAddWater(500)}
                      disabled={quickSaving}
                    >
                      <Text style={styles.quickWaterText}>+500 ml</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${waterPercent}%` }]} />
                </View>
              </View>
            </>
          }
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
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="nutrition-outline" size={30} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Sin registros aún</Text>
              <Text style={styles.emptyDesc}>
                Pulsa + Registrar para buscar un alimento o usa Foto IA.
              </Text>
            </View>
          }
        />
      ) : (
        <View style={{ flex: 1 }}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={catalogSearch}
              onChangeText={setCatalogSearch}
              placeholder="Buscar alimento..."
              placeholderTextColor={COLORS.textMuted}
              autoCorrect={false}
            />
            {catalogSearch ? (
              <TouchableOpacity onPress={() => setCatalogSearch('')}>
                <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={{ alignItems: 'center', gap: 6, paddingBottom: 8 }}
          >
            {['Todos', ...MEAL_TIMES].map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.filterChip, catalogFilter === cat && styles.chipActive]}
                onPress={() => setCatalogFilter(cat)}
              >
                <Text
                  style={[
                    styles.chipText,
                    catalogFilter === cat && styles.chipTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {catalogError ? (
            <Text style={styles.catalogWarning}>{catalogError}</Text>
          ) : null}

          <FlatList
            data={combinedCatalog}
            keyExtractor={(item) => `${item.isUserOwned ? 'u' : 'b'}-${item.id}`}
            renderItem={renderCatalogItem}
            contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={catalogLoading}
                onRefresh={loadCatalog}
                tintColor={COLORS.accent}
                colors={[COLORS.accent]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="restaurant-outline" size={28} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>Sin coincidencias</Text>
                <Text style={styles.emptyDesc}>
                  Crea este alimento con el botón + Alimento arriba.
                </Text>
              </View>
            }
          />
        </View>
      )}

      <Modal
        visible={modalMode !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.backdrop}>
            {modalMode === 'delete' ? (
              <View style={styles.panel}>
                <Text style={styles.modalTitle}>Eliminar registro</Text>
                <Text style={styles.modalDesc}>
                  ¿Quieres eliminar “{recordToDelete?.title}”?
                </Text>
                {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={closeModal}
                    disabled={saving}
                  >
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDeleteRecord}
                    disabled={saving}
                  >
                    <Text style={styles.deleteText}>
                      {saving ? 'Eliminando...' : 'Eliminar'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : modalMode === 'catalogDelete' ? (
              <View style={styles.panel}>
                <Text style={styles.modalTitle}>Eliminar del catálogo</Text>
                <Text style={styles.modalDesc}>
                  ¿Quieres eliminar “{catalogItemToDelete?.name}” de tus alimentos
                  guardados?
                </Text>
                {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={closeModal}
                    disabled={saving}
                  >
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDeleteCatalogItem}
                    disabled={saving}
                  >
                    <Text style={styles.deleteText}>
                      {saving ? 'Eliminando...' : 'Eliminar'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : modalMode === 'catalogForm' ? (
              <View style={styles.panel}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  <Text style={styles.modalTitle}>
                    {editingCatalogItem
                      ? 'Editar alimento'
                      : 'Nuevo alimento del catálogo'}
                  </Text>

                  <Text style={styles.label}>Nombre</Text>
                  <TextInput
                    style={styles.input}
                    value={catName}
                    onChangeText={(v) => {
                      setCatName(v);
                      setFormError('');
                    }}
                    placeholder="Ej. Tortilla de avena y claras"
                    placeholderTextColor={COLORS.textMuted}
                  />

                  <Text style={styles.label}>Categoría</Text>
                  <View style={styles.mealChipWrap}>
                    {MEAL_TIMES.map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.mealChip, catCategory === m && styles.chipActive]}
                        onPress={() => setCatCategory(m)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            catCategory === m && styles.chipTextActive,
                          ]}
                        >
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.rowInputs}>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.label}>Porción</Text>
                      <TextInput
                        style={styles.input}
                        value={catServingLabel}
                        onChangeText={setCatServingLabel}
                        placeholder="1 plato"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Gramos</Text>
                      <TextInput
                        style={styles.input}
                        value={catServingGrams}
                        onChangeText={setCatServingGrams}
                        placeholder="200"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>

                  <View style={styles.rowInputs}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Kcal</Text>
                      <TextInput
                        style={styles.input}
                        value={catCalories}
                        onChangeText={setCatCalories}
                        placeholder="250"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Prot (g)</Text>
                      <TextInput
                        style={styles.input}
                        value={catProtein}
                        onChangeText={setCatProtein}
                        placeholder="20"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Carb (g)</Text>
                      <TextInput
                        style={styles.input}
                        value={catCarbs}
                        onChangeText={setCatCarbs}
                        placeholder="30"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Grasa (g)</Text>
                      <TextInput
                        style={styles.input}
                        value={catFat}
                        onChangeText={setCatFat}
                        placeholder="6"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>

                  {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={closeModal}
                      disabled={saving}
                    >
                      <Text style={styles.cancelText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCatalogItem}
                      disabled={saving}
                    >
                      <Text style={styles.saveText}>
                        {saving ? 'Guardando...' : 'Guardar'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </View>
            ) : modalMode === 'ai' ? (
              <View style={styles.panel}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  <View style={styles.aiModalHeader}>
                    <Text style={styles.modalTitle}>Analizar comida con IA</Text>
                    <TouchableOpacity onPress={closeModal} disabled={aiAnalyzing || saving}>
                      <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.aiSourceRow}>
                    <TouchableOpacity
                      style={styles.aiSourceBtn}
                      onPress={() => runPhotoAnalysis('camera')}
                      disabled={aiAnalyzing || saving}
                    >
                      <Ionicons name="camera-outline" size={20} color={COLORS.accent} />
                      <Text style={styles.aiSourceText}>Tomar foto</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.aiSourceBtn}
                      onPress={() => runPhotoAnalysis('gallery')}
                      disabled={aiAnalyzing || saving}
                    >
                      <Ionicons name="images-outline" size={20} color={COLORS.blue} />
                      <Text style={styles.aiSourceText}>Galería</Text>
                    </TouchableOpacity>
                  </View>

                  {aiPhotoUri ? (
                    <Image source={{ uri: aiPhotoUri }} style={styles.aiPreviewImage} />
                  ) : null}

                  {aiAnalyzing ? (
                    <View style={styles.aiLoadingBox}>
                      <ActivityIndicator size="small" color={COLORS.purple} />
                      <Text style={styles.aiLoadingText}>
                        Analizando alimento y macros...
                      </Text>
                    </View>
                  ) : null}

                  {aiResult && !aiResult.is_food ? (
                    <View style={styles.notFoodBox}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={20}
                        color={COLORS.amber}
                      />
                      <Text style={styles.notFoodText}>
                        No se detectó comida claramente en la foto. Intenta acercar el
                        plato o tomar otra imagen.
                      </Text>
                    </View>
                  ) : null}

                  {aiResult && aiResult.is_food ? (
                    <>
                      <View style={styles.confidenceRow}>
                        <Text style={styles.confidenceBadge}>
                          Confianza: {aiResult.confidence}
                        </Text>
                        <Text style={styles.confidenceHint}>
                          Puedes editar antes de guardar
                        </Text>
                      </View>

                      {aiResult.ingredients?.length > 0 ? (
                        <View style={styles.ingredientsWrap}>
                          {aiResult.ingredients.map((ing, idx) => (
                            <Text key={`ing-${idx}`} style={styles.ingredientChip}>
                              {ing}
                            </Text>
                          ))}
                        </View>
                      ) : null}

                      <Text style={styles.label}>Plato estimado</Text>
                      <TextInput
                        style={styles.input}
                        value={aiDishName}
                        onChangeText={setAiDishName}
                        placeholderTextColor={COLORS.textMuted}
                      />

                      <Text style={styles.label}>Porción estimada</Text>
                      <TextInput
                        style={styles.input}
                        value={aiPortion}
                        onChangeText={setAiPortion}
                        placeholderTextColor={COLORS.textMuted}
                      />

                      <Text style={styles.label}>Momento del día</Text>
                      <View style={styles.mealChipWrap}>
                        {MEAL_TIMES.map((m) => (
                          <TouchableOpacity
                            key={m}
                            style={[styles.mealChip, aiMealTime === m && styles.chipActive]}
                            onPress={() => setAiMealTime(m)}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                aiMealTime === m && styles.chipTextActive,
                              ]}
                            >
                              {m}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <View style={styles.rowInputs}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Kcal</Text>
                          <TextInput
                            style={styles.input}
                            value={aiCalories}
                            onChangeText={setAiCalories}
                            keyboardType="numeric"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Prot (g)</Text>
                          <TextInput
                            style={styles.input}
                            value={aiProtein}
                            onChangeText={setAiProtein}
                            keyboardType="decimal-pad"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Carb (g)</Text>
                          <TextInput
                            style={styles.input}
                            value={aiCarbs}
                            onChangeText={setAiCarbs}
                            keyboardType="decimal-pad"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Grasa (g)</Text>
                          <TextInput
                            style={styles.input}
                            value={aiFat}
                            onChangeText={setAiFat}
                            keyboardType="decimal-pad"
                          />
                        </View>
                      </View>

                      <Text style={styles.label}>Notas</Text>
                      <TextInput
                        style={styles.input}
                        value={aiNotes}
                        onChangeText={setAiNotes}
                        placeholderTextColor={COLORS.textMuted}
                      />

                      <TouchableOpacity
                        style={styles.checkCatalogRow}
                        onPress={() => setAiSaveToCatalog((prev) => !prev)}
                      >
                        <Ionicons
                          name={aiSaveToCatalog ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={aiSaveToCatalog ? COLORS.accent : COLORS.textMuted}
                        />
                        <Text style={styles.checkCatalogText}>
                          También guardar en mi catálogo personal
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : null}

                  {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={closeModal}
                      disabled={saving || aiAnalyzing}
                    >
                      <Text style={styles.cancelText}>Cerrar</Text>
                    </TouchableOpacity>
                    {aiResult && aiResult.is_food ? (
                      <TouchableOpacity
                        style={styles.saveBtn}
                        onPress={handleSaveAiMeal}
                        disabled={saving || aiAnalyzing}
                      >
                        <Text style={styles.saveText}>
                          {saving ? 'Guardando...' : 'Guardar en hoy'}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </ScrollView>
              </View>
            ) : (
              <View style={styles.panel}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  <Text style={styles.modalTitle}>
                    {editingRecord ? 'Editar comida' : 'Registrar comida'}
                  </Text>

                  <Text style={styles.label}>Buscar alimento</Text>
                  <View
                    style={[
                      styles.dropdownTrigger,
                      dropdownOpen && styles.dropdownTriggerActive,
                    ]}
                  >
                    <Ionicons name="search" size={17} color={COLORS.textMuted} />
                    <TextInput
                      style={styles.dropdownInput}
                      value={foodSearch}
                      onFocus={() => {
                        if (!selectedFood) setDropdownOpen(true);
                      }}
                      onChangeText={(value) => {
                        setFoodSearch(value);
                        setDropdownOpen(true);
                        setFormError('');
                        if (
                          selectedFood &&
                          normalizeText(value) !== normalizeText(selectedFood.name)
                        ) {
                          setSelectedFood(null);
                        }
                      }}
                      placeholder="Buscar arroz, pollo, huevo, encebollado..."
                      placeholderTextColor={COLORS.textMuted}
                      autoCorrect={false}
                    />
                    {foodSearch.length > 0 ? (
                      <TouchableOpacity
                        onPress={() => {
                          setFoodSearch('');
                          setSelectedFood(null);
                          setDropdownOpen(true);
                        }}
                      >
                        <Ionicons
                          name="close-circle"
                          size={18}
                          color={COLORS.textMuted}
                        />
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      onPress={() => setDropdownOpen((prev) => !prev)}
                      accessibilityLabel="Abrir o cerrar lista de alimentos"
                    >
                      <Ionicons
                        name={dropdownOpen ? 'chevron-up' : 'chevron-down'}
                        size={19}
                        color={COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  </View>

                  {apiCatalogError ? (
                    <Text style={styles.catalogWarning}>
                      {apiCatalogError} Se mantiene el catálogo local.
                    </Text>
                  ) : null}

                  {dropdownOpen ? (
                    <View style={styles.dropdownListBox}>
                      <ScrollView
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                      >
                        {dropdownFoods.length === 0 ? (
                          <View style={styles.dropdownEmpty}>
                            <Text style={styles.dropdownEmptyText}>
                              No encontramos “{foodSearch.trim()}”.
                            </Text>
                            <TouchableOpacity
                              style={styles.dropdownAiBtn}
                              onPress={openAiChooser}
                            >
                              <Ionicons
                                name="camera-outline"
                                size={15}
                                color={COLORS.purple}
                              />
                              <Text style={styles.dropdownAiText}>
                                Escanear con Foto IA
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          dropdownFoods.map((food) => {
                            const isSelected =
                              selectedFood &&
                              selectedFood.name === food.name &&
                              Boolean(selectedFood.isUserOwned) ===
                                Boolean(food.isUserOwned);
                            return (
                              <TouchableOpacity
                                key={`${food.isUserOwned ? 'u' : 'b'}-${food.id}`}
                                style={[
                                  styles.dropdownOption,
                                  isSelected && styles.dropdownOptionSelected,
                                ]}
                                onPress={() => {
                                  setSelectedFood(food);
                                  setFoodSearch(food.name);
                                  setDropdownOpen(false);
                                  setFormError('');
                                  if (
                                    !editingRecord &&
                                    MEAL_TIMES.includes(food.category)
                                  ) {
                                    setMealTime(food.category);
                                  }
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <View style={styles.dropdownOptionTitleRow}>
                                    <Text
                                      style={styles.dropdownOptionName}
                                      numberOfLines={1}
                                    >
                                      {food.name}
                                    </Text>
                                    {food.isUserOwned ? (
                                      <Text style={styles.ownerBadge}>Mío</Text>
                                    ) : null}
                                  </View>
                                  <Text style={styles.dropdownOptionMeta}>
                                    {food.serving_label} · {food.category}
                                  </Text>
                                </View>
                                <Text style={styles.dropdownOptionKcal}>
                                  {formatNumber(food.calories)} kcal
                                </Text>
                              </TouchableOpacity>
                            );
                          })
                        )}
                      </ScrollView>
                    </View>
                  ) : null}

                  <Text style={styles.label}>Momento del día</Text>
                  <View style={styles.mealChipWrap}>
                    {MEAL_TIMES.map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.mealChip, mealTime === m && styles.chipActive]}
                        onPress={() => setMealTime(m)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            mealTime === m && styles.chipTextActive,
                          ]}
                        >
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {selectedFood ? (
                    <>
                      <Text style={styles.label}>Porción</Text>
                      <View style={styles.chipRow}>
                        {PORTION_MULTIPLIERS.map((m) => (
                          <TouchableOpacity
                            key={m}
                            style={[
                              styles.chip,
                              Number(portionText.replace(',', '.')) === m &&
                                styles.chipActive,
                            ]}
                            onPress={() => {
                              setPortionText(String(m));
                              setFormError('');
                            }}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                Number(portionText.replace(',', '.')) === m &&
                                  styles.chipTextActive,
                              ]}
                            >
                              {m}×
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <View style={styles.previewMacrosBox}>
                        <Text style={styles.previewServing}>
                          {effectiveMultiplier} ×{' '}
                          {selectedFood.serving_label || '1 porción'}
                        </Text>
                        <Text style={styles.previewKcal}>
                          {formatNumber(
                            Math.round(
                              Number(selectedFood.calories || 0) * effectiveMultiplier
                            )
                          )}{' '}
                          kcal
                        </Text>
                        <Text style={styles.previewMacrosText}>
                          Proteína{' '}
                          {round1(
                            Number(selectedFood.protein_g || 0) * effectiveMultiplier
                          )}
                          g · Carbos{' '}
                          {round1(
                            Number(selectedFood.carbs_g || 0) * effectiveMultiplier
                          )}
                          g · Grasas{' '}
                          {round1(Number(selectedFood.fat_g || 0) * effectiveMultiplier)}
                          g
                        </Text>
                      </View>
                    </>
                  ) : null}

                  {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={closeModal}
                      disabled={saving}
                    >
                      <Text style={styles.cancelText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.saveBtn, !selectedFood && { opacity: 0.5 }]}
                      onPress={handleSaveFoodRecord}
                      disabled={saving}
                    >
                      <Text style={styles.saveText}>
                        {saving ? 'Guardando...' : 'Guardar'}
                      </Text>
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
  headerBlock: { gap: 8, marginBottom: 12 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiHeaderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.purpleSoft,
    borderColor: COLORS.purple,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  aiHeaderBtnText: { color: COLORS.purple, fontSize: 13, fontWeight: '700' },
  addBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  addBtnText: { color: COLORS.textInverse, fontSize: 13, fontWeight: '800' },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    padding: 3,
    gap: 4,
    marginBottom: 12,
  },
  subTabBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: RADIUS.sm },
  subTabBtnActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
  },
  subTabText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '700' },
  subTabTextActive: { color: COLORS.accent },
  calorieCard: {
    ...CARD_SURFACE,
    marginBottom: 10,
  },
  cardHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { color: COLORS.text, fontSize: TEXT_SIZE.title, fontWeight: '800' },
  gaugeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    position: 'relative',
  },
  gaugeCenterOverlay: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  gaugeValue: { color: COLORS.text, fontSize: TEXT_SIZE.number, fontWeight: '800', lineHeight: 32 },
  gaugeUnit: { color: COLORS.textMuted, fontSize: TEXT_SIZE.label, fontWeight: '600', marginTop: 1 },
  gaugeEndsRow: {
    width: 170,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -2,
    marginBottom: 6,
  },
  gaugeEndLabel: { color: COLORS.textMuted, fontSize: 10.5, fontWeight: '600' },
  gaugeStatusText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  rangeLabelsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 10,
  },
  rangeLabelItem: { flex: 1, alignItems: 'center' },
  rangeLabelCaption: { color: COLORS.textMuted, fontSize: TEXT_SIZE.label, fontWeight: '600' },
  rangeLabelValue: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 1,
  },
  rangeLabelDivider: { width: 1, height: 22, backgroundColor: COLORS.border },
  targetHint: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginBottom: 9,
    textAlign: 'center',
  },
  macroTargets: { flexDirection: 'row', gap: 8, paddingTop: 2 },
  macroTargetRow: { flex: 1, minWidth: 0, gap: 5 },
  macroTargetHeader: { gap: 2 },
  macroTargetName: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
  macroTargetValue: { color: COLORS.textMuted, fontSize: 9.5, fontWeight: '600' },
  macroTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceInput,
    borderRadius: 3,
    overflow: 'hidden',
  },
  macroProgress: { height: '100%', borderRadius: 3 },
  waterCard: {
    ...CARD_SURFACE,
    padding: 12,
    marginBottom: 10,
  },
  waterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  waterTitle: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', flex: 1 },
  quickWaterRow: { flexDirection: 'row', gap: 6 },
  quickWaterBtn: {
    backgroundColor: COLORS.blueSoft,
    borderColor: COLORS.blue,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  quickWaterText: { color: COLORS.blue, fontSize: 11, fontWeight: '700' },
  progressTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 0,
  },
  foodEntryCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 8,
  },
  foodEntryMain: { gap: 4 },
  foodEntryTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  foodEntryTitle: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '700' },
  foodEntryKcal: { color: COLORS.accent, fontSize: 12, fontWeight: '800' },
  foodEntryWater: { color: COLORS.blue },
  foodEntryMacros: { color: COLORS.textMuted, fontSize: 11 },
  foodEntryDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 8,
    paddingTop: 7,
  },
  foodEntryNotes: { flex: 1, color: COLORS.textSecondary, fontSize: 11.5, marginRight: 8 },
  progressFill: { height: '100%', backgroundColor: COLORS.blue, borderRadius: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 8,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 14, paddingVertical: 0 },
  filterScroll: { flexGrow: 0, flexShrink: 0, minHeight: 40, marginBottom: 4 },
  filterChip: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catalogWarning: { color: COLORS.dangerText, fontSize: 11.5, marginBottom: 8 },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 13,
    marginBottom: 9,
  },
  recordCopy: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  typeBadge: {
    color: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
    borderRadius: 5,
    fontSize: 10.5,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  waterBadge: { color: COLORS.blue, backgroundColor: COLORS.blueSoft },
  ownerBadge: {
    color: COLORS.purple,
    backgroundColor: COLORS.purpleSoft,
    borderRadius: 5,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dateBadge: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 5,
    fontSize: 10.5,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  metricBadge: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 5,
    fontSize: 10.5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  recordTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  recordMetrics: { color: COLORS.accent, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
  quickAddIconBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  emptyDesc: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
    backgroundColor: COLORS.backdrop,
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 18,
    maxHeight: '88%',
  },
  modalTitle: { color: COLORS.text, fontSize: 18.5, fontWeight: '800', marginBottom: 12 },
  modalDesc: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 10 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    color: COLORS.text,
    fontSize: 14.5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 11,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 11,
    height: 46,
    marginBottom: 8,
  },
  dropdownTriggerActive: {
    borderColor: COLORS.accent,
  },
  dropdownInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 0,
  },
  dropdownListBox: {
    maxHeight: 210,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    marginBottom: 12,
    overflow: 'hidden',
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownOptionSelected: {
    backgroundColor: COLORS.accentSoft,
  },
  dropdownOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dropdownOptionName: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  dropdownOptionMeta: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 2,
  },
  dropdownOptionKcal: {
    color: COLORS.accent,
    fontSize: 12,
    fontWeight: '800',
  },
  dropdownEmpty: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
    gap: 10,
  },
  dropdownEmptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  dropdownAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.purpleSoft,
    borderColor: COLORS.purple,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  dropdownAiText: {
    color: COLORS.purple,
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  mealChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
  },
  mealChip: {
    minWidth: '47%',
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  chipActive: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accent },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: COLORS.accent },
  rowInputs: { flexDirection: 'row', gap: 8 },
  previewMacrosBox: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    padding: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  previewServing: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '600' },
  previewKcal: { color: COLORS.accent, fontSize: 22, fontWeight: '800', marginTop: 2 },
  previewMacrosText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  aiModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  aiSourceRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  aiSourceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingVertical: 12,
  },
  aiSourceText: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  aiPreviewImage: {
    width: '100%',
    height: 170,
    borderRadius: RADIUS.sm + 2,
    backgroundColor: COLORS.surfaceInput,
    marginBottom: 12,
  },
  aiLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.purpleSoft,
    borderColor: COLORS.purple,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 12,
    marginBottom: 12,
  },
  aiLoadingText: { color: COLORS.purple, fontSize: 13, fontWeight: '700' },
  notFoodBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amberBorder,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 12,
  },
  notFoodText: { color: COLORS.amber, fontSize: 12.5, flex: 1 },
  confidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  confidenceBadge: {
    color: COLORS.purple,
    backgroundColor: COLORS.purpleSoft,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  confidenceHint: { color: COLORS.textMuted, fontSize: 11 },
  ingredientsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  ingredientChip: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    fontSize: 11,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  checkCatalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  checkCatalogText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  errorText: { color: COLORS.dangerText, fontSize: 13, marginBottom: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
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