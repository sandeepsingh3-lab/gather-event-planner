# Gather — event planning dashboard

**Chosen challenge vertical: event manager AI.** Gather turns an event brief into a usable, editable planning dashboard. It is built for birthdays, weddings, showers, graduations, dinner parties and corporate gatherings.

## Links

- Live dashboard: https://gather-event-planner-lilac.vercel.app
- Public source: https://github.com/sandeepsingh3-lab/gather-event-planner
- LinkedIn project post: https://www.linkedin.com/feed/update/urn:li:share:7536324450372251648/

## How it works

The user provides an event type, future date, USD budget and guest count. Mastermind creates an event-specific task list and assigns owners. Workhorse drafts a time-based schedule, divides the budget into categories that reconcile to the total, and prepares the checklist. Devil’s Advocate reviews the draft for arithmetic errors, negative allocations, schedule transitions, guest-flow needs and missing essentials; it sends issues back for correction and flags anything it cannot safely correct.

The default mode uses deterministic in-browser planning rules, so the app remains useful without an account or network call to an AI provider. Visitors can explicitly opt into live AI planning. In that mode, three separate server-side steps use Google Gemini 3.1 Flash Lite through Vercel AI Gateway: Mastermind assigns tasks, Workhorse creates the schedule, budget and checklist, and Devil’s Advocate reviews and returns a corrected draft. The opt-in notice names the data sent (event type, date, guest count and budget) and says usage charges may apply. On Vercel, the function authenticates with project OIDC; no provider key is stored in source or exposed to the browser.

Every live AI response is constrained to a JSON schema and validated again on the server. Deterministic checks still rebalance budget totals, catch time conflicts and restore missing essentials. If the provider is unavailable or its response is invalid, the app clearly falls back to the local planner. The API route enforces same-origin requests, bounded input, short request windows and response timeouts; it does not persist event briefs.

## Dashboard features

- Responsive Neo-Brutalist dashboard with keyboard focus states, a skip link, labelled inputs, live status messages and reduced-motion support.
- Validation for required fields, past dates, whole guest counts, and positive budget limits.
- Editable schedule times, titles and notes; adjustable budget categories and amounts; editable checklist text, agent owners and completion states.
- Live budget reconciliation and per-guest estimate.
- Adds and removes for schedule, budget and checklist items, with bounded list sizes.
- Session-only plan recovery, one-click plain-text export, and a clear restart action.
- No third-party runtime packages, trackers, user accounts or secrets in the repository. AI mode is optional and runs through a same-origin server endpoint.

## Run locally

Serve this directory over HTTP with any static file server. Local planning runs directly in the browser; the live AI endpoint is available on the deployed Vercel app.

Run the dependency-free planner checks with `node --test *.test.mjs`. The suite covers event validation, agent handoff and response validation, cross-origin rejection, the mocked Gateway workflow, event-specific tasks, exact-cent allocations, negative-budget repair and schedule conflicts.

## Project structure

- `index.html` — semantic, accessible page structure
- `styles.css` — responsive interface and visual system
- `app.js` — form validation, workflow state, rendering, session persistence and export
- `planner.mjs` — pure event planning, allocation and review rules
- `planner-ai.mjs` — AI Gateway schemas, prompt construction and response validation
- `api/plan.mjs` — same-origin Vercel function for the three live AI agent stages
- `planner.test.mjs`, `planner-ai.test.mjs`, `planner-api.test.mjs` — dependency-free planner, AI validation and API tests
- `PROMPTS.md` — original brief, agent responsibilities and planning assumptions

## Repository constraints

The source is dependency-free and currently about 103 KB before Git metadata, well below the competition’s 10 MB limit. Keep the public repository on the single `main` branch and do not commit secrets or generated artifacts.
