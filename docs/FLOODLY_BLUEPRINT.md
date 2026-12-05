# Floodly — Finalized BuildLah Hackathon Blueprint

> [!IMPORTANT]
> **Locked-In Architecture:**
> - **100% Google Stack:** Google Gemini Multimodal (Vision + Audio + TTS), **Gemini Decisions API**, **Google Maps Platform** (pure Google Maps), and **Firebase Firestore** (real-time multi-tab / multi-device sync).
> - **100% Live Execution:** No canned mock pipeline—demos run live using real flood photos selected from laptop/phone storage + live microphone voice notes, with a discreet `Clear Demo Map` reset inside `/ops` for clean video retakes.
> - **Clean Consumer UI + 1-Laptop Multi-User Support:** Three clean routes (`/` Resident/Tourist, `/neighbor` Helper, `/ops` Council Command) isolated via per-tab `sessionStorage` so 3 browser tabs on 1 laptop act as 3 independent live users simultaneously.

---

## 1. Three-Persona Clean Route Architecture

| Route | Persona | Experience & Capabilities |
| :--- | :--- | :--- |
| **`/`** | **Resident / Stranded Tourist** | Clean, zero-jargon mobile UI. Upload street/doorway photo, record panicked **Voice SOS in any language**, answer 1-tap depth check only if water lacks visual anchors, view **SEA Passability Card** (`Walk` / `Motorbike` / `Sedan` / `Boat Only`) + **Reporter Danger Banner**, generate **1-Tap Verified Social Flood Card**, generate **1-Tap Regional Hotline Brief**, and request open neighbour help. |
| **`/neighbor`** | **Local Neighbour Helper** | Clean mobile community UI. Live Google Maps street pins (privacy-fuzzed to street-block radius), open neighbourhood help feed (`Medical`, `Food/Water`, `Evacuation`, `Translation`), 1-tap connection, and real-time **Protected Multilingual Chat & Voice Bridge** guarded by **Gemini Decisions**. |
| **`/ops`** | **Council Ops & Judge X-Ray** | Widescreen command centre. Real-time Google Maps **Street Corridor Trends** (*Rising / Stable / Receding*), prioritized incident queue, **Gemini Agent & Decisions X-Ray Drawer** (live latency, visual anchors, translations, and blocked upload/chat safety verdicts), plus a discreet `Reset Map` control between video takes. |

*(Optional `/stage` widescreen wrapper can embed `/`, `/neighbor`, and `/ops` side-by-side in device frames for single-screen video recording without altering the clean consumer UIs.)*

---

## 2. Parallel (<3s) Google Gemini & Decisions Pipeline

```mermaid
flowchart LR
    Input["Live Photo + GPS + Optional Foreign Voice SOS"] --> P1["Gemini Vision Agent<br/>(SEA Anchors + Depth cm + Motorbike/Car Tiers)"]
    Input --> P2["Gemini Decisions: Upload Gate<br/>(Reporter Danger + Block Fuzzing + Anti-Spam)"]
    Input --> P3["Gemini Audio Agent<br/>(Multilingual SOS Extract + Native TTS Guidance)"]

    P1 --> Coord["Corridor Coordinator<br/>(Rising / Stable / Receding Trend + Briefs)"]
    P2 --> Coord
    P3 --> Coord

    Coord --> FS["Firebase Firestore<br/>(Real-Time Sync Across /, /neighbor, /ops)"]

    Chat["Live Neighbour Chat / Voice Reply"] --> Gate2["Gemini Decisions: Chat Guard<br/>(Blocks Scams, Extortion, PII Leaks & Harassment)"]
    Gate2 -->|"PASSED + Auto-Translated"| FS
    Gate2 -->|"BLOCKED"| Audit["Blocked Alert + Logged to /ops X-Ray"]
```

### Key SEA & Safety Differentiators
1. **SEA Visual Anchor Grounding (`Gemini Vision`):** Calibrated for Southeast Asian streets—15–20 cm roadside kerbs, scooter/motorbike footboards & wheels (~25–40 cm), sedan bumpers, shophouse steps, and monsoon drains—explicitly separating **Motorbike** passability from **Car** passability, plus a 1-tap fallback if murky water hides anchors.
2. **Upload Safety Gate (`Gemini Decisions` Checkpoint 1):**
   - **Reporter Life-Safety Warning:** Immediately alerts the uploader if the photo shows live electrical hazards, fast currents, or open monsoon drains right in front of them.
   - **Privacy Fuzzing:** Fuzzes public coordinates (~75 m block level) and flags faces/plates for public Social Cards while keeping exact coordinates restricted to `/ops`.
   - **Authenticity Filter:** Blocks memes, non-flood spam, or abusive uploads (logged live in `/ops` X-Ray).
3. **Open Neighbour Matching + Chat Guard (`Gemini Decisions` Checkpoint 2):**
   - Keeps neighbour connections frictionless while vetting every translated message/audio turn in real time to block **extortion/payment demands** (e.g., *"Pay me \$50 first"*), **phishing/scams**, **raw PII leaks**, and **harassment**.
4. **Street Corridor Intelligence:** Groups multiple reports along the same street corridor over time to flag whether floodwaters are **Rising**, **Stable**, or **Receding**.

---

## 3. Environment & Build Sequence

### Required Keys in [`.env.local`](file:///c:/Users/nope/Downloads/Floodly/.env.local)
```bash
GEMINI_API_KEY=...
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=...
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

### Build Steps & GitHub Versioning (`aurelien-builds`)
Every milestone is committed with conventional commits + semantic version tags and pushed to **`aurelien-builds`** on GitHub (with `.env.local` and secrets strictly `.gitignore`d):

1. **`v0.1.0` — Architecture Spine & Scaffolding (`feat: scaffold Next.js PWA, types, and realtime Firestore/local sync`)**
   - Scaffold Next.js (App Router, TypeScript, Tailwind CSS), `.gitignore` (protecting `.env.local`), Firebase Firestore client + automatic zero-crash real-time fallback, and per-tab `sessionStorage` user identity.
2. **`v0.2.0` — Gemini Agents & Decisions Pipeline (`feat: add parallel Gemini Vision, Audio TTS, and Decisions safety gates`)**
   - Build `/api/intake` (`gemini-4-hydrogen` Vision + `gemini-decision-1` Upload Safety Gate + Multilingual Audio SOS + `gemini-3.8-flash-lite-tts` spoken guidance + Street Corridor Trend) and `/api/chat` (Multilingual Translation + `gemini-decision-1` Anti-Scam/PII/Harassment Guard).
3. **`v0.3.0` — Parallel Neon Persona Routes (`feat: build Resident, Neighbor, Council Ops, and Stage UIs`)**
   - **`neon-resident` (`/`):** Clean Resident/Tourist upload, Voice SOS, SEA Motorbike/Car passability card, Reporter Danger Banner, 1-Tap Social Flood Card & Regional Hotline Brief.
   - **`neon-neighbor` (`/neighbor`):** Street map feed, 1-tap open matching, real-time Protected Multilingual Chat & Voice Bridge.
   - **`neon-ops` (`/ops` + `/stage`):** Widescreen Council Corridor Trend Map, Priority Triage Queue, Live Agent & Decisions X-Ray Drawer, `Reset Map` control, and split-screen presenter wrapper.
4. **`v1.0.0` — Integration, Verification & Release Push (`chore(release): v1.0.0 BuildLah Hackathon MVP`)**
   - Carbon integrates all Neon worker slices, runs full TypeScript + `next build` verification, tags `v1.0.0`, and pushes commits + tags to **`github.com/aurelien-builds/Floodly`**.

