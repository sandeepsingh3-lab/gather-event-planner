import { completeWorkhorsePlan, reviewPlan, startMastermindPlan } from "./planner.mjs";

const byId = id => document.getElementById(id);
const form = byId("event-form");
const dateInput = byId("date");
const status = byId("status");
const workflowSteps = [...document.querySelectorAll(".step")];
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const roundMoney = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let plan = null;
let runId = 0;
let toastTimeout = 0;
let saveTimeout = 0;

function localDateString(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function dateLabel(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 2400);
}

function savePlan() {
  if (!plan) return;
  window.clearTimeout(saveTimeout);
  saveTimeout = window.setTimeout(flushPlan, 180);
}

function flushPlan() {
  if (!plan) return;
  try {
    sessionStorage.setItem("gather-plan", JSON.stringify(plan));
  } catch {
    showToast("This browser session can’t save the plan right now.");
  }
}

function loadPlan() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("gather-plan") || "null");
    if (!saved || !saved.event || typeof saved.event.type !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(saved.event.date)) return null;
    if (!Number.isInteger(Number(saved.event.guests)) || Number(saved.event.guests) < 1 || Number(saved.event.guests) > 10_000) return null;
    if (!Number.isFinite(Number(saved.event.budget)) || Number(saved.event.budget) < 1 || Number(saved.event.budget) > 100_000_000) return null;
    if (!Array.isArray(saved.schedule) || !Array.isArray(saved.budget) || !Array.isArray(saved.checklist)) return null;
    const schedule = saved.schedule.slice(0, 30).filter(item => item && typeof item === "object").map(item => ({
      time: String(item.time || ""), title: String(item.title || ""),
      description: String(item.description || ""), durationMins: Math.max(0, Number(item.durationMins) || 0)
    }));
    const budget = saved.budget.slice(0, 30).filter(item => item && typeof item === "object").map(item => {
      const amount = Number(item.amount);
      return { name: String(item.name || "Budget item"), amount: Number.isFinite(amount) ? Math.max(0, roundMoney(amount)) : 0 };
    });
    const checklist = saved.checklist.slice(0, 100).filter(item => item && typeof item === "object").map(item => ({
      text: String(item.text || "Planning task"),
      owner: ["Mastermind", "Workhorse", "Devil’s Advocate"].includes(item.owner) ? item.owner : "Workhorse",
      checked: Boolean(item.checked)
    }));
    const assignments = Array.isArray(saved.assignments)
      ? saved.assignments.slice(0, 100).filter(item => item && typeof item === "object").map(item => ({
        text: String(item.text || "Planning task"),
        owner: ["Mastermind", "Workhorse", "Devil’s Advocate"].includes(item.owner) ? item.owner : "Workhorse",
        checked: false
      }))
      : checklist.map(item => ({ ...item }));
    return { event: { type: saved.event.type.slice(0, 80), date: saved.event.date, guests: Number(saved.event.guests), budget: roundMoney(saved.event.budget) }, assignments, schedule, budget, checklist, engine: saved.engine === "ai" ? "ai" : "rules" };
  } catch {
    return null;
  }
}

function updateBudgetSummary() {
  if (!plan) return;
  const total = plan.budget.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const cap = Number(plan.event.budget) || 0;
  const overBy = Math.max(0, total - cap);
  const left = Math.max(0, cap - total);
  byId("budget-total").textContent = currency.format(total);
  byId("budget-total").setAttribute("aria-label", `Planned budget total ${currency.format(total)}`);
  byId("budget-total").classList.toggle("over-budget", overBy > 0.005);
  byId("budget-note").textContent = overBy > 0.005
    ? `Over budget by ${currency.format(overBy)}. Adjust allocations to bring it back in line.`
    : `${currency.format(left)} available for flexibility. Totals checked.`;
  byId("budget-note").classList.toggle("over", overBy > 0.005);

  for (const row of document.querySelectorAll("[data-budget-index]")) {
    const index = Number(row.dataset.budgetIndex);
    const amount = Number(plan.budget[index]?.amount) || 0;
    const ratio = cap > 0 ? Math.max(0, Math.min(100, amount / cap * 100)) : 0;
    row.querySelector(".budget-track-fill").style.width = `${ratio}%`;
    row.querySelector(".budget-percent").textContent = `${Math.round(ratio)}%`;
  }
}

