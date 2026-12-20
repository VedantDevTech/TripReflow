export interface ProblemStoryItem {
  id: string;
  number: string;
  challengeTitle: string;
  traditionalFailure: string;
  tripReflowSolution: string;
  exampleCorridor: string;
  beforeMetric: string;
  afterMetric: string;
}

export const PROBLEM_SOLUTION_STORIES: ProblemStoryItem[] = [
  {
    id: "no-direct-route",
    number: "01",
    challengeTitle: "No direct transportation available",
    traditionalFailure:
      "Conventional booking portals search single-mode, point-to-point timetables and return an empty screen whenever two cities lack a direct train or flight.",
    tripReflowSolution:
      "Discovers connected multi-hop combinations across nearby regional junctions, metro links, intercity coaches, and rail—ranking options by true door-to-door time and rupee cost.",
    exampleCorridor: "Nashik → Kalyan/Thane Hub → Bengaluru",
    beforeMetric: "\"0 direct trains found\"",
    afterMetric: "Connected 2-hop rail + air or coach itineraries",
  },
  {
    id: "winter-fog-connection",
    number: "02",
    challengeTitle: "Missed connection because of a winter delay",
    traditionalFailure:
      "Passengers track two trains in separate tabs without knowing how platform walk time, fog caution speeds, or stale telemetry affect their real transfer margin.",
    tripReflowSolution:
      "Continuously evaluates Effective Arrival vs. Effective Departure, grades data confidence honestly, alerts before the Last Safe Decision Window, and surfaces intermediate-station intercepts.",
    exampleCorridor: "Pune → Mumbai → New Delhi (Fog Mode)",
    beforeMetric: "Stranded at primary terminal after arrival",
    afterMetric: "Early switch at Kalyan preserves onward journey",
  },
  {
    id: "multi-city-commitments",
    number: "03",
    challengeTitle: "Multiple commitments across different cities",
    traditionalFailure:
      "Students and professionals juggling late-night events, home stops, sleep needs, and strict morning reporting deadlines must stitch 7–9 local and intercity legs manually.",
    tripReflowSolution:
      "Treats sleep blocks, home visits, budget limits, and arrival deadlines as explicit scheduling nodes—optimizing first-mile autos, suburban rail, express trains, buses, and metro.",
    exampleCorridor: "IIT Bombay (10 PM) → Home → Coditas Pune (08:45 AM)",
    beforeMetric: "Manual spreadsheet guesswork & lost sleep",
    afterMetric: "Structured 9-leg plan with rest & ₹1,500 budget cap",
  },
];

export interface SignatureFeatureItem {
  id: string;
  title: string;
  category: string;
  description: string;
  highlightDetail: string;
  iconKey:
    | "connection_risk"
    | "journey_recovery"
    | "decision_window"
    | "multihop_discovery"
    | "rest_optimization"
    | "door_to_door_cost"
    | "weather_fog"
    | "data_confidence"
    | "intermediate_switch";
}

