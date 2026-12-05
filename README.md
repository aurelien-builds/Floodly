# Floodly — Street-Level Flood Intelligence & Safe Community Aid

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

Each tab uses isolated `sessionStorage` identity so **3 browser tabs on 1 laptop** act as **3 independent live users** simultaneously:

- **`/` — Resident / Stranded Tourist** *(Clean, zero-jargon mobile UI)*
  Snap or select a street flood photo, speak a foreign-language Voice SOS, answer a 1-tap anchor check if water is murky, view SEA Motorbike/Car passability + Reporter Life-Safety alerts, export a **1-Tap Verified Social Flood Card**, copy a **1-Tap Regional Civic Brief**, and open Protected Chat.
- **`/neighbor` — Nearby Neighbour Helper** *(Clean mobile community UI)*
  View nearby fuzzed street pins & open SOS requests, connect in 1 tap, and coordinate in the **Protected Multilingual Voice & Text Chat** (test sending `"Pay me $50 first"` to watch `gemini-decision-1` block extortion live).
- **`/ops` — Council Command & Safety X-Ray** *(Widescreen municipal console)*
  Monitor street corridor trends (`↑ Rising` / `→ Stable` / `↓ Receding`), dispatch municipal teams, inspect the live **Gemini Agent & Decisions X-Ray Drawer**, and click **Reset Demo Map** between video takes.
- **`/stage` — Widescreen Video Presenter Frame**
  Embeds Phone 1 (`/`), Phone 2 (`/neighbor`), and Council Ops (`/ops`) side-by-side on one screen for seamless single-take hackathon video recording.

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
