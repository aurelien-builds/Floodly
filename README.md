# Floodly — Street-Level Flood Intelligence & Safe Community Aid

## Live Demo (Google Cloud Run — Singapore `asia-southeast1`)

- **Live Community Mobile App:** [https://floodly-386581164219.asia-southeast1.run.app](https://floodly-386581164219.asia-southeast1.run.app)
- **3-User Stage Presenter (Best for Judges):** [https://floodly-386581164219.asia-southeast1.run.app/stage](https://floodly-386581164219.asia-southeast1.run.app/stage)
- **Council Command & Gemini X-Ray:** [https://floodly-386581164219.asia-southeast1.run.app/ops](https://floodly-386581164219.asia-southeast1.run.app/ops)
- **Community Helper (`Help Nearby`):** [https://floodly-386581164219.asia-southeast1.run.app/neighbor](https://floodly-386581164219.asia-southeast1.run.app/neighbor)

> **BuildLah Hackathon** · Turning Southeast Asia's social-media flood-photo reflex into verified centimetre-range street passability, multilingual tourist Voice SOS, Gemini Decisions safety-vetted neighbour coordination, and municipal corridor triage.

---

## Core Architecture (100% Google Stack)

| Capability | Google Technology | Role in Floodly |
| :--- | :--- | :--- |
| **SEA Flood Vision & Hydrology** | `gemini-4-hydrogen` (`@google/genai` Interactions API) | Grounds street depth in Southeast Asian anchors (15–20 cm roadside kerbs, scooter footboards, sedan wheels, shophouse steps), separating **Walk / Motorbike / Sedan / Boat-Only** passability. |
| **Upload Safety Gate (Checkpoint 1)** | `gemini-decision-1` (`@google/genai` Decisions API `v1beta`) | Single-pass zero-output-token calibrated check for **imminent reporter physical danger** (live wires, fast drains), **privacy fuzzing / PII**, and **non-flood spam/meme blocking**. |
| **Multilingual Tourist Voice SOS & TTS** | `gemini-4-hydrogen` + `gemini-3.8-flash-lite-tts` | Transcribes panicked voice notes in any language, translates into English + local regional language, extracts `MEDICAL` / `FOOD_WATER` / `EVACUATION` needs, and speaks calm guidance back in the speaker's native language. |
| **Neighbour Chat Guard (Checkpoint 2)** | `gemini-decision-1` (`@google/genai` Decisions API `v1beta`) | Keeps community matching open while blocking financial extortion/scams, sensitive ID/bank leaks, and harassment/luring before messages deliver. |
| **Street-Level Flood & Corridor Map** | **Google Maps Platform** (`@vis.gl/react-google-maps` + `AdvancedMarker`) | Renders ~75 m privacy-fuzzed street zones on consumer routes and exact corridor trend intelligence (`RISING` / `STABLE` / `RECEDING`) on Council Command. |
| **Real-Time Multi-User Sync** | **Firebase Cloud Firestore** (`firebase/firestore`) + SSE / BroadcastChannel | Syncs live across phones, browser tabs, and the widescreen Council Ops dashboard. |

---

## Routes & 1-Laptop Multi-User Live Demo

Each tab uses isolated `sessionStorage` identity so **3 browser tabs on 1 laptop** act as **3 independent live users** simultaneously. The app boots pre-loaded with the **Bangkok 15-Scenario Demo Pack** (Thai, English, and French Voice SOS recordings, real SEA flood imagery across 25 cm–150 cm depths, bilingual aid threads, and live Gemini X-Ray traces):

- **`/` — Unified 5-Tab Community Mobile App** *(Opens on `Report`)*
  Single clean mobile bottom-nav app combining **Report**, **Status**, **Map**, **Help Nearby**, and **Chats**. Snap or pick a Bangkok 15-scenario street flood photo + multilingual Voice SOS, answer a 1-tap anchor check when water is murky, view SEA Motorbike/Car passability + Reporter Life-Safety alerts, export a **1-Tap Verified Social Flood Card**, copy a **1-Tap Regional Civic Brief**, and coordinate in Protected Chat.
- **`/neighbor` — Community Helper (`Help Nearby`)** *(Opens the unified 5-tab app directly on `Help Nearby`)*
  Browse nearby fuzzed street pins & open SOS requests, connect in 1 tap, and coordinate in the **Protected Multilingual Voice & Text Chat** (test sending `"Pay me $50 first"` to watch `gemini-decision-1` block extortion live).
- **`/ops` — Council Command & Safety X-Ray** *(Widescreen municipal console)*
  Monitor Bangkok street corridor trends (`↑ Rising` / `→ Stable` / `↓ Receding`), dispatch municipal teams, inspect the live **Gemini Agent & Decisions X-Ray Drawer**, and click **Reset Demo Map** between video takes.
- **`/stage` — 3-User Widescreen Stage Presenter** *(Best for Judges & Recording)*
  Embeds Phone 1 (`/`), Phone 2 (`/neighbor`), and Council Ops (`/ops`) side-by-side on one screen for instant live evaluation or single-take hackathon demos.

---

## Quick Start

1. Copy `.env.local.example` to `.env.local` and configure:
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_*` *(optional for local multi-tab testing; automatically upgrades to Cloud Firestore when set)*
2. Install & start:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000` (or `http://localhost:3000/stage` for side-by-side recording).