function updateProgress() {
  if (!plan) return;
  const count = plan.checklist.length;
  const done = plan.checklist.filter(task => task.checked).length;
  byId("progress").style.width = `${count ? done / count * 100 : 0}%`;
  byId("progress-label").textContent = `${done} of ${count} tasks complete`;
  byId("progress").parentElement.setAttribute("aria-valuenow", String(count ? Math.round(done / count * 100) : 0));
}

function renderSchedule() {
  if (!plan.schedule.length) {
    byId("schedule-list").innerHTML = '<li class="draft-placeholder">Workhorse will draft the event flow here.</li>';
    return;
  }
  byId("schedule-list").innerHTML = plan.schedule.map((item, index) => `
    <li class="schedule-item" data-schedule-index="${index}">
      <div class="schedule-time"><label class="sr-only" for="schedule-time-${index}">Time for ${escapeHtml(item.title)}</label>
        <input id="schedule-time-${index}" data-plan-field="schedule.time" data-index="${index}" value="${escapeHtml(item.time)}" aria-label="Time for ${escapeHtml(item.title)}">
      </div>
      <span class="timeline" aria-hidden="true"></span>
      <div class="schedule-detail">
        <label class="sr-only" for="schedule-title-${index}">Schedule item ${index + 1}</label>
        <input id="schedule-title-${index}" class="inline-title" data-plan-field="schedule.title" data-index="${index}" value="${escapeHtml(item.title)}" aria-label="Schedule item ${index + 1} title">
        <label class="sr-only" for="schedule-description-${index}">Details for ${escapeHtml(item.title)}</label>
        <input id="schedule-description-${index}" class="inline-description" data-plan-field="schedule.description" data-index="${index}" value="${escapeHtml(item.description)}" aria-label="Details for ${escapeHtml(item.title)}">
      </div>
      <button class="icon-button row-delete" data-remove="schedule" data-index="${index}" aria-label="Remove ${escapeHtml(item.title)} from schedule">×</button>
    </li>`).join("");
}

function renderBudget() {
  const cap = Number(plan.event.budget) || 0;
  if (!plan.budget.length) {
    byId("budget-list").innerHTML = '<p class="draft-placeholder">Workhorse will balance your budget here.</p>';
    byId("budget-total").textContent = "—";
    byId("budget-note").textContent = "Waiting for Workhorse’s allocation.";
    return;
  }
  byId("budget-list").innerHTML = `
    <ul class="budget-lines">${plan.budget.map((item, index) => `
      <li class="budget-line" data-budget-index="${index}">
        <label class="sr-only" for="budget-name-${index}">Budget category ${index + 1}</label>
        <input id="budget-name-${index}" class="budget-category" data-plan-field="budget.name" data-index="${index}" value="${escapeHtml(item.name)}" aria-label="Budget category ${index + 1}">
        <label class="sr-only" for="budget-amount-${index}">Amount for ${escapeHtml(item.name)}</label>
        <span class="budget-amount-wrap"><span aria-hidden="true">$</span><input id="budget-amount-${index}" class="budget-amount" type="number" min="0" step="0.01" inputmode="decimal" data-plan-field="budget.amount" data-index="${index}" value="${escapeHtml(item.amount)}" aria-label="Amount for ${escapeHtml(item.name)}"></span>
        <span class="budget-percent">${cap ? Math.round(Number(item.amount) / cap * 100) : 0}%</span>
        <span class="budget-track" aria-hidden="true"><span class="budget-track-fill"></span></span>
        <button class="icon-button row-delete" data-remove="budget" data-index="${index}" aria-label="Remove ${escapeHtml(item.name)} budget row">×</button>
      </li>`).join("")}</ul>`;
  updateBudgetSummary();
}

