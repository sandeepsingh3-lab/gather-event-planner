const VALID_OWNERS = ["Mastermind", "Workhorse", "Devil’s Advocate"];

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function localDateString(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function createPlanState(storage, onStorageError = () => {}) {
  let plan = null;

  function load() {
    try {
      const saved = JSON.parse(storage.getItem("gather-plan") || "null");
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
        owner: VALID_OWNERS.includes(item.owner) ? item.owner : "Workhorse",
        checked: Boolean(item.checked)
      }));
      const assignments = Array.isArray(saved.assignments)
        ? saved.assignments.slice(0, 100).filter(item => item && typeof item === "object").map(item => ({
          text: String(item.text || "Planning task"),
          owner: VALID_OWNERS.includes(item.owner) ? item.owner : "Workhorse",
          checked: false
        }))
        : checklist.map(item => ({ ...item }));
      plan = { event: { type: saved.event.type.slice(0, 80), date: saved.event.date, guests: Number(saved.event.guests), budget: roundMoney(saved.event.budget) }, assignments, schedule, budget, checklist, engine: saved.engine === "ai" ? "ai" : "rules" };
      return plan;
    } catch {
      return null;
    }
  }

  function save() {
    if (!plan) return;
    try {
      storage.setItem("gather-plan", JSON.stringify(plan));
    } catch {
      onStorageError();
    }
  }

  function clear() {
    plan = null;
    try { storage.removeItem("gather-plan"); } catch { /* Storage can be disabled in private contexts. */ }
  }

  return {
    get plan() { return plan; },
    set plan(value) { plan = value; },
    load,
    save,
    clear
  };
}

