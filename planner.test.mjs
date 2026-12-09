import test from "node:test";
import assert from "node:assert/strict";
import {buildPlan,reviewPlan} from "./planner.mjs";

const event = (type,budget=1234) => ({type,date:"2027-02-07",guests:43,budget});

test("tailors a wedding plan and allocates every dollar", () => {
  const plan = buildPlan(event("Wedding"));
  assert.equal(plan.event.guests,43);
  assert.equal(plan.budget.reduce((sum,item) => sum + item.amount,0),1234);
  assert.ok(plan.checklist.some(item => /ceremony/i.test(item.text)));
  assert.ok(plan.checklist.every(item => ["Mastermind","Workhorse"].includes(item.owner)));
});

test("includes event-specific corporate tasks and a chronological schedule", () => {
  const plan = buildPlan(event("Corporate gathering",5000));
  assert.ok(plan.checklist.some(item => /speaker/i.test(item.text)));
  assert.ok(plan.schedule.some(item => /lunch/i.test(item.title)));
  assert.equal(plan.budget.reduce((sum,item) => sum + item.amount,0),5000);
});

test("Devil's Advocate repairs a budget mismatch and missing essentials", () => {
  const plan = buildPlan(event("Birthday"));
  plan.budget[0].amount += 17;
  plan.checklist = plan.checklist.filter(item => !/invitations/i.test(item.text));
  const feedback = reviewPlan(plan);
  assert.match(feedback,/sent it back for revision/);
  assert.equal(plan.budget.reduce((sum,item) => sum + item.amount,0),1234);
  assert.ok(plan.checklist.some(item => /invitations/i.test(item.text)));
});

test("Devil's Advocate reorders timing conflicts", () => {
  const plan = buildPlan(event("Dinner party"));
  [plan.schedule[1].time,plan.schedule[2].time] = [plan.schedule[2].time,plan.schedule[1].time];
  assert.match(reviewPlan(plan),/schedule order checked and revised/);
  const minute = value => {
    const parts=value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
    return (Number(parts[1])%12)*60+Number(parts[2])+(parts[3]==="PM"?720:0);
  };
  assert.ok(plan.schedule.every((item,i) => !i || minute(item.time)>=minute(plan.schedule[i-1].time)));
});

