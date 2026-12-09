// Read-only tools the agent can call. Every tool validates its own arguments and
// returns plain JSON. Nothing here can send, book or change anything.
import { SERVICES, BUSINESS } from "./data.js";

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function parseDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? null : d;
}

export function postcodeArea(pc) {
  if (typeof pc !== "string") return null;
  const m = pc.trim().toUpperCase().match(/^([A-Z]{1,2})\d/);
  return m ? m[1] : null;
}

export function lookupPrice({ service, quantity, postcode }) {
  const svc = SERVICES[service];
  if (!svc) return { ok: false, error: `unknown service "${service}"` };
  let q = Number(quantity);
  if (!Number.isFinite(q) || q <= 0) q = svc.min;
  q = Math.min(q, 40);
  const billable = Math.max(q, svc.min);
  const raw = Math.round(billable * svc.rate * 100) / 100;
  const total = Math.max(raw, svc.minCharge);
  const area = postcodeArea(postcode);
  return {
    ok: true,
    service,
    label: svc.label,
    unit: svc.unit,
    rate: svc.rate,
    quantity: q,
    billable_quantity: billable,
    total,
    currency: "GBP",
    minimum_applied: total > raw,
    in_area: area ? BUSINESS.area.includes(area) : null, // null = postcode unknown
    slot_type: svc.slot,
    note: "Fixed price subject to a quick photo check on arrival.",
  };
}

// Deterministic sample calendar: weekdays only, a morning (09:00) and afternoon (13:00)
// half-day slot, roughly one in three already taken. Replace with a real calendar API.
export function checkCalendar({ from, days = 10, slot_type = "half", now = new Date() }) {
  let start = parseDate(from);
  const today = parseDate(isoDate(now));
  if (!start || start < today) start = today;
  const n = Math.min(Math.max(Number(days) || 10, 1), 21);
  const out = [];
  for (let i = 1; i <= n + 1 && out.length < 6; i++) {
    const d = new Date(start.getTime() + i * DAY); // earliest is tomorrow
    if (d - start > n * DAY) break;
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const date = isoDate(d);
    const am = hash(date + "am") % 3 !== 0;
    const pm = hash(date + "pm") % 3 !== 0;
    const label = (t) => `${DAYS[dow]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${t}`;
    if (slot_type === "full") {
      if (am && pm) out.push({ start: `${date}T09:00`, label: label("all day from 9am"), kind: "full" });
    } else {
      if (am) out.push({ start: `${date}T09:00`, label: label("9am"), kind: "half" });
      if (pm && out.length < 6) out.push({ start: `${date}T13:00`, label: label("1pm"), kind: "half" });
    }
  }
  return { ok: true, from: isoDate(start), slot_type, slots: out };
}

export const TOOL_SPECS = {
  lookup_price: "lookup_price(service, quantity, postcode): fixed price for a job. quantity is hours, trees, stumps, days or visits depending on the service.",
  check_calendar: "check_calendar(from, days, slot_type): next free slots from an ISO date. slot_type is half or full.",
  customer_history: "customer_history(email): how many earlier enquiries this email address has made.",
};

// Validates a planned call from the model before anything runs.
export function validateCall(call) {
  if (!call || typeof call !== "object") return null;
  const a = call.args && typeof call.args === "object" ? call.args : {};
  switch (call.tool) {
    case "lookup_price":
      if (!SERVICES[a.service]) return null;
      return { tool: "lookup_price", args: { service: a.service, quantity: Number(a.quantity) || null, postcode: typeof a.postcode === "string" ? a.postcode.slice(0, 10) : null } };
    case "check_calendar":
      return { tool: "check_calendar", args: { from: parseDate(a.from) ? a.from : null, days: Math.min(Math.max(Number(a.days) || 10, 1), 21), slot_type: a.slot_type === "full" ? "full" : "half" } };
    case "customer_history":
      if (typeof a.email !== "string" || !/^[^\s@]{1,64}@[^\s@]{1,255}$/.test(a.email)) return null;
      return { tool: "customer_history", args: { email: a.email.toLowerCase() } };
    default:
      return null;
  }
}
