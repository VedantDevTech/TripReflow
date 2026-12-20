# TripReflow — 2 Minute 45 Second Hackathon Demonstration Script

- **Target Duration:** `2:45` (`165 seconds`)
- **Tone:** Conversational, clear, confident, founder-led, zero buzzword fluff
- **URLs Used in Recording:**
  - Production Homepage: `https://tripreflow.vedantai.me` *(or `http://localhost:3001` before DNS/EC2 cutover)*
  - Guest Judge Workspace: `https://tripreflow.vedantai.me/demo` *(or `http://localhost:3001/demo`)*
- **Honesty Rule:** Every single action and claim below corresponds to a real, working screen in the repository.

---

## Pre-Recording Setup Checklist (30 seconds before hitting Record)

1. Set browser zoom to `100%` (`1440×900` or `1920×1080`, light theme).
2. Open **Tab 1** at `/` (`Plans Change. Journeys Continue.` hero visible).
3. Open **Tab 2** at `/demo` (Scenario A — Official Fog Mode loaded in clean reset state).
4. Ensure internet connection is active so `/api/weather` fetches live Open-Meteo telemetry.

---

## `0:00 – 0:20` | Problem Statement & December 18 Founder Story (`20s`)

### On-Screen Actions
- Start on **Tab 1 (`/`)** showing the **TripReflow** hero headline (*"Plans Change. Journeys Continue."*) and the animated **Pune → Mumbai → New Delhi** Journey Demo card on the right.
- Toggle the hero card pill from **On Time** to **Fog Delay** so the teal **Kalyan → Vasai Road** bypass animates smoothly onto screen.

### Spoken Narration
> "Imagine taking two connecting trains home in winter fog, and your first train starts running late. Most apps treat each ticket separately—so you only find out you missed your onward train after reaching an empty platform.
>
> On December 18, after attending IIT Bombay Techfest's EDM night ending at 10 PM, I needed nine connected rides—local train, overnight express, auto home for sleep, PMPML bus, and Pune Metro—to reach Google's Gemini Sprint at Coditas, Pune by 8:45 AM under ₹1,500. One delay breaks everything. That's why we built **TripReflow**."

---

## `0:20 – 0:50` | Homepage & Interconnected Route Discovery (`30s`)

### On-Screen Actions
- Scroll smoothly down **Tab 1 (`/`)** to **Interactive Journey Search (`#journey-search`)**.
- Type `Pune` in **From** to show structured station vs. city suggestions (`Pune Junction`, `Pune Airport`, `Swargate`), select `Pune`, set **To** as `New Delhi`, set **Arrival Deadline** to `12:00`, and click **Find Connected Routes** to show how TripReflow explicitly flags infeasible deadlines instead of silently returning late routes.
- Clear the deadline (or set `23:59`) and briefly scroll past **Multimodal Comparison** (`Train + Train`, `Cab + Flight + Cab`) showing door-to-door rupee totals and transfer margins.

### Spoken Narration
> "When no direct service works, TripReflow synthesizes connected routes across trains, metro, buses, flights, and local cabs.
>
> Our structured location matcher distinguishes airports, rail junctions, and bus terminals—so searching Pune Airport never silently returns railway departures. And if you set a strict arrival deadline that no route can meet, TripReflow tells you the exact shortfall in minutes instead of showing misleading results."

---

## `0:50 – 1:30` | Official Fog Mode & Dynamic Recovery (`40s`)

### On-Screen Actions
- Switch to **Tab 2 (`/demo`)** on **Scenario A — Official Fog Mode (`Pune → Mumbai Central → New Delhi`)**.
- Point to the baseline `+40 min` remaining buffer (`09:30 AM` arrival, `10:30 AM` departure, `20 min` platform transfer).
- Drag **First Train Delay** slider to **`90 min`**: show status turn red (**Missed by 50 minutes**) and highlight the dynamic **Last Safe Decision Window** (`08:52 AM` cutoff) and the **Kalyan → Vasai Road** intermediate cab bypass (`+₹640`).
- Drag **Second Train Delay** slider to **`120 min`**: show the buffer recover to **`+70 min` Safe Connection** when both trains are delayed by corridor fog, then click **Reset** and set First Train Delay back to `90 min` to click **Select Recovery** on the Kalyan bypass.

