import { Desk } from "./desk.js";
import { runPipeline } from "./pipeline.js";
import { cleanInput } from "./guard.js";
import { PAGE } from "./page.js";
import { MODEL_MAIN } from "./llm.js";
import { SAMPLES } from "./samples.js";
export { Desk };

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const deskOf = (env, id) => env.DESK.get(env.DESK.idFromName(id));

async function ipKey(req) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return "ip:" + [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (req.method === "GET" && path === "/") return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" } });
      if (req.method === "GET" && path === "/api/health") return json({ ok: true, model: MODEL_MAIN, time: new Date().toISOString() });
      if (req.method === "GET" && path === "/api/samples") return json(SAMPLES);

      if (!path.startsWith("/api/")) return json({ error: "not_found" }, 404);
      const deskId = req.headers.get("x-desk") ?? "";
      if (!/^[a-z0-9]{16,40}$/.test(deskId)) return json({ error: "missing or invalid X-Desk header (16-40 lowercase alphanumerics)" }, 400);
      const desk = deskOf(env, "desk:" + deskId);

      if (req.method === "GET" && path === "/api/enquiries") return json({ enquiries: (await desk.list()).map(({ trace, ...r }) => r) });

      if (req.method === "POST" && path === "/api/enquiries") {
        const lim = await deskOf(env, await ipKey(req)).hit(Number(env.RATE_PER_HOUR) || 60);
        if (!lim.allowed) return json({ error: "rate_limited", detail: `${Number(env.RATE_PER_HOUR) || 60} enquiries per hour per visitor on the demo` }, 429);
        let body;
        try { body = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
        const text = cleanInput(body?.text);
        if (text.length < 10) return json({ error: "enquiry text must be at least 10 characters" }, 400);
        const t0 = Date.now();
        const out = await runPipeline(env, text, { historyFn: (email) => desk.history(email) });
        const rec = { id: crypto.randomUUID().slice(0, 8), created: Date.now(), email: out.triage.customer_email, input: text, ...out, total_ms: Date.now() - t0 };
        await desk.save(rec);
        return json(rec, 201);
      }

      const m = path.match(/^\/api\/enquiries\/([a-f0-9-]{8})(?:\/(approve|reject|audit))?$/);
      if (m) {
        const [, id, act] = m;
        if (req.method === "GET" && !act) { const r = await desk.get(id); return r ? json(r) : json({ error: "not_found" }, 404); }
        if (req.method === "GET" && act === "audit") return json({ audit: await desk.audit(id) });
        if (req.method === "POST" && (act === "approve" || act === "reject")) {
          let b = {};
          try { b = await req.json(); } catch { /* empty body allowed */ }
          const r = await desk.decide(id, act, { body: b?.body, override: b?.override === true });
          return r.error ? json({ error: r.error }, r.code) : json(r.rec);
        }
      }
      return json({ error: "not_found" }, 404);
    } catch (e) {
      console.error("unhandled", e?.stack ?? e);
      return json({ error: "internal", detail: "Something went wrong. Nothing was sent." }, 500);
    }
  },
};
