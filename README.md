# Floodly

During urban street flooding in Southeast Asian cities such as Bangkok, residents already record and share photos and clips of flooded roads, but those posts remain unstructured and rarely reach responders in an actionable form. Floodly is a web application for residents (including non-local speakers), nearby neighbours, and municipal responders: it takes a street photo and optional voice note, filters unsafe or non-flood submissions, estimates water depth and vehicle passability from visual street references, translates voice help requests, and aggregates street-level pins into a shared map and triage queue.

## Status

Prototype built in ~5 hours at JustBuildLah (Google x 65labs, Singapore, 5 Dec 2026). Not production software.

- Live demo: https://floodly.netlify.app
- Side-by-side 3-user view (`/stage`): https://floodly.netlify.app/stage

## How it works

```mermaid
flowchart LR
    U["Photo + GPS + Optional Voice"] --> G["Safety Gate (gemini-decision-1)"]
    G -->|"Blocked"| R["Reject Upload"]
    G -->|"Allowed / Warned"| V["Depth & Passability (gemini-4-hydrogen)"]
    V --> S["Voice SOS & Translation"]
    S --> T["Triage Map & Corridor Queue (/ops)"]
    T <--> C["Protected Neighbour Chat"]
```

On submission (`/api/intake`), the upload safety gate, visual depth estimator, and voice SOS translator run in parallel. Reports are grouped by street corridor to track whether water depth is rising, stable, or receding across consecutive submissions.

## Key design decisions

- **Safety gate before publishing:** `gemini-decision-1` scores whether an image shows an active flood, flags imminent physical hazards (downed wires, fast currents) to warn the uploader, and blocks non-flood or abusive uploads before they reach the public map.
- **~75 m location fuzzing:** Public routes (`/` and `/neighbor`) offset coordinates deterministically by ~75 m so residents do not expose exact doorways or unit locations, while `/ops` retains exact coordinates for dispatch.
- **Human 1-tap confirmation when confidence is low:** When murky water hides visual scale references (`confidence < 0.58`), the UI prompts the reporter for a single-tap depth estimate (`Ankle`, `Scooter Board`, `Knee / Step`, `Waist+`) rather than presenting an uncalibrated number as fact.
- **Passability per vehicle type:** Southeast Asian streets carry heavy two-wheeler traffic that stalls around 25–30 cm, so assessments separate `pedestrian`, `motorbike`, `sedan`, and `boatOnly` tiers instead of a single binary passable flag.
- **Chat scam guard:** Peer-to-peer aid matching stays open without manual approval, while `/api/chat` runs `gemini-decision-1` on each message to block payment demands, sensitive PII, and coercive language before delivery.

## Evaluation

### Depth estimation accuracy

Benchmarking against ground-truth water-level measurements has not yet been run. Planned methodology, visual anchor error bounds, and test-set results will be recorded in [docs/EVALUATION.md](docs/EVALUATION.md).

## Limitations and known risks

- **AI-generated test images:** The pre-loaded 15-scenario demo pack in `public/demo-scenarios/` uses synthetic flood images and synthetic TTS audio clips rather than field-captured sensor data.
- **Small test set:** Depth prompts and safety thresholds were tuned against a small set of hackathon test cases and have not been validated across diverse lighting, night, or camera angles.
- **Responder console access:** `/ops` and `/api/ops` (dispatch status, seed and reset) are password-protected with HTTP Basic auth when `OPS_PASSWORD` is set; without it they are open, which suits local demos only. There are no user accounts or roles, and the live sync feed (`/api/sync`, `/api/stream`) is not protected, so exact report coordinates can still be read from it.
- **In-memory storage:** When Firebase environment variables are omitted (or on read-only serverless filesystems), state falls back to an in-memory store (`globalThis.__floodlyMemStore`) and local JSON (`.data/floodly-live.json`), which resets on server restart or across serverless instances.
- **Simulator fallback:** When `GEMINI_API_KEY` is absent, `src/lib/gemini.ts` uses keyword-based heuristics so the UI remains runnable. These do not perform real visual depth estimation or semantic moderation, and every simulated depth result is labelled "SIMULATED — not AI analysis" in the UI. When a key is set and a Gemini call fails, the error is shown instead of a simulated estimate, unless `DEMO_SIMULATION=true`.