function renderChecklist() {
  if (!plan.checklist.length) {
    byId("checklist-list").innerHTML = '<p class="draft-placeholder">Workhorse will turn the team’s assignments into a checklist.</p>';
    updateProgress();
    return;
  }
  byId("checklist-list").innerHTML = `
    <ul class="check-lines">${plan.checklist.map((task, index) => `
      <li class="check-item${task.checked ? " done" : ""}" data-checklist-index="${index}">
        <input type="checkbox" id="task-${index}" data-check="${index}" ${task.checked ? "checked" : ""} aria-label="Mark ${escapeHtml(task.text)} complete">
        <label class="sr-only" for="task-text-${index}">Checklist task ${index + 1}</label>
        <input id="task-text-${index}" class="check-task-text" data-plan-field="checklist.text" data-index="${index}" value="${escapeHtml(task.text)}" aria-label="Checklist task ${index + 1}">
        <label class="sr-only" for="task-owner-${index}">Assigned agent for ${escapeHtml(task.text)}</label>
        <select id="task-owner-${index}" class="task-assignee" data-plan-field="checklist.owner" data-index="${index}" aria-label="Assigned agent for task ${index + 1}">
          ${["Mastermind", "Workhorse", "Devil’s Advocate"].map(owner => `<option${task.owner === owner ? " selected" : ""}>${owner}</option>`).join("")}
        </select>
        <button class="icon-button row-delete" data-remove="checklist" data-index="${index}" aria-label="Remove task ${index + 1}">×</button>
      </li>`).join("")}</ul>`;
  updateProgress();
}

function render() {
  if (!plan) return;
  byId("title").textContent = `${plan.event.type} plan`;
  byId("summary").textContent = `${dateLabel(plan.event.date)} · ${plan.event.guests.toLocaleString()} guests · ${currency.format(plan.event.budget)} budget`;
  byId("engine-note").textContent = plan.engine === "ai"
    ? "AI-assisted plan · Reviewed by deterministic budget and timing checks."
    : "Local rules demo · Event details were not sent to an AI provider.";
  byId("per-guest").textContent = currency.format(plan.event.budget / Math.max(1, plan.event.guests));
  renderSchedule();
  renderBudget();
  renderChecklist();
  savePlan();
}

function setAgentState(activeIndex, stateLabel) {
  workflowSteps.forEach((step, index) => {
    step.classList.toggle("active", index === activeIndex);
    step.classList.toggle("done", index < activeIndex || activeIndex === workflowSteps.length);
    step.setAttribute("aria-current", index === activeIndex ? "step" : "false");
  });
  status.textContent = stateLabel;
}

async function wait(milliseconds, signalId) {
  await new Promise(resolve => window.setTimeout(resolve, prefersReducedMotion.matches ? 0 : milliseconds));
  return signalId === runId;
}

async function requestAIAgent(stage, context) {
  const response = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stage, ...context })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "A live AI agent could not finish this step.");
  return result;
}

