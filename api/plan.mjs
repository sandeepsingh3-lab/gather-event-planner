import {
  AGENT_SCHEMAS,
  AI_MODEL,
  buildAgentMessages,
  normalizeAssignments,
  normalizeReview,
  normalizeWorkhorse,
  validateEventBrief
} from "../planner-ai.mjs";

const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const MAX_BODY_LENGTH = 8_192;
const WINDOW_MS = 5 * 60_000;
const MAX_REQUESTS_PER_WINDOW = 9;
// Best-effort only: this Map is per warm serverless instance, so limits do not carry across cold starts or scale-out. It is an intentional dependency-free tradeoff for this small demo; distributed abuse protection would require shared storage or platform controls outside this project’s scope.
const requestWindows = new Map();

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  const allowed = process.env.PLANNER_ALLOWED_ORIGIN || "https://gather-event-planner-lilac.vercel.app";
  return origin === allowed;
}

function withinRateLimit(request) {
  const now = Date.now();
  const forwarded = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const client = forwarded.split(",")[0].trim().slice(0, 80);
  const entry = requestWindows.get(client);
  if (!entry || now - entry.startedAt >= WINDOW_MS) {
    requestWindows.set(client, { startedAt: now, count: 1 });
    if (requestWindows.size > 500) {
      for (const [key, value] of requestWindows) if (now - value.startedAt >= WINDOW_MS) requestWindows.delete(key);
    }
    return true;
  }
  entry.count += 1;
  return entry.count <= MAX_REQUESTS_PER_WINDOW;
}

async function requestAgent(stage, context, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7_500);
  try {
    const response = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: buildAgentMessages(stage, context),
        max_tokens: stage === "workhorse" ? 1_200 : 1_000,
        temperature: 0.2,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: `gather_${stage}`,
            strict: true,
            schema: AGENT_SCHEMAS[stage]
          }
        }
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      const error = new Error(`AI Gateway returned ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.length > 20_000) throw new Error("AI Gateway returned an invalid response.");
    return JSON.parse(content);
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(request) {
  if (request.method !== "POST") return reply(405, { error: "Use POST to request a planning step." });
  if (!isAllowedOrigin(request)) return reply(403, { error: "This planning endpoint accepts requests from the Gather app only." });
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return reply(415, { error: "Send the planning brief as JSON." });
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_LENGTH) return reply(413, { error: "The planning request is too large." });

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_LENGTH) return reply(413, { error: "The planning request is too large." });
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "Send a valid JSON planning request." });
  }
  if (!body || !["mastermind", "workhorse", "review"].includes(body.stage)) {
    return reply(400, { error: "Choose a valid planning agent." });
  }

  let event;
  try {
    event = validateEventBrief(body.event);
  } catch (error) {
    return reply(400, { error: error.message });
  }

  const token = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  if (!token) return reply(503, { error: "Live AI is unavailable here. Choose local planning instead." });
  if (!withinRateLimit(request)) return reply(429, { error: "The live planner is at its request limit. Wait a few minutes or use local planning." });

  try {
    if (body.stage === "mastermind") {
      const output = await requestAgent("mastermind", { event }, token);
      return reply(200, { assignments: normalizeAssignments(output) });
    }

    if (body.stage === "workhorse") {
      const assignments = normalizeAssignments({ assignments: body.assignments });
      const output = await requestAgent("workhorse", { event, assignments }, token);
      const plan = normalizeWorkhorse(output, event, assignments);
      return reply(200, { schedule: plan.schedule, budget: plan.budget, checklist: plan.checklist, summary: plan.summary });
    }

    const draft = body.plan;
    const assignments = normalizeAssignments({ assignments: draft?.assignments });
    const workhorsePlan = normalizeWorkhorse(draft, event, assignments);
    const output = await requestAgent("review", { event, plan: workhorsePlan }, token);
    const result = normalizeReview(output, event, assignments);
    return reply(200, result);
  } catch (error) {
    const status = error.name === "AbortError" ? 504 : (error.status === 429 ? 429 : 502);
    console.error("Gather AI planning step failed:", error.name || "Error");
    return reply(status, { error: "A live AI agent could not finish this step. You can switch to local planning." });
  }
}

