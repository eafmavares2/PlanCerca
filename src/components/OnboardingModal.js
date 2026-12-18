import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { DEFAULT_GOALS, resolveGoals } from '../data/fitness-sections';
import { actualizarPerfil, crearMedida } from '../services/api';
import { COLORS, RADIUS } from '../theme/theme';
import { calcularPlanDesdePerfil } from '../utils/nutritionTargets';

const GOALS = [
  { key: 'lose_fat', label: 'Bajar grasa' },
  { key: 'maintain', label: 'Mantener' },
  { key: 'gain_muscle', label: 'Ganar músculo' },
  { key: 'endurance', label: 'Resistencia' },
];

const ACTIVITY_LEVELS = [
  { key: 'sedentary', label: 'Sedentario' },
  { key: 'light', label: 'Ligero' },
  { key: 'moderate', label: 'Moderado' },
  { key: 'active', label: 'Activo' },
  { key: 'athlete', label: 'Atleta' },
];

const toNumber = (value) => {
  const parsed = Number(String(value || '').trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};

const profileAge = (profile) => {
  const birthDate = String(profile?.birth_date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return '';
  const [year, month, day] = birthDate.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - year;
  if (
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day)
  ) {
    age -= 1;
  }
  return age >= 13 && age <= 100 ? String(age) : '';
};

export default function OnboardingModal({
  visible,
  defaultName = '',
  initialProfile = null,
  initialWeightKg,
  onComplete,
  onSkip,
}) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(defaultName);
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('female');
  const [heightCm, setHeightCm] = useState('');
  const [weightUnit, setWeightUnit] = useState('kg');
  const [weight, setWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [goal, setGoal] = useState('maintain');
  const [activityLevel, setActivityLevel] = useState('moderate');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setStep(0);
    setError('');
    setName(initialProfile?.full_name || defaultName || '');
    setAge(profileAge(initialProfile));
    setSex(['male', 'female', 'other'].includes(initialProfile?.sex) ? initialProfile.sex : 'female');
    setHeightCm(initialProfile?.height_cm ? String(initialProfile.height_cm) : '');
    const unit = initialProfile?.weight_unit === 'lb' ? 'lb' : 'kg';
    setWeightUnit(unit);
    setWeight(
      initialWeightKg != null
        ? String(unit === 'lb' ? Number(initialWeightKg) * 2.20462 : initialWeightKg)
        : ''
    );
    setTargetWeight(
      initialProfile?.target_weight_kg != null
        ? String(
            unit === 'lb'
              ? Number(initialProfile.target_weight_kg) * 2.20462
              : initialProfile.target_weight_kg
          )
        : ''
    );
    setGoal(initialProfile?.goal || 'maintain');
    setActivityLevel(initialProfile?.activity_level || 'moderate');
  }, [visible, initialProfile, initialWeightKg, defaultName]);

  const weightKg = useMemo(() => {
    const value = toNumber(weight);
    if (value == null) return null;
    return weightUnit === 'lb' ? value / 2.20462 : value;
  }, [weight, weightUnit]);

  const targetWeightKg = useMemo(() => {
    const value = toNumber(targetWeight);
    if (value == null) return null;
    return weightUnit === 'lb' ? value / 2.20462 : value;
  }, [targetWeight, weightUnit]);

  const plan = useMemo(
    () =>
      calcularPlanDesdePerfil(
        {
          age: toNumber(age),
          height_cm: toNumber(heightCm),
          sex,
          goal,
          activity_level: activityLevel,
        },
        weightKg
      ),
    [age, heightCm, sex, goal, activityLevel, weightKg]
  );

  const changeWeightUnit = (nextUnit) => {
    if (nextUnit === weightUnit) return;
    const convert = (value) => {
      const parsed = toNumber(value);
      if (parsed == null) return value;
      return String(
        Number((nextUnit === 'lb' ? parsed * 2.20462 : parsed / 2.20462).toFixed(1))
      );
    };
    setWeight(convert(weight));
    setTargetWeight(convert(targetWeight));
    setWeightUnit(nextUnit);
  };

  const validateStep = () => {
    setError('');
    if (step === 0) {
      if (name.trim().length < 2) {
        setError('Escribe tu nombre (mínimo 2 caracteres).');
        return false;
      }
      const ageValue = toNumber(age);
      if (ageValue == null || !Number.isInteger(ageValue) || ageValue < 13 || ageValue > 100) {
        setError('Ingresa una edad entre 13 y 100 años.');
        return false;
      }
    }
    if (step === 1) {
      const heightValue = toNumber(heightCm);
      if (heightValue == null || heightValue < 80 || heightValue > 250) {
        setError('La estatura debe estar entre 80 y 250 cm.');
        return false;
      }
      if (weightKg == null || weightKg < 25 || weightKg > 350) {
        setError(`Ingresa un peso entre ${weightUnit === 'lb' ? '55 y 771 lb' : '25 y 350 kg'}.`);
        return false;
      }
      if (targetWeight && (targetWeightKg == null || targetWeightKg < 25 || targetWeightKg > 350)) {
        setError(
          `El peso objetivo debe estar entre ${weightUnit === 'lb' ? '55 y 771 lb' : '25 y 350 kg'}.`
        );
        return false;
      }
    }
    return true;
  };

  const finish = async () => {
    if (saving || !validateStep()) return;
    const ageValue = toNumber(age);
    const heightValue = toNumber(heightCm);
    if (weightKg == null || heightValue == null || ageValue == null) return;

    setSaving(true);
    setError('');
    try {
      const year = new Date().getFullYear() - Math.round(ageValue);
      const dailyGoals = resolveGoals(initialProfile);
      await actualizarPerfil({
        full_name: name.trim(),
        birth_date: `${year}-01-01`,
        height_cm: heightValue,
        target_weight_kg: targetWeightKg == null ? null : Number(targetWeightKg.toFixed(2)),
        sex,
        goal,
        activity_level: activityLevel,
        weight_unit: weightUnit,
        daily_step_goal: dailyGoals.steps,
        daily_water_goal_ml: dailyGoals.waterMl,
        daily_active_minutes_goal: dailyGoals.activeMinutes,
      });
      const previousWeight = Number(initialWeightKg);
      if (
        initialWeightKg == null ||
        !Number.isFinite(previousWeight) ||
        Math.round(weightKg * 100) !== Math.round(previousWeight * 100)
      ) {
        await crearMedida({
          weight_kg: Number(weightKg.toFixed(2)),
          notes: initialWeightKg == null ? 'Registro inicial' : '',
        });
      }
      await onComplete?.();
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo guardar tu perfil. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const next = () => {
    if (!validateStep()) return;
    setStep((current) => Math.min(3, current + 1));
  };

  const renderChoice = (options, selected, onSelect) => (
    <View style={styles.choiceRow}>
      {options.map((option) => (
        <TouchableOpacity
          key={option.key}
          style={[styles.choice, selected === option.key && styles.choiceSelected]}
          onPress={() => onSelect(option.key)}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === option.key }}
        >
          <Text style={[styles.choiceText, selected === option.key && styles.choiceTextSelected]}>
            {option.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <Modal
      visible={Boolean(visible)}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={() => {
        if (!saving) onSkip?.();
      }}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.eyebrow}>FIT YAV · CONFIGURACIÓN</Text>
              <Text style={styles.title}>Tu plan, a tu medida</Text>
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => !saving && onSkip?.()}
              accessibilityRole="button"
              accessibilityLabel="Omitir configuración"
            >
              <Ionicons name="close" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.progressRow}>
            {[0, 1, 2, 3].map((item) => (
              <View
                key={item}
                style={[styles.progressStep, item <= step && styles.progressStepActive]}
              />
            ))}
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.stepContent}
          >
            {step === 0 ? (
              <>
                <Text style={styles.stepTitle}>Empecemos por conocerte</Text>
                <Text style={styles.description}>
                  Usaremos estos datos para estimar tus necesidades diarias.
                </Text>
                <Text style={styles.label}>¿Cómo te llamas?</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Tu nombre"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="words"
                  maxLength={80}
                />
                <View style={styles.fieldRow}>
                  <View style={styles.fieldHalf}>
                    <Text style={styles.label}>Edad</Text>
                    <TextInput
                      style={styles.input}
                      value={age}
                      onChangeText={setAge}
                      placeholder="Ej. 28"
                      placeholderTextColor={COLORS.textMuted}
                      keyboardType="number-pad"
                      maxLength={3}
                    />
                  </View>
                  <View style={styles.fieldHalf}>
                    <Text style={styles.label}>Sexo para la estimación</Text>
                    {renderChoice(
                      [
                        { key: 'female', label: 'Femenino' },
                        { key: 'male', label: 'Masculino' },
                        { key: 'other', label: 'Otro' },
                      ],
                      sex,
                      setSex
                    )}
                  </View>
                </View>
                <Text style={styles.helper}>
                  Como solo indicas tu edad, guardaremos el 1 de enero del año estimado; no es tu
                  fecha exacta de nacimiento.
                </Text>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Text style={styles.stepTitle}>Tus medidas iniciales</Text>
                <Text style={styles.description}>
                  El peso queda guardado como tu primera medición.
                </Text>
                <Text style={styles.label}>Estatura (cm)</Text>
                <TextInput
                  style={styles.input}
                  value={heightCm}
                  onChangeText={setHeightCm}
                  placeholder="Ej. 170"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="decimal-pad"
                />
                <View style={styles.unitRow}>
                  <Text style={styles.label}>Unidad de peso</Text>
                  {renderChoice(
                    [
                      { key: 'kg', label: 'kg' },
                      { key: 'lb', label: 'lb' },
                    ],
                    weightUnit,
                    changeWeightUnit
                  )}
                </View>
                <Text style={styles.label}>Peso actual ({weightUnit})</Text>
                <TextInput
                  style={styles.input}
                  value={weight}
                  onChangeText={setWeight}
                  placeholder={weightUnit === 'kg' ? 'Ej. 70' : 'Ej. 154'}
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="decimal-pad"
                />
                <Text style={styles.label}>Peso objetivo (opcional, {weightUnit})</Text>
                <TextInput
                  style={styles.input}
                  value={targetWeight}
                  onChangeText={setTargetWeight}
                  placeholder="Puedes añadirlo después"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="decimal-pad"
                />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Text style={styles.stepTitle}>¿Cuál es tu enfoque?</Text>
                <Text style={styles.description}>Puedes cambiarlo más adelante desde tu perfil.</Text>
                <Text style={styles.label}>Objetivo</Text>
                {renderChoice(GOALS, goal, setGoal)}
                <Text style={styles.label}>Nivel de actividad habitual</Text>
                {renderChoice(ACTIVITY_LEVELS, activityLevel, setActivityLevel)}
              </>
            ) : null}

            {step === 3 ? (
              <>
                <Text style={styles.stepTitle}>Tu punto de partida</Text>
                <Text style={styles.description}>
                  Una estimación orientativa, ajustable según tu progreso y recomendación profesional.
                </Text>
                {plan ? (
                  <>
                    <View style={styles.calorieSummary}>
                      <Ionicons name="flash-outline" size={22} color={COLORS.accent} />
                      <View>
                        <Text style={styles.calorieValue}>{plan.calories.toLocaleString('es-EC')} kcal</Text>
                        <Text style={styles.calorieLabel}>meta diaria estimada</Text>
                      </View>
                    </View>
                    <View style={styles.macroRow}>
                      {[
                        ['Proteína', plan.proteinG, COLORS.accent],
                        ['Carbos', plan.carbsG, COLORS.purple],
                        ['Grasas', plan.fatG, COLORS.amber],
                      ].map(([label, value, color]) => (
                        <View key={label} style={styles.macroItem}>
                          <Text style={[styles.macroValue, { color }]}>{value} g</Text>
                          <Text style={styles.macroLabel}>{label}</Text>
                        </View>
                      ))}
                    </View>
                    <Text style={styles.helper}>
                      Estimación: {plan.bmr.toLocaleString('es-EC')} kcal de metabolismo basal y{' '}
                      {plan.maintenanceCalories.toLocaleString('es-EC')} kcal de mantenimiento.
                    </Text>
                  </>
                ) : (
                  <Text style={styles.helper}>
                    Completa tu edad, sexo, estatura y peso para calcular metas personalizadas.
                  </Text>
                )}
                <Text style={styles.helper}>
                  Metas generales de inicio: {DEFAULT_GOALS.steps.toLocaleString('es-EC')} pasos,{' '}
                  {DEFAULT_GOALS.waterMl.toLocaleString('es-EC')} ml de agua y{' '}
                  {DEFAULT_GOALS.activeMinutes} minutos activos.
                </Text>
              </>
            ) : null}
          </ScrollView>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.footer}>
            {step > 0 ? (
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => {
                  setError('');
                  setStep((current) => Math.max(0, current - 1));
                }}
                disabled={saving}
              >
                <Text style={styles.backButtonText}>Atrás</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.skipButton} onPress={onSkip} disabled={saving}>
                <Text style={styles.skipButtonText}>Ahora no</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.nextButton, saving && styles.disabledButton]}
              onPress={step === 3 ? finish : next}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={COLORS.textInverse} />
              ) : (
                <>
                  <Text style={styles.nextButtonText}>{step === 3 ? 'Guardar y empezar' : 'Continuar'}</Text>
                  <Ionicons
                    name={step === 3 ? 'checkmark' : 'arrow-forward'}
                    size={17}
                    color={COLORS.textInverse}
                  />
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.76)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxHeight: '92%',
    backgroundColor: COLORS.bg,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 18,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: COLORS.accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  title: { color: COLORS.text, fontSize: 21, fontWeight: '800', marginTop: 4 },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
  },
  progressRow: { flexDirection: 'row', gap: 6, marginTop: 16 },
  progressStep: { flex: 1, height: 4, borderRadius: 2, backgroundColor: COLORS.surfaceElevated },
  progressStepActive: { backgroundColor: COLORS.accent },
  stepContent: { paddingTop: 18, paddingBottom: 8 },
  stepTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  description: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18, marginTop: 5, marginBottom: 14 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 7, marginTop: 10 },
  input: {
    minHeight: 44,
    color: COLORS.text,
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  fieldRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  fieldHalf: { flex: 1 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: {
    backgroundColor: COLORS.surfaceInput,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  choiceSelected: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accent },
  choiceText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  choiceTextSelected: { color: COLORS.accent },
  unitRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  helper: { color: COLORS.textMuted, fontSize: 11.5, lineHeight: 17, marginTop: 12 },
  calorieSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accentBorder,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 14,
    marginTop: 8,
  },
  calorieValue: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  calorieLabel: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  macroRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  macroItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
  },
  macroValue: { fontSize: 13, fontWeight: '800' },
  macroLabel: { color: COLORS.textMuted, fontSize: 10.5, marginTop: 3 },
  error: { color: COLORS.dangerText, fontSize: 12, marginTop: 5 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 12 },
  skipButton: { justifyContent: 'center', paddingHorizontal: 10 },
  skipButtonText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  backButton: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.sm + 2,
  },
  backButtonText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  nextButton: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.sm + 2,
  },
  nextButtonText: { color: COLORS.textInverse, fontSize: 13.5, fontWeight: '800' },
  disabledButton: { opacity: 0.65 },
});
