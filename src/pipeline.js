// Orchestrates the agents for one enquiry and records a trace of every step.
import { triage, plan, execute, factsFrom, draft, review, templateDraft } from "./agents.js";
import { looksLikeInjection, assessRisk, checkDraft } from "./guard.js";
import { LLMError } from "./llm.js";
import { agentSpan } from "./trace.js";

export async function runPipeline(env, text, { historyFn, now = new Date() }) {
  const trace = [];
  const step = (name, detail) => trace.push({ step: name, at: Date.now(), ...detail });
  const injection = looksLikeInjection(text);
  if (injection) step("guard.input", { note: "Injection-style text detected. Enquiry is still processed as data; flagged for the human." });

  const tr = await agentSpan("triage", () => triage(env, text));
  step("triage", { model: tr.model, ms: tr.ms, output: tr.triage, degraded: tr.degraded, error: tr.error, sanity_notes: tr.notes });
  let degraded = tr.degraded;

  const pl = await agentSpan("planner", () => plan(env, tr.triage));
  step("planner", { model: pl.model, ms: pl.ms, source: pl.source, calls: pl.calls });
  if (pl.source.startsWith("rules")) degraded = true;

  const results = await execute(pl.calls, { historyFn, now });
  for (const r of results) step(`tool.${r.tool}`, { ms: r.ms, round: r.round ?? 1, args: r.args, ok: r.ok, result: r.result });
  const facts = factsFrom(results);

  let d, guardIssues = [], modelIssues = [], attempts = 0, usedTemplate = false;
  let feedback = [];
  const skipModelDraft = tr.triage.intent === "spam";
  while (attempts < 2 && !skipModelDraft) {
    attempts++;
    try {
      d = await agentSpan("drafter", () => draft(env, tr.triage, facts, feedback));
    } catch (e) {
      if (!(e instanceof LLMError)) throw e;
      step("drafter", { attempt: attempts, error: e.message });
      degraded = true; d = null; break;
    }
    const rv = await agentSpan("reviewer", () => review(env, d, facts, tr.triage));
    guardIssues = rv.issues; modelIssues = rv.modelIssues;
    step("drafter", { attempt: attempts, model: d.model, ms: d.ms, source: d.source });
    step("reviewer", { attempt: attempts, model: rv.model, ms: rv.ms, guard_issues: guardIssues, model_issues: modelIssues, passed: !guardIssues.length && !modelIssues.length });
    if (!guardIssues.length && !modelIssues.length) break;
    feedback = [...guardIssues, ...modelIssues];
  }
  let replaced = false;
  if (!d || guardIssues.length) {
    // Fail closed: a draft that breaks a hard rule is replaced, never sent on with a warning.
    replaced = !!d;
    d = templateDraft(tr.triage, facts);
    usedTemplate = true;
    const after = checkDraft(d, facts);
    step("fallback.template", { reason: replaced ? "draft failed automatic checks twice" : "model unavailable", template_issues: after });
    guardIssues = replaced ? guardIssues : [];
  }
  if (skipModelDraft) { d = { subject: "", body: "", facts_used: { quoted_total: null, offered_slots: [] }, source: "none" }; }

  const risk = assessRisk({ triage: tr.triage, facts, injection, degraded: degraded || usedTemplate && !replaced, guardIssues: replaced ? guardIssues : [] });
  const status = tr.triage.intent === "spam" ? "discarded_spam" : "pending_approval";
  step("risk", risk);
  return { triage: tr.triage, facts, draft: d, modelIssues: usedTemplate ? [] : modelIssues, risk, status, trace, injection };
}
