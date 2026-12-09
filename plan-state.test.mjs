import test from "node:test";
import assert from "node:assert/strict";
import { createPlanState } from "./plan-state.mjs";

function fakeStorage(initial = null, { failSet = false, failRemove = false } = {}) {
  const values = new Map();
  const calls = { set: [], remove: [] };
  if (initial !== null) values.set("gather-plan", initial);
  return {
    calls,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      calls.set.push([key, value]);
      if (failSet) throw new Error("storage unavailable");
      values.set(key, String(value));
    },
    removeItem(key) {
      calls.remove.push(key);
      if (failRemove) throw new Error("storage unavailable");
      values.delete(key);
    },
    has(key) { return values.has(key); }
  };
}

function validPlan(overrides = {}) {
  return {
    event: { type: "Birthday", date: "2027-04-21", guests: 40, budget: 4000 },
    assignments: [],
    schedule: [],
    budget: [],
    checklist: [],
    engine: "rules",
    ...overrides
  };
}

function storageForPlan(plan) {
  return fakeStorage(JSON.stringify(plan));
}

test("load returns null when storage is empty", () => {
  const storage = fakeStorage();

  assert.equal(createPlanState(storage).load(), null);
});

test("load returns null for invalid JSON without throwing", () => {
  const storage = fakeStorage("{not valid JSON");
  const state = createPlanState(storage);

  assert.doesNotThrow(() => assert.equal(state.load(), null));
});

test("load returns null when the saved event date is not YYYY-MM-DD", () => {
  const storage = storageForPlan(validPlan({ event: { ...validPlan().event, date: "21-04-2027" } }));

  assert.equal(createPlanState(storage).load(), null);
});

test("load returns null when the guest count is outside 1 through 10,000", () => {
  for (const guests of [0, 10_001]) {
    const storage = storageForPlan(validPlan({ event: { ...validPlan().event, guests } }));
    assert.equal(createPlanState(storage).load(), null, `guest count ${guests}`);
  }
});

test("load returns null when the budget is outside 1 through 100,000,000", () => {
  for (const budget of [0, 100_000_001]) {
    const storage = storageForPlan(validPlan({ event: { ...validPlan().event, budget } }));
    assert.equal(createPlanState(storage).load(), null, `budget ${budget}`);
  }
});

test("load returns null when schedule, budget, or checklist is not an array", () => {
  for (const section of ["schedule", "budget", "checklist"]) {
    const storage = storageForPlan(validPlan({ [section]: {} }));
    assert.equal(createPlanState(storage).load(), null, `${section} is not an array`);
  }
});

test("load truncates schedule, budget, and checklist to their documented limits", () => {
  const stored = validPlan({
    schedule: Array.from({ length: 35 }, (_, index) => ({ title: `Item ${index}` })),
    budget: Array.from({ length: 35 }, (_, index) => ({ name: `Category ${index}`, amount: index })),
    checklist: Array.from({ length: 105 }, (_, index) => ({ text: `Task ${index}` }))
  });
  const plan = createPlanState(storageForPlan(stored)).load();

  assert.equal(plan.schedule.length, 30);
  assert.equal(plan.budget.length, 30);
  assert.equal(plan.checklist.length, 100);
});

test("load defaults invalid checklist and assignment owners to Workhorse", () => {
  const stored = validPlan({
    checklist: [{ text: "Confirm venue", owner: "Guest", checked: false }],
    assignments: [{ text: "Book venue", owner: "Guest" }]
  });
  const plan = createPlanState(storageForPlan(stored)).load();

  assert.equal(plan.checklist[0].owner, "Workhorse");
  assert.equal(plan.assignments[0].owner, "Workhorse");
});

test("load derives assignments from checklist when saved assignments is not an array", () => {
  const checklist = [{ text: "Confirm venue", owner: "Mastermind", checked: true }];
  const stored = validPlan({ checklist, assignments: { invalid: true } });
  const plan = createPlanState(storageForPlan(stored)).load();

  assert.deepEqual(plan.assignments, plan.checklist);
});

test("save does nothing when no plan has been set", () => {
  const storage = fakeStorage();
  const state = createPlanState(storage);

  state.save();

  assert.deepEqual(storage.calls.set, []);
});

test("save stores the current plan as JSON under gather-plan", () => {
  const storage = fakeStorage();
  const state = createPlanState(storage);
  const plan = validPlan({ checklist: [{ text: "Confirm venue", owner: "Workhorse", checked: false }] });
  state.plan = plan;

  state.save();

  assert.equal(storage.calls.set.length, 1);
  assert.equal(storage.calls.set[0][0], "gather-plan");
  assert.deepEqual(JSON.parse(storage.calls.set[0][1]), plan);
});

test("save calls onStorageError without throwing when setItem fails", () => {
  const storage = fakeStorage(null, { failSet: true });
  const errors = [];
  const state = createPlanState(storage, () => errors.push("storage error"));
  state.plan = validPlan();

  assert.doesNotThrow(() => state.save());
  assert.deepEqual(errors, ["storage error"]);
});

test("clear nulls the plan and removes gather-plan from storage", () => {
  const storage = storageForPlan(validPlan());
  const state = createPlanState(storage);
  state.load();

  state.clear();

  assert.equal(state.plan, null);
  assert.deepEqual(storage.calls.remove, ["gather-plan"]);
  assert.equal(storage.has("gather-plan"), false);
});

test("clear does not throw when removeItem fails", () => {
  const storage = fakeStorage(null, { failRemove: true });
  const state = createPlanState(storage);
  state.plan = validPlan();

  assert.doesNotThrow(() => state.clear());
  assert.equal(state.plan, null);
  assert.deepEqual(storage.calls.remove, ["gather-plan"]);
});
