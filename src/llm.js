// Thin wrapper over Workers AI: JSON-schema constrained output, a timeout,
// one retry on a fallback model, and a typed error so the pipeline can degrade.
import { attemptSpan } from "./trace.js";
export const MODEL_MAIN = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const MODEL_FALLBACK = "@cf/meta/llama-4-scout-17b-16e-instruct";

export class LLMError extends Error {}

// Cancels the request as well as giving up on it: a bare Promise.race left slow calls running (and billing).
async function runWithTimeout(env, model, inputs, ms) {
  const ac = new AbortController();
  let timer;
  const gaveUp = new Promise((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new LLMError("model timeout")); }, ms); });
  try {
    return await Promise.race([env.AI.run(model, inputs, { signal: ac.signal }), gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

// A model that hits its token limit often leaves a good answer inside broken JSON. Keep the complete
// string fields; the caller still requires every field it needs and the guardrails still check the text.
export function parseReply(text, required = []) {
  const clean = String(text).replace(/^```(?:json)?|```$/g, "").trim();
  try { return JSON.parse(clean); } catch { /* fall through to salvage */ }
  const out = {};
  for (const m of clean.matchAll(/"([a-z_]+)"\s*:\s*("(?:[^"\\]|\\.)*")/gi)) {
    try { out[m[1]] ??= JSON.parse(m[2]); } catch { /* skip a field that is not valid on its own */ }
  }
  if (!required.length || required.some((k) => !(k in out))) throw new LLMError("model returned broken JSON");
  return out;
}

export async function callJSON(env, { system, user, schema, name = "out", timeoutMs = 12000, max_tokens = 700, salvage = [] }) {
  const attempts = [MODEL_MAIN, MODEL_FALLBACK, MODEL_MAIN]; // a different model second, in case one is slow or down
  const errors = [];
  const messages = [{ role: "system", content: system }, { role: "user", content: user }];
  for (const [i, model] of attempts.entries()) {
    const t0 = Date.now();
    try {
      const data = await attemptSpan(name, model, i + 1, async () => {
        const res = await runWithTimeout(env, model, { messages, response_format: { type: "json_schema", json_schema: schema }, max_tokens, temperature: 0.2 }, timeoutMs);
        let out = res?.response ?? res;
        // Only plain text replies are salvaged: a draft is the one call where a partial object is safe to use.
        if (typeof out === "string") out = parseReply(out, salvage);
        if (!out || typeof out !== "object") throw new LLMError("model returned no object");
        return out;
      });
      return { data, model, ms: Date.now() - t0 };
    } catch (e) {
      errors.push(String(e?.message ?? e).slice(0, 120));
    }
  }
  throw new LLMError(`model failed after ${errors.length} attempts: ${errors.join(" | ")}`);
}
