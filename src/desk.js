// Durable Object: one "desk" (inbox) per visitor, holding enquiries, drafts and the audit log
// in SQLite. Also used as a tiny per-IP rate limiter. All data self-deletes 24 h after last use.
import { DurableObject } from "cloudflare:workers";

const TTL = 24 * 3600 * 1000;

export class Desk extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS enquiries (id TEXT PRIMARY KEY, created INTEGER, email TEXT, status TEXT, data TEXT);
      CREATE TABLE IF NOT EXISTS audit (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, enquiry TEXT, action TEXT, detail TEXT);
      CREATE TABLE IF NOT EXISTS hits (at INTEGER);`);
  }
  async touch() { await this.ctx.storage.setAlarm(Date.now() + TTL); }
  async alarm() { await this.ctx.storage.deleteAll(); }

  // rate limit: max `limit` hits per hour
  async hit(limit) {
    const since = Date.now() - 3600000;
    this.sql.exec("DELETE FROM hits WHERE at < ?", since);
    const n = this.sql.exec("SELECT COUNT(*) c FROM hits").one().c;
    if (n >= limit) return { allowed: false, used: n, limit };
    this.sql.exec("INSERT INTO hits VALUES (?)", Date.now());
    await this.touch();
    return { allowed: true, used: n + 1, limit };
  }
  history(email) {
    if (!email) return { ok: true, previous_enquiries: 0 };
    const n = this.sql.exec("SELECT COUNT(*) c FROM enquiries WHERE email = ?", email.toLowerCase()).one().c;
    return { ok: true, previous_enquiries: n };
  }
  save(rec) {
    this.sql.exec("INSERT OR REPLACE INTO enquiries VALUES (?,?,?,?,?)", rec.id, rec.created, (rec.email ?? "").toLowerCase(), rec.status, JSON.stringify(rec));
    this.sql.exec("INSERT INTO audit (at, enquiry, action, detail) VALUES (?,?,?,?)", Date.now(), rec.id, "saved:" + rec.status, "");
    return this.touch();
  }
  list() {
    return this.sql.exec("SELECT data FROM enquiries ORDER BY created DESC LIMIT 25").toArray().map((r) => JSON.parse(r.data));
  }
  get(id) {
    const r = this.sql.exec("SELECT data FROM enquiries WHERE id = ?", id).toArray()[0];
    return r ? JSON.parse(r.data) : null;
  }
  audit(id) {
    return this.sql.exec("SELECT at, action, detail FROM audit WHERE enquiry = ? ORDER BY n", id).toArray();
  }
  async decide(id, action, { body, override }) {
    const rec = this.get(id);
    if (!rec) return { error: "not_found", code: 404 };
    if (rec.status !== "pending_approval") return { error: `already ${rec.status}`, code: 409 };
    if (action === "approve") {
      if (rec.risk.level === "high" && !override) return { error: "high-risk draft: confirm with override", code: 412 };
      if (typeof body === "string" && body.trim() && body !== rec.draft.body) {
        rec.draft.body_original = rec.draft.body;
        rec.draft.body = body.slice(0, 2000);
        rec.draft.edited_by_human = true;
      }
      rec.status = "approved_sent";
      rec.outbox = { to: rec.triage.customer_email ?? "(no email given)", at: Date.now(), delivery: "simulated (demo does not send email)" };
    } else if (action === "reject") {
      rec.status = "rejected";
    } else return { error: "bad_action", code: 400 };
    this.sql.exec("INSERT INTO audit (at, enquiry, action, detail) VALUES (?,?,?,?)", Date.now(), id, action, override ? "override" : "");
    await this.save(rec);
    return { rec };
  }
}
