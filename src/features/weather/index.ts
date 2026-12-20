import type { WeatherCondition } from "@/types/journey";

/**
 * Module 10: Winter Weather & Fog Intelligence mapping (Open-Meteo visibility adapter ready).
 */
export function classifyVisibilityMeters(visibilityMeters: number | null): WeatherCondition {
  if (visibilityMeters === null || Number.isNaN(visibilityMeters)) {
    return "clear";
  }
  if (visibilityMeters < 300) {
    return "dense_fog";
  }
  if (visibilityMeters < 1000) {
    return "moderate_fog";
  }
  if (visibilityMeters < 3000) {
    return "light_mist";
  }
  return "clear";
}
