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
      "Most travel sites only check single direct tickets and show an empty page whenever two cities don't have a direct train, bus, or flight.",
    tripReflowSolution:
      "Finds practical connected journeys through nearby junctions, metro lines, intercity buses, and flights—comparing true door-to-door travel time and total cost in rupees.",
    exampleCorridor: "Nashik → Thane / Mumbai → Bengaluru",
    beforeMetric: "\"No direct trains available\"",
    afterMetric: "Connected 2-stop rail, coach, or flight options",
  },
  {
    id: "winter-fog-connection",
    number: "02",
    challengeTitle: "Missed connection because of a winter delay",
    traditionalFailure:
      "Travellers check two trains in separate apps without knowing whether platform walking time, winter fog slowdowns, or delayed updates put their transfer at risk.",
    tripReflowSolution:
      "Checks your arrival and onward departure together, shows how fresh the live updates are, warns you in time to act, and suggests earlier station switches when helpful.",
    exampleCorridor: "Pune → Mumbai → New Delhi",
    beforeMetric: "Stuck at the main station after missing Train 2",
    afterMetric: "Early switch at Kalyan catches the same onward train",
  },
  {
    id: "multi-city-commitments",
    number: "03",
    challengeTitle: "Multiple commitments across different cities",
    traditionalFailure:
      "Students and working travellers juggling late-night events, a quick stop at home, sleep, and a strict morning arrival time have to piece together 7–9 rides by hand.",
    tripReflowSolution:
      "Plans around your real life—fitting local autos, suburban trains, overnight rail, sleep time at home, morning metro rides, and your budget into one clear schedule.",
    exampleCorridor: "IIT Bombay (10 PM) → Home → Coditas Pune (08:45 AM)",
    beforeMetric: "Guesswork across apps and lost sleep",
    afterMetric: "Clear 9-step plan with rest & ₹1,500 budget",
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
    category: "Connection Alerts",
    description:
      "Checks your arriving and departing rides together—including platform transfer walking time—so you know right away when a connection gets tight.",
    highlightDetail: "Clear transfer time warnings",
    iconKey: "connection_risk",
  },
  {
    id: "feat-recovery",
    title: "Intelligent Journey Recovery",
    category: "Backup Options",
    description:
      "Finds practical onward trains, buses, metro links, and flights sorted by extra cost and whether they get you there on time.",
    highlightDetail: "Sorted by budget & arrival time",
    iconKey: "journey_recovery",
  },
  {
    id: "feat-decision-window",
    title: "Last Safe Decision Window",
    category: "Right-Time Guidance",
    description:
      "Shows the latest station or time by which you should switch to a backup option—so you neither panic too early nor wait until options run out.",
    highlightDetail: "Clear decide-by times",
    iconKey: "decision_window",
  },
  {
    id: "feat-multihop",
    title: "Multi-Hop Route Discovery",
    category: "Connected Routes",
    description:
      "Links nearby railway junctions, bus stands, and airports when there is no single direct service between two places.",
    highlightDetail: "Smart connections via nearby hubs",
    iconKey: "multihop_discovery",
  },
  {
    id: "feat-rest",
    title: "Smart Rest Optimization",
    category: "Better Schedules",
    description:
      "Protects time for sleep, stopping by home, and getting ready in the morning instead of treating overnight travel like an endurance test.",
    highlightDetail: "Built around rest & real commitments",
    iconKey: "rest_optimization",
  },
  {
    id: "feat-cost",
    title: "Door-to-Door Cost Comparison",
    category: "True Trip Cost",
    description:
      "Counts autos, airport cabs, and metro rides alongside main tickets so you compare what the whole trip actually costs in rupees.",
    highlightDetail: "Full first-to-last-mile INR view",
    iconKey: "door_to_door_cost",
  },
  {
    id: "feat-weather",
    title: "Weather Intelligence",
    category: "Winter Delay Alerts",
    description:
      "Factors winter fog and low-visibility slowdowns into transfer recommendations so tight morning connections don't catch you off guard.",
    highlightDetail: "Extra cushion for foggy mornings",
    iconKey: "weather_fog",
  },
  {
    id: "feat-confidence",
    title: "Data Confidence Engine",
    category: "Update Reliability",
    description:
      "Tells you clearly whether a train's location was updated moments ago or 25+ minutes ago—never presenting stale info as a sure thing.",
    highlightDetail: "Honest live-update indicators",
    iconKey: "data_confidence",
  },
  {
    id: "feat-intermediate",
    title: "Intermediate Station Recovery",
    category: "Early Station Switch",
    description:
      "Checks whether getting off a stop early and taking a connecting cab beats riding into a delayed main terminal and missing your onward train.",
    highlightDetail: "Stay on board vs. switch early",
    iconKey: "intermediate_switch",
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Tell us your journey.",
    description:
      "Enter where you're starting, where you need to be, your arrival deadline, and what matters most—price, speed, fewer changes, or rest.",
    detailBadge: "Places • Deadline • Priorities",
  },
  {
    step: "02",
    title: "Compare connected routes.",
    description:
      "See complete combinations across trains, buses, metro, flights, and local rides with honest door-to-door rupee costs and transfer times.",
    detailBadge: "All Modes • Full Trip Cost",
  },
  {
    step: "03",
    title: "Monitor changing conditions.",
    description:
      "Follow every leg in one connected timeline with winter fog alerts and clear indicators showing how fresh each status update is.",
    detailBadge: "One Timeline • Fog Alerts",
  },
  {
    step: "04",
    title: "Recover when plans change.",
    description:
      "Get clear decide-by guidance and practical alternative connections—including earlier station switches—before your window closes.",
    detailBadge: "Timely Alerts • Backup Routes",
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
      "TripReflow is a connected travel planning and delay-recovery platform built for real door-to-door journeys. Instead of looking at trains, buses, flights, metro, and local rides separately, TripReflow connects them into one plan—and helps you find the best alternative when delays happen.",
  },
  {
    id: "faq-connection-prediction",
    question: "How does connection prediction work?",
    answer:
      "TripReflow compares your expected arrival time on the first ride with your onward departure time, subtracts the minutes needed to change platforms or terminals, and checks whether winter fog or older status updates call for extra breathing room. You always see clear minute-by-minute numbers rather than guesswork.",
  },
  {
    id: "faq-train-delayed",
    question: "What happens when a train is delayed?",
    answer:
      "When a delay shrinks your transfer window or means you will miss your connection, TripReflow highlights how many minutes you have left to decide and compares practical alternatives—such as getting off at an earlier junction to catch a connecting cab, or taking the next available train, bus, or flight.",
  },
  {
    id: "faq-no-direct",
    question: "Can I travel when no direct route exists?",
    answer:
      "Yes—\"No Direct Route Doesn't Mean No Journey\" is at the heart of TripReflow. When two places don't have a single direct service, TripReflow connects nearby junctions, regional bus hubs, metro lines, and flights into one clear trip.",
  },
  {
    id: "faq-modes",
    question: "Does TripReflow support multiple transportation modes?",
    answer:
      "Yes. TripReflow is designed for Indian Railways, suburban local trains, metro networks, state and private intercity buses, domestic flights, cabs, shared taxis, auto-rickshaws, and walking transfers. Right now you can explore these combinations on sample corridors while live operator connections are being rolled out.",
  },
  {
    id: "faq-booking",
    question: "Can TripReflow automatically book tickets?",
    answer:
      "Not yet. TripReflow currently helps you plan connected routes, test delay scenarios, and compare backup options without purchasing tickets on your behalf. Direct links to official booking partners are planned for a future update.",
  },
  {
    id: "faq-data-source",
    question: "Where does transportation information come from?",
    answer:
      "In this public preview, routes, schedules, weather conditions, and fares use clearly marked sample data so you can test every feature right away. Cities without sample routes show a simple 'coming soon' note rather than made-up schedules, while live transport and weather feeds are being connected next.",
  },
  {
    id: "faq-commitments",
    question: "Can I plan around multiple commitments?",
    answer:
      "Yes. TripReflow is built to factor in strict arrival deadlines, stopping by home, getting enough sleep, and sticking to a budget. You can explore a complete 9-step example from IIT Bombay to a morning event in Pune right on this page.",
  },
  {
    id: "faq-privacy",
    question: "How is personal information handled?",
    answer:
      "You can use the entire interactive Guest Demo without creating an account or sharing personal details. Account sign-in will open in our next release, and passwords are never saved in your browser.",
  },
];
