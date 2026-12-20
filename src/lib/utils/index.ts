import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * Formats an integer rupee amount using Indian numbering conventions (e.g. ₹1,450 or ₹1,25,000).
 */
export function formatINR(amount: number): string {
  return inrFormatter.format(Math.round(amount));
}

/**
 * Formats a duration in minutes into concise human-readable form (e.g. 100 -> "1h 40m", 25 -> "25m").
 */
export function formatDurationMinutes(totalMinutes: number): string {
  const absMinutes = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;
  const sign = totalMinutes < 0 ? "-" : "";

  if (hours === 0) {
    return `${sign}${minutes}m`;
  }
  if (minutes === 0) {
    return `${sign}${hours}h`;
  }
  return `${sign}${hours}h ${minutes}m`;
}

/**
 * Parses an "HH:mm" 24-hour clock string (with optional dayOffset) into total minutes from Day 0 midnight.
 */
export function parseClockToMinutes(time24: string, dayOffset = 0): number {
  const parts = time24.trim().split(":");
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);

  if (
    parts.length !== 2 ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error(`Invalid 24-hour time string: "${time24}"`);
  }

  return dayOffset * 1440 + hours * 60 + minutes;
}

export interface FormattedClockTime {
  time12h: string;
  dayOffset: number;
  dayBadge: string | null;
  fullLabel: string;
}

/**
 * Converts minutes from Day 0 midnight into Indian 12-hour clock format (e.g. "09:30 AM"),
 * accurately preserving midnight rollovers (+1 day, +2 days, or -1 day).
 */
export function formatMinutesFromMidnight(totalMinutes: number): FormattedClockTime {
  const rounded = Math.round(totalMinutes);
  const dayOffset = Math.floor(rounded / 1440);
  const minuteInDay = ((rounded % 1440) + 1440) % 1440;

  const hour24 = Math.floor(minuteInDay / 60);
  const minute = minuteInDay % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const paddedHour = String(hour12).padStart(2, "0");
  const paddedMinute = String(minute).padStart(2, "0");
  const time12h = `${paddedHour}:${paddedMinute} ${period}`;

  let dayBadge: string | null = null;
  if (dayOffset === 1) {
    dayBadge = "+1 day";
  } else if (dayOffset > 1) {
    dayBadge = `+${dayOffset} days`;
  } else if (dayOffset < 0) {
    dayBadge = `${dayOffset}d`;
  }

  return {
    time12h,
    dayOffset,
    dayBadge,
    fullLabel: dayBadge ? `${time12h} (${dayBadge})` : time12h,
  };
}

/**
 * Parses a "YYYY-MM-DD" calendar string into a UTC midnight Date object,
 * avoiding any host-timezone drift across date/year rollovers.
 */
export function parseISODateUTC(dateISO: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!match) {
    throw new Error(`Invalid ISO date string: "${dateISO}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Out-of-range calendar date: "${dateISO}"`);
  }
  return dt;
}

/**
 * Adds integer calendar days to a "YYYY-MM-DD" string safely across month/year boundaries.
 */
export function addCalendarDaysISO(dateISO: string, daysToAdd: number): string {
  const dt = parseISODateUTC(dateISO);
  dt.setUTCDate(dt.getUTCDate() + Math.round(daysToAdd));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Computes (targetDateISO - anchorDateISO) in exact integer calendar days.
 */
export function diffCalendarDaysISO(
  targetDateISO: string,
  anchorDateISO: string
): number {
  const target = parseISODateUTC(targetDateISO);
  const anchor = parseISODateUTC(anchorDateISO);
  return Math.round((target.getTime() - anchor.getTime()) / 86_400_000);
}

/**
 * Returns day of week (0 = Sunday ... 6 = Saturday) for a "YYYY-MM-DD" date.
 */
export function getDayOfWeekISO(dateISO: string): number {
  return parseISODateUTC(dateISO).getUTCDay();
}
