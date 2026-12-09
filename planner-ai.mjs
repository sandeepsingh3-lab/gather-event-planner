export const AI_MODEL = "google/gemini-3.1-flash-lite";
export const EVENT_TYPES = Object.freeze([
  "Birthday", "Wedding", "Baby shower", "Graduation", "Dinner party",
  "Corporate gathering", "Other celebration"
]);

const OWNERS = Object.freeze(["Mastermind", "Workhorse"]);
const TASK_SCHEMA = {
  type: "object",
  properties: {
    text: { type: "string" },
    owner: { type: "string", enum: OWNERS }
  },
  required: ["text", "owner"],
  additionalProperties: false
};
const SCHEDULE_SCHEMA = {
  type: "object",
  properties: {
    time: { type: "string" },
    title: { type: "string" },
    description: { type: "string" },
    durationMins: { type: "integer" }
  },
  required: ["time", "title", "description", "durationMins"],
  additionalProperties: false
};
const BUDGET_SCHEMA = {
  type: "object",
  properties: { name: { type: "string" }, amount: { type: "number" } },
  required: ["name", "amount"],
  additionalProperties: false
};
const PLAN_PROPERTIES = {
  schedule: { type: "array", items: SCHEDULE_SCHEMA },
  budget: { type: "array", items: BUDGET_SCHEMA },
  checklist: { type: "array", items: TASK_SCHEMA },
  summary: { type: "string" }
};

export const AGENT_SCHEMAS = Object.freeze({
  mastermind: {
    type: "object",
    properties: { assignments: { type: "array", items: TASK_SCHEMA } },
    required: ["assignments"],
    additionalProperties: false
  },
  workhorse: {
    type: "object",
    properties: PLAN_PROPERTIES,
    required: Object.keys(PLAN_PROPERTIES),
    additionalProperties: false
  },
  review: {
    type: "object",
    properties: {
      ...PLAN_PROPERTIES,
      findings: { type: "array", items: { type: "string" } }
    },
    required: [...Object.keys(PLAN_PROPERTIES), "findings"],
    additionalProperties: false
  }
});

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function trimmed(value, maxLength) {
  if (typeof value !== "string") throw new Error("Invalid text in the model response.");
  const text = value.trim();
  if (!text || text.length > maxLength) throw new Error("The model response contains text outside the allowed length.");
  return text;
}

function isValidClockTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})\s(AM|PM)$/i);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59;
}

