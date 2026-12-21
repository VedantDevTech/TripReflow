# TripReflow — 2 Minute 45 Second Demonstration Script

- **Target Duration:** `2:45` (`165 seconds`)
- **Tone:** Conversational, clear, confident, product-focused
- **URLs Used in Recording:**
  - Production Homepage: `https://tripreflow.vedantai.me` *(or `http://localhost:3001` locally)*
  - Interactive Guest Demo: `https://tripreflow.vedantai.me/demo` *(or `http://localhost:3001/demo` locally)*
- **Honesty Rule:** Every action and statement below corresponds directly to live, working screens in the application.

---

## Pre-Recording Setup Checklist

1. Set browser zoom to `100%` (`1440×900` or `1920×1080`, light theme).
2. Open **Tab 1** at `/` (`Plans Change. Journeys Continue.` hero visible).
3. Open **Tab 2** at `/demo` (**Scenario A: Winter Fog & Missed Connections** loaded in clean reset state).
4. Ensure internet connectivity is active so `/api/weather` fetches live Open-Meteo forecasts.

---

## `0:00 – 0:20` | Problem Statement & Multi-Commitment Travel (`20s`)

### On-Screen Actions
- Start on **Tab 1 (`/`)** showing the **TripReflow** hero headline (*"Plans Change. Journeys Continue."*) and the animated **Pune → Mumbai → New Delhi** Journey Demo card on the right.
- Toggle the hero card pill from **On Time** to **Fog Delay** so the teal **Kalyan → Vasai Road** bypass animates smoothly onto screen.

### Spoken Narration
> "Imagine taking two connecting trains home in winter fog, and your first train starts running late. Most apps treat each ticket separately—so you only learn you missed your onward train after reaching an empty platform.
>
> And when an overnight intercity trip combines an evening event, multiple rail and metro connections, a rest stop at home, and a strict 8:45 AM business appointment under a ₹1,500 budget, a single delay breaks everything. That's why we built **TripReflow**."

---

## `0:20 – 0:50` | Homepage, Editable Mission Planner & Route Discovery (`30s`)

### On-Screen Actions
- Scroll smoothly down **Tab 1 (`/`)** to **Interactive Journey Search (`#journey-search`)**.
- Type `Pune` in **From** to show structured station vs. city suggestions (`Pune Junction`, `Pune Airport`, `Swargate`), select `Pune`, set **To** as `New Delhi`, set **Arrival Deadline** to `12:00`, and click **Find Connected Routes** to show explicit deadline shortfall reporting.
- Scroll briefly to **AI Mission Planner (`#mission-planner`)** showing the editable traveller prompt (*"I have an evening event in Mumbai that ends at 10 PM..."*) and the 9-step Mumbai to Pune itinerary.

### Spoken Narration
> "When no direct service works, TripReflow synthesizes connected routes across trains, metro, buses, flights, and local rides.
>
> Our structured location matcher separates airports, rail junctions, and bus terminals—so searching Pune Airport never silently returns railway departures. And in our AI Mission Planner preview, travellers can edit multi-commitment prompts combining evening events, home rest, and morning meetings."

---

## `0:50 – 1:30` | Scenario A — Winter Fog & Missed Connections (`40s`)

### On-Screen Actions
- Switch to **Tab 2 (`/demo`)** on **Scenario A: Winter Fog & Missed Connections (`Pune → Mumbai → New Delhi`)**.
- Point to the baseline `+40 min` remaining buffer (`09:30 AM` arrival, `10:30 AM` departure, `20 min` platform transfer).
- Drag **Train 1 Delay** slider to **`90 min`**: show status turn red (**Misses by 50 min**), highlight the dynamic **Last Safe Decision Window** (`08:52 AM` cutoff), and point to the **Kalyan → Vasai Road** intermediate cab bypass (`+₹640`).
- Drag **Train 2 Delay** slider to **`120 min`**: show the buffer recover to **`+70 min` Safe Connection** when both trains are delayed, then click **Reset Simulation**, set Train 1 Delay to `90 min`, and click **Select Recovery**.