async function runWorkflow() {
  const currentRun = ++runId;
  const button = byId("submit");
  const aiToggle = byId("ai-mode");
  const useAI = aiToggle.checked;
  let localFallback = false;
  let reviewText = "";
  button.disabled = true;
  aiToggle.disabled = true;
  const eventBrief = { ...plan.event };
  byId("planning-cards").setAttribute("inert", "");
  byId("planning-cards").setAttribute("aria-busy", "true");
  byId("review").classList.add("hidden");
  const stages = [
    ["Mastermind is mapping tasks and assigning owners…", "MASTERMIND · breaking down the work"],
    ["Workhorse is building your schedule, budget and checklist…", "WORKHORSE · drafting the plan"],
    ["Devil’s Advocate is checking totals, transitions and essentials…", "DEVIL’S ADVOCATE · reviewing the plan"]
  ];

  for (let index = 0; index < stages.length; index += 1) {
    setAgentState(index, stages[index][1]);
    workflowSteps[index].querySelector(".step-detail").textContent = stages[index][0];
    const stillCurrent = await wait(450, currentRun);
    if (!stillCurrent) return;
    try {
      if (useAI && index === 0) {
        const result = await requestAIAgent("mastermind", { event: eventBrief });
        if (currentRun !== runId) return;
        plan = { ...startMastermindPlan(eventBrief), engine: "ai" };
        plan.assignments = result.assignments;
        workflowSteps[index].querySelector(".step-detail").textContent = `${plan.assignments.length} tasks assigned by AI`;
      } else if (useAI && index === 1) {
        const result = await requestAIAgent("workhorse", { event: eventBrief, assignments: plan.assignments });
        if (currentRun !== runId) return;
        plan = { ...plan, ...result, event: eventBrief, engine: "ai" };
        renderSchedule();
        renderBudget();
        renderChecklist();
        workflowSteps[index].querySelector(".step-detail").textContent = "AI drafted the schedule, budget and checklist";
      } else if (useAI && index === 2) {
        const result = await requestAIAgent("review", { event: eventBrief, plan });
        if (currentRun !== runId) return;
        plan = { ...result.plan, engine: "ai" };
        const ruleCheck = reviewPlan(plan);
        const findings = result.findings.length
          ? `Devil’s Advocate found ${result.findings.length} issue${result.findings.length === 1 ? "" : "s"}: ${result.findings.join("; ")}. `
          : "Devil’s Advocate found no model-reported issues. ";
        reviewText = `${findings}${result.review} ${ruleCheck}`;
      } else if (!useAI && index === 0) {
        plan = { ...startMastermindPlan(eventBrief), engine: "rules" };
        workflowSteps[index].querySelector(".step-detail").textContent = `${plan.assignments.length} event tasks assigned`;
      } else if (!useAI && index === 1) {
        completeWorkhorsePlan(plan);
        renderSchedule();
        renderBudget();
        renderChecklist();
        workflowSteps[index].querySelector(".step-detail").textContent = "Schedule, budget and checklist drafted";
      }
      savePlan();
    } catch {
      if (currentRun !== runId) return;
      localFallback = true;
      plan = { ...completeWorkhorsePlan(startMastermindPlan(eventBrief)), engine: "rules" };
      reviewText = `Live AI planning did not finish. This plan was completed locally using deterministic rules; any AI stages that succeeded used Vercel AI Gateway. ${reviewPlan(plan)}`;
      workflowSteps[0].querySelector(".step-detail").textContent = `${plan.assignments.length} local tasks assigned`;
      workflowSteps[1].querySelector(".step-detail").textContent = "Local schedule, budget and checklist drafted";
      workflowSteps[2].querySelector(".step-detail").textContent = "Local checks applied after the AI service issue";
      break;
    }
  }

  if (!reviewText) reviewText = reviewPlan(plan);
  render();
  if (!useAI || localFallback) {
    workflowSteps[2].querySelector(".step-detail").textContent = reviewText.includes("No conflicts found")
      ? "No issues found · ready to edit"
      : "Corrections applied · plan reviewed";
  } else {
    workflowSteps[2].querySelector(".step-detail").textContent = "AI review and rule checks complete";
  }
  byId("review").textContent = reviewText;
  byId("review").classList.remove("hidden");
  byId("review").focus({ preventScroll: true });
  setAgentState(workflowSteps.length, useAI && !localFallback ? "AI AGENTS · REVIEWED" : localFallback ? "LOCAL FALLBACK · READY" : "LOCAL RULES · REVIEWED");
  byId("planning-cards").removeAttribute("inert");
  byId("planning-cards").setAttribute("aria-busy", "false");
  button.disabled = false;
  aiToggle.disabled = false;
  savePlan();
}

