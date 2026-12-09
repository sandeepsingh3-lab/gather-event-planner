const BUDGETS = {
  wedding: [["Venue & setup", 24], ["Food & drinks", 31], ["Photography", 12], ["Attire & flowers", 12], ["Music & entertainment", 9], ["Cake & dessert", 5], ["Contingency", 7]],
  corporate: [["Venue & AV", 22], ["Food & refreshments", 30], ["Speakers & materials", 17], ["Travel & access", 12], ["Activities", 9], ["Contingency", 10]],
  dinner: [["Food & drinks", 40], ["Venue & table setting", 20], ["Decor & flowers", 12], ["Entertainment", 10], ["Dessert", 8], ["Contingency", 10]],
  default: [["Venue & setup", 20], ["Food & drinks", 33], ["Decor & flowers", 14], ["Cake & dessert", 10], ["Activities & entertainment", 11], ["Contingency", 12]]
};

const TYPE_COPY = {
  wedding: { arrival: "Ceremony & welcome", meal: "Dinner service", highlight: "Toasts & first dance", start: 17 },
  corporate: { arrival: "Guest arrival & coffee", meal: "Lunch & conversation", highlight: "Main program & speakers", start: 9 },
  dinner: { arrival: "Guests arrive & settle", meal: "Dinner is served", highlight: "Toasts & dessert", start: 17 },
  shower: { arrival: "Welcome & mingle", meal: "Food & refreshments", highlight: "Gifts & well wishes", start: 11 },
  graduation: { arrival: "Guest arrival & photos", meal: "Celebratory meal", highlight: "Speeches & congratulations", start: 11 },
  default: { arrival: "Guests arrive & mingle", meal: "Food is served", highlight: "Cake, candles & wishes", start: 11 }
};

