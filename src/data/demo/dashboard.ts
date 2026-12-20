export const DASHBOARD_PREVIEW_DATA = {
  workspaceLabel: "TripReflow Traveller View — Sample Preview",
  upcomingJourney: {
    id: "TRP-2026-884",
    title: "Pune → New Delhi (Winter Conference Trip)",
    dateLabel: "21 Dec 2026",
    departureLabel: "06:15 AM IST",
    arrivalLabel: "04:15 AM (Next day)",
    resilienceScore: 84,
    legsCount: 3,
    statusBadge: "Tracking Active",
  },
  activeTimeline: [
    {
      time: "05:45 AM",
      title: "Auto Ride → Pune Junction",
      detail: "Pickup scheduled • ₹145 est.",
      state: "ready" as const,
    },
    {
      time: "06:15 AM",
      title: "Express 12124 • Pune → Mumbai",
      detail: "Coach C4 • Expected arrival 09:30 AM",
      state: "monitoring" as const,
    },
    {
      time: "09:30 AM",
      title: "Mumbai Station Transfer",
      detail: "20 min platform walk • 40 min extra cushion",
      state: "cushioned" as const,
    },
    {
      time: "10:30 AM",
      title: "Superfast 12951 • Mumbai → New Delhi",
      detail: "Coach B2 • Overnight sleeper journey",
      state: "upcoming" as const,
    },
  ],
  expenses: {
    plannedTotalINR: 3035,
    recoveryReserveINR: 750,
    categories: [
      { label: "Train Tickets", amountINR: 2740, sharePercent: 90 },
      { label: "Local Auto & Cab Rides", amountINR: 295, sharePercent: 10 },
    ],
    tdrNote: "Refund reminder enabled if your train is delayed by more than 3 hours.",
  },
  weatherSnapshot: {
    corridor: "Western Ghats & Northern Plains",
    puneMumbaiStatus: "Light Morning Mist • Clear visibility",
    delhiApproachStatus: "Moderate Winter Fog Expected (02:00–07:30 AM)",
    advisory:
      "Morning arrival in New Delhi could be 25–40 mins slower, but your 09:30 AM check-in still has over 4 hours to spare.",
  },
  standbyAlternatives: [
    {
      title: "Kalyan → Vasai Road Connecting Cab",
      trigger: "Suggested if Train 1 is 32+ mins late",
      deltaCostINR: 640,
    },
    {
      title: "12:45 PM Afternoon Express Backup",
      trigger: "Ready if Mumbai connection is missed",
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
        text: "With a 45-minute delay, you would arrive at Mumbai Central at 10:15 AM and miss the 20-minute transfer for your 10:30 AM train by 5 minutes. Instead, get off early at Kalyan at 09:27 AM and take a ₹640 connecting cab to Vasai Road to catch the same Delhi train at 11:20 AM.",
      },
    ],
  },
} as const;
