import { SITE_CONFIG } from "@/config/site";
import { formatTimelineMinutes } from "@/features/simulation/hackathon-mission-sim";

/**
 * Module 02 & Module 13: AI Mission Planner & Multilingual Travel Copilot contract metadata
 * plus deterministic local constraint parser for the editable Mission Planner preview.
 */
export const COPILOT_CAPABILITY_SPEC = {
  supportedLanguages: SITE_CONFIG.supportedLanguages,
  phaseStatus: "deterministic_local_parser_phase_3b",
  targetRuntime: "Amazon Bedrock (Planned)",
} as const;

export interface ParsedMissionPromptConstraints {
  eventDelayMinutes: number;
  eventEndClockLabel: string;
  requiredArrivalMinutesFromMidnight: number;
  requiredArrivalLabel: string;
  budgetLimitINR: number;
  prefersHomeStop: boolean;
}

/**
 * Deterministically extracts evening event end time, next-morning required arrival time,
 * and INR travel budget from a natural-language traveller prompt so editing the landing-page
 * Mission Planner prompt genuinely recalculates the itinerary locally without claiming live LLM calls.
 */
export function parseMissionPromptConstraints(
  rawPrompt: string
): ParsedMissionPromptConstraints {
  const text = rawPrompt || "";

  // 1. Extract INR budget (e.g. "₹1,500", "Rs. 1200", "INR 1800", "budget of 1,350")
  let budgetLimitINR = 1500;
  const budgetMatch =
    text.match(/(?:₹|rs\.?|inr)\s*([\d,]{3,6})/i) ??
    text.match(/within\s+(?:a\s+budget\s+of\s+)?([\d,]{3,6})/i) ??
    text.match(/budget\s+(?:of\s+)?([\d,]{3,6})/i);
  if (budgetMatch?.[1]) {
    const parsedNum = Number(budgetMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsedNum) && parsedNum >= 600 && parsedNum <= 10000) {
      budgetLimitINR = Math.round(parsedNum);
    }
  }

  // 2. Extract evening event end time (e.g. "ends at 10 PM", "until 11:30 PM", "ends 23:15")
  let eventEndTotalMin = 22 * 60; // default 10:00 PM
  const pmMatch = text.match(
    /(?:ends?\s+(?:at\s+)?|until\s+|past\s+)(\d{1,2})(?::(\d{2}))?\s*(pm|am)/i
  );
  if (pmMatch?.[1] && pmMatch[3]) {
    const hr = Number(pmMatch[1]);
    const mn = pmMatch[2] ? Number(pmMatch[2]) : 0;
    const mer = pmMatch[3].toLowerCase();
    if (hr >= 1 && hr <= 12 && mn >= 0 && mn < 60) {
      if (mer === "pm") {
        eventEndTotalMin = (hr === 12 ? 12 : hr + 12) * 60 + mn;
      } else {
        // Post-midnight AM end (e.g. "ends at 12:30 AM")
        eventEndTotalMin = 1440 + (hr === 12 ? 0 : hr) * 60 + mn;
      }
    }
  }

  const eventDelayMinutes = Math.max(
    0,
    Math.min(120, eventEndTotalMin - 22 * 60)
  );

  // 3. Extract morning required arrival / deadline time (e.g. "reach by 8:45 AM", "by 8:15 AM", "arrive by 09:00 AM")
  let requiredArrivalMinutesFromMidnight = 8 * 60 + 45; // default 08:45 AM
  const deadlineMatch =
    text.match(
      /(?:reach|arrive|there|report)\s+(?:by\s+|before\s+)(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i
    ) ?? text.match(/by\s+(\d{1,2})(?::(\d{2}))?\s*(am)/i);

  if (deadlineMatch?.[1] && deadlineMatch[3]) {
    const hr = Number(deadlineMatch[1]);
    const mn = deadlineMatch[2] ? Number(deadlineMatch[2]) : 0;
    const mer = deadlineMatch[3].toLowerCase();
    if (hr >= 1 && hr <= 12 && mn >= 0 && mn < 60) {
      const candidate =
        mer === "am"
          ? (hr === 12 ? 0 : hr) * 60 + mn
          : (hr === 12 ? 12 : hr + 12) * 60 + mn;
      if (candidate >= 450 && candidate <= 660) {
        requiredArrivalMinutesFromMidnight = candidate;
      }
    }
  }

  const prefersHomeStop = !/\b(skip\s+home|without\s+home)\b/i.test(text);

  return {
    eventDelayMinutes,
    eventEndClockLabel: formatTimelineMinutes(22 * 60 + eventDelayMinutes),
    requiredArrivalMinutesFromMidnight,
    requiredArrivalLabel: formatTimelineMinutes(
      requiredArrivalMinutesFromMidnight
    ),
    budgetLimitINR,
    prefersHomeStop,
  };
}
