# Use cases and potential partnerships

When Floodly is useful, who it serves, and how it could connect to systems that already exist. The integrations below are **potential**: none of them is a current partnership.

## When it is useful

Floodly is built for **short, local, fast-changing street flooding**: the hours after a heavy downpour when drains overflow and some streets fill while the next one stays dry. In those hours:

- official sources (gauges, river levels, route warnings) cover main roads and waterways but rarely individual side streets (*soi*) or alleys;
- residents are already filming and posting, but the posts are scattered across apps and carry no structured depth or location;
- the most exposed people are those on foot or on motorbikes, for whom the difference between 20 cm and 40 cm of water decides whether a trip is possible.

It is **not** meant for large river floods that last weeks, where official monitoring and evacuation systems lead, or as a replacement for emergency numbers.

## Who benefits

| User | Situation | What Floodly gives them |
| :--- | :--- | :--- |
| Resident | Their street is flooding; they need to know whether to go out, move a vehicle or ask for help | Depth estimate, passability by vehicle, safety guidance in their language, a way to ask neighbours for help |
| Neighbour or volunteer | Willing to help nearby but does not know who needs what | Nearby requests with needs (medical, food and water, evacuation, translation) and a moderated chat |
| Visitor or non-local speaker | Does not speak the local language and does not know local emergency numbers | Voice request in their own language, translated for responders and neighbours |
| City responder | Needs to decide where to send pumps, boats or crews first | Reports ranked by urgency and grouped by street, with trend (rising, stable, receding) |
| Driver or rider | Needs to know which streets their vehicle can pass now | Passability per vehicle class for each reported street |

## Potential integrations

### 1. City and smart-city programmes

**Who:** city flood centres, drainage departments and smart-city dashboards. In Bangkok: the Bangkok Metropolitan Administration (BMA) and its Traffy Fondue reporting platform.

**What Floodly could provide:** structured street reports (depth range, passability, hazards, needs, approximate location, photo) in a standard format, so they can flow into existing case management instead of arriving as free-text messages.

**What the city could provide:** official route warnings and gauge readings shown alongside citizen reports, and confirmation when a street has been cleared.

**Why it matters:** cities get street-level coverage between official sensors without building a new app, and residents keep using the channel they already know.

### 2. Emergency services

**Who:** disaster prevention agencies, emergency medical services and rescue volunteers. In Thailand, for example, the 1784 disaster hotline and 1669 emergency medical service.

**What Floodly could provide:** urgent reports pre-sorted by severity, with needs, the reporter's language and exact location (visible to responders only), ready to hand over to existing dispatch.

**Design rule:** Floodly never replaces calling an emergency number. Life-threatening reports always show the relevant hotline to the reporter.

### 3. Ride-hailing and food delivery platforms

**Who:** platforms whose drivers and riders, many on motorbikes, are on the road during storms.

**What Floodly could provide:**

- **Routing:** street-level passability by vehicle class (motorbike, car), so routes avoid streets riders cannot safely pass.
- **Rider safety:** alerts when an assigned pickup or drop-off is on a street reported as impassable for the rider's vehicle, and a way to pause or reassign the job.
- **Customer expectations:** realistic delivery times for orders into flooded areas.

**What the platform could provide:** riders are a large, already-moving source of street observations. With consent, a one-tap "flooded here" report from the rider app, with a photo, would add coverage exactly where people travel.

**Why it matters:** fewer riders stranded or injured, fewer failed deliveries, and better data for everyone.

### 4. Tourists and visitors stranded abroad

**Who it helps:** visitors caught by a flood in a country whose language they do not speak, who do not know the local emergency numbers, and whose hotel or guesthouse may be cut off. Bangkok and other Southeast Asian cities receive millions of visitors during the rainy season.

**What Floodly already does for them:** a visitor records a voice request in their own language (the demo includes English and French tourists). Floodly transcribes it, translates it for local responders and neighbours, extracts the need (medical, evacuation, translation), and replies with spoken guidance in the visitor's language, including which local hotline applies.

**Potential partners:**

- **Tourist police and tourism authorities** (in Thailand, the 1155 tourist police hotline and the Tourism Authority of Thailand): receive translated, structured requests instead of hard-to-understand calls.
- **Hotels, guesthouses and hostels:** share a QR code to Floodly at check-in during the rainy season, and see requests from their own guests.
- **Embassies and consulates:** a view of where their nationals are asking for help during a major flood.
- **Travel insurers and booking platforms:** point policyholders and travellers to Floodly in flood alerts, and receive a structured record of the incident for assistance and claims.

**Design rule:** location and health details from visitors are shared only with responders, and with partners only where the visitor has agreed.

### 5. Community and resident networks

**Who:** neighbourhood groups, condominium management, local volunteer networks.

**What Floodly could provide:** a shared view of the immediate area and a moderated way to match requests for help with people nearby, with payment demands, ID requests and harassment blocked before delivery.

### 6. Google crisis and mapping tools

Google already runs tools that cover parts of this problem. Floodly's value would be the missing layer between them: confirmed, street-level conditions reported by people on the ground.

- **Google Flood Hub: before the flood.** Flood Hub now publishes AI forecasts of urban flash floods up to 24 hours ahead, alongside its riverine forecasts. The urban forecasts work on a grid of about 20 km × 20 km, so they say *which part of a city* is at risk, not *which street* is flooded. Floodly could show the Flood Hub risk level for the area, and its reports could confirm, street by street, where flooding actually happened. Flood Hub's urban model was trained on Groundsource, a dataset Google built with Gemini from historical news reports, so structured citizen reports are the kind of ground-truth data this research relies on.
- **Waze for Cities: during the flood, for drivers.** Waze for Cities is a free, two-way data exchange between Waze and public agencies. Partners can push road closures through a data feed (CIFS, the Closure and Incident Feed Specification), and those closures reach drivers on Waze and Google Maps. A city partner could turn streets that Floodly reports as impassable, once verified, into closures in that feed. Waze for Cities is open to authorities, not to apps, so this would run through a city partner such as the BMA.
- **SOS Alerts (Google Crisis Response): during the flood, for everyone.** SOS Alerts on Google Search and Maps surface information from official sources during a crisis. Floodly would not publish to them directly; it could give the authorities who feed them street-level detail to include.

These are potential integrations. None of them is a current partnership, and each would depend on the agreement of the city or agency involved.

## How a partnership would be tested

1. **Start with one question per partner.** For a city: would structured photo reports speed up triage? For a delivery platform: would street passability reduce stranded riders?
2. **Run in shadow mode first.** Floodly's output is shown next to existing tools for one rainy season, without changing decisions.
3. **Measure against today's process:** time to first response, share of reports judged actionable, failed trips or deliveries in flooded areas.
4. **Agree data terms before launch:** what is shared, with whom, for how long, and under Thailand's Personal Data Protection Act.

See [PATH_TO_PRODUCTION.md](PATH_TO_PRODUCTION.md) for the full pilot plan.
