# Planning prompts and decision rules

## Original challenge brief

Build a responsive event-planning dashboard. Ask for the event type, date, total budget and number of guests. Have three agents collaborate: Mastermind breaks the event into tasks and assigns owners; Workhorse prepares the schedule, budget split and checklist; Devil’s Advocate checks errors, timing, costs and missing tasks, then returns problems for revision.

## Mastermind — scope and assignment

Given the event type and guest count, create practical preparation tasks, include the event-specific responsibilities, and assign each task to Mastermind or Workhorse. For larger events, include crowd-flow, accessibility, signage and arrival-support tasks. Keep assignments achievable and make the owner visible beside every checklist item.

## Workhorse — plan construction

Create an event-day timeline with realistic setup, arrival, mingling, meal, highlight and wrap-up transitions. Use event-specific labels and start times. Divide the full budget across useful categories, preserve a contingency amount, and make the sum match the user’s budget to the cent. Prepare a checklist covering invitations, venue access, dietary needs, vendors, headcount, run-sheet sharing and a backup plan.

## Devil’s Advocate — review and revision

Check that every allocation is finite and non-negative, the category total equals the stated budget, schedule times are valid and transitions do not overlap, and essential tasks remain present. Check crowd-flow and access preparation when the guest count is large. Correct arithmetic and transition conflicts when the fix is unambiguous, add missing essentials, and clearly flag invalid times or unresolved mismatches for user review.

## Shipped demo behavior

These responsibilities are represented by deterministic JavaScript rules in `planner.mjs` and a visible three-stage workflow in `app.js`. The demo currently does not call a hosted AI model. The fixed rules keep it responsive and usable without secrets or external requests; they are explicit so the output remains predictable and easy to inspect.

## Assumptions

- Budget values are USD and may include cents.
- Dates are interpreted as calendar dates in India Standard Time; event-day schedule labels use a fixed clock display and IST is stated in the interface.
- Planning estimates are starting points, not vendor quotes or reservations.
- Guest counts are whole numbers from 1 through 10,000, and event budgets are limited to $100,000,000 to avoid unsafe or impractical inputs.
- The plan stays in `sessionStorage` for the current browser tab session and is not sent to a server.

