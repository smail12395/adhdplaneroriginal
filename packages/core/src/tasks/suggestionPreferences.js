export const ENERGY_LEVELS = ["low", "medium", "high"];

export const DEFAULT_SUGGESTION_PREFERENCES = Object.freeze({
  energyLevel: "medium",
  availableTime: 30
});

export const MIN_AVAILABLE_TIME = 5;
export const MAX_AVAILABLE_TIME = 1440;

export function normalizeEnergyLevel(value) {
  return ENERGY_LEVELS.includes(value) ? value : null;
}

export function normalizeAvailableTime(value, fallback = DEFAULT_SUGGESTION_PREFERENCES.availableTime) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return fallback;
  return Math.min(MAX_AVAILABLE_TIME, Math.max(MIN_AVAILABLE_TIME, Math.round(minutes)));
}

export function normalizeSuggestionPreferences(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    energyLevel: normalizeEnergyLevel(source.energyLevel) || DEFAULT_SUGGESTION_PREFERENCES.energyLevel,
    availableTime: normalizeAvailableTime(source.availableTime)
  };
}

export function readSuggestionPreferences(user) {
  const preferences = user?.preferences || {};
  const saved = preferences.suggestionPreferences || {};
  const legacyMinutes = Number(preferences.defaultPlanningPreferences?.defaultMinutes);
  const fallbackMinutes = Number.isFinite(legacyMinutes) && legacyMinutes > 0
    ? legacyMinutes
    : undefined;

  return {
    energyLevel: normalizeEnergyLevel(saved.energyLevel)
      || normalizeEnergyLevel(preferences.preferredEnergy)
      || DEFAULT_SUGGESTION_PREFERENCES.energyLevel,
    availableTime: normalizeAvailableTime(
      saved.availableTime ?? fallbackMinutes,
      DEFAULT_SUGGESTION_PREFERENCES.availableTime
    )
  };
}

export function buildSuggestionPreferencesPatch(energyLevel, availableTime) {
  return {
    suggestionPreferences: {
      energyLevel: normalizeEnergyLevel(energyLevel) || DEFAULT_SUGGESTION_PREFERENCES.energyLevel,
      availableTime: normalizeAvailableTime(availableTime)
    }
  };
}

export function withSuggestionPreferences(preferences, energyLevel, availableTime) {
  return {
    ...(preferences || {}),
    suggestionPreferences: buildSuggestionPreferencesPatch(energyLevel, availableTime).suggestionPreferences
  };
}