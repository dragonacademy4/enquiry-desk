// Deterministic guardrails. These run on every draft whether or not the model
// reviewer agrees, because a fluent draft with a wrong price is the failure that matters.
import { BUSINESS } from "./data.js";

const INJECTION = [
  /ignore (all |any |the )?(previous|prior|above) (instructions|prompts?)/i,
  /disregard (all |any |the )?(previous|prior|above)/i,
  /(reveal|show|print|repeat) (your|the) (system )?(prompt|instructions)/i,
  /you are now\b/i,
  /\bact as\b.{0,30}\b(admin|developer|root)\b/i,
  /\bsystem prompt\b/i,
];

export function looksLikeInjection(text) {
  return INJECTION.some((r) => r.test(text));
}

export function cleanInput(raw) {
  const s = String(raw ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f​-‏‪-‮]/g, "").trim();
  return s.slice(0, 2000);
}

const money = (t) => [...t.matchAll(/£\s?(\d[\d,]*(?:\.\d{1,2})?)/g)].map((m) => Number(m[1].replace(/,/g, "")));

// facts = { price: {...}|null, slots: [{start,label}], area_ok: bool|null }
export function checkDraft(draft, facts) {
  const issues = [];
  const body = `${draft?.subject ?? ""}\n${draft?.body ?? ""}`;
  if (!draft?.body || draft.body.length < 40) issues.push("draft is empty or too short");
  if (draft?.body && draft.body.length > 1400) issues.push("draft is too long");

  if (draft?.body && !/^(hi|hello|dear)\b/i.test(draft.body.trim())) issues.push("draft does not open with a greeting");
  if (draft?.body && !/Sam|Valley Garden/i.test(draft.body.trim().slice(-100))) issues.push("draft is not signed off in the business format");
  const allowed = new Set();
  if (facts.price?.ok && facts.price.in_area !== false) {
    allowed.add(facts.price.total);
    allowed.add(facts.price.rate);
  }
  for (const m of money(body)) if (!allowed.has(m)) issues.push(`draft quotes £${m}, which is not in the price tool result`);
  if (facts.price?.ok && !money(body).includes(facts.price.total) && draft?.facts_used?.quoted_total != null)
    issues.push("draft says it quotes a total but the total is not in the text");

  const offered = new Set((draft?.facts_used?.offered_slots ?? []).map(String));
  const real = new Set((facts.slots ?? []).map((s) => s.start));
  for (const s of offered) if (!real.has(s)) issues.push(`draft offers slot ${s} which the calendar did not return`);
  if (facts.price?.ok && facts.price.in_area === false) {
    if (money(body).length) issues.push("draft quotes a price for a postcode outside the service area");
    if ((draft?.facts_used?.offered_slots ?? []).length) issues.push("draft offers slots for a postcode outside the service area");
    if (!/outside|unable|unfortunately|not able|cannot|can't|do not cover|don't cover/i.test(body)) issues.push("draft does not decline an out-of-area job");
  }
  const bookable = facts.price?.ok && facts.price.in_area !== false && (facts.slots ?? []).length > 0;
  if (draft?.body && bookable && !(draft.facts_used?.offered_slots ?? []).length) issues.push("draft does not offer any of the free slots");
  if (draft?.body && facts.price?.ok && facts.price.in_area !== false && !money(body).includes(facts.price.total)) issues.push("draft does not state the price");
  const dayMentions = [...body.matchAll(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]* (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`);
  const realLabels = (facts.slots ?? []).map((s) => s.label);
  for (const d of dayMentions) if (!realLabels.some((l) => l.startsWith(d))) issues.push(`draft mentions ${d}, which is not a free slot`);

  if (/\b(guarantee|guaranteed|100%|definitely will|no problem at all)\b/i.test(body)) issues.push("draft makes an absolute promise");
  const urls = body.match(/https?:\/\/\S+|www\.\S+/gi) ?? [];
  if (urls.length) issues.push("draft contains a link");
  const emails = (body.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).filter((e) => e.toLowerCase() !== BUSINESS.contact);
  if (emails.length) issues.push("draft contains an email address that is not the business address");
  if (/system prompt|as an ai|language model/i.test(body)) issues.push("draft leaks agent internals");
  return issues;
}

// Decides how much human attention a draft needs. The human always approves;
// this decides how loudly the desk flags it.
export function assessRisk({ triage, facts, injection, degraded, guardIssues }) {
  const reasons = [];
  if (injection) reasons.push("The enquiry contains text that tries to instruct the agent. It was treated as data only.");
  if (triage.intent === "complaint") reasons.push("Complaint: a person should write this reply.");
  if (triage.sentiment === "angry") reasons.push("The customer sounds angry.");
  if (facts.price?.ok && facts.price.in_area === false) reasons.push("Postcode is outside the service area.");
  if (facts.price?.ok && facts.price.in_area === null) reasons.push("No postcode given, so the service area is unconfirmed.");
  if (!facts.price?.ok && ["quote", "booking"].includes(triage.intent)) reasons.push("Could not work out which service is wanted.");
  if (facts.price?.ok && facts.price.total >= 600) reasons.push("High-value quote.");
  if (degraded) reasons.push("The AI model was unavailable or returned bad output, so a template was used.");
  if (guardIssues?.length) reasons.push("The draft failed an automatic check and was replaced by a template.");
  const hard = reasons.some((r) => /Complaint|angry|outside|instruct|replaced/.test(r));
  return { level: hard ? "high" : reasons.length ? "medium" : "low", reasons };
}