## Related work

In Bangkok, residents already report flooding to the Bangkok Metropolitan Administration (BMA) through [Traffy Fondue](https://www.traffy.in.th/), the city's problem-reporting platform (also on LINE as @TraffyFondue), and the 1555 hotline, and the BMA flood prevention centre publishes route warnings for flooded roads. In Indonesia, [PetaBencana.id](https://petabencana.id/) maps citizen flood reports collected through social-media chatbots. Floodly differs in focus: it estimates street-level passability per vehicle class (motorbikes vs. cars) from a single photo, translates voice requests from non-local speakers, and offers a moderated neighbour chat. These approaches are complementary: a realistic deployment would send Floodly's structured reports into an existing channel such as Traffy Fondue rather than run a separate reporting system (see [docs/PATH_TO_PRODUCTION.md](docs/PATH_TO_PRODUCTION.md)).

## Other cities

Bangkok is the demo city, not a limit of the design. Nothing in the pipeline is specific to Bangkok, and setting Floodly up for another city is mostly configuration:

- **Emergency contacts by country** are chosen from the report's GPS position. Presets exist today for Singapore, Malaysia, Indonesia, Thailand and the Philippines, with a regional fallback elsewhere. A new country needs one entry in `src/lib/sea-regimes.ts` (agency, emergency number, map bounds).
- **Languages** are handled by Gemini, so residents and visitors can report in their own language without per-language setup.
- **Map** uses OpenStreetMap, which covers cities worldwide. The default centre is set in `src/components/FloodGoogleMap.tsx`.
- **Depth references** (kerbs, scooter footboards, car wheels) are tuned to Southeast Asian streets. Cities with different street furniture or vehicles would need the reference list in the depth prompt (`src/lib/gemini.ts`) adjusted and re-evaluated.
- **Demo data** (`src/lib/demo-scenarios.ts`) would be replaced with a local scenario.
- **Local partners** matter more than code: each city needs its own reporting channel and responders to connect to (see [docs/USE_CASES.md](docs/USE_CASES.md)).

So far Floodly has only been run with the Bangkok demo data.

## Use cases and potential partnerships

Floodly is built for short, fast-changing street flooding after heavy rain, when official sources cover main roads but not individual side streets. [docs/USE_CASES.md](docs/USE_CASES.md) describes when it is useful, who benefits, and potential integrations with city and smart-city programmes, emergency services, ride-hailing and food delivery platforms (rider routing and safety), tourism and visitor safety (stranded tourists asking for help in their own language), community networks, and Google's crisis and mapping tools (Google Flood Hub, Waze for Cities, SOS Alerts). None of these are current partnerships.

## Path to production

[docs/PATH_TO_PRODUCTION.md](docs/PATH_TO_PRODUCTION.md) sets out what a pilot with the Bangkok Metropolitan Administration would require: integration with existing reporting channels such as Traffy Fondue, evaluation on real photos, accounts and audit logs, privacy under Thailand's PDPA, cost estimation, success measures and a phased plan.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000/stage` for the 3-pane demo view (`/`, `/neighbor`, and `/ops`), or `http://localhost:3000` for the community app alone. Environment variables in `.env.local.example` (`GEMINI_API_KEY`, `NEXT_PUBLIC_FIREBASE_*`) are optional; without them the app runs using the local simulator and in-memory store.

## Tech stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Mapping:** Leaflet with standard OpenStreetMap tiles
- **AI & Safety:** `@google/genai` (`gemini-4-hydrogen`, `gemini-decision-1`, `gemini-3.8-flash-lite-tts`) with local heuristic fallback
- **State & Sync:** Server-Sent Events (`/api/stream`), `BroadcastChannel`, local JSON / in-memory store, optional Firebase Cloud Firestore

## Credits

Built by [@aurelien-builds](https://github.com/aurelien-builds) at JustBuildLah (Google x 65labs, Singapore, 5 Dec 2026). See [CREDITS.md](CREDITS.md) for demo media, map tile, and related-work attributions.

## Licence

Released under the [MIT License](LICENSE) (Copyright 2026 Aurelien).
