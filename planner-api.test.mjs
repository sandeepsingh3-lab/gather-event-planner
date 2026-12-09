import test from "node:test";
import assert from "node:assert/strict";
import handler from "./api/plan.mjs";

const event = { type: "Birthday", date: "2027-02-07", guests: 40, budget: 4000 };
const assignments = [
  { text: "Send invitations and manage the guest list", owner: "Mastermind" },
  { text: "Confirm venue and event contact", owner: "Mastermind" },
  { text: "Collect dietary needs", owner: "Workhorse" },
  { text: "Book vendors", owner: "Workhorse" },
  { text: "Prepare supplies", owner: "Workhorse" },
  { text: "Confirm headcount and share the run sheet", owner: "Mastermind" },
  { text: "Pack a backup kit", owner: "Workhorse" }
];
const schedule = [
  { time: "11:00 AM", title: "Setup", description: "Check the room", durationMins: 20 },
  { time: "11:30 AM", title: "Arrival", description: "Welcome guests", durationMins: 50 },
  { time: "12:35 PM", title: "Mingle", description: "Take photos", durationMins: 45 },
  { time: "1:35 PM", title: "Meal", description: "Serve lunch", durationMins: 60 }
];
const budget = [{ name: "Venue", amount: 800 }, { name: "Food", amount: 2_000 }, { name: "Contingency", amount: 1_200 }];
const checklist = assignments.map(task => ({ ...task, checked: false }));

function request(stage, context = {}) {
  return new Request("https://gather-event-planner-lilac.vercel.app/api/plan", {
    method: "POST",
    headers: {
      "Origin": "https://gather-event-planner-lilac.vercel.app",
      "Content-Type": "application/json",
      "x-real-ip": "198.51.100.42"
    },
    body: JSON.stringify({ stage, event, ...context })
  });
}

test("API rejects cross-origin calls before contacting the model", async () => {
  const response = await handler(new Request("https://gather-event-planner-lilac.vercel.app/api/plan", {
    method: "POST",
    headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
    body: JSON.stringify({ stage: "mastermind", event })
  }));
  assert.equal(response.status, 403);
});

test("three AI endpoints return validated data and keep auth server-side", async () => {
  const oldFetch = globalThis.fetch;
  const oldToken = process.env.VERCEL_OIDC_TOKEN;
  const oldGatewayKey = process.env.AI_GATEWAY_API_KEY;
  const calls = [];
  process.env.VERCEL_OIDC_TOKEN = "unit-test-only-token";
  delete process.env.AI_GATEWAY_API_KEY;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, auth: options.headers.Authorization, model: body.model, stage: body.response_format.json_schema.name });
    const stage = body.response_format.json_schema.name.replace("gather_", "");
    const output = stage === "mastermind"
      ? { assignments }
      : stage === "workhorse"
        ? { schedule, budget, checklist, summary: "A measured birthday plan." }
        : { schedule, budget, checklist, summary: "The plan is clear and complete.", findings: [] };
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(output) } }] }), { status: 200 });
  };
  try {
    const first = await handler(request("mastermind"));
    assert.equal(first.status, 200);
    const firstResult = await first.json();
    const second = await handler(request("workhorse", { assignments: firstResult.assignments }));
    assert.equal(second.status, 200);
    const secondResult = await second.json();
    const draft = { event, assignments: firstResult.assignments, ...secondResult };
    const third = await handler(request("review", { plan: draft }));
    assert.equal(third.status, 200);
    const final = await third.json();
    assert.equal(final.plan.engine, "ai");
    assert.equal(final.plan.schedule.length, 4);
    assert.equal(calls.length, 3);
    assert.ok(calls.every(call => call.url === "https://ai-gateway.vercel.sh/v1/chat/completions"));
    assert.ok(calls.every(call => call.auth === "Bearer unit-test-only-token"));
  } finally {
    globalThis.fetch = oldFetch;
    if (oldToken === undefined) delete process.env.VERCEL_OIDC_TOKEN;
    else process.env.VERCEL_OIDC_TOKEN = oldToken;
    if (oldGatewayKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = oldGatewayKey;
  }
});
