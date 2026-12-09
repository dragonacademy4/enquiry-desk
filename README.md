# Enquiry Desk

A multi-step AI agent that answers customer enquiries for a small business, with a person approving every reply.

Live demo: https://zyrelyx-enquiry-desk.impactlayer.workers.dev (sample business, sample prices and calendar, no email is ever sent)

Built in December 2026. See [ARCHITECTURE.md](ARCHITECTURE.md) for the design, the diagram and how each failure is handled.

**What it does.** Paste an enquiry. Four agents work through it: triage (what do they want?), planner (which tools?), drafter (reply from facts only) and reviewer (is every price and date in the reply real?). The result is a draft, a risk rating and a full trace. You approve, edit or reject. Nothing is sent without that click.

**Tracing.** Set the `SENTRY_DSN` secret and every run is traced in Sentry: one span per agent and per tool call, with model calls and token usage picked up by `@sentry/cloudflare`.

**Run it.**
```bash
npm install && npm test
npx wrangler deploy        # Cloudflare account with Workers AI
node scripts/smoke.mjs https://<your-worker>.workers.dev
```

**API.** All calls except `/api/health` and `/api/samples` need an `X-Desk` header (16 to 40 lowercase letters or digits, you choose it; it names your private inbox).

| Method and path | Purpose |
|---|---|
| `POST /api/enquiries` `{ "text": "..." }` | Run the agents, returns the record with trace |
| `GET /api/enquiries` | Your inbox |
| `GET /api/enquiries/:id` | One record with trace |
| `POST /api/enquiries/:id/approve` `{ "body"?, "override"? }` | Approve (optionally edited). High risk needs `override: true` |
| `POST /api/enquiries/:id/reject` | Reject |
| `GET /api/enquiries/:id/audit` | Audit log |

**Honest limits.** The calendar and price list are sample data. Email delivery is simulated. The models are open-weight models on Workers AI, which are slower and less consistent than frontier models; the guardrails exist because of that. All code was written in December 2026.

Licence: MIT.