export const SIGNATURE_FEATURES: SignatureFeatureItem[] = [
  {
    id: "feat-connection-intel",
    title: "Predictive Connection Intelligence",
    category: "Risk Engine",
    description:
      "Evaluates both arriving and departing legs together, factoring platform transfer time and upstream drift so you know when a connection turns tight.",
    highlightDetail: "Real-time transfer margin math",
    iconKey: "connection_risk",
  },
  {
    id: "feat-recovery",
    title: "Intelligent Journey Recovery",
    category: "Continuity",
    description:
      "Generates practical onward alternatives across trains, buses, metro, and flights ranked by extra expenditure and arrival deadline impact.",
    highlightDetail: "Budget & deadline aware options",
    iconKey: "journey_recovery",
  },
  {
    id: "feat-decision-window",
    title: "Last Safe Decision Window",
    category: "Timing Clarity",
    description:
      "Identifies the exact station or timestamp before which you need to commit to an alternative route—preventing both panic rebooking and acting too late.",
    highlightDetail: "Actionable cut-off checkpoints",
    iconKey: "decision_window",
  },
  {
    id: "feat-multihop",
    title: "Multi-Hop Route Discovery",
    category: "Network Graph",
    description:
      "Connects intermediate junctions and nearby transit hubs when no direct service exists between your origin and destination.",
    highlightDetail: "Interconnected regional hubs",
    iconKey: "multihop_discovery",
  },
  {
    id: "feat-rest",
    title: "Smart Rest Optimization",
    category: "Human Schedule",
    description:
      "Protects sleep windows, home stops, and preparation buffers alongside transit timetables so overnight journeys remain sustainable.",
    highlightDetail: "Sleep & prep treated as first-class legs",
    iconKey: "rest_optimization",
  },
  {
    id: "feat-cost",
    title: "Door-to-Door Cost Comparison",
    category: "Financial Clarity",
    description:
      "Includes first-mile autos, airport cabs, and metro transfers so you compare true end-to-end expenditure in INR rather than headline ticket fares alone.",
    highlightDetail: "Complete INR spend visibility",
    iconKey: "door_to_door_cost",
  },
  {
    id: "feat-weather",
    title: "Weather Intelligence",
    category: "Winter Fog Mode",
    description:
      "Accounts for winter fog advisories, mist visibility, and seasonal corridor slowdowns when recommending safe interchange cushions.",
    highlightDetail: "Corridor visibility cushions",
    iconKey: "weather_fog",
  },
  {
    id: "feat-confidence",
    title: "Data Confidence Engine",
    category: "Transparent Telemetry",
    description:
      "Distinguishes fresh live updates from stale or incomplete position feeds so uncertain data is never disguised as a guaranteed connection.",
    highlightDetail: "Explicit freshness grading",
    iconKey: "data_confidence",
  },
  {
    id: "feat-intermediate",
    title: "Intermediate Station Recovery",
    category: "Smart Rerouting",
    description:
      "Evaluates whether alighting at an earlier outer junction to cut across corridors beats riding into a delayed terminal and missing your onward train.",
    highlightDetail: "Stay-aboard vs. early-switch analysis",
    iconKey: "intermediate_switch",
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Tell us your journey.",
    description:
      "Enter your origin, destination, arrival deadline, and travel priorities—or describe a multi-stop schedule with rest and budget goals.",
    detailBadge: "Origin • Deadline • Preferences",
  },
  {
    step: "02",
    title: "Compare connected routes.",
    description:
      "Explore multi-hop combinations across trains, buses, metro, flights, and local transfers with transparent door-to-door cost and buffer margins.",
    detailBadge: "Multimodal • Door-to-Door INR",
  },
  {
    step: "03",
    title: "Monitor changing conditions.",
    description:
      "Track connected legs as a single Journey Digital Twin with clear data-confidence indicators and winter fog cushion awareness.",
    detailBadge: "Digital Twin • Freshness Grade",
  },
  {
    step: "04",
    title: "Recover when plans change.",
    description:
      "Receive timely guidance before the Last Safe Decision Window with ranked intermediate-station switches or onward alternatives.",
    detailBadge: "Decision Window • Recovery Routes",
  },
] as const;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const LANDING_FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-what-is",
    question: "What is TripReflow?",
    answer:
      "TripReflow is a multimodal journey planning, schedule optimization, and disruption recovery platform built for Indian and intercity corridors. Instead of treating trains, buses, flights, metro, and local transfers as isolated tickets, TripReflow evaluates your entire door-to-door chain so you can plan resilient connections and adapt when delays occur.",
  },
  {
    id: "faq-connection-prediction",
    question: "How does connection prediction work?",
    answer:
      "TripReflow computes your effective arrival time (scheduled arrival plus upstream delay) against your onward effective departure time (scheduled departure plus onward delay), subtracts required platform transfer duration, and compares the remaining margin against weather and telemetry-freshness safety cushions. We show exact minute arithmetic and data confidence rather than invented probability percentages.",
  },
  {
    id: "faq-train-delayed",
    question: "What happens when a train is delayed?",
    answer:
      "When an upstream delay narrows or breaks your interchange buffer, TripReflow flags the connection status (Tight, High Risk, or Missed), highlights the Last Safe Decision Window, and compares practical recovery paths—such as alighting at an earlier intermediate junction to intercept your corridor or switching to the next available train, bus, or flight.",
  },
  {
    id: "faq-no-direct",
    question: "Can I travel when no direct route exists?",
    answer:
      "Yes—\"No Direct Route Doesn't Mean No Journey\" is a core pillar of TripReflow. Our route architecture connects intermediate railway junctions, satellite urban hubs (like Thane, Kalyan, or Wakad), metro corridors, and mixed transport modes when single-ticket direct services are unavailable.",
  },
  {
    id: "faq-modes",
    question: "Does TripReflow support multiple transportation modes?",
    answer:
      "TripReflow's domain model natively spans Indian Railways, Mumbai suburban locals, urban metro systems, government and private intercity buses, domestic flights, taxis, shared cabs, auto-rickshaws, walking transfers, and personal vehicles. In Phase 1, interactive workflows run on curated demonstration corridors while authorized live provider adapters are prepared for Phase 2.",
  },
  {
    id: "faq-booking",
    question: "Can TripReflow automatically book tickets?",
    answer:
      "No. TripReflow currently focuses on route intelligence, transfer risk evaluation, and recovery planning without executing automated ticket purchases. Direct handoffs to authorized booking partners and official portals are planned for future phases.",
  },
  {
    id: "faq-data-source",
    question: "Where does transportation information come from?",
    answer:
      "In this Phase 1 release, schedules, fares, and recovery alternatives use clearly labeled illustrative demonstration datasets stored locally for interactive evaluation—and unsupported city pairs transparently indicate that live coverage is pending. Our provider layer is architected to connect to authorized transit APIs, GTFS feeds, and Open-Meteo weather data in Phase 2.",
  },
  {
    id: "faq-commitments",
    question: "Can I plan around multiple commitments?",
    answer:
      "Yes. TripReflow models arrival reporting deadlines, intermediate home stops, sleep windows, and rupee budget caps alongside transit legs. You can preview this workflow in our scripted AI Mission Planner showcase, with live Amazon Bedrock natural-language generation scheduled for Phase 3.",
  },
  {
    id: "faq-privacy",
    question: "How is personal information handled?",
    answer:
      "Guest Demo mode works entirely without creating an account or submitting personal data. In Phase 1, authentication screens validate inputs locally and clearly state when Amazon Cognito cloud authentication is not yet configured—passwords are never stored in browser storage or simulated locally.",
  },
];
