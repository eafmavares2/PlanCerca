const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

const GOAL_ADJUSTMENTS = {
  lose_fat: 0.85,
  maintain: 1,
  gain_muscle: 1.1,
  endurance: 1,
};

const getAge = (profile) => {
  if (profile?.age != null) return Number(profile.age);
  const birthDate = String(profile?.birth_date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return NaN;
  const [year, month, day] = birthDate.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day)
  ) {
    age -= 1;
  }
  return age;
};

export const calcularPlanDesdePerfil = (profile, weightKg) => {
  const weight = Number(weightKg);
  const height = Number(profile?.height_cm);
  const age = getAge(profile);
  const sex = profile?.sex;
  if (
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !Number.isFinite(height) ||
    height <= 0 ||
    !Number.isFinite(age) ||
    age <= 0 ||
    !['male', 'female', 'other'].includes(sex)
  ) {
    return null;
  }

  const sexAdjustment = { male: 5, female: -161, other: -78 }[sex];
  const bmr = 10 * weight + 6.25 * height - 5 * age + sexAdjustment;
  const activityMultiplier = ACTIVITY_MULTIPLIERS[profile.activity_level] || 1.55;
  const maintenanceCalories = bmr * activityMultiplier;
  const calories =
    maintenanceCalories * (GOAL_ADJUSTMENTS[profile.goal] || GOAL_ADJUSTMENTS.maintain);
  const proteinFactor = profile.goal === 'lose_fat' || profile.goal === 'gain_muscle' ? 2 : 1.6;
  const proteinG = weight * proteinFactor;
  const fatG = weight * 0.8;
  const carbsG = Math.max(0, (calories - proteinG * 4 - fatG * 9) / 4);

  return {
    bmr: Math.round(bmr),
    maintenanceCalories: Math.round(maintenanceCalories),
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
  };
};

export const buildNutritionTargetsFromProfile = (profile, latestMeasurement) => {
  const weightKg = latestMeasurement?.weight_kg ?? profile?.weight_kg;
  const plan = calcularPlanDesdePerfil(profile, weightKg);
  if (!plan) return null;
  return {
    calories: plan.calories,
    proteinG: plan.proteinG,
    carbsG: plan.carbsG,
    fatG: plan.fatG,
  };
};