### Spoken Narration
> "Inside our zero-login **Interactive Guest Demo** at `/demo`, **Scenario A** models winter fog and missed connections. At zero delay, our Mumbai Central transfer has a safe 40-minute buffer.
>
> When winter fog delays Train 1 by 90 minutes, we miss our Delhi train by 50 minutes. TripReflow calculates a dynamic **Last Safe Decision Window** and recommends stepping off early at Kalyan Junction for a ₹640 connecting cab to Vasai Road to catch the same Delhi train downstream. And if Train 2 is also delayed 120 minutes, TripReflow shows a 70-minute safe buffer so you stay aboard."

---

## `1:30 – 2:05` | Scenario B — Smart Journey Simulator (`Mumbai → Pune`) (`35s`)

### On-Screen Actions
- Click **Scenario B: Smart Journey Simulator (`Mumbai → Pune`)** at the top of `/demo`.
- Show the interactive **Leaflet geographical map** plotting **Event Venue, Powai → Kanjurmarg → Thane → Pune Junction → Home → Pune Metro → Kalyani Nagar → Office, Pune**.
- Click preset **Event Delay +90m (12:23 AM Thane)**: show the `12:10 AM` coach marked **Already Departed** (never mutating fixed timetables!) and show the reachable **`01:05 AM` / `02:00 AM`** options plus updated **Available Rest Duration** and **Destination Arrival**.
- Click preset **Tight ₹1,200 Budget**: point to the `₹1,260` recovery option triggering the **Over-Budget Recovery — Explicit Approval Required** gate (`₹60` shortfall).

### Spoken Narration
> "In **Scenario B — Smart Journey Simulator**, we plan an overnight Mumbai to Pune journey from an evening event in Powai to a 9 AM business meeting at an office in Pune, stopping home for rest within ₹1,500.
>
> When an **Event Delay** of 90 minutes puts us at Thane at 12:23 AM, TripReflow keeps scheduled departures strictly immutable—rejecting the 12:10 AM coach as already departed—and recalculates our next reachable departure, **Available Rest Duration**, and wake-up alarm.
>
> Under a ₹1,200 budget, TripReflow never auto-applies a ₹1,260 recovery—warning of the exact ₹60 shortfall until explicitly approved."

---

## `2:05 – 2:25` | Live Weather Intelligence & Recovery Center (`20s`)

### On-Screen Actions
- Click **Full SaaS Dashboard** in the top bar of `/demo`, then click **Weather Intelligence** in the left sidebar.
- Show **live Open-Meteo** current temperature, visibility in kilometres, humidity, hourly forecast chart, and multi-stop corridor weather alignment.
- Click **Recovery Center** in the sidebar to briefly show **Stay Aboard vs. Switch**, **Shared Failure Detection**, and budget/deadline filters.

### Spoken Narration
> "In the full travel workspace, **Weather Intelligence** connects live to the **Open-Meteo API** in `Asia/Kolkata` time—aligning hourly visibility, fog, and wind forecasts with each interchange along your route, while **Recovery Center** compares staying aboard versus switching early and flags shared feeder risks."

---

## `2:25 – 2:45` | AWS Architecture, Engineering Rigor & Closing (`20s`)

### On-Screen Actions
- Click **Dashboard** in the left sidebar to show the complete Traveller Command Center (summary metrics, active Digital Twin, Recharts analytics, and change history).
- Briefly show `/login` and return to the TripReflow hero logo.

### Spoken Narration
> "TripReflow is built with Next.js 15, strict TypeScript, and automated Vitest regression suites—prepared for **AWS EC2** behind Nginx and PM2, with server-side **Amazon Cognito** PKCE authentication and single-table **Amazon DynamoDB** persistence, while clearly separating live weather from labelled demo transit schedules.
>
> With **TripReflow**, plans change—and journeys continue. Thank you!"
