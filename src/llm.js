// Thin wrapper over Workers AI: JSON-schema constrained output, a timeout,
// one retry on a fallback model, and a typed error so the pipeline can degrade.
export const MODEL_MAIN = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const MODEL_FALLBACK = "@cf/meta/llama-4-scout-17b-16e-instruct";

export class LLMError extends Error {}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new LLMError("model timeout")), ms))]);
}

export async function callJSON(env, { system, user, schema, name = "out", timeoutMs = 12000, max_tokens = 700 }) {
  const attempts = [MODEL_MAIN, MODEL_FALLBACK, MODEL_MAIN]; // a different model second, in case one is slow or down
  const errors = [];
  for (const model of attempts) {
    const t0 = Date.now();
    try {
      const res = await withTimeout(
        env.AI.run(model, {
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
          response_format: { type: "json_schema", json_schema: schema },
          max_tokens,
          temperature: 0.2,
        }),
        timeoutMs,
      );
      let out = res?.response ?? res;
      if (typeof out === "string") out = JSON.parse(out.replace(/^```(?:json)?|```$/g, "").trim());
      if (!out || typeof out !== "object") throw new LLMError("model returned no object");
      return { data: out, model, ms: Date.now() - t0 };
    } catch (e) {
      errors.push(String(e?.message ?? e).slice(0, 120));
    }
  }
  throw new LLMError(`model failed after ${errors.length} attempts: ${errors.join(" | ")}`);
}
