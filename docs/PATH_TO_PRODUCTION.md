# Path to production

What it would take to move Floodly from a hackathon prototype to a pilot in Bangkok. This is a plan, not a description of the current system. Current gaps are listed in the README under Limitations.

## 1. Fit with existing channels

Bangkok already has working reporting channels. Residents report flooding to the Bangkok Metropolitan Administration (BMA) through Traffy Fondue (the city's problem-reporting platform, also on LINE as @TraffyFondue) and the 1555 hotline. The BMA flood prevention centre publishes route warnings for flooded roads, and the Drainage and Sewerage Department handles the response.

A pilot should therefore **add to these channels, not compete with them**:

- **Intake:** keep Floodly's photo and voice analysis, but send each structured report (depth range, passability, hazards, needs, approximate location) to Traffy Fondue or the BMA flood centre in the format they already use.
- **Output:** show the BMA's official route warnings alongside citizen reports, so residents see one picture.
- **Ownership:** the BMA or a partner it designates owns the data and the decision to dispatch. Floodly only structures and prioritises reports.

The first step is a conversation with the BMA and the Traffy Fondue team about whether structured photo reports would help them, and in what format. If they would not use the output, the pilot should not proceed.

## 2. What must change before a pilot

| Area | Prototype today | Needed for a pilot |
| :--- | :--- | :--- |
| Accuracy | Not yet measured on real photos | Evaluation on 200+ real Bangkok flood photos with known depths, reported by day/night and clear/murky water (see [EVALUATION.md](EVALUATION.md)) |
| Verification | Single photo, single model call | Cross-check against nearby reports, official gauges and route warnings; flag lone outliers for human review |
| Accounts and roles | Optional shared password on `/ops` | Individual responder accounts, roles (viewer, dispatcher, admin), audit log of every dispatch and status change |
| Data exposure | Live sync feed includes exact coordinates | Exact coordinates only in authenticated responder APIs; public feed carries approximate locations only |
| Storage | In memory and local disk | Managed database with backups; defined retention period for photos and voice notes |
| Reliability | Single server, no monitoring | Load testing for storm peaks, monitoring and alerting, a fallback to "report received, analysis pending" when the model is unavailable |
| Abuse | Model-based safety check | Rate limits per device, reporting tools, human moderation queue |
| Languages | English, Thai, French demo flows | Test with real Thai voice notes, including regional accents, plus the main languages of migrant workers and visitors |

## 3. Privacy

Flood photos and voice notes can contain faces, number plates, house fronts, health details and the location of vulnerable people. A pilot must comply with Thailand's Personal Data Protection Act (PDPA). In practice:

- Collect only what the response needs. Ask for consent in plain Thai and English at the moment of reporting.
- Treat health information in voice notes (medication, injuries) as sensitive data, visible to responders only.
- Blur faces and number plates before any photo is shown publicly.
- Delete raw photos and audio after a set period (for example 30 days), keeping only the structured report.
- Agree the data-sharing terms with the BMA in writing before launch.

Legal review by someone qualified in Thai data protection law is required; this list is a starting point, not legal advice.

## 4. Cost

Per-report cost is driven by the model calls: one safety check, one depth estimate, and, when there is a voice note, one transcription and translation call plus optional speech output. To estimate it:

1. Measure the input and output tokens of each call on 50 representative reports.
2. Multiply by current published API prices for each model.
3. Add hosting, storage and bandwidth for photos and audio.

Check the estimate against realistic storm-day volumes, which are much higher than daily averages, and set spending limits and alerts before launch.

## 5. How success would be measured

- **Speed:** time from a resident's report to the responder seeing it, compared with the current channel.
- **Usefulness:** share of reports responders mark as actionable; responder feedback after each event.
- **Accuracy:** depth band correct against later verification on site or official gauges.
- **Reach:** reports from residents who would not otherwise report, including non-Thai speakers.
- **Harm:** false alarms, missed urgent cases, privacy complaints. Any serious incident pauses the pilot.

## 6. Phased plan

| Phase | Scope | Exit criteria |
| :--- | :--- | :--- |
| 0. Discovery (4–6 weeks) | Interviews with BMA flood centre staff, Traffy Fondue team, district responders and residents in 2–3 flood-prone districts | Agreement that structured photo reports are wanted, and on the format and channel |
| 1. Offline evaluation (6–8 weeks) | Build a real photo test set with BMA help; fix the gaps in section 2; privacy review | Agreed accuracy threshold met; PDPA review signed off |
| 2. Shadow pilot (one rainy season, 1–2 districts) | Reports analysed and shown to responders alongside existing channels, but not used for dispatch decisions | Responders find reports accurate and useful; no serious incidents |
| 3. Live pilot | Reports feed dispatch in the pilot districts | Success measures in section 5 met; decision on wider roll-out |