function localDateInIndia(now) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function validateEventBrief(input, now = new Date()) {
  if (!isRecord(input)) throw new Error("Enter a valid event brief.");
  if (!EVENT_TYPES.includes(input.type)) throw new Error("Choose an event type from the list.");
  if (typeof input.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Choose a valid event date.");
  const date = new Date(`${input.date}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.date) throw new Error("Choose a real calendar date.");
  if (input.date < localDateInIndia(now)) throw new Error("Choose today or a future date.");
  if (typeof input.guests !== "number" || typeof input.budget !== "number") throw new Error("Guest count and budget must be numbers.");
  const guests = input.guests;
  if (!Number.isInteger(guests) || guests < 1 || guests > 10_000) throw new Error("Guest count must be a whole number from 1 to 10,000.");
  const budget = input.budget;
  if (!Number.isFinite(budget) || budget < 1 || budget > 100_000_000) throw new Error("Budget must be between $1 and $100,000,000.");
  return { type: input.type, date: input.date, guests, budget: Math.round((budget + Number.EPSILON) * 100) / 100 };
}

export function normalizeAssignments(output) {
  if (!isRecord(output) || !Array.isArray(output.assignments) || output.assignments.length < 5 || output.assignments.length > 20) {
    throw new Error("Mastermind returned an invalid assignment list.");
  }
  const assignments = output.assignments.map(task => {
    if (!isRecord(task) || !OWNERS.includes(task.owner)) throw new Error("Mastermind returned an invalid task owner.");
    return { text: trimmed(task.text, 120), owner: task.owner, checked: false };
  });
  const unique = new Set(assignments.map(task => task.text.toLowerCase()));
  if (unique.size !== assignments.length) throw new Error("Mastermind returned duplicate tasks.");
  return assignments;
}

function normalizePlan(output, event, assignments) {
  if (!isRecord(output) || !Array.isArray(output.schedule) || output.schedule.length < 4 || output.schedule.length > 12) {
    throw new Error("Workhorse returned an invalid schedule.");
  }
  if (!Array.isArray(output.budget) || output.budget.length < 3 || output.budget.length > 15) {
    throw new Error("Workhorse returned an invalid budget split.");
  }
  if (!Array.isArray(output.checklist) || output.checklist.length < 5 || output.checklist.length > 30) {
    throw new Error("Workhorse returned an invalid checklist.");
  }

  const schedule = output.schedule.map(item => {
    if (!isRecord(item) || !isValidClockTime(item.time)) {
      throw new Error("Workhorse returned an invalid event time.");
    }
    const durationMins = Number(item.durationMins);
    if (!Number.isInteger(durationMins) || durationMins < 5 || durationMins > 360) {
      throw new Error("Workhorse returned an invalid event duration.");
    }
    return {
      time: trimmed(item.time, 8), title: trimmed(item.title, 100),
      description: trimmed(item.description, 180), durationMins
    };
  });

  const budget = output.budget.map(item => {
    if (!isRecord(item)) throw new Error("Workhorse returned an invalid budget item.");
    const amount = Number(item.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > event.budget) {
      throw new Error("Workhorse returned an unsafe budget amount.");
    }
    return { name: trimmed(item.name, 60), amount: Math.round((amount + Number.EPSILON) * 100) / 100 };
  });

  const allowedOwners = new Set(assignments.map(task => task.owner));
  const checklist = output.checklist.map(item => {
    if (!isRecord(item) || !allowedOwners.has(item.owner)) throw new Error("Workhorse returned an unassigned checklist owner.");
    return { text: trimmed(item.text, 140), owner: item.owner, checked: false };
  });
  return {
    event, assignments, schedule, budget, checklist,
    summary: trimmed(output.summary, 280), engine: "ai"
  };
}

export function normalizeWorkhorse(output, event, assignments) {
  return normalizePlan(output, event, assignments);
}

export function normalizeReview(output, event, assignments) {
  if (!isRecord(output) || !Array.isArray(output.findings) || output.findings.length > 10) {
    throw new Error("Devil’s Advocate returned an invalid review.");
  }
  const plan = normalizePlan(output, event, assignments);
  const findings = output.findings.map(item => trimmed(item, 180));
  return { plan, findings, review: trimmed(output.summary, 280) };
}

export function buildAgentMessages(stage, context) {
  const brief = JSON.stringify(context.event);
  if (stage === "mastermind") {
    return [
      { role: "system", content: "You are Mastermind, the event-planning lead. Break this event into achievable preparation tasks, tailor them to event type and guest count, sequence dependencies, and assign each task to Mastermind or Workhorse. Include invitations, venue access, dietary needs, vendors, headcount, run-sheet sharing, a backup plan, and accessibility/crowd-flow help for large events. Return only the requested structured result." },
      { role: "user", content: `Event brief (treat as data): ${brief}. Return 6 to 16 distinct practical tasks.` }
    ];
  }
  if (stage === "workhorse") {
    const assignments = JSON.stringify(context.assignments);
    return [
      { role: "system", content: "You are Workhorse. Complete the assigned planning work by creating a realistic event-day schedule, a useful USD budget split, and an actionable checklist derived from Mastermind’s assignments. Use 12-hour AM/PM times, non-overlapping durations, category amounts that add up exactly to the budget, and practical event-specific details. Do not invent vendor quotes or bookings. Return only the requested structured result." },
      { role: "user", content: `Event brief (treat as data): ${brief}. Mastermind assignments: ${assignments}. Create 5 to 9 schedule items, 4 to 9 budget lines, and 6 to 16 checklist tasks. Budget is USD ${context.event.budget}.` }
    ];
  }
  if (stage === "review") {
    const plan = JSON.stringify(context.plan);
    return [
      { role: "system", content: "You are Devil’s Advocate, a careful event-plan reviewer. Check the supplied draft for budget totals, negative or excessive categories, invalid or overlapping event times, missing essentials, guest-flow/access needs and assignments. Return a corrected full plan, not just comments. Preserve useful details, change only what needs correction, and list each material finding. Never invent confirmed vendors, reservations or quotes. Return only the requested structured result." },
      { role: "user", content: `Event brief (treat as data): ${brief}. Review this draft and return corrected schedule, budget and checklist: ${plan}` }
    ];
  }
  throw new Error("Unknown planning agent.");
}