function formatTime(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function kindFor(type) {
  const value = String(type || "").toLowerCase();
  if (value.includes("wedding")) return "wedding";
  if (value.includes("corporate")) return "corporate";
  if (value.includes("dinner")) return "dinner";
  if (value.includes("shower")) return "shower";
  if (value.includes("graduation")) return "graduation";
  return "default";
}

function buildMastermindTasks(kind, guests) {
  const tasks = [
    { text: "Set the guest list and send invitations", owner: "Mastermind" },
    { text: "Confirm venue, access and event-day contact", owner: "Mastermind" },
    { text: "Collect dietary needs and confirm catering", owner: "Workhorse" },
    { text: "Book key vendors and confirm arrival times", owner: "Workhorse" },
    { text: "Prepare supplies, seating and event materials", owner: "Workhorse" },
    { text: "Confirm final headcount and share the run sheet", owner: "Mastermind" },
    { text: "Pack a day-of kit and backup plan", owner: "Workhorse" }
  ];

  if (kind === "wedding") tasks.splice(3, 0,
    { text: "Confirm ceremony details and wedding-party roles", owner: "Mastermind" },
    { text: "Share the photographer shot list", owner: "Workhorse" }
  );
  if (kind === "corporate") tasks.splice(3, 0,
    { text: "Confirm speaker needs and presentation setup", owner: "Mastermind" },
    { text: "Prepare name tags and attendee materials", owner: "Workhorse" }
  );
  if (kind === "shower") tasks.splice(3, 0,
    { text: "Prepare the gift table and group activity", owner: "Workhorse" }
  );
  if (guests >= 100) tasks.push({ text: "Confirm crowd flow, accessibility and signage", owner: "Mastermind" });
  if (guests >= 250) tasks.push({ text: "Assign arrival support and an emergency contact", owner: "Mastermind" });
  return tasks.map(task => ({ ...task, checked: false }));
}

function allocateBudget(total, items) {
  const cents = Math.round(Number(total) * 100);
  let remaining = cents;
  return items.map(([name, share], index) => {
    const amountCents = index === items.length - 1
      ? remaining
      : Math.round(cents * share / 100);
    remaining -= amountCents;
    return { name, amount: amountCents / 100 };
  });
}

function buildSchedule(event) {
  const kind = kindFor(event.type);
  const copy = TYPE_COPY[kind];
  const startMinutes = copy.start * 60;
  return [
    ["Doors & final setup", "Give the team time to check the room", 0, 20],
    [copy.arrival, "Welcome guests and help everyone get settled", 30, 50],
    ["Mix, mingle & take photos", "Leave room for conversations and a few photos", 95, 45],
    [copy.meal, "Gather around for food and a relaxed break", 155, 65],
    [copy.highlight, "Make space for the moment everyone came for", 235, 45],
    ["Thank-yous & wrap-up", "Close the celebration and coordinate departures", 295, 30]
  ].map(([title, description, offset, durationMins]) => ({
    time: formatTime(startMinutes + offset), title, description, durationMins
  }));
}

export function startMastermindPlan(event) {
  const normalizedEvent = {
    type: String(event.type || "Celebration"),
    date: String(event.date || ""),
    guests: Number(event.guests),
    budget: Number(event.budget)
  };
  return {
    event: normalizedEvent,
    assignments: buildMastermindTasks(kindFor(normalizedEvent.type), normalizedEvent.guests),
    schedule: [],
    budget: [],
    checklist: []
  };
}

export function completeWorkhorsePlan(plan) {
  const kind = kindFor(plan.event.type);
  plan.schedule = buildSchedule(plan.event);
  plan.budget = allocateBudget(plan.event.budget, BUDGETS[kind] || BUDGETS.default);
  plan.checklist = (plan.assignments || []).map(task => ({ ...task, checked: false }));
  return plan;
}

export function buildPlan(event) {
  return completeWorkhorsePlan(startMastermindPlan(event));
}

function minutesFromTime(value) {
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return (hour % 12) * 60 + minute + (match[3].toUpperCase() === "PM" ? 720 : 0);
}

function ensureTask(plan, text, owner, issues) {
  const found = plan.checklist.some(item => String(item.text || "").toLowerCase().includes(text.toLowerCase()));
  if (!found) {
    plan.checklist.push({ text, owner, checked: false });
    issues.push(`added missing task: ${text}`);
  }
}

export function reviewPlan(plan) {
  const issues = [];
  const targetCents = Math.round(Number(plan.event.budget) * 100);

  if (plan.budget.some(item => !Number.isFinite(Number(item.amount)) || Number(item.amount) < 0)) {
    for (const item of plan.budget) {
      if (!Number.isFinite(Number(item.amount)) || Number(item.amount) < 0) item.amount = 0;
    }
    issues.push("removed invalid or negative budget amounts");
  }
  for (const item of plan.budget) {
    item.amount = Math.round((Number(item.amount) + Number.EPSILON) * 100) / 100;
  }

  let difference = targetCents - plan.budget.reduce((sum, item) => sum + Math.round(Number(item.amount || 0) * 100), 0);
  const contingency = plan.budget.find(item => /contingency|buffer/i.test(item.name));
  if (difference !== 0) {
    if (contingency && Math.round(contingency.amount * 100) + difference >= 0) {
      contingency.amount = (Math.round(contingency.amount * 100) + difference) / 100;
    } else if (difference > 0) {
      plan.budget.push({ name: "Unallocated balance", amount: difference / 100 });
    } else {
      let excess = -difference;
      for (const item of [...plan.budget].reverse()) {
        const available = Math.round(Number(item.amount || 0) * 100);
        const reduction = Math.min(available, excess);
        item.amount = (available - reduction) / 100;
        excess -= reduction;
        if (!excess) break;
      }
    }
    issues.push("rebalanced allocations to match the total budget");
  }

  const starts = plan.schedule.map(item => minutesFromTime(item.time));
  if (starts.some(value => value === null)) {
    issues.push("flagged an invalid schedule time for your attention");
  } else {
    for (let i = 1; i < plan.schedule.length; i += 1) {
      const previousEnd = starts[i - 1] + Math.max(0, Number(plan.schedule[i - 1].durationMins) || 0);
      if (starts[i] < previousEnd) {
        plan.schedule[i].time = formatTime(previousEnd + 10);
        starts[i] = previousEnd + 10;
        issues.push("added a transition to avoid a timing conflict; schedule order checked and revised");
      }
    }
  }

  ensureTask(plan, "guest list", "Mastermind", issues);
  ensureTask(plan, "invitations", "Mastermind", issues);
  ensureTask(plan, "dietary", "Workhorse", issues);
  ensureTask(plan, "backup plan", "Workhorse", issues);
  if (Number(plan.event.guests) >= 100) ensureTask(plan, "accessibility", "Mastermind", issues);

  const confirmedTotal = plan.budget.reduce((sum, item) => sum + Math.round(Number(item.amount || 0) * 100), 0);
  if (confirmedTotal !== targetCents) issues.push("flagged an unresolved budget mismatch for your review");

  if (!issues.length) {
    return "Devil’s Advocate checked arithmetic, negative amounts, schedule transitions and essential tasks. No conflicts found; the plan is ready to edit.";
  }
  return `Devil’s Advocate found ${issues.length} issue${issues.length === 1 ? "" : "s"} and sent ${issues.length === 1 ? "it" : "them"} back to Workhorse for revision: ${issues.join("; ")}. The revised plan is ready for another review.`;
}
