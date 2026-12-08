# Floodly — Street-Level Flood Intelligence & Safe Community Aid

> **Floodly v1.3.0 — 100% Free & Zero-Config!**
> Runs out-of-the-box with **OpenStreetMap / CartoDB (Leaflet)**, **local SSE/BroadcastChannel real-time sync**, and a **Zero-Cost Demo Simulation Fallback** — no API keys, no credit card, and **$0.00 billing risk**.
>
> **Repository:** https://github.com/aurelien-builds/Floodly

### Free Public Hosting for Showcase (Zero Billing Risk)
- **Vercel Hobby Tier (Free):** Deploy directly from `main` with zero environment variables required (uses in-memory + `/tmp/.data` resilient storage and zero-cost demo fallback).
- **Local `npm run dev` + Cloudflare Tunnel (Free):** Run `npm run dev` locally and expose an instant public HTTPS URL for phones & judges via `cloudflared tunnel --url http://localhost:3000`.

---

> **BuildLah Hackathon** · Turning Southeast Asia's social-media flood-photo reflex into verified centimetre-range street passability, multilingual tourist Voice SOS, Gemini Decisions safety-vetted neighbour coordination, and municipal corridor triage.

---

## Core Architecture

| Capability | Technology | Role in Floodly |
| :--- | :--- | :--- |
| **Street-Level Flood & Corridor Map** | **OpenStreetMap / CartoDB Voyager** (`leaflet`) | 100% free, zero-API-key interactive map rendering ~75 m privacy-fuzzed street zones on consumer routes and exact corridor trend intelligence (`RISING` / `STABLE` / `RECEDING`) on Council Command. |
| **SEA Flood Vision & Hydrology** | `gemini-4-hydrogen` *(+ Zero-Cost Demo Fallback)* | Grounds street depth in Southeast Asian anchors (15–20 cm roadside kerbs, scooter footboards, sedan wheels, shophouse steps), separating **Walk / Motorbike / Sedan / Boat-Only** passability. |
| **Upload Safety Gate (Checkpoint 1)** | `gemini-decision-1` *(+ Zero-Cost Demo Fallback)* | Calibrated check for **imminent reporter physical danger** (live wires, fast drains), **privacy fuzzing / PII**, and **non-flood spam/meme blocking**. |
| **Multilingual Tourist Voice SOS & TTS** | `gemini-4-hydrogen` + `gemini-3.8-flash-lite-tts` *(+ Zero-Cost Demo Fallback)* | Transcribes panicked voice notes in any language, translates into English + local regional language, extracts `MEDICAL` / `FOOD_WATER` / `EVACUATION` needs, and speaks calm guidance back. |
| **Neighbour Chat Guard (Checkpoint 2)** | `gemini-decision-1` *(+ Zero-Cost Demo Fallback)* | Keeps community matching open while blocking financial extortion/scams, sensitive ID/bank leaks, and harassment/luring before messages deliver. |
| **Real-Time Multi-User Sync** | **SSE / BroadcastChannel** *(+ optional Firebase Firestore)* | Syncs live across browser tabs, phones, and the widescreen Council Ops dashboard with zero external database required. |

---

## Routes & 1-Laptop Multi-User Live Demo

Each tab uses isolated `sessionStorage` identity so **3 browser tabs on 1 laptop** act as **3 independent live users** simultaneously. The app boots pre-loaded with the **Bangkok 15-Scenario Demo Pack** (Thai, English, and French Voice SOS recordings, real SEA flood imagery across 25 cm–150 cm depths, bilingual aid threads, and live AI X-Ray traces):

- **`/stage` — 3-User Widescreen Stage Presenter** *(Best for Judges & Recording)*
  Embeds Phone 1 (`/`), Phone 2 (`/neighbor`), and Council Ops (`/ops`) side-by-side on one screen for instant live evaluation or single-take hackathon demos.
- **`/` — Unified 5-Tab Community Mobile App** *(Opens on `Report`)*
  Single clean mobile bottom-nav app combining **Report**, **Status**, **Map**, **Help Nearby**, and **Chats**. Snap or pick a Bangkok 15-scenario street flood photo + multilingual Voice SOS, answer a 1-tap anchor check when water is murky, view SEA Motorbike/Car passability + Reporter Life-Safety alerts, export a **1-Tap Verified Social Flood Card**, copy a **1-Tap Regional Civic Brief**, and coordinate in Protected Chat.
- **`/neighbor` — Community Helper (`Help Nearby`)** *(Opens the unified 5-tab app directly on `Help Nearby`)*
  Browse nearby fuzzed street pins & open SOS requests, connect in 1 tap, and coordinate in the **Protected Multilingual Voice & Text Chat** (test sending `"Pay me $50 first"` to watch the safety gate block extortion live).
- **`/ops` — Council Command & Safety X-Ray** *(Widescreen municipal console)*
  Monitor Bangkok street corridor trends (`↑ Rising` / `→ Stable` / `↓ Receding`), dispatch municipal teams, inspect the live **Agent & Decisions X-Ray Drawer**, and click **Reset Demo Map** between video takes.

---

## Quick Start (Zero-Config)

1. Install & start immediately (no `.env.local` required!):
   ```bash
   npm install
   npm run dev
   ```
2. Open `http://localhost:3000/stage` for the 3-user side-by-side presenter (or `http://localhost:3000` for the mobile app).
3. *(Optional)* Copy `.env.local.example` to `.env.local` and add `GEMINI_API_KEY` only if you want live Gemini API inference instead of the built-in zero-cost demo simulator.
