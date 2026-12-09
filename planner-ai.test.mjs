import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAssignments,
  normalizeReview,
  normalizeWorkhorse,
  validateEventBrief
} from "./planner-ai.mjs";

const today = new Date("2026-12-09T06:30:00.000Z");
const brief = { type: "Birthday", date: "2027-02-07", guests: 40, budget: 4000 };
const assignments = [
  { text: "Send invitations and manage the guest list", owner: "Mastermind" },
  { text: "Confirm accessible venue and event-day contact", owner: "Mastermind" },
  { text: "Collect dietary needs and confirm catering", owner: "Workhorse" },
  { text: "Book vendors and confirm arrival times", owner: "Workhorse" },
  { text: "Prepare supplies and seating", owner: "Workhorse" },
  { text: "Confirm final headcount and share the run sheet", owner: "Mastermind" },
  { text: "Pack a day-of kit and backup plan", owner: "Workhorse" }
];
const workhorse = {
  schedule: [
    { time: "11:00 AM", title: "Doors & final setup", description: "Check the room", durationMins: 20 },
    { time: "11:30 AM", title: "Guests arrive", description: "Welcome everyone", durationMins: 50 },
    { time: "12:35 PM", title: "Mingle & photos", description: "Leave time to connect", durationMins: 45 },
    { time: "1:35 PM", title: "Meal service", description: "Serve the meal", durationMins: 65 }
  ],
  budget: [{ name: "Venue", amount: 800 }, { name: "Food", amount: 2_000 }, { name: "Contingency", amount: 1_200 }],
  checklist: assignments.map(task => ({ ...task, checked: false })),
  summary: "A relaxed birthday plan with practical setup time."
};

test("event validation allows only bounded, future, typed briefs", () => {
  assert.deepEqual(validateEventBrief({ ...brief, ignored: "not forwarded" }, today), brief);
  assert.throws(() => validateEventBrief({ ...brief, type: "<script>" }, today), /event type/);
  assert.throws(() => validateEventBrief({ ...brief, date: "2026-12-08" }, today), /future date/);
  assert.throws(() => validateEventBrief({ ...brief, guests: "40" }, today), /must be numbers/);
  assert.throws(() => validateEventBrief({ ...brief, budget: 0 }, today), /Budget must/);
});

test("Mastermind response rejects duplicate work and unexpected owners", () => {
  assert.equal(normalizeAssignments({ assignments }).length, 7);
  assert.throws(() => normalizeAssignments({ assignments: assignments.slice(0, 4) }), /invalid assignment/);
  assert.throws(() => normalizeAssignments({ assignments: [...assignments.slice(0, 6), assignments[0]] }), /duplicate tasks/);
  assert.throws(() => normalizeAssignments({ assignments: assignments.map((task, i) => i ? task : { ...task, owner: "Guest" }) }), /invalid task owner/);
});

test("Workhorse response bounds times, amounts, and assigned owners", () => {
  const normalized = normalizeWorkhorse(workhorse, brief, assignments);
  assert.equal(normalized.schedule.length, 4);
  assert.equal(normalized.checklist.length, assignments.length);
  assert.throws(() => normalizeWorkhorse({ ...workhorse, budget: [{ name: "Impossible", amount: 5000 }, ...workhorse.budget.slice(1)] }, brief, assignments), /unsafe budget amount/);
  assert.throws(() => normalizeWorkhorse({ ...workhorse, schedule: [{ ...workhorse.schedule[0], time: "99:99 PM" }, ...workhorse.schedule.slice(1)] }, brief, assignments), /invalid event time/);
  assert.throws(() => normalizeWorkhorse({ ...workhorse, checklist: [{ ...assignments[0], owner: "Devil’s Advocate" }, ...workhorse.checklist.slice(1)] }, brief, assignments), /unassigned checklist owner/);
});

test("Devil's Advocate correction is independently revalidated", () => {
  const result = normalizeReview({ ...workhorse, findings: ["The dinner time overlapped setup."] }, brief, assignments);
  assert.equal(result.findings.length, 1);
  assert.equal(result.plan.engine, "ai");
  assert.throws(() => normalizeReview({ ...workhorse, findings: ["" ] }, brief, assignments), /allowed length/);
});
