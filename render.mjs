const OWNERS = ["Mastermind", "Workhorse", "Devil’s Advocate"];

export const currency = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2
});

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
}

export function dateLabel(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function renderCollection(items, { placeholder, listTag = "", listClass = "", renderItem }) {
  if (!items.length) return placeholder;
  const rows = items.map(renderItem).join("");
  return listTag ? `<${listTag} class="${listClass}">${rows}</${listTag}>` : rows;
}

export function renderScheduleHtml(schedule) {
  return renderCollection(schedule, {
    placeholder: '<li class="draft-placeholder">Workhorse will draft the event flow here.</li>',
    renderItem: (item, index) => `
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
    </li>`
  });
}

export function renderBudgetHtml(budget, budgetCap) {
  const cap = Number(budgetCap) || 0;
  return renderCollection(budget, {
    placeholder: '<p class="draft-placeholder">Workhorse will balance your budget here.</p>',
    listTag: "ul",
    listClass: "budget-lines",
    renderItem: (item, index) => `
      <li class="budget-line" data-budget-index="${index}">
        <label class="sr-only" for="budget-name-${index}">Budget category ${index + 1}</label>
        <input id="budget-name-${index}" class="budget-category" data-plan-field="budget.name" data-index="${index}" value="${escapeHtml(item.name)}" aria-label="Budget category ${index + 1}">
        <label class="sr-only" for="budget-amount-${index}">Amount for ${escapeHtml(item.name)}</label>
        <span class="budget-amount-wrap"><span aria-hidden="true">$</span><input id="budget-amount-${index}" class="budget-amount" type="number" min="0" step="0.01" inputmode="decimal" data-plan-field="budget.amount" data-index="${index}" value="${escapeHtml(item.amount)}" aria-label="Amount for ${escapeHtml(item.name)}"></span>
        <span class="budget-percent">${cap ? Math.round(Number(item.amount) / cap * 100) : 0}%</span>
        <span class="budget-track" aria-hidden="true"><span class="budget-track-fill"></span></span>
        <button class="icon-button row-delete" data-remove="budget" data-index="${index}" aria-label="Remove ${escapeHtml(item.name)} budget row">×</button>
      </li>`
  });
}

export function renderChecklistHtml(checklist) {
  return renderCollection(checklist, {
    placeholder: '<p class="draft-placeholder">Workhorse will turn the team’s assignments into a checklist.</p>',
    listTag: "ul",
    listClass: "check-lines",
    renderItem: (task, index) => `
      <li class="check-item${task.checked ? " done" : ""}" data-checklist-index="${index}">
        <input type="checkbox" id="task-${index}" data-check="${index}" ${task.checked ? "checked" : ""} aria-label="Mark ${escapeHtml(task.text)} complete">
        <label class="sr-only" for="task-text-${index}">Checklist task ${index + 1}</label>
        <input id="task-text-${index}" class="check-task-text" data-plan-field="checklist.text" data-index="${index}" value="${escapeHtml(task.text)}" aria-label="Checklist task ${index + 1}">
        <label class="sr-only" for="task-owner-${index}">Assigned agent for ${escapeHtml(task.text)}</label>
        <select id="task-owner-${index}" class="task-assignee" data-plan-field="checklist.owner" data-index="${index}" aria-label="Assigned agent for task ${index + 1}">
          ${OWNERS.map(owner => `<option${task.owner === owner ? " selected" : ""}>${owner}</option>`).join("")}
        </select>
        <button class="icon-button row-delete" data-remove="checklist" data-index="${index}" aria-label="Remove task ${index + 1}">×</button>
      </li>`
  });
}

