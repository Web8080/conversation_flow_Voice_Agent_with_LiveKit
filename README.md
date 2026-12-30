# Voice Agent with LiveKit

AI receptionist demo that works with no API key. A local retrieval agent answers from a seeded fictional business database, books appointments after explicit confirmation, and speaks through the browser. LiveKit telephony is optional and separate.

**Deploy status: not deployed.** Cloudflare Wrangler was not authenticated on the build machine on 30 December 2026, so no live URL is claimed. `wrangler.toml` is committed. To deploy:

```bash
npx wrangler login
npx wrangler pages deploy web --project-name voice-agent-livekit
```

![Live call, booking panel, and auto-populated contact](screenshots/booked.png)

## Contents

- [Run locally](#run-locally)
- [What works](#what-works)
- [Free and local model design](#free-and-local-model-design)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Booking rules](#booking-rules)
- [Optional LiveKit backend](#optional-livekit-backend)
- [Tests](#tests)
- [Honest limitations](#honest-limitations)
- [Repository layout](#repository-layout)

## Run locally

No install and no keys for the demo:

```bash
npm run serve
# open http://127.0.0.1:8765
```

Try: "What are your opening hours?", "How much is a consultation?", then "I would like to book a consultation tomorrow at 3pm", give a name and phone or email, then say "yes" to confirm. Or click a free slot in Book Appointment.

## What works

- Sidebar sections, all functional: Dashboard, Calls, Calendar, Contacts, Analytics, Settings.
- Calls: simulated live call with animated waveform, timer, live transcript, voice or text input, quick prompts, mute, keypad, hold, and end or new call.
- Book Appointment: next 7 days, real slot state, taken slots disabled, selected slot shown in violet, booked slot marked "Just booked".
- Contact (Auto-populated): fills from the caller details captured in the call, then from the saved contact record.
- Dashboard: metrics, upcoming appointments, and services derived from the database.
- Calendar: 7 day appointment list with cancel, free slot counts, closed Sunday.
- Contacts: search, add, edit, delete.
- Analytics: calls per day, booking outcomes, appointments by service, call intents.
- Settings: business profile, agent name and greeting, voice reply toggle, voice choice, speech rate, demo data reset.
- Persistence: bookings, contacts, call log, and settings in browser localStorage.

## Free and local model design

| Layer | Demo implementation | Cost |
| --- | --- | --- |
| Speech to text | Browser Web Speech API `SpeechRecognition` where available | Free, browser provided |
| Agent | Local rule and retrieval engine in `web/js/agent.js` | Free, offline, deterministic |
| Knowledge | Seeded fictional business database in `web/js/db.js` | Free, in repo |
| Text to speech | Browser `speechSynthesis` | Free, browser provided |
| Hosting | Static files in `web/`, Cloudflare Pages ready | Free tier |
| Telephony | Optional LiveKit backend in `backend/` | Needs your own LiveKit project |

No paid API is called by the demo. There is no OpenAI, Google, or Groq call in `web/`, and no key is requested or stored. The agent answers only from the database. Unknown questions get a fallback that lists what it can help with, instead of an invented answer.

## Architecture

```mermaid
flowchart LR
  Caller[Caller voice or text] --> STT[Browser SpeechRecognition]
  STT --> Agent[Local agent web/js/agent.js]
  Caller --> Agent
  Agent --> DB[(Seeded business DB web/js/db.js)]
  DB --> Agent
  Agent --> UI[Transcript, slots, contact card]
  Agent --> TTS[Browser speechSynthesis]
  DB --> Store[(localStorage)]
  Agent -. optional .-> LK[LiveKit backend in backend/]
  LK -. real calls .-> Phone[Phone or WebRTC]
```

The seeded business is Northgate Dental Studio, a fictional example. Services, prices, hours, staff, policies, FAQs, contacts, appointments, and a call log are generated relative to today in `seedState()`, so slots and analytics always look current. Emails use `example.com` and phone numbers use the 555 range.

## Data model

```dbml
Table business {
  name string
  phone string
  email string
  address string
  hours json
  policies json
}

Table services {
  id string [pk]
  name string
  price int
  durationMin int
  keywords json
  description string
}

Table staff {
  id string [pk]
  name string
  role string
  days string
}

Table contacts {
  id string [pk]
  name string
  phone string
  email string
  status string // New Lead or Patient
  source string
  notes string
  createdAt date
}

Table appointments {
  id string [pk]
  contactId string [ref: > contacts.id]
  serviceId string [ref: > services.id]
  date date
  time string
  status string // booked, completed, cancelled
  source string
}

Table call_log {
  id string [pk]
  date date
  intent string
  outcome string // answered or booked
  durationSec int
}
```

Slot rules: Monday to Friday 9:00 AM to 5:00 PM starts, Saturday morning only, Sunday closed. A slot is taken when a booked appointment exists for that date and time.

## Booking rules

Deny by default:

1. The agent collects service, day, time, name, and phone or email.
2. It reads back a confirmation summary with price and duration.
3. Nothing is written until the caller says yes or confirm.
4. Saying no, or cancel, writes nothing.
5. Taken, past, and closed slots are refused with free alternatives.
6. On confirmation the contact is created or updated, the appointment is saved, the slot becomes taken, and the contact card updates.

## Optional LiveKit backend

`backend/` and `frontend/` hold the earlier LiveKit implementation: a Python agent (`backend/main_stage3.py`) and a Next.js client. It is kept as integration code, not as the demo path. Real phone or WebRTC calls need:

- your own LiveKit project URL, API key, and secret in `backend/.env` (see `.env.example`, never commit real values),
- STT, LLM, and TTS providers for that backend, which may be paid,
- a running agent process joined to a LiveKit room.

The demo labels this state in the UI: "LiveKit not configured, demo works without it".

## Tests

```bash
npm run check   # syntax check for the three demo modules
npm test        # 16 unit tests, node:test, no dependencies
```

Unit tests cover time, date, name, phone, and email parsing, hours, price, service, FAQ, and fallback retrieval, the confirmation gate, declined bookings, seeded slot conflicts, double booking, closed and past slots, contact upsert and search, metrics, analytics, and slot selection.

Browser click-through, desktop and mobile, 28 checks:

```bash
npm install
npm run serve   # in another shell
CHROME_PATH=/path/to/chrome npm run e2e
```

It asks hours and price, books a slot end to end, checks the contact card, reload persistence, contacts search, dashboard, calendar, analytics, settings, call controls, and mobile overflow. Screenshots are written to `screenshots/`.

CI runs the syntax check and unit tests on push and pull request.

## Honest limitations

- Browser speech recognition support varies. Chrome and Edge generally support it, Firefox generally does not. Text input always works, and the UI says when recognition is unavailable.
- Speech recognition in some browsers sends audio to the browser vendor service. The agent logic and database are local, the browser speech service may not be.
- The agent is a deterministic retrieval and booking engine, not a general LLM. It handles the intents in `web/js/agent.js` and falls back honestly outside them.
- The business, staff, contacts, and call log are fictional seed data. Analytics include that seeded log, labelled in the UI.
- Data persists only in one browser localStorage. There is no shared backend, account, or multi user sync in the demo.
- No real phone call happens in the demo. Real telephony needs LiveKit credentials and the optional backend, plus STT, LLM, and TTS providers for that path.
- Confirmation email or SMS is not sent. The agent states where a confirmation would be sent.
- The legacy `backend/` and `frontend/` code was not run end to end in this pass, because it needs LiveKit and provider credentials. The tested path is `web/`.

## Repository layout

| Path | Purpose |
| --- | --- |
| `web/` | Keyless demo. Static HTML, CSS, and ES modules. Deploy this folder. |
| `web/js/db.js` | Seeded fictional business database and retrieval layer. |
| `web/js/agent.js` | Local agent, parsing, booking state machine, confirmation gate. |
| `web/js/app.js` | Dashboard UI, call simulation, speech wiring, persistence. |
| `tests/` | Unit tests and Playwright click-through. |
| `screenshots/` | Desktop and mobile screenshots from the click-through. |
| `backend/` | Optional LiveKit Python agent. Needs your own credentials. |
| `frontend/` | Optional Next.js LiveKit client. |
| `docs/` | Earlier design and setup notes for the LiveKit path. |
| `wrangler.toml` | Cloudflare Pages config, output directory `web`. |
