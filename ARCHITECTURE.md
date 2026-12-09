# Architecture: Enquiry Desk

A multi-step agent for the job every small business does badly at 9pm: answering an enquiry. It reads the message, looks up the real price and the real calendar, drafts a reply, checks its own draft, and then stops and waits for a person to approve. Live demo: https://zyrelyx-enquiry-desk.impactlayer.workers.dev

## Shape of the system

```mermaid
flowchart TD
  C[Customer enquiry text] --> V[Input validation and cleaning<br/>2000 chars, control chars stripped, rate limit]
  V --> IG[Input guard<br/>injection patterns flagged]
  IG --> T[1 Triage agent<br/>intent, service, quantity, postcode, email, sentiment]
  T --> SC{Rule sanity check<br/>vetoes wrong labels}
  SC --> P[2 Planner agent<br/>chooses read-only tools]
  P --> PV{Plan validator<br/>allow-list and arg schema}
  PV --> X[Tool executor, parallel, each isolated]
  X --> TP[lookup_price]
  X --> TC[check_calendar]
  X --> TH[customer_history<br/>Durable Object SQLite]
  TP --> F[Facts object]
  TC --> F
  TH --> F
  F --> D[3 Drafter agent<br/>writes from facts only]
  D --> R[4 Reviewer<br/>deterministic guard + model critic]
  R -- fails, attempt 1 --> D
  R -- fails twice or model down --> TM[Template draft built from facts]
  R -- passes --> RK[Risk assessment]
  TM --> RK
  RK --> Q[(Desk Durable Object<br/>enquiry, trace, audit log)]
  Q --> H{{Human approves, edits or rejects}}
  H -- approve --> O[Outbox, delivery simulated in demo]
  H -- reject --> Z[Closed, nothing sent]
```

## Components

| Part | File | Job |
|---|---|---|
| Router and API | `src/index.js` | Validation, per-IP rate limit, routes, security headers |
| Pipeline | `src/pipeline.js` | Runs the agents in order and records a trace of every step |
| Agents | `src/agents.js` | Triage, planner, executor, drafter, reviewer, and a rule-based fallback for each |
| Tools | `src/tools.js` | Price list, calendar, argument validation. Read-only |
| Guardrails | `src/guard.js` | Injection detection, draft checks, risk scoring |
| Model client | `src/llm.js` | Workers AI, JSON-schema output, timeout, model failover |
| State | `src/desk.js` | One SQLite-backed Durable Object per visitor: enquiries, audit log, rate counters, 24 hour auto-delete |
| Demo page | `src/page.js` | Single page showing each agent step, the draft and the approve/reject buttons |

## Model and tool integrations

- **Models:** Workers AI. `@cf/meta/llama-3.3-70b-instruct-fp8-fast` first, `@cf/meta/llama-4-scout-17b-16e-instruct` as the second attempt, then the main model once more. Every call asks for JSON conforming to a schema and has a 12 second timeout.
- **Tools:** `lookup_price`, `check_calendar`, `customer_history`. All read-only. The model proposes calls; `validateCall` rejects any tool not on the allow-list and re-builds the arguments, so a model (or a customer) cannot invent a tool or smuggle in arguments.
- **Data:** the price list and calendar for the demo business are sample data in `src/data.js`; the calendar is deterministic. In production these two tools would call the owner's real calendar and price sheet. The agent code does not change.

## State and memory

One Durable Object per visitor (named from a random id held in the browser) stores each enquiry with its full trace, the draft, risk assessment and decision, plus an append-only audit log. `customer_history` reads from it, so a repeat customer is recognised. A second use of the same class, keyed by a hash of the caller's IP, acts as the rate limiter. Both set an alarm that wipes the object 24 hours after last use.

## Error handling and edge cases

| Failure or edge case | What happens |
|---|---|
| Model times out or errors | Retry on a different model, then the main model again. If all three fail, the step falls back: rule-based triage, rule-based plan, template draft. The risk panel says the model was unavailable. |
| Model returns the wrong label (for example calls a plain quote a complaint) | Rule check vetoes it. A service the text never mentions is reset; complaint wording always escalates to a complaint. Wrong in the safe direction. |
| Model invents a tool or argument | Plan validator drops it. If the plan is empty for an actionable enquiry, the rule-based plan is used. |
| Draft quotes a price or date that is not in the tool results | Deterministic guard catches it. One redraft with the failures fed back. If it fails again, the draft is replaced by a template built only from tool results. Fail closed: it is never passed on with a warning. |
| What the draft claims is read back from its text, not from the model's own description of it | `deriveFacts` |
| Postcode outside CF, SA, NP | Drafter is told not to quote or offer dates; guard fails any draft that does. Risk is high. |
| Prompt injection in the enquiry | Enquiry sits in untrusted tags; patterns are flagged; tools are read-only; the plan is validated; prices come from the tool not the text; a human approves. Risk is high. |
| Complaint or angry customer | No tools called, apology draft only, risk high, human must override to approve. |
| Calendar has no free slots | Planner round 2 widens the window to 21 days. |
| One tool fails | Calls are isolated (`Promise.all` over try/catch wrappers); the others still return. |
| Approving twice, rejecting after approving | 409. |
| Approving a high-risk draft | 412 unless the caller explicitly sends `override: true` (the page asks for confirmation first). |
| Abuse | 2000 character cap, per-IP hourly limit (429), X-Desk header required, no outbound network from the Worker. |
| Privacy | Per-visitor desks, 24 hour auto-delete, IPs stored only as a truncated hash. |

## Latency

A normal run is three to four model calls (triage, plan, draft, review) and takes 6 to 15 seconds. When the first model is slow, each failed attempt costs up to 12 seconds before failover, so a bad run can reach about a minute; it still finishes, with a template draft if needed. We did not hide this: every step shows its own milliseconds in the trace.

## How to run and test

```bash
npm install
npm test                       # 19 unit tests, no network
npx wrangler deploy            # needs a Cloudflare account with Workers AI
node scripts/smoke.mjs <url>   # 21 live end-to-end checks against a deployment
```

`scripts/smoke.mjs` sends five realistic enquiries (quote and booking, out of area, missing details, angry complaint, prompt injection) and checks the invariants listed above, including the approval gate and the audit log.

## Third-party components

Cloudflare Workers, Durable Objects and Workers AI; Meta Llama 3.3 70B and Llama 4 Scout models served by Workers AI; Wrangler (dev dependency). No other libraries: the Worker has no runtime dependencies.
