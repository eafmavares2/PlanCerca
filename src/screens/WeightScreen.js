import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { crearMedida, eliminarMedida } from '../services/api';
import { CARD_SURFACE, COLORS, RADIUS, TEXT_SIZE } from '../theme/theme';
import { notificarAhora } from '../utils/notificaciones';

const KG_TO_LB = 2.20462;
const WHEEL_ITEM_HEIGHT = 52;
const DECIMALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const RANGE_TABS = [
  { id: '1w', label: 'Semana' },
  { id: '1m', label: 'Mes' },
  { id: '3m', label: '3 meses' },
  { id: '1y', label: 'Año' },
];

const toUnit = (weightKg, unit) => {
  const n = Number(weightKg);
  if (!Number.isFinite(n)) return 0;
  return unit === 'lb' ? n * KG_TO_LB : n;
};

const toKg = (value, unit) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return unit === 'lb' ? Number((n / KG_TO_LB).toFixed(2)) : Number(n.toFixed(2));
};

const formatShortMonth = (date) =>
  `${date.toLocaleDateString('es-EC', { month: 'short' }).replace(/\.$/, '')}.`;

const capitalize = (text) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : '';

const formatRelativeLabel = (iso) => {
  if (!iso) return 'Sin registros';
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return '';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86400000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return `${target.getDate()} de ${formatShortMonth(target)}`;
};

const formatClockEs = (date) =>
  date.toLocaleTimeString('es-EC', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

const normalizeHistory = (history, unit) =>
  (Array.isArray(history) ? history : [])
    .filter((item) => item && item.recorded_at && Number.isFinite(Number(item.weight_kg)))
    .map((item) => ({
      ...item,
      ts: new Date(item.recorded_at).getTime(),
      value: Number(toUnit(item.weight_kg, unit).toFixed(1)),
    }))
    .filter((item) => Number.isFinite(item.ts))
    .sort((a, b) => a.ts - b.ts);

const buildSmoothPath = (coords) => {
  if (coords.length < 2) return '';
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
};

const getWindowBounds = (rangeId, offset) => {
  const now = new Date();
  if (rangeId === '1w') {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset * 7, 23, 59, 59, 999);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 0, 0, 0, 0);
    const sameMonth = start.getMonth() === end.getMonth();
    const label = sameMonth
      ? `${start.getDate()}–${end.getDate()} de ${end.toLocaleDateString('es-EC', { month: 'long' })} de ${end.getFullYear()}`
      : `${start.getDate()} ${formatShortMonth(start)}–${end.getDate()} ${formatShortMonth(end)} de ${end.getFullYear()}`;
    const ticks = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const dayChar = d.toLocaleDateString('es-EC', { weekday: 'narrow' }).toUpperCase();
      return {
        label: dayChar,
        ratio: i / 6,
      };
    });
    return { start, end, label, ticks };
  }

  if (rangeId === '1m') {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
    const label = `${start.toLocaleDateString('es-EC', { month: 'long' })} de ${start.getFullYear()}`;
    const daysInMonth = end.getDate();
    const ticks = [1, 8, 15, 22, daysInMonth].map((day) => ({
      label: String(day),
      ratio: (day - 1) / Math.max(1, daysInMonth - 1),
    }));
    return { start, end, label, ticks };
  }

  if (rangeId === '1y') {
    const year = now.getFullYear() + offset;
    const start = new Date(year, 0, 1, 0, 0, 0, 0);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);
    const label = String(year);
    const ticks = [0, 2, 4, 6, 8, 10].map((m) => ({
      label: formatShortMonth(new Date(year, m, 1)),
      ratio: m / 11,
    }));
    return { start, end, label, ticks };
  }

  const start = new Date(now.getFullYear(), now.getMonth() + offset - 2, 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0, 23, 59, 59, 999);
  const startMonthName = start.toLocaleDateString('es-EC', { month: 'long' });
  const endMonthName = end.toLocaleDateString('es-EC', { month: 'long' });
  const label =
    start.getFullYear() === end.getFullYear()
      ? `${startMonthName}–${endMonthName} de ${end.getFullYear()}`
      : `${startMonthName} ${start.getFullYear()}–${endMonthName} ${end.getFullYear()}`;
  const ticks = [0, 1, 2].map((i) => {
    const m = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return {
      label: formatShortMonth(m),
      ratio: i / 2.2 + 0.04,
      bold: i === 2,
    };
  });
  return { start, end, label, ticks };
};