function validateEvent() {
  const values = {
    type: byId("type").value.trim(),
    date: dateInput.value,
    guests: Number(byId("guests").value),
    budget: roundMoney(byId("budget").value)
  };
  const validation = [
    ["type", values.type.length > 0, "Enter an event type."],
    ["date", Boolean(values.date) && values.date >= localDateString(), "Choose a date from today onward."],
    ["guests", Number.isInteger(values.guests) && values.guests >= 1 && values.guests <= 10_000, "Guest count must be a whole number from 1 to 10,000."],
    ["budget", Number.isFinite(values.budget) && values.budget >= 1 && values.budget <= 100_000_000, "Enter a budget from $1 to $100,000,000."]
  ];

  for (const [field, valid, message] of validation) {
    const input = byId(field);
    input.removeAttribute("aria-invalid");
    if (!valid) {
      input.setAttribute("aria-invalid", "true");
      byId("error").textContent = message;
      input.focus();
      return null;
    }
  }
  byId("error").textContent = "";
  return values;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const values = validateEvent();
  if (!values) return;
  plan = { event: values, assignments: [], schedule: [], budget: [], checklist: [], engine: byId("ai-mode").checked ? "ai" : "rules" };
  byId("planning-room").classList.remove("hidden");
  render();
  runWorkflow();
  byId("planning-room").scrollIntoView({ behavior: prefersReducedMotion.matches ? "auto" : "smooth", block: "start" });
});

byId("edit-inputs").addEventListener("click", () => {
  if (!plan) return;
  runId += 1;
  byId("ai-mode").disabled = false;
  byId("type").value = plan.event.type;
  dateInput.value = plan.event.date;
  byId("guests").value = plan.event.guests;
  byId("budget").value = plan.event.budget;
  byId("planning-room").classList.add("hidden");
  byId("planning-cards").removeAttribute("inert");
  byId("planning-cards").setAttribute("aria-busy", "false");
  byId("submit").disabled = false;
  byId("type").focus();
  window.scrollTo({ top: 0, behavior: prefersReducedMotion.matches ? "auto" : "smooth" });
});

byId("reset").addEventListener("click", () => {
  runId += 1;
  plan = null;
  byId("ai-mode").disabled = false;
  byId("ai-mode").checked = false;
  try { sessionStorage.removeItem("gather-plan"); } catch { /* Storage can be disabled in private contexts. */ }
  form.reset();
  dateInput.value = localDateString(new Date(Date.now() + 60 * 86_400_000));
  byId("guests").value = "40";
  byId("budget").value = "4000";
  byId("error").textContent = "";
  byId("planning-room").classList.add("hidden");
  byId("planning-cards").removeAttribute("inert");
  byId("planning-cards").setAttribute("aria-busy", "false");
  byId("submit").disabled = false;
  setAgentState(-1, "TEAM READY");
  workflowSteps.forEach((step, index) => {
    step.querySelector(".step-detail").textContent = ["Break down the work", "Build the plan", "Review and refine"][index];
  });
  byId("type").focus();
});

document.addEventListener("input", event => {
  const field = event.target.closest("[data-plan-field]");
  if (!plan || !field) return;
  const [section, property] = field.dataset.planField.split(".");
  const item = plan[section][Number(field.dataset.index)];
  if (!item) return;
  if (section === "budget" && property === "amount") {
    const value = field.value === "" ? 0 : Number(field.value);
    item.amount = Number.isFinite(value) && value >= 0 ? roundMoney(value) : 0;
    updateBudgetSummary();
  } else if (property !== "owner") {
    item[property] = field.value;
  }
  savePlan();
});

document.addEventListener("change", event => {
  const checkbox = event.target.closest("[data-check]");
  if (checkbox && plan) {
    const task = plan.checklist[Number(checkbox.dataset.check)];
    if (task) {
      task.checked = checkbox.checked;
      checkbox.closest(".check-item").classList.toggle("done", checkbox.checked);
      updateProgress();
      savePlan();
    }
    return;
  }

  const field = event.target.closest("[data-plan-field]");
  if (!field || !plan) return;
  const [section, property] = field.dataset.planField.split(".");
  const item = plan[section][Number(field.dataset.index)];
  if (!item) return;
  item[property] = property === "amount" ? roundMoney(Math.max(0, Number(field.value) || 0)) : field.value;
  if (section === "budget") updateBudgetSummary();
  const reviewText = reviewPlan(plan);
  byId("review").textContent = reviewText;
  byId("review").classList.remove("hidden");
  setAgentState(workflowSteps.length, "PLAN REVIEWED · READY TO EDIT");
  if (section === "schedule") renderSchedule();
  if (section === "budget") renderBudget();
  if (section === "checklist") renderChecklist();
  savePlan();
});

document.addEventListener("click", event => {
  const addButton = event.target.closest("[data-add]");
  if (addButton && plan) {
    const section = addButton.dataset.add;
    const limits = { schedule: 30, budget: 30, checklist: 100 };
    if (plan[section].length >= limits[section]) {
      showToast(`You can add up to ${limits[section]} ${section} items.`);
      return;
    }
    const additions = {
      schedule: { time: "3:00 PM", title: "New event moment", description: "Add a note for your guests.", durationMins: 30 },
      budget: { name: "New budget category", amount: 0 },
      checklist: { text: "New planning task", owner: "Workhorse", checked: false }
    };
    plan[section].push(additions[section]);
    if (section === "schedule") renderSchedule();
    if (section === "budget") renderBudget();
    if (section === "checklist") renderChecklist();
    savePlan();
    const focusTarget = document.querySelector(`[data-plan-field^="${section}."][data-index="${plan[section].length - 1}"]`);
    focusTarget?.focus();
    showToast("Added. Select the new text to edit it.");
    return;
  }

  const removeButton = event.target.closest("[data-remove]");
  if (removeButton && plan) {
    const section = removeButton.dataset.remove;
    const index = Number(removeButton.dataset.index);
    plan[section].splice(index, 1);
    if (section === "schedule") renderSchedule();
    if (section === "budget") renderBudget();
    if (section === "checklist") renderChecklist();
    byId("review").textContent = reviewPlan(plan);
    byId("review").classList.remove("hidden");
    savePlan();
    showToast("Planning item removed.");
    return;
  }
});

byId("download").addEventListener("click", () => {
  if (!plan) return;
  const budgetTotal = plan.budget.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const rows = [
    `GATHER — ${plan.event.type}`,
    dateLabel(plan.event.date),
    `${plan.event.guests} guests · ${currency.format(plan.event.budget)} budget`,
    "", "SCHEDULE",
    ...plan.schedule.map(item => `${item.time}  ${item.title} — ${item.description}`),
    "", "BUDGET",
    ...plan.budget.map(item => `${item.name}: ${currency.format(item.amount)}`),
    `Total: ${currency.format(budgetTotal)}`, "", "CHECKLIST",
    ...plan.checklist.map(item => `${item.checked ? "[x]" : "[ ]"} ${item.text} — ${item.owner}`)
  ];
  const file = new Blob([rows.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gather-${plan.event.type.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-plan.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Your plan is saved.");
});

dateInput.min = localDateString();
dateInput.value = localDateString(new Date(Date.now() + 60 * 86_400_000));
window.addEventListener("pagehide", flushPlan);
plan = loadPlan();
if (plan) {
  byId("type").value = plan.event.type;
  dateInput.value = plan.event.date;
  byId("guests").value = plan.event.guests;
  byId("budget").value = plan.event.budget;
  byId("ai-mode").checked = plan.engine === "ai";
  byId("planning-room").classList.remove("hidden");
  render();
  byId("review").textContent = reviewPlan(plan);
  byId("review").classList.remove("hidden");
  setAgentState(workflowSteps.length, plan.engine === "ai" ? "AI PLAN RESTORED · READY" : "LOCAL PLAN RESTORED · READY");
}
