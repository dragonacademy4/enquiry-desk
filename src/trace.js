// Thin tracing seam. The Worker plugs Sentry in at start-up; unit tests run with no tracer at all.
let tracer = null;
export const setTracer = (t) => { tracer = t; };
const j = (v) => JSON.stringify(v).slice(0, 4000);
const noop = { setAttribute() {}, setAttributes() {}, setStatus() {} };
const span = (op, name, attributes, fn) => (tracer ? tracer.startSpan({ op, name, attributes: { "gen_ai.operation.name": op.replace("gen_ai.", ""), ...attributes } }, fn) : fn(noop));

export const agentSpan = (agent, fn) => span("gen_ai.invoke_agent", `invoke_agent ${agent}`, { "gen_ai.agent.name": agent }, fn);
// Model calls themselves are traced by the Sentry SDK (it instruments the Workers AI binding), so this
// span deliberately carries no gen_ai attributes: adding them counted every call and token twice.
export const attemptSpan = (agent, model, attempt, fn) =>
  (tracer ? tracer.startSpan({ op: "function", name: `llm attempt ${attempt} (${agent})`, attributes: { "app.agent": agent, "app.llm.model": model, "app.llm.attempt": attempt } }, fn) : fn(noop));
export const toolSpan = (tool, args, fn) =>
  span("gen_ai.execute_tool", `execute_tool ${tool}`, { "gen_ai.tool.name": tool, "gen_ai.tool.call.arguments": j(args) }, fn);
