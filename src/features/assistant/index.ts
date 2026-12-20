import { SITE_CONFIG } from "@/config/site";

/**
 * Module 02 & Module 13: AI Mission Planner & Multilingual Travel Copilot contract metadata.
 */
export const COPILOT_CAPABILITY_SPEC = {
  supportedLanguages: SITE_CONFIG.supportedLanguages,
  phaseStatus: "scripted_preview_phase_1",
  targetRuntime: "Amazon Bedrock (Phase 3)",
} as const;
