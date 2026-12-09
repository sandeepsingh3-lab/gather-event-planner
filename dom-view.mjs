import { currency, dateLabel, renderBudgetHtml, renderChecklistHtml, renderScheduleHtml } from "./render.mjs";

export function createDomView(document, savePlan) {
  const byId = id => document.getElementById(id);

  function updateBudgetSummary(plan) {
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

  function updateProgress(plan) {
    if (!plan) return;
    const count = plan.checklist.length;
    const done = plan.checklist.filter(task => task.checked).length;
    byId("progress").style.width = `${count ? done / count * 100 : 0}%`;
    byId("progress-label").textContent = `${done} of ${count} tasks complete`;
    byId("progress").parentElement.setAttribute("aria-valuenow", String(count ? Math.round(done / count * 100) : 0));
  }

  function renderSchedule(plan) {
    byId("schedule-list").innerHTML = renderScheduleHtml(plan.schedule);
  }

  function renderBudget(plan) {
    byId("budget-list").innerHTML = renderBudgetHtml(plan.budget, plan.event.budget);
    if (!plan.budget.length) {
      byId("budget-total").textContent = "—";
      byId("budget-note").textContent = "Waiting for Workhorse’s allocation.";
      return;
    }
    updateBudgetSummary(plan);
  }

  function renderChecklist(plan) {
    byId("checklist-list").innerHTML = renderChecklistHtml(plan.checklist);
    updateProgress(plan);
  }

  function render(plan) {
    if (!plan) return;
    byId("title").textContent = `${plan.event.type} plan`;
    byId("summary").textContent = `${dateLabel(plan.event.date)} · ${plan.event.guests.toLocaleString()} guests · ${currency.format(plan.event.budget)} budget`;
    byId("engine-note").textContent = plan.engine === "ai"
      ? "AI-assisted plan · Reviewed by deterministic budget and timing checks."
      : "Local rules demo · Event details were not sent to an AI provider.";
    byId("per-guest").textContent = currency.format(plan.event.budget / Math.max(1, plan.event.guests));
    renderSchedule(plan);
    renderBudget(plan);
    renderChecklist(plan);
    savePlan();
  }

  return { render, renderSchedule, renderBudget, renderChecklist, updateBudgetSummary, updateProgress };
}

