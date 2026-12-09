# Gather

**A little help for your big day.** Gather turns four event details into an editable schedule, budget split, and checklist. Three planning agents each have a clear role: Mastermind breaks down the work, Workhorse drafts the plan, and Devil's Advocate checks totals, timing, and key tasks.

## Demo

Live app: https://gather-event-planner-lilac.vercel.app

## Run it

Serve this folder over HTTP with any static file server, then open its local address. The ES modules need an HTTP origin; there is no install, build step, account, or API key.

## How the agents work

This competition demo uses deterministic, in-browser planning templates rather than a hosted language model. It remains usable without API keys, and event data stays in the current browser session. The workflow animation makes each agent's responsibility visible. Checklist tasks show their assigned owner. Event-day times are displayed in IST.

1. **Mastermind** scopes the event into manageable planning areas.
2. **Workhorse** builds a time-based schedule, allocates the full budget, and prepares a tailored checklist.
3. **Devil's Advocate** reviews the plan, flags a budget mismatch, and checks for timing and common missing tasks.

You can edit the event details, schedule, categories, amounts, and checklist, mark tasks complete, add items, and download a plain-text copy of the plan.

## Prompts used

See PROMPTS.md for the original build brief and the planning-agent instructions represented in this demo.

## Competition submission checklist

- [x] Public deployed app URL: https://gather-event-planner-lilac.vercel.app
- [x] Public GitHub repository: https://github.com/sandeepsingh3-lab/gather-event-planner
- [ ] Public LinkedIn project post tagging Syntax Squad and Hack2skill, with the repository link (awaiting publication)
- [ ] Confirm public access, under 10 MB, one branch, and submit before the event deadline

The app source and this README are intentionally lightweight and contain no secrets.

## Checks

Run the dependency-free planner unit tests with Node.js: node --test planner.test.mjs. The suite covers event-specific plans, balanced budget allocations, reviewer corrections, and schedule ordering.
