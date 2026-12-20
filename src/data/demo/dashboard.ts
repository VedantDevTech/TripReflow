export const DASHBOARD_PREVIEW_DATA = {
  workspaceLabel: "Traveller Command Center — Illustrative Preview",
  upcomingJourney: {
    id: "TRP-2026-884",
    title: "Pune → New Delhi (Winter Conference Trip)",
    dateLabel: "21 Dec 2026",
    departureLabel: "06:15 AM IST",
    arrivalLabel: "04:15 AM (+1d)",
    resilienceScore: 84,
    legsCount: 3,
    statusBadge: "Monitoring Active",
  },
  activeTimeline: [
    {
      time: "05:45 AM",
      title: "Auto Pickup → Pune Junction",
      detail: "First-mile slot scheduled • ₹145 est.",
      state: "ready" as const,
    },
    {
      time: "06:15 AM",
      title: "Express 12124 • PUNE → MMCT",
      detail: "Coach C4 • Scheduled arrival 09:30 AM",
      state: "monitoring" as const,
    },
    {
      time: "09:30 AM",
      title: "Mumbai Interchange Transfer",
      detail: "20m platform walk • +40m net buffer",
      state: "cushioned" as const,
    },
    {
      time: "10:30 AM",
      title: "Superfast 12951 • MMCT → NDLS",
      detail: "Coach B2 • Overnight rest window",
      state: "upcoming" as const,
    },
  ],
  expenses: {
    plannedTotalINR: 3035,
    recoveryReserveINR: 750,
    categories: [
      { label: "Intercity Rail", amountINR: 2740, sharePercent: 90 },
      { label: "First & Last Mile", amountINR: 295, sharePercent: 10 },
    ],
    tdrNote: "Automatic TDR window reminder enabled if upstream delay exceeds 3h.",
  },
  weatherSnapshot: {
    corridor: "Western Ghats & Northern Plains",
    puneMumbaiStatus: "Light Morning Mist • 2,400m visibility",
    delhiApproachStatus: "Moderate Winter Fog Advisory (02:00–07:30 AM)",
    advisory:
      "Morning Delhi arrival may drift +25–40m; your 09:30 AM venue check-in still holds a 4h+ cushion.",
  },
  standbyAlternatives: [
    {
      title: "Kalyan → Vasai Road Cab Bridge",
      trigger: "Triggers if Train 1 delay > 32m",
      deltaCostINR: 640,
    },
    {
      title: "12:45 PM Western Express Backup",
      trigger: "Fallback if Mumbai transfer missed",
      deltaCostINR: 1480,
    },
  ],
  copilotPreview: {
    supportedLocales: ["English", "हिन्दी", "मराठी"],
    messages: [
      {
        role: "user" as const,
        text: "If my morning train from Pune gets delayed by 45 minutes in Lonavala fog, do I lose my Delhi train?",
      },
      {
        role: "assistant" as const,
        text: "A 45-minute delay leaves a 5-minute shortfall at Mumbai Central (arrival 10:15 AM vs 20m transfer for 10:30 AM departure). However, you can alight early at Kalyan at 09:27 AM and take a ₹640 cab to Vasai Road to catch the exact same Delhi train at 11:20 AM.",
      },
    ],
  },
} as const;
