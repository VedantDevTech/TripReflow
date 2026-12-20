import type { DigitalTwinScenario } from "@/types/journey";

export const DIGITAL_TWIN_SCENARIOS: Record<"normal" | "disrupted", DigitalTwinScenario> = {
  normal: {
    id: "normal",
    label: "On time",
    corridorName: "Pune → Mumbai → New Delhi (Connected Journey)",
    resilienceScore: 86,
    resilienceBand: "High Resilience",
    resilienceExplanation:
      "Comfortable 40-minute transfer cushion in Mumbai, plus two earlier stations (Kalyan and Thane) available if your first train slows down.",
    decisionWindowCountdown: "1h 18m left to decide",
    decisionStation: "Before Kalyan Junction (08:42 AM)",
    personalScheduleAdjustment:
      "Your evening check-in and next-morning 10:00 AM New Delhi meeting stay right on schedule.",
    changeHistoryNote:
      "08:10 AM IST — Passed Lonavala on time. Your Mumbai connection has a comfortable 40-minute transfer window.",
    nodes: [
      {
        id: "dt-n1",
        station: "Pune Junction",
        code: "PUNE",
        legLabel: "Train 12124 Departure",
        mode: "indian_railways",
        scheduledTime: "06:15 AM",
        predictedTime: "06:15 AM",
        delayMinutes: 0,
        status: "completed",
        note: "Departed Platform 1 on schedule",
      },
      {
        id: "dt-n2",
        station: "Kalyan Junction",
        code: "KYN",
        legLabel: "Check-in Station",
        mode: "indian_railways",
        scheduledTime: "08:42 AM",
        predictedTime: "08:44 AM",
        delayMinutes: 2,
        status: "active",
        note: "Running 2 mins behind; stay on board toward Mumbai",
      },
      {
        id: "dt-n3",
        station: "Mumbai Central",
        code: "MMCT",
        legLabel: "20 min Platform Change",
        mode: "walking",
        scheduledTime: "09:30 AM",
        predictedTime: "09:32 AM",
        delayMinutes: 2,
        status: "active",
        note: "38 minutes of comfortable transfer time before your 10:30 AM train",
      },
      {
        id: "dt-n4",
        station: "New Delhi",
        code: "NDLS",
        legLabel: "Train 12951 Arrival (Next Day)",
        mode: "indian_railways",
        scheduledTime: "04:15 AM",
        predictedTime: "04:15 AM",
        delayMinutes: 0,
        status: "active",
        note: "Full overnight rest before morning arrival",
      },
    ],
  },
  disrupted: {
    id: "disrupted",
    label: "Fog delay (+55m)",
    corridorName: "Pune → Mumbai → New Delhi (Alternative Connection Active)",
    resilienceScore: 44,
    resilienceBand: "Guarded — Recovery Ready",
    resilienceExplanation:
      "A 55-minute fog delay means you would miss your Mumbai transfer by 15 minutes—so TripReflow guides an early switch at Kalyan.",
    decisionWindowCountdown: "14m left to decide",
    decisionStation: "Get off at Kalyan Junction (09:37 AM)",
    personalScheduleAdjustment:
      "Morning rest is 20 minutes shorter, while your 10:00 AM New Delhi commitment stays protected.",
    changeHistoryNote:
      "09:18 AM IST — Winter fog slowed Train 12124 by 55 mins. Mumbai transfer would miss by 15 mins; connecting cab from Kalyan to Vasai Road recommended.",
    recoveryOption: {
      title: "Recommended Route: Get off at Kalyan → Connecting cab to Vasai Road",
      via: "Catches the same 11:20 AM New Delhi train at its Vasai Road stop",
      extraCostINR: 640,
      arrivalImpact: "Keeps your original 04:15 AM next-day arrival in New Delhi",
    },
    nodes: [
      {
        id: "dt-d1",
        station: "Pune Junction",
        code: "PUNE",
        legLabel: "Train 12124 Departure",
        mode: "indian_railways",
        scheduledTime: "06:15 AM",
        predictedTime: "06:28 AM",
        delayMinutes: 13,
        status: "completed",
        note: "Departed 13 minutes late due to morning mist",
      },
      {
        id: "dt-d2",
        station: "Kalyan Junction (Switch Here)",
        code: "KYN",
        legLabel: "Recommended Switch Point",
        mode: "taxi",
        scheduledTime: "08:42 AM",
        predictedTime: "09:37 AM",
        delayMinutes: 55,
        status: "propagated_delay",
        note: "Leave train here and take a 48-minute connecting cab to Vasai Road",
      },
      {
        id: "dt-d3",
        station: "Mumbai Central (Skipped)",
        code: "MMCT",
        legLabel: "Original Transfer Missed by 15 min",
        mode: "walking",
        scheduledTime: "09:30 AM",
        predictedTime: "10:25 AM",
        delayMinutes: 55,
        status: "at_risk",
        note: "Reaches at 10:25 AM—only 5 mins before 10:30 AM departure (needs 20 mins)",
      },
      {
        id: "dt-d4",
        station: "Vasai Road → New Delhi",
        code: "BSR → NDLS",
        legLabel: "Alternative Boarding",
        mode: "indian_railways",
        scheduledTime: "11:20 AM",
        predictedTime: "11:20 AM",
        delayMinutes: 0,
        status: "recovered",
        note: "Boards your New Delhi train comfortably with 32 minutes to spare",
      },
    ],
  },
};

export interface HeroStationSpot {
  id: "pune" | "kalyan" | "mumbai" | "vasai" | "delhi" | "fog";
  name: string;
  code: string;
  x: number;
  y: number;
  normalTime: string;
  disruptedTime: string;
  normalDetail: string;
  disruptedDetail: string;
}

export const HERO_STATION_SPOTS: HeroStationSpot[] = [
  {
    id: "pune",
    name: "Pune Junction",
    code: "PUNE",
    x: 56,
    y: 174,
    normalTime: "06:15 AM",
    disruptedTime: "06:28 AM (+13m)",
    normalDetail: "Morning Express departs Platform 1 on time.",
    disruptedDetail: "Departs 13 mins late; winter fog builds in the ghats ahead.",
  },
  {
    id: "kalyan",
    name: "Kalyan Junction",
    code: "KYN",
    x: 186,
    y: 158,
    normalTime: "08:42 AM",
    disruptedTime: "09:37 AM (Switch)",
    normalDetail: "Stay on board—your Mumbai connection has 40 mins to spare.",
    disruptedDetail: "Switch here to a 36 km connecting cab (₹640) to reach Vasai Road.",
  },
  {
    id: "mumbai",
    name: "Mumbai Central",
    code: "MMCT",
    x: 264,
    y: 192,
    normalTime: "09:30 AM → 10:30 AM",
    disruptedTime: "10:25 AM (Missed by 15m)",
    normalDetail: "20 min platform walk from Platform 5 to Platform 2 (+40m cushion).",
    disruptedDetail: "Arrives only 5 mins before departure—misses the 20 min transfer.",
  },
  {
    id: "vasai",
    name: "Vasai Road",
    code: "BSR",
    x: 336,
    y: 124,
    normalTime: "11:20 AM (Pass-through)",
    disruptedTime: "11:20 AM (Re-board)",
    normalDetail: "Scheduled outer-Mumbai stop on the New Delhi train.",
    disruptedDetail: "Connecting cab arrives by 10:27 AM—board the same Delhi train with 32m spare.",
  },
  {
    id: "delhi",
    name: "New Delhi",
    code: "NDLS",
    x: 484,
    y: 48,
    normalTime: "04:15 AM (Next day)",
    disruptedTime: "04:15 AM (Protected)",
    normalDetail: "Arrives on schedule the next morning.",
    disruptedDetail: "Original morning arrival preserved despite the 55-minute fog delay.",
  },
];

export const HERO_CORRIDOR_DEMO = {
  badge: "Interactive Journey Demo",
  routeLabel: "Pune → Mumbai → New Delhi",
  normalState: {
    etaLabel: "04:15 AM (Next day)",
    riskBadge: "On time • 40m transfer cushion",
    statusTone: "safe" as const,
    activeSummary: "Train 12124 is running on time; 60m gap covers the 20m Mumbai platform walk.",
    recommendation: "Stay on your planned train and transfer at Mumbai Central (Platform 5 → 2).",
  },
  disruptedState: {
    etaLabel: "04:15 AM (Next day • Saved)",
    riskBadge: "Fog delay +55m • Rerouted",
    statusTone: "rerouted" as const,
    activeSummary: "Winter fog delays arrival to 10:25 AM—you would miss your Mumbai connection by 15 mins.",
    recommendation: "Get off early at Kalyan Jn → take a 36 km connecting cab (₹640) → board at Vasai Road.",
  },
} as const;
