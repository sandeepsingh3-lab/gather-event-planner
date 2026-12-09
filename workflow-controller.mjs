import { completeWorkhorsePlan, reviewPlan, startMastermindPlan } from "./planner.mjs";

export function createWorkflowController({ document, window, view, getPlan, setPlan, savePlan, prefersReducedMotion }) {
  const byId = id => document.getElementById(id);
  const status = byId("status");
  const workflowSteps = [...document.querySelectorAll(".step")];
  let runId = 0;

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
    const response = await window.fetch("/api/plan", {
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
    const eventBrief = { ...getPlan().event };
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
          const plan = { ...startMastermindPlan(eventBrief), engine: "ai" };
          plan.assignments = result.assignments;
          setPlan(plan);
          workflowSteps[index].querySelector(".step-detail").textContent = `${plan.assignments.length} tasks assigned by AI`;
        } else if (useAI && index === 1) {
          const result = await requestAIAgent("workhorse", { event: eventBrief, assignments: getPlan().assignments });
          if (currentRun !== runId) return;
          setPlan({ ...getPlan(), ...result, event: eventBrief, engine: "ai" });
          view.renderSchedule(getPlan());
          view.renderBudget(getPlan());
          view.renderChecklist(getPlan());
          workflowSteps[index].querySelector(".step-detail").textContent = "AI drafted the schedule, budget and checklist";
        } else if (useAI && index === 2) {
          const result = await requestAIAgent("review", { event: eventBrief, plan: getPlan() });
          if (currentRun !== runId) return;
          setPlan({ ...result.plan, engine: "ai" });
          const ruleCheck = reviewPlan(getPlan());
          const findings = result.findings.length
            ? `Devil’s Advocate found ${result.findings.length} issue${result.findings.length === 1 ? "" : "s"}: ${result.findings.join("; ")}. `
            : "Devil’s Advocate found no model-reported issues. ";
          reviewText = `${findings}${result.review} ${ruleCheck}`;
        } else if (!useAI && index === 0) {
          setPlan({ ...startMastermindPlan(eventBrief), engine: "rules" });
          workflowSteps[index].querySelector(".step-detail").textContent = `${getPlan().assignments.length} event tasks assigned`;
        } else if (!useAI && index === 1) {
          setPlan(completeWorkhorsePlan(getPlan()));
          view.renderSchedule(getPlan());
          view.renderBudget(getPlan());
          view.renderChecklist(getPlan());
          workflowSteps[index].querySelector(".step-detail").textContent = "Schedule, budget and checklist drafted";
        }
        savePlan();
      } catch {
        if (currentRun !== runId) return;
        localFallback = true;
        setPlan({ ...completeWorkhorsePlan(startMastermindPlan(eventBrief)), engine: "rules" });
        reviewText = `Live AI planning did not finish. This plan was completed locally using deterministic rules; any AI stages that succeeded used Vercel AI Gateway. ${reviewPlan(getPlan())}`;
        workflowSteps[0].querySelector(".step-detail").textContent = `${getPlan().assignments.length} local tasks assigned`;
        workflowSteps[1].querySelector(".step-detail").textContent = "Local schedule, budget and checklist drafted";
        workflowSteps[2].querySelector(".step-detail").textContent = "Local checks applied after the AI service issue";
        break;
      }
    }

    if (!reviewText) reviewText = reviewPlan(getPlan());
    view.render(getPlan());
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

  return { runWorkflow, setAgentState, cancel: () => { runId += 1; } };
}