const computeYAxis = (values, unit) => {
  if (!values.length) {
    return unit === 'lb' ? { min: 130, mid: 155, max: 180 } : { min: 60, mid: 70, max: 80 };
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const center = (low + high) / 2;
  const minHalf = unit === 'lb' ? 10 : 5;
  const halfSpan = Math.max(minHalf, Math.ceil((high - low) / 2 + 2));
  const min = Math.max(0, Math.round(center - halfSpan));
  const max = Math.round(min + halfSpan * 2);
  const mid = Math.round((min + max) / 2);
  return { min, mid, max };
};

export function WeightHomeCard({ history = [], unit = 'kg', onOpenDetail, onOpenAdd }) {
  const normalized = useMemo(() => normalizeHistory(history, unit), [history, unit]);
  const latest = normalized.length ? normalized[normalized.length - 1] : null;

  const { rangeLabel, recentPoints, monthLabels, pathD, lastCoord } = useMemo(() => {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 83, 0, 0, 0, 0);
    const label = `${start.getDate()} de ${formatShortMonth(start)} – ${end.getDate()} de ${formatShortMonth(end)}`;

    const pts = normalized.filter((p) => p.ts >= start.getTime() && p.ts <= end.getTime());
    const months = [2, 1, 0].map((back) =>
      formatShortMonth(new Date(end.getFullYear(), end.getMonth() - back, 1))
    );

    const w = 156;
    const h = 54;
    const padX = 8;
    const padY = 8;
    const spanMs = Math.max(1, end.getTime() - start.getTime());
    const vals = pts.map((p) => p.value);
    const low = vals.length ? Math.min(...vals) : 0;
    const high = vals.length ? Math.max(...vals) : 1;
    const vRange = Math.max(high - low, 1);

    const coords = pts.map((p) => ({
      x:
        pts.length === 1
          ? w / 2
          : padX + ((p.ts - start.getTime()) / spanMs) * (w - padX * 2),
      y:
        vals.length === 1 || high === low
          ? h / 2
          : padY + (1 - (p.value - low) / vRange) * (h - padY * 2),
    }));

    return {
      rangeLabel: label,
      recentPoints: pts,
      monthLabels: months,
      pathD: buildSmoothPath(coords),
      lastCoord: coords.length ? coords[coords.length - 1] : null,
    };
  }, [normalized]);

  return (
    <TouchableOpacity
      style={cardStyles.card}
      activeOpacity={0.85}
      onPress={onOpenDetail}
      accessibilityRole="button"
      accessibilityLabel="Abrir gráfica de peso"
    >
      <View style={cardStyles.headerRow}>
        <View style={cardStyles.titleWrap}>
          <Text style={cardStyles.title}>Peso</Text>
          <Text style={cardStyles.subtitle}>{rangeLabel}</Text>
        </View>
        <View style={cardStyles.headerActions}>
          <TouchableOpacity
            style={cardStyles.iconBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              onOpenAdd?.();
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Registrar peso"
          >
            <Ionicons name="add" size={24} color={COLORS.textSecondary} />
          </TouchableOpacity>
          <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
        </View>
      </View>

      <View style={cardStyles.bodyRow}>
        <View style={cardStyles.valueCol}>
          <View style={cardStyles.valueRow}>
            <Text style={cardStyles.valueText}>{latest ? latest.value.toFixed(1) : '—'}</Text>
            <Text style={cardStyles.unitText}> {unit}</Text>
          </View>
          <Text style={cardStyles.dateText}>
            {latest ? formatRelativeLabel(latest.recorded_at) : 'Toca + para registrar'}
          </Text>
        </View>

        <View style={cardStyles.chartCol}>
          <Svg width={156} height={54} viewBox="0 0 156 54">
            {recentPoints.length >= 2 ? (
              <Path
                d={pathD}
                fill="none"
                stroke={COLORS.blue}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            ) : null}
            {lastCoord ? (
              <Circle cx={lastCoord.x} cy={lastCoord.y} r={3.5} fill={COLORS.blue} />
            ) : (
              <Line
                x1={8}
                y1={27}
                x2={148}
                y2={27}
                stroke={COLORS.borderStrong}
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}
          </Svg>
          <View style={cardStyles.monthRow}>
            {monthLabels.map((m) => (
              <Text key={m} style={cardStyles.monthLabel}>
                {m}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function WheelColumn({ values, selectedValue, onSelect, resetToken }) {
  const listRef = useRef(null);
  const selectedIndex = Math.max(0, values.indexOf(selectedValue));

  useEffect(() => {
    const id = setTimeout(() => {
      listRef.current?.scrollToOffset({
        offset: selectedIndex * WHEEL_ITEM_HEIGHT,
        animated: false,
      });
    }, 30);
    return () => clearTimeout(id);
  }, [resetToken]);

  const commitOffset = (offsetY) => {
    const idx = Math.max(
      0,
      Math.min(values.length - 1, Math.round(offsetY / WHEEL_ITEM_HEIGHT))
    );
    const nextVal = values[idx];
    if (nextVal !== undefined && nextVal !== selectedValue) {
      onSelect(nextVal);
    }
  };

  return (
    <View style={wheelStyles.column}>
      <FlatList
        ref={listRef}
        data={values}
        keyExtractor={(item) => String(item)}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        initialScrollIndex={selectedIndex}
        getItemLayout={(_, index) => ({
          length: WHEEL_ITEM_HEIGHT,
          offset: WHEEL_ITEM_HEIGHT * index,
          index,
        })}
        contentContainerStyle={{ paddingVertical: WHEEL_ITEM_HEIGHT }}
        onMomentumScrollEnd={(e) => commitOffset(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          const vy = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(vy) < 0.05) {
            commitOffset(e.nativeEvent.contentOffset.y);
          }
        }}
        renderItem={({ item, index }) => {
          const active = item === selectedValue;
          return (
            <TouchableOpacity
              style={wheelStyles.item}
              activeOpacity={0.7}
              onPress={() => {
                onSelect(item);
                listRef.current?.scrollToOffset({
                  offset: index * WHEEL_ITEM_HEIGHT,
                  animated: true,
                });
              }}
            >
              <Text style={[wheelStyles.text, active && wheelStyles.textActive]}>
                {item}
              </Text>
            </TouchableOpacity>
          );
        }}
      />
      <View pointerEvents="none" style={wheelStyles.highlightBand} />
    </View>
  );
}

export default function WeightScreen({
  mode,
  returnToDetail = false,
  history = [],
  unit = 'kg',
  onClose,
  onOpenAdd,
  onBackToDetail,
  onSaved,
}) {
  const [rangeId, setRangeId] = useState('3m');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [wholeVal, setWholeVal] = useState(unit === 'lb' ? 154 : 70);
  const [decVal, setDecVal] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [addResetToken, setAddResetToken] = useState(0);
  const [entryDate, setEntryDate] = useState(() => new Date());
  const [datePickerVisible, setDatePickerVisible] = useState(false);

  const integerValues = useMemo(() => {
    const start = unit === 'lb' ? 55 : 25;
    const end = unit === 'lb' ? 660 : 300;
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [unit]);

  const normalized = useMemo(() => normalizeHistory(history, unit), [history, unit]);
  const latest = normalized.length ? normalized[normalized.length - 1] : null;

  useEffect(() => {
    if (mode !== 'add') return;
    const base = latest ? latest.value : unit === 'lb' ? 154.0 : 70.0;
    const whole = Math.floor(base);
    const dec = Math.round((base - whole) * 10);
    const clampedWhole = Math.max(
      integerValues[0],
      Math.min(integerValues[integerValues.length - 1], dec === 10 ? whole + 1 : whole)
    );
    setWholeVal(clampedWhole);
    setDecVal(dec === 10 ? 0 : dec);
    setEntryDate(new Date());
    setAddResetToken((prev) => prev + 1);
  }, [mode, unit]);

  const { start, end, label: periodLabel, ticks } = useMemo(
    () => getWindowBounds(rangeId, periodOffset),
    [rangeId, periodOffset]
  );

  const periodPoints = useMemo(
    () => normalized.filter((p) => p.ts >= start.getTime() && p.ts <= end.getTime()),
    [normalized, start, end]
  );

  const yAxis = useMemo(
    () => computeYAxis(periodPoints.map((p) => p.value), unit),
    [periodPoints, unit]
  );

  const summaryText = useMemo(() => {
    if (!periodPoints.length) return 'Sin registros en este periodo';
    const first = periodPoints[0].value.toFixed(1);
    const last = periodPoints[periodPoints.length - 1].value.toFixed(1);
    if (periodPoints.length === 1) return `${first} ${unit}`;
    return `${first}–${last} ${unit}`;
  }, [periodPoints, unit]);

  const monthGroups = useMemo(() => {
    if (rangeId !== '3m' && rangeId !== '1y') return [];
    const map = new Map();
    for (const pt of periodPoints) {
      const d = new Date(pt.ts);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          title: capitalize(`${d.toLocaleDateString('es-EC', { month: 'long' })} de ${d.getFullYear()}`),
          items: [],
        });
      }
      map.get(key).items.push(pt);
    }
    return Array.from(map.values()).map((g) => {
      const first = g.items[0].value;
      const last = g.items[g.items.length - 1].value;
      const delta = Number((last - first).toFixed(1));
      return {
        ...g,
        rangeText:
          g.items.length === 1
            ? `${first.toFixed(1)} ${unit}`
            : `${first.toFixed(1)}–${last.toFixed(1)} ${unit}`,
        deltaText:
          g.items.length < 2
            ? ''
            : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`,
      };
    });
  }, [periodPoints, rangeId, unit]);

  const chartWidth = 340;
  const chartHeight = 196;
  const padLeft = 10;
  const padRight = 34;
  const padTop = 18;
  const padBottom = 30;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const coords = useMemo(() => {
    const startMs = start.getTime();
    const spanMs = Math.max(1, end.getTime() - startMs);
    const vRange = Math.max(1, yAxis.max - yAxis.min);
    return periodPoints.map((pt) => ({
      id: pt.id,
      x: padLeft + ((pt.ts - startMs) / spanMs) * innerW,
      y: padTop + (1 - (pt.value - yAxis.min) / vRange) * innerH,
      value: pt.value,
    }));
  }, [periodPoints, start, end, yAxis]);

  const curvePath = useMemo(() => buildSmoothPath(coords), [coords]);

  const handleCloseAdd = () => {
    if (saving) return;
    setDatePickerVisible(false);
    if (returnToDetail) {
      onBackToDetail?.();
    } else {
      onClose?.();
    }
  };

  const changeEntryDate = (days) => {
    setEntryDate((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + days);
      const now = new Date();
      return next > now ? now : next;
    });
  };

  const adjustEntryTime = (minutes) => {
    setEntryDate((current) => {
      const next = new Date(current.getTime() + minutes * 60 * 1000);
      const now = new Date();
      return next > now ? now : next;
    });
  };

  const handleSaveWeight = async () => {
    if (saving) return;
    const selectedValue = Number(`${wholeVal}.${decVal}`);
    const weightKg = toKg(selectedValue, unit);
    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 400) {
      Alert.alert(
        'Peso fuera de rango',
        `Ingresa un valor entre ${unit === 'lb' ? '44 y 881 lb' : '20 y 400 kg'}.`
      );
      return;
    }
    setSaving(true);
    try {
      await crearMedida({
        weight_kg: weightKg,
        notes: '',
        recorded_at: entryDate.toISOString(),
      });
      notificarAhora({
        id: 'medida-guardada',
        titulo: 'Peso actualizado',
        cuerpo: `Registro guardado: ${selectedValue.toFixed(1)} ${unit}.`,
        data: { pantalla: 'home' },
      }).catch(() => {});
      await onSaved?.();
      handleCloseAdd();
    } catch (error) {
      Alert.alert('Error', error?.message || 'No se pudo guardar el peso.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = (item) => {
    Alert.alert('Eliminar registro', `¿Borrar ${item.value.toFixed(1)} ${unit}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          setDeletingId(item.id);
          try {
            await eliminarMedida(item.id);
            await onSaved?.();
          } catch (error) {
            Alert.alert('Error', error?.message || 'No se pudo eliminar.');
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  return (
    <Modal
      visible={mode === 'detail' || mode === 'add'}
      animationType="slide"
      onRequestClose={mode === 'add' ? handleCloseAdd : onClose}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        {mode === 'add' ? (
          <View style={styles.container}>
            <View style={styles.addHeader}>
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={handleCloseAdd}
                disabled={saving}
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={26} color={COLORS.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveLinkBtn}
                onPress={handleSaveWeight}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Guardar peso"
              >
                {saving ? (
                  <ActivityIndicator size="small" color={COLORS.blue} />
                ) : (
                  <Text style={styles.saveLinkText}>Guardar</Text>
                )}
              </TouchableOpacity>
            </View>

            <Text style={styles.addTitle}>Agregar datos</Text>

            <TouchableOpacity
              style={styles.addInfoRow}
              onPress={() => setDatePickerVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Elegir fecha y hora de la medición"
            >
              <Text style={styles.addRowLabel}>Fecha y hora</Text>
              <View style={styles.addTimeWrap}>
                <Text style={styles.addTimeText}>
                  {formatRelativeLabel(entryDate.toISOString())}
                </Text>
                <Text style={styles.addTimeText}>{formatClockEs(entryDate)}</Text>
                <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={styles.addPickerSection}>
              <View style={styles.addWeightLabelRow}>
                <Text style={styles.addRowLabel}>Peso</Text>
                <Text style={styles.addUnitLabel}>{unit}</Text>
              </View>

              <View style={wheelStyles.pickerRow}>
                <WheelColumn
                  values={integerValues}
                  selectedValue={wholeVal}
                  onSelect={setWholeVal}
                  resetToken={addResetToken}
                />
                <Text style={wheelStyles.dot}>.</Text>
                <WheelColumn
                  values={DECIMALS}
                  selectedValue={decVal}
                  onSelect={setDecVal}
                  resetToken={addResetToken}
                />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.container}>
            <View style={styles.detailHeader}>
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={onClose}
                accessibilityLabel="Volver"
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.detailTitle}>Peso</Text>
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={onOpenAdd}
                accessibilityLabel="Agregar peso"
              >
                <Ionicons name="add" size={26} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.rangeTabRow}>
              {RANGE_TABS.map((tab) => {
                const active = rangeId === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    style={[styles.rangeTabBtn, active && styles.rangeTabBtnActive]}
                    onPress={() => {
                      setRangeId(tab.id);
                      setPeriodOffset(0);
                    }}
                  >
                    <Text style={[styles.rangeTabText, active && styles.rangeTabTextActive]}>
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.periodNavRow}>
                <TouchableOpacity
                  style={styles.arrowBtn}
                  onPress={() => setPeriodOffset((prev) => prev - 1)}
                  accessibilityLabel="Periodo anterior"
                >
                  <Ionicons name="chevron-back" size={22} color={COLORS.textSecondary} />
                </TouchableOpacity>
                <View style={styles.periodCenter}>
                  <Text style={styles.periodLabel}>{periodLabel}</Text>
                  <Text style={styles.periodSummary}>{summaryText}</Text>
                </View>
                <TouchableOpacity
                  style={styles.arrowBtn}
                  disabled={periodOffset >= 0}
                  onPress={() => setPeriodOffset((prev) => Math.min(0, prev + 1))}
                  accessibilityLabel="Periodo siguiente"
                >
                  <Ionicons
                    name="chevron-forward"
                    size={22}
                    color={periodOffset >= 0 ? COLORS.borderStrong : COLORS.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.chartCard}>
                <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
                  {[
                    { val: yAxis.max, y: padTop },
                    { val: yAxis.mid, y: padTop + innerH / 2 },
                    { val: yAxis.min, y: padTop + innerH },
                  ].map((line) => (
                    <Line
                      key={line.val}
                      x1={padLeft}
                      y1={line.y}
                      x2={chartWidth - padRight}
                      y2={line.y}
                      stroke={COLORS.borderStrong}
                      strokeWidth={1}
                    />
                  ))}
                  {[
                    { val: yAxis.max, y: padTop + 4 },
                    { val: yAxis.mid, y: padTop + innerH / 2 + 4 },
                    { val: yAxis.min, y: padTop + innerH + 4 },
                  ].map((lbl) => (
                    <SvgText
                      key={`y-${lbl.val}`}
                      x={chartWidth - padRight + 8}
                      y={lbl.y}
                      fill={COLORS.textMuted}
                      fontSize="11"
                    >
                      {lbl.val}
                    </SvgText>
                  ))}

                  {curvePath ? (
                    <Path
                      d={curvePath}
                      fill="none"
                      stroke={COLORS.blue}
                      strokeWidth={2.8}
                      strokeLinecap="round"
                    />
                  ) : null}

                  {coords.map((c) => (
                    <Circle
                      key={c.id}
                      cx={c.x}
                      cy={c.y}
                      r={coords.length === 1 ? 5 : 3}
                      fill={COLORS.blue}
                    />
                  ))}

                  {ticks.map((t, idx) => (
                    <SvgText
                      key={`${t.label}-${idx}`}
                      x={padLeft + Math.min(1, Math.max(0, t.ratio)) * innerW}
                      y={chartHeight - 8}
                      fill={t.bold ? COLORS.text : COLORS.textMuted}
                      fontWeight={t.bold ? '700' : '400'}
                      fontSize="11"
                      textAnchor="middle"
                    >
                      {t.label}
                    </SvgText>
                  ))}
                </Svg>
              </View>

              {periodPoints.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>Sin datos en este rango</Text>
                  <TouchableOpacity style={styles.emptyAddBtn} onPress={onOpenAdd}>
                    <Ionicons name="add" size={18} color={COLORS.textInverse} />
                    <Text style={styles.emptyAddText}>Registrar peso</Text>
                  </TouchableOpacity>
                </View>
              ) : rangeId === '3m' || rangeId === '1y' ? (
                monthGroups.map((group) => (
                  <View key={group.key} style={styles.groupRow}>
                    <Text style={styles.groupTitle}>{group.title}</Text>
                    <Text style={styles.groupRange}>{group.rangeText}</Text>
                    {group.deltaText ? (
                      <Text style={styles.groupDelta}>{group.deltaText}</Text>
                    ) : null}
                  </View>
                ))
              ) : (
                [...periodPoints].reverse().map((item) => {
                  const globalIdx = normalized.findIndex((x) => x.id === item.id);
                  const prev = globalIdx > 0 ? normalized[globalIdx - 1] : null;
                  const delta = prev ? Number((item.value - prev.value).toFixed(1)) : null;
                  const d = new Date(item.ts);
                  return (
                    <View key={item.id} style={styles.entryRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.entryDate}>
                          {capitalize(
                            `${d.toLocaleDateString('es-EC', { day: 'numeric', month: 'long' })} · ${formatClockEs(d)}`
                          )}
                        </Text>
                        <Text style={styles.entryValue}>
                          {item.value.toFixed(1)} {unit}
                        </Text>
                        {delta !== null ? (
                          <Text style={styles.entryDelta}>
                            {delta > 0 ? '+' : ''}
                            {delta.toFixed(1)} {unit} vs anterior
                          </Text>
                        ) : null}
                      </View>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        disabled={deletingId === item.id}
                        onPress={() => handleDeleteEntry(item)}
                        accessibilityLabel="Eliminar medición"
                      >
                        <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        )}
        {datePickerVisible && mode === 'add' ? (
          <View style={styles.datePickerBackdrop}>
            <View style={styles.datePickerCard}>
              <View style={styles.datePickerHeader}>
                <Text style={styles.datePickerTitle}>Fecha y hora</Text>
                <TouchableOpacity
                  onPress={() => setDatePickerVisible(false)}
                  accessibilityLabel="Cerrar selector de fecha"
                >
                  <Ionicons name="close" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
              <View style={styles.dateStepRow}>
                <TouchableOpacity
                  style={styles.dateStepButton}
                  onPress={() => changeEntryDate(-1)}
                  accessibilityLabel="Día anterior"
                >
                  <Ionicons name="chevron-back" size={22} color={COLORS.textSecondary} />
                </TouchableOpacity>
                <View style={styles.dateStepValue}>
                  <Text style={styles.dateStepDate}>
                    {entryDate.toLocaleDateString('es-EC', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                  <Text style={styles.dateStepTime}>{formatClockEs(entryDate)}</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.dateStepButton,
                    entryDate.toDateString() === new Date().toDateString() &&
                      styles.dateStepButtonDisabled,
                  ]}
                  onPress={() => changeEntryDate(1)}
                  disabled={entryDate.toDateString() === new Date().toDateString()}
                  accessibilityLabel="Día siguiente"
                >
                  <Ionicons name="chevron-forward" size={22} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              <View style={styles.datePickerActions}>
                <TouchableOpacity
                  style={styles.dateActionButton}
                  onPress={() => adjustEntryTime(-15)}
                >
                  <Text style={styles.dateActionText}>-15 min</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dateActionButton}
                  onPress={() => setEntryDate(new Date())}
                >
                  <Text style={styles.dateActionText}>Ahora</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dateActionButton}
                  onPress={() => adjustEntryTime(15)}
                  disabled={entryDate.getTime() >= Date.now()}
                >
                  <Text
                    style={[
                      styles.dateActionText,
                      entryDate.getTime() >= Date.now() && styles.dateActionTextDisabled,
                    ]}
                  >
                    +15 min
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.datePickerDone}
                onPress={() => setDatePickerVisible(false)}
              >
                <Text style={styles.datePickerDoneText}>Listo</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    ...CARD_SURFACE,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleWrap: { flex: 1 },
  title: { color: COLORS.text, fontSize: TEXT_SIZE.title, fontWeight: '700' },
  subtitle: { color: COLORS.textMuted, fontSize: TEXT_SIZE.label, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { padding: 2 },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  valueCol: { flex: 1, justifyContent: 'flex-end', paddingBottom: 6 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline' },
  valueText: { color: COLORS.blue, fontSize: TEXT_SIZE.number, fontWeight: '700' },
  unitText: { color: COLORS.blue, fontSize: TEXT_SIZE.title, fontWeight: '600' },
  dateText: { color: COLORS.textMuted, fontSize: TEXT_SIZE.label, marginTop: 2 },
  chartCol: { width: 156, alignItems: 'stretch' },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginTop: 2,
  },
  monthLabel: { color: COLORS.textMuted, fontSize: 11 },
});

const wheelStyles = StyleSheet.create({
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  column: {
    width: 96,
    height: WHEEL_ITEM_HEIGHT * 3,
    position: 'relative',
  },
  item: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: COLORS.textMuted, fontSize: 19, fontWeight: '500' },
  textActive: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  dot: { color: COLORS.text, fontSize: 26, fontWeight: '700', marginBottom: 4 },
  highlightBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: WHEEL_ITEM_HEIGHT,
    height: WHEEL_ITEM_HEIGHT,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: COLORS.borderStrong,
  },
});

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, backgroundColor: COLORS.bg },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: {
    flex: 1,
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 8,
  },
  rangeTabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rangeTabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  rangeTabBtnActive: { borderBottomColor: COLORS.blue },
  rangeTabText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  rangeTabTextActive: { color: COLORS.text, fontWeight: '700' },
  scrollContent: { paddingBottom: 32 },
  periodNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingBottom: 12,
  },
  arrowBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  periodCenter: { flex: 1, alignItems: 'center' },
  periodLabel: { color: COLORS.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  periodSummary: { color: COLORS.textMuted, fontSize: 13.5, marginTop: 4 },
  chartCard: {
    paddingHorizontal: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  groupRow: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  groupTitle: { color: COLORS.textMuted, fontSize: 15, fontWeight: '500' },
  groupRange: { color: COLORS.text, fontSize: 20, fontWeight: '700', marginTop: 6 },
  groupDelta: { color: COLORS.textMuted, fontSize: 14, marginTop: 4 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  entryDate: { color: COLORS.textMuted, fontSize: 13 },
  entryValue: { color: COLORS.text, fontSize: 19, fontWeight: '700', marginTop: 2 },
  entryDelta: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  deleteBtn: { padding: 8 },
  emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 14 },
  emptyTitle: { color: COLORS.textMuted, fontSize: 15 },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.blue,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyAddText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
  addHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  saveLinkBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  saveLinkText: { color: COLORS.blue, fontSize: 16, fontWeight: '700' },
  addTitle: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '700',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 26,
  },
  addInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  addRowLabel: { color: COLORS.text, fontSize: 16, fontWeight: '500' },
  addTimeWrap: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  addTimeText: { color: COLORS.text, fontSize: 16, fontWeight: '500' },
  datePickerBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  datePickerCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 16,
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  datePickerTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  dateStepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateStepButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 20,
  },
  dateStepButtonDisabled: { opacity: 0.35 },
  dateStepValue: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  dateStepDate: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  dateStepTime: { color: COLORS.accent, fontSize: 14, fontWeight: '700', marginTop: 4 },
  datePickerActions: { flexDirection: 'row', gap: 7, marginTop: 18 },
  dateActionButton: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.sm,
    paddingVertical: 9,
  },
  dateActionText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  dateActionTextDisabled: { color: COLORS.textMuted },
  datePickerDone: {
    alignItems: 'center',
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm,
    paddingVertical: 11,
    marginTop: 16,
  },
  datePickerDoneText: { color: COLORS.textInverse, fontSize: 13, fontWeight: '800' },
  addPickerSection: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  addWeightLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addUnitLabel: { color: COLORS.textMuted, fontSize: 16, fontWeight: '600' },
});