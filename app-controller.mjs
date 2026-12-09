import { currency, dateLabel } from "./render.mjs";
import { createPlanState, localDateString, roundMoney } from "./plan-state.mjs";
import { createDomView } from "./dom-view.mjs";
import { createWorkflowController } from "./workflow-controller.mjs";
import { reviewPlan } from "./planner.mjs";

export function bootGatherApp() {
  const document = globalThis.document;
  const window = globalThis.window;
  const byId = id => document.getElementById(id);
  const form = byId("event-form");
  const dateInput = byId("date");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let toastTimeout = 0;
  let saveTimeout = 0;

  function showToast(message) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 2400);
  }

  const storage = {
    getItem(key) { return window.sessionStorage.getItem(key); },
    setItem(key, value) { return window.sessionStorage.setItem(key, value); },
    removeItem(key) { return window.sessionStorage.removeItem(key); }
  };
  const state = createPlanState(storage, () => showToast("This browser session can’t save the plan right now."));

  function flushPlan() {
    state.save();
  }

  function savePlan() {
    if (!state.plan) return;
    window.clearTimeout(saveTimeout);
    saveTimeout = window.setTimeout(flushPlan, 180);
  }

  const view = createDomView(document, savePlan);
  const workflow = createWorkflowController({
    document, window, view,
    getPlan: () => state.plan,
    setPlan: value => { state.plan = value; },
    savePlan,
    prefersReducedMotion
  });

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
    state.plan = { event: values, assignments: [], schedule: [], budget: [], checklist: [], engine: byId("ai-mode").checked ? "ai" : "rules" };
    byId("planning-room").classList.remove("hidden");
    view.render(state.plan);
    workflow.runWorkflow();
    byId("planning-room").scrollIntoView({ behavior: prefersReducedMotion.matches ? "auto" : "smooth", block: "start" });
  });

  byId("edit-inputs").addEventListener("click", () => {
    if (!state.plan) return;
    workflow.cancel();
    byId("ai-mode").disabled = false;
    byId("type").value = state.plan.event.type;
    dateInput.value = state.plan.event.date;
    byId("guests").value = state.plan.event.guests;
    byId("budget").value = state.plan.event.budget;
    byId("planning-room").classList.add("hidden");
    byId("planning-cards").removeAttribute("inert");
    byId("planning-cards").setAttribute("aria-busy", "false");
    byId("submit").disabled = false;
    byId("type").focus();
    window.scrollTo({ top: 0, behavior: prefersReducedMotion.matches ? "auto" : "smooth" });
  });

  byId("reset").addEventListener("click", () => {
    workflow.cancel();
    state.clear();
    byId("ai-mode").disabled = false;
    byId("ai-mode").checked = false;
    form.reset();
    dateInput.value = localDateString(new Date(Date.now() + 60 * 86_400_000));
    byId("guests").value = "40";
    byId("budget").value = "4000";
    byId("error").textContent = "";
    byId("planning-room").classList.add("hidden");
    byId("planning-cards").removeAttribute("inert");
    byId("planning-cards").setAttribute("aria-busy", "false");
    byId("submit").disabled = false;
    workflow.setAgentState(-1, "TEAM READY");
    [...document.querySelectorAll(".step")].forEach((step, index) => {
      step.querySelector(".step-detail").textContent = ["Break down the work", "Build the plan", "Review and refine"][index];
    });
    byId("type").focus();
  });

  document.addEventListener("input", event => {
    const field = event.target.closest("[data-plan-field]");
    if (!state.plan || !field) return;
    const [section, property] = field.dataset.planField.split(".");
    const item = state.plan[section][Number(field.dataset.index)];
    if (!item) return;
    if (section === "budget" && property === "amount") {
      const value = field.value === "" ? 0 : Number(field.value);
      item.amount = Number.isFinite(value) && value >= 0 ? roundMoney(value) : 0;
      view.updateBudgetSummary(state.plan);
    } else if (property !== "owner") {
      item[property] = field.value;
    }
    savePlan();
  });

  document.addEventListener("change", event => {
    const checkbox = event.target.closest("[data-check]");
    if (checkbox && state.plan) {
      const task = state.plan.checklist[Number(checkbox.dataset.check)];
      if (task) {
        task.checked = checkbox.checked;
        checkbox.closest(".check-item").classList.toggle("done", checkbox.checked);
        view.updateProgress(state.plan);
        savePlan();
      }
      return;
    }

    const field = event.target.closest("[data-plan-field]");
    if (!field || !state.plan) return;
    const [section, property] = field.dataset.planField.split(".");
    const item = state.plan[section][Number(field.dataset.index)];
    if (!item) return;
    item[property] = property === "amount" ? roundMoney(Math.max(0, Number(field.value) || 0)) : field.value;
    if (section === "budget") view.updateBudgetSummary(state.plan);
    const reviewText = reviewPlan(state.plan);
    byId("review").textContent = reviewText;
    byId("review").classList.remove("hidden");
    workflow.setAgentState(document.querySelectorAll(".step").length, "PLAN REVIEWED · READY TO EDIT");
    if (section === "schedule") view.renderSchedule(state.plan);
    if (section === "budget") view.renderBudget(state.plan);
    if (section === "checklist") view.renderChecklist(state.plan);
    savePlan();
  });

  document.addEventListener("click", event => {
    const addButton = event.target.closest("[data-add]");
    if (addButton && state.plan) {
      const section = addButton.dataset.add;
      const limits = { schedule: 30, budget: 30, checklist: 100 };
      if (state.plan[section].length >= limits[section]) {
        showToast(`You can add up to ${limits[section]} ${section} items.`);
        return;
      }
      const additions = {
        schedule: { time: "3:00 PM", title: "New event moment", description: "Add a note for your guests.", durationMins: 30 },
        budget: { name: "New budget category", amount: 0 },
        checklist: { text: "New planning task", owner: "Workhorse", checked: false }
      };
      state.plan[section].push(additions[section]);
      if (section === "schedule") view.renderSchedule(state.plan);
      if (section === "budget") view.renderBudget(state.plan);
      if (section === "checklist") view.renderChecklist(state.plan);
      savePlan();
      const focusTarget = document.querySelector(`[data-plan-field^="${section}."][data-index="${state.plan[section].length - 1}"]`);
      focusTarget?.focus();
      showToast("Added. Select the new text to edit it.");
      return;
    }

    const removeButton = event.target.closest("[data-remove]");
    if (removeButton && state.plan) {
      const section = removeButton.dataset.remove;
      const index = Number(removeButton.dataset.index);
      state.plan[section].splice(index, 1);
      if (section === "schedule") view.renderSchedule(state.plan);
      if (section === "budget") view.renderBudget(state.plan);
      if (section === "checklist") view.renderChecklist(state.plan);
      byId("review").textContent = reviewPlan(state.plan);
      byId("review").classList.remove("hidden");
      savePlan();
      showToast("Planning item removed.");
    }
  });

  byId("download").addEventListener("click", () => {
    if (!state.plan) return;
    const plan = state.plan;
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
    const url = window.URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gather-${plan.event.type.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-plan.txt`;
    link.click();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    showToast("Your plan is saved.");
  });

  dateInput.min = localDateString();
  dateInput.value = localDateString(new Date(Date.now() + 60 * 86_400_000));
  window.addEventListener("pagehide", flushPlan);
  const plan = state.load();
  if (plan) {
    byId("type").value = plan.event.type;
    dateInput.value = plan.event.date;
    byId("guests").value = plan.event.guests;
    byId("budget").value = plan.event.budget;
    byId("ai-mode").checked = plan.engine === "ai";
    byId("planning-room").classList.remove("hidden");
    view.render(plan);
    byId("review").textContent = reviewPlan(plan);
    byId("review").classList.remove("hidden");
    workflow.setAgentState(document.querySelectorAll(".step").length, plan.engine === "ai" ? "AI PLAN RESTORED · READY" : "LOCAL PLAN RESTORED · READY");
  }
}

