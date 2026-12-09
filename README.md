# Floodly

During urban street flooding in Southeast Asian cities such as Jakarta, residents already record and share photos and clips of flooded roads, but those posts remain unstructured and rarely reach responders in an actionable form. Floodly is a web application for residents (including non-local speakers), nearby neighbours, and municipal responders: it takes a street photo and optional voice note, filters unsafe or non-flood submissions, estimates water depth and vehicle passability from visual street references, translates voice help requests, and aggregates street-level pins into a shared map and triage queue.

## Status

Prototype built in ~5 hours at JustBuildLah (Google x 65labs, Singapore, 5 Dec 2026). Not production software.

- Live demo (hackathon Cloud Run deployment): https://floodly-386581164219.asia-southeast1.run.app
- Side-by-side 3-user view (`/stage`): https://floodly-386581164219.asia-southeast1.run.app/stage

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
- **No authentication on `/ops`:** The municipal triage console (`/ops`) and reset endpoint (`/api/ops`) have no login or role-based access control; anyone with the URL can view exact coordinates or reset demo state.
- **In-memory storage:** When Firebase environment variables are omitted (or on read-only serverless filesystems), state falls back to an in-memory store (`globalThis.__floodlyMemStore`) and local JSON (`.data/floodly-live.json`), which resets on server restart or across serverless instances.
- **Simulator fallback:** When `GEMINI_API_KEY` is absent, `src/lib/gemini.ts` uses keyword-based heuristics so the UI remains runnable. These do not perform real visual depth estimation or semantic moderation, and every simulated depth result is labelled "SIMULATED — not AI analysis" in the UI. When a key is set and a Gemini call fails, the error is shown instead of a simulated estimate, unless `DEMO_SIMULATION=true`.

## Related work

[PetaBencana.id](https://petabencana.id/) is an established open-source flood mapping platform widely used in Indonesia that ingests citizen reports via social media chatbots and official agency feeds to display flood-zone polygons. Floodly differs in focus and scope: it targets street-segment passability per vehicle class (specifically motorbikes vs. cars) from single user photos, includes cross-language voice SOS for non-local speakers, and provides an in-app moderated peer-to-peer chat rather than social-media bot intake. The two approaches are complementary: Floodly's structured street-depth and passability estimates could feed into regional situational platforms like PetaBencana.id.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000/stage` for the 3-pane demo view (`/`, `/neighbor`, and `/ops`), or `http://localhost:3000` for the community app alone. Environment variables in `.env.local.example` (`GEMINI_API_KEY`, `NEXT_PUBLIC_FIREBASE_*`) are optional; without them the app runs using the local simulator and in-memory store.

## Tech stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Mapping:** Leaflet with OpenStreetMap / CartoDB Voyager tiles
- **AI & Safety:** `@google/genai` (`gemini-4-hydrogen`, `gemini-decision-1`, `gemini-3.8-flash-lite-tts`) with local heuristic fallback
- **State & Sync:** Server-Sent Events (`/api/stream`), `BroadcastChannel`, local JSON / in-memory store, optional Firebase Cloud Firestore

## Credits

Built by [@aurelien-builds](https://github.com/aurelien-builds) at JustBuildLah (Google x 65labs, Singapore, 5 Dec 2026). See [CREDITS.md](CREDITS.md) for demo media, map tile, and related-work attributions.

## Licence

Released under the [MIT License](LICENSE) (Copyright 2026 Aurelien).