### Spoken Narration
> "Inside our zero-login Guest Demo at `/demo`, here is the official **Fog Mode** problem. At zero delay, our Mumbai Central transfer has a safe 40-minute buffer.
>
> Watch what happens when winter fog delays Train 1 by 90 minutes: we miss our Delhi train by 50 minutes. Instead of a fixed timer, TripReflow computes a dynamic **Last Safe Decision Window** and finds an early switch—get off at Kalyan Junction and take a ₹640 cab to Vasai Road to catch the very same Delhi train downstream. And if Train 2 is also delayed 120 minutes, TripReflow recalculates a 70-minute safe buffer so you don't waste money switching unnecessarily."

---

## `1:30 – 2:05` | IIT Bombay to Google Hackathon, Sleep & Budget Protection (`35s`)

### On-Screen Actions
- Click **Scenario B — IIT Bombay → Coditas Hackathon** at the top of `/demo`.
- Show the interactive **Leaflet geographical map** plotting all 9 stops from **IIT Bombay** through **Kanjurmarg**, **Thane**, **Pune Junction**, **Home**, **Pune Metro**, and **Coditas**.
- Click preset **EDM +90m**: point to Thane arrival (`12:23 AM`), show the `12:10 AM` bus marked **Already Departed** (never mutating fixed timetables!), and show the feasible **`12:45 AM` Shivneri bus** plus updated **Home Sleep Duration** and **Wake-Up Alarm**.
- Adjust the **Budget Limit** slider down to **`₹1,200`**: click a `₹1,260` recovery option to demonstrate the **Budget Protection Gate** warning of the exact `₹60` shortfall and requiring explicit approval before applying.

### Spoken Narration
> "Switching to **Scenario B**, here is that real nine-leg IIT Bombay to Coditas Pune mission on an interactive geographical map.
>
> When the EDM night runs 90 minutes late, we reach Thane at 12:23 AM. TripReflow keeps scheduled departures strictly immutable—rejecting the 12:10 AM bus as already departed—and moves us to the 12:45 AM bus while recalculating our exact home sleep window and morning wake-up alarm.
>
> And if our budget is ₹1,200 while a recovery costs ₹1,260, TripReflow never auto-applies an over-budget plan—it warns us of the exact ₹60 shortfall and asks for explicit approval."

---

## `2:05 – 2:25` | Live Weather Intelligence & Recovery Center (`20s`)

### On-Screen Actions
- Click **Full SaaS Dashboard** in the top bar of `/demo`, then click **Weather Intelligence** in the left sidebar.
- Show **live Open-Meteo** current temperature, visibility in kilometres, humidity, hourly forecast chart, corridor comparison (`Pune` vs `Mumbai` vs `New Delhi`), and transparent winter fog advisory badge.
- Click **Recovery Center** in the sidebar to briefly show **Stay Aboard vs. Switch**, **Shared Feeder Failure Detection**, and filter pills (`Within Budget`, `Independent`).

### Spoken Narration
> "In the full SaaS workspace, **Weather Intelligence** connects live to the **Open-Meteo API** in `Asia/Kolkata` time—aligning hourly visibility, fog, and wind forecasts with each interchange along your route.
>
> Meanwhile, our **Recovery Center** compares staying aboard versus switching early and flags backup routes that share the same delayed feeder train."

---

## `2:25 – 2:45` | AWS Architecture, Engineering Learnings & Closing (`20s`)

### On-Screen Actions
- Click **Dashboard** in the left sidebar to show the complete Traveller Command Center (summary metrics, active Digital Twin, Recharts analytics, and audit history).
- Briefly show `/login` (with its honest cloud setup pill and **Continue with Guest Demo** button) and return to the TripReflow hero logo.

### Spoken Narration
> "TripReflow is built with Next.js 15, strict TypeScript, and 64 automated Vitest regression tests—deployed on **AWS EC2** behind Nginx and PM2, with server-side **Amazon Cognito** PKCE authentication and single-table **Amazon DynamoDB** persistence ready for cloud scale, while clearly separating live weather from labelled demo transit schedules.
>
> With **TripReflow**, plans can change—and your journey still continues. Thank you!"
