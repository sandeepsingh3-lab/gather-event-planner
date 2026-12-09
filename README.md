# Gather — event planning dashboard

**Chosen challenge vertical: event manager AI.** Gather turns an event brief into a usable, editable planning dashboard. It is built for birthdays, weddings, showers, graduations, dinner parties and corporate gatherings.

## Links

- Live dashboard: https://gather-event-planner-lilac.vercel.app
- Public source: https://github.com/sandeepsingh3-lab/gather-event-planner
- LinkedIn project post: https://www.linkedin.com/feed/update/urn:li:share:7536324450372251648/

## How it works

The user provides an event type, future date, USD budget and guest count. Mastermind creates an event-specific task list and assigns owners. Workhorse drafts a time-based schedule, divides the budget into categories that reconcile to the total, and prepares the checklist. Devil’s Advocate reviews the draft for arithmetic errors, negative allocations, schedule transitions, guest-flow needs and missing essentials; it sends issues back for correction and flags anything it cannot safely correct.

The shipped demo uses small, deterministic in-browser planning rules instead of a remote language model. The three agent roles are visible in the dashboard, while the planning templates make the app work without an account, API key, network request to an AI provider or paid service. The README and interface disclose this limitation.

## Dashboard features

- Responsive Neo-Brutalist dashboard with keyboard focus states, a skip link, labelled inputs, live status messages and reduced-motion support.
- Validation for required fields, past dates, whole guest counts, and positive budget limits.
- Editable schedule times, titles and notes; adjustable budget categories and amounts; editable checklist text, agent owners and completion states.
- Live budget reconciliation and per-guest estimate.
- Adds and removes for schedule, budget and checklist items, with bounded list sizes.
- Session-only plan recovery, one-click plain-text export, and a clear restart action.
- No third-party runtime packages, trackers, user accounts, secrets or remote AI calls.

## Run locally

Serve this directory over HTTP with any static file server. The ES modules run directly in the browser; there is no install or build step.

Run the planner checks with `node --test planner.test.mjs`. The suite covers agent handoff, event-specific tasks, exact-cent allocations, negative-budget repair, and schedule conflicts.

## Project structure

- `index.html` — semantic, accessible page structure
- `styles.css` — responsive interface and visual system
- `app.js` — form validation, workflow state, rendering, session persistence and export
- `planner.mjs` — pure event planning, allocation and review rules
- `planner.test.mjs` — dependency-free unit tests for planner behavior
- `PROMPTS.md` — original brief, agent responsibilities and planning assumptions

## Repository constraints

The source is dependency-free and under 100 KB before Git metadata. Keep the public repository on the single `main` branch and do not commit secrets or generated artifacts.
