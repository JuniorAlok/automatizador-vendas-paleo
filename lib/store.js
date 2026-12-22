// Storage abstraído. MemoryStore roda local/teste sem dependências.
// UpstashStore usa Redis REST (fetch) — caminho recomendado na Vercel
// (integração KV/Upstash injeta KV_REST_API_URL/KV_REST_API_TOKEN).
// SupabaseStore usa PostgREST (fetch) com a service_role key SOMENTE no servidor.
// Ordem em createStore: Upstash > Supabase > memória.
// Interface comum (tudo async):
//   hasEvent(eventId) / recordEvent(event)
//   hasAttended(automationId, personId) / recordAttended(record)
//   listAttended(limit) / listExceptions(limit)
//   getGateState(automationId, personId) / setGateState(automationId, personId, state)
//   countSendsSince(isoDate)
//   getJson(key) / setJson(key, value, ttlSec?)
//   primitivas KV (chave = sufixo após o prefixo "mc:") p/ métricas/leads/ads:
//   rawGet/rawSet(key, string, {ttlSec, nx})/rawDel/rawIncr(key, ttlSec)
//   rawSAdd(key, member, ttlSec)/rawSMembers(key)
//   rawZAdd(key, score, member)/rawZRevRange(key, start, stop)
//   rawZRemRangeByRank(key, start, stop)/rawMGet(keys)
// Supabase: primitivas via tabela mc_kv (best-effort, read-modify-write);
// rode supabase/schema.sql atualizado. Produção recomendada segue Upstash.

export class MemoryStore {
  constructor() {
    this.events = new Map();
    this.attended = [];
    this.exceptions = [];
    this.gates = new Map();
    this.sends = [];
    this.json = new Map();
    this.kv = new Map();   // key -> { value: string, expiresAt: number|null }
    this.sets = new Map(); // key -> Set<string>
    this.zsets = new Map(); // key -> Map<member, score>
  }
  #live(key) {
    const row = this.kv.get(key);
    if (!row) return null;
    if (row.expiresAt && row.expiresAt <= Date.now()) { this.kv.delete(key); return null; }
    return row;
  }
  async rawGet(key) { return this.#live(key)?.value ?? null; }
  async rawSet(key, value, { ttlSec = null, nx = false } = {}) {
    if (nx && this.#live(key)) return false;
    this.kv.set(key, { value: String(value), expiresAt: ttlSec ? Date.now() + ttlSec * 1000 : null });
    return true;
  }
  async rawDel(key) { this.kv.delete(key); this.sets.delete(key); this.zsets.delete(key); }
  async rawIncr(key, ttlSec = null) {
    const next = (Number(this.#live(key)?.value) || 0) + 1;
    await this.rawSet(key, String(next), { ttlSec });
    return next;
  }
  async rawSAdd(key, member, ttlSec = null) {
    const set = this.sets.get(key) || new Set();
    set.add(String(member));
    this.sets.set(key, set);
    if (ttlSec) this.kv.set(`__ttl:${key}`, { value: "1", expiresAt: Date.now() + ttlSec * 1000 });
    return set.size;
  }
  async rawSMembers(key) {
    if (this.kv.has(`__ttl:${key}`) && !this.#live(`__ttl:${key}`)) { this.sets.delete(key); return []; }
    return [...(this.sets.get(key) || [])];
  }
  async rawZAdd(key, score, member) {
    const z = this.zsets.get(key) || new Map();
    z.set(String(member), Number(score));
    this.zsets.set(key, z);
    return z.size;
  }
  #zSorted(key) {
    return [...(this.zsets.get(key) || new Map()).entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  }
  async rawZRevRange(key, start, stop) {
    const desc = this.#zSorted(key).reverse().map(([m]) => m);
    return desc.slice(start, stop < 0 ? undefined : stop + 1);
  }
  async rawZRemRangeByRank(key, start, stop) {
    const asc = this.#zSorted(key);
    const end = stop < 0 ? asc.length + stop : stop;
    const z = this.zsets.get(key);
    let removed = 0;
    for (let i = Math.max(0, start); i <= Math.min(end, asc.length - 1); i++) { z.delete(asc[i][0]); removed++; }
    return removed;
  }
  async rawMGet(keys) { return Promise.all(keys.map((k) => this.rawGet(k))); }
  async getJson(key) {
    if (this.json.has(key)) return structuredClone(this.json.get(key));
    const raw = await this.rawGet(key);
    if (raw == null) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  async setJson(key, value, ttlSec = null) {
    this.json.set(key, structuredClone(value));
    await this.rawSet(key, JSON.stringify(value), { ttlSec });
  }
  async hasEvent(id) { return this.events.has(id); }
  async recordEvent(event) { this.events.set(event.id, { ...event, recordedAt: new Date().toISOString() }); }
  async hasAttended(automationId, personId) {
    return this.attended.some((a) => a.automationId === automationId && a.personId === personId && a.status === "sent");
  }
  async recordAttended(record) {
    const row = { ...record, createdAt: new Date().toISOString() };
    this.attended.push(row);
    if (record.status === "sent") this.sends.push(row.createdAt);
    if (record.status === "exception") this.exceptions.push(row);
    return row;
  }
  async listAttended(limit = 100) { return [...this.attended].slice(-limit).reverse(); }
  async listExceptions(limit = 100) { return [...this.exceptions].slice(-limit).reverse(); }
  async getGateState(automationId, personId) { return this.gates.get(`${automationId}:${personId}`) || null; }
  async setGateState(automationId, personId, state) { this.gates.set(`${automationId}:${personId}`, state); }
  async countSendsSince(iso) { return this.sends.filter((s) => s >= iso).length; }
}

export class SupabaseStore {
  constructor({ url, serviceRoleKey, fetchImpl = fetch }) {
    if (!url || !serviceRoleKey) throw new Error("SupabaseStore: url e serviceRoleKey são obrigatórios");
    this.base = url.replace(/\/$/, "") + "/rest/v1";
    this.key = serviceRoleKey;
    this.fetch = fetchImpl;
  }
  async #req(path, options = {}) {
    const res = await this.fetch(this.base + path, {
      ...options,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        "Content-Type": "application/json",
        Prefer: options.prefer || "return=representation",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  async hasEvent(id) {
    const rows = await this.#req(`/mc_events?id=eq.${encodeURIComponent(id)}&select=id`);
    return rows.length > 0;
  }
  async recordEvent(event) {
    await this.#req("/mc_events", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: JSON.stringify({ id: event.id, origin: event.origin, automation_id: event.automationId || null }),
    });
  }
  async hasAttended(automationId, personId) {
    const rows = await this.#req(
      `/mc_attended?automation_id=eq.${encodeURIComponent(automationId)}&person_id=eq.${encodeURIComponent(personId)}&status=eq.sent&select=id&limit=1`
    );
    return rows.length > 0;
  }
  async recordAttended(record) {
    const base = {
      automation_id: record.automationId,
      person_id: record.personId,
      username: record.username || null,
      origin: record.origin,
      status: record.status,
      detail: record.detail || null,
    };
    try {
      const rows = await this.#req("/mc_attended", {
        method: "POST",
        body: JSON.stringify({
          ...base,
          keyword: record.keyword || null,
          media_id: record.mediaId || null,
          event_id: record.eventId || null,
          event_ts: record.eventTs || null,
        }),
      });
      return rows?.[0] || record;
    } catch {
      // Banco ainda sem as colunas da fase 2 (schema.sql não rodado):
      // grava no formato antigo em vez de perder o registro/entrega.
      const rows = await this.#req("/mc_attended", { method: "POST", body: JSON.stringify(base) });
      return rows?.[0] || record;
    }
  }
  async listAttended(limit = 100) {
    return this.#req(`/mc_attended?select=*&order=created_at.desc&limit=${limit}`);
  }
  async listExceptions(limit = 100) {
    return this.#req(`/mc_attended?status=eq.exception&select=*&order=created_at.desc&limit=${limit}`);
  }
  async getGateState(automationId, personId) {
    const rows = await this.#req(
      `/mc_gate_state?automation_id=eq.${encodeURIComponent(automationId)}&person_id=eq.${encodeURIComponent(personId)}&select=*`
    );
    return rows[0] ? { attempts: rows[0].attempts, status: rows[0].status } : null;
  }
  async setGateState(automationId, personId, state) {
    await this.#req("/mc_gate_state", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: JSON.stringify({
        automation_id: automationId,
        person_id: personId,
        attempts: state.attempts || 0,
        status: state.status || "pending",
        updated_at: new Date().toISOString(),
      }),
    });
  }
  // Primitivas KV via tabela mc_kv (best-effort: sem atomicidade de Redis).
  async #kvRow(key) {
    const rows = await this.#req(`/mc_kv?key=eq.${encodeURIComponent(key)}&select=value,expires_at`);
    const row = rows?.[0];
    if (!row) return null;
    if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) return null;
    return row;
  }
  async rawGet(key) { return (await this.#kvRow(key))?.value ?? null; }
  async rawSet(key, value, { ttlSec = null, nx = false } = {}) {
    if (nx && (await this.#kvRow(key))) return false;
    await this.#req("/mc_kv", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: JSON.stringify({
        key, value: String(value),
        expires_at: ttlSec ? new Date(Date.now() + ttlSec * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      }),
    });
    return true;
  }
  async rawDel(key) {
    await this.#req(`/mc_kv?key=eq.${encodeURIComponent(key)}`, { method: "DELETE", prefer: "return=minimal" });
  }
  async rawIncr(key, ttlSec = null) {
    const next = (Number(await this.rawGet(key)) || 0) + 1;
    await this.rawSet(key, String(next), { ttlSec });
    return next;
  }
  async #jsonList(key) {
    try { return JSON.parse((await this.rawGet(key)) || "[]"); } catch { return []; }
  }
  async rawSAdd(key, member, ttlSec = null) {
    const list = await this.#jsonList(key);
    if (!list.includes(String(member))) list.push(String(member));
    await this.rawSet(key, JSON.stringify(list), { ttlSec });
    return list.length;
  }
  async rawSMembers(key) { return this.#jsonList(key); }
  async rawZAdd(key, score, member) {
    const list = (await this.#jsonList(key)).filter((e) => e[0] !== String(member));
    list.push([String(member), Number(score)]);
    await this.rawSet(key, JSON.stringify(list));
    return list.length;
  }
  async #zSorted(key) {
    return (await this.#jsonList(key)).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  }
  async rawZRevRange(key, start, stop) {
    const desc = (await this.#zSorted(key)).reverse().map(([m]) => m);
    return desc.slice(start, stop < 0 ? undefined : stop + 1);
  }
  async rawZRemRangeByRank(key, start, stop) {
    const asc = await this.#zSorted(key);
    const end = stop < 0 ? asc.length + stop : stop;
    const keep = asc.filter((_, i) => i < Math.max(0, start) || i > Math.min(end, asc.length - 1));
    await this.rawSet(key, JSON.stringify(keep));
    return asc.length - keep.length;
  }
  async rawMGet(keys) { return Promise.all(keys.map((k) => this.rawGet(k))); }
  async getJson(key) {
    const raw = await this.rawGet(key);
    if (raw == null) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  async setJson(key, value, ttlSec = null) {
    await this.rawSet(key, JSON.stringify(value), { ttlSec });
  }
  async countSendsSince(iso) {
    const rows = await this.#req(
      `/mc_attended?status=eq.sent&created_at=gte.${encodeURIComponent(iso)}&select=id`
    );
    return rows.length;
  }
}

// Upstash Redis via REST (sem dependências). Comandos via POST JSON:
//   único:    POST {url}          body ["SET","k","v"]      -> { result }
//   pipeline: POST {url}/pipeline body [["LPUSH",...],...]  -> [{ result },...]
// Chaves (prefixo configurável, default "mc"):
//   {p}:event:{id}                 SET NX EX 30d  (idempotência de webhook)
//   {p}:sent:{automation}:{person} SET (sem expiração; uma vez por pessoa)
//   {p}:attended / {p}:exceptions  LPUSH JSON + LTRIM 1000 (painel)
//   {p}:gate:{automation}:{person} SET JSON EX 30d (follower gate)
//   {p}:follower-verified:{person} SET sem expiração (verificado 1x, pula gate)
//   {p}:sends                      ZADD score=epoch ms (rate limit/hora)
export class UpstashStore {
  constructor({ url, token, fetchImpl = fetch, prefix = "mc" }) {
    if (!url || !token) throw new Error("UpstashStore: url e token são obrigatórios");
    this.base = url.replace(/\/$/, "");
    this.token = token;
    this.fetch = fetchImpl;
    this.prefix = prefix;
  }
  #key(...parts) {
    return [this.prefix, ...parts.map((x) => encodeURIComponent(String(x)))].join(":");
  }
  async #cmd(command) {
    const res = await this.fetch(this.base, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.error) {
      throw new Error(`Upstash ${res.status}: ${String(data?.error || "erro").slice(0, 300)}`);
    }
    return data?.result;
  }
  async #pipeline(commands) {
    if (!commands.length) return [];
    const res = await this.fetch(this.base + "/pipeline", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data)) {
      throw new Error(`Upstash ${res.status}: ${String(data?.error || "erro no pipeline").slice(0, 300)}`);
    }
    const failed = data.find((d) => d?.error);
    if (failed) throw new Error(`Upstash pipeline: ${String(failed.error).slice(0, 300)}`);
    return data.map((d) => d?.result);
  }
  async hasEvent(id) {
    return (await this.#cmd(["EXISTS", this.#key("event", id)])) > 0;
  }
  async recordEvent(event) {
    // NX: webhook repetido não sobrescreve; EX 30d limpa sozinho.
    await this.#cmd([
      "SET", this.#key("event", event.id),
      JSON.stringify({ ...event, recordedAt: new Date().toISOString() }),
      "NX", "EX", 30 * 24 * 3600,
    ]);
  }
  async hasAttended(automationId, personId) {
    return (await this.#cmd(["EXISTS", this.#key("sent", automationId, personId)])) > 0;
  }
  async recordAttended(record) {
    const row = { ...record, createdAt: new Date().toISOString() };
    const json = JSON.stringify(row);
    const commands = [
      ["LPUSH", this.#key("attended"), json],
      ["LTRIM", this.#key("attended"), 0, 999],
    ];
    if (record.status === "sent") {
      const ts = Date.parse(row.createdAt);
      commands.push(
        ["SET", this.#key("sent", record.automationId, record.personId), json],
        ["ZADD", this.#key("sends"), ts, `${ts}:${record.automationId}:${record.personId}`],
        ["ZREMRANGEBYSCORE", this.#key("sends"), "-inf", ts - 24 * 3600_000],
      );
    }
    if (record.status === "exception") {
      commands.push(
        ["LPUSH", this.#key("exceptions"), json],
        ["LTRIM", this.#key("exceptions"), 0, 999],
      );
    }
    await this.#pipeline(commands);
    return row;
  }
  async #list(key, limit) {
    const rows = await this.#cmd(["LRANGE", this.#key(key), 0, Math.max(0, limit - 1)]);
    return (rows || []).map((r) => { try { return JSON.parse(r); } catch { return r; } });
  }
  async listAttended(limit = 100) { return this.#list("attended", limit); }
  async listExceptions(limit = 100) { return this.#list("exceptions", limit); }
  async getGateState(automationId, personId) {
    const raw = await this.#cmd(["GET", this.#key("gate", automationId, personId)]);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  async setGateState(automationId, personId, state) {
    await this.#cmd([
      "SET", this.#key("gate", automationId, personId), JSON.stringify(state),
      "EX", 30 * 24 * 3600,
    ]);
  }
  // Chave crua: prefixo + ":" + sufixo (sufixo já vem com ":" internos,
  // ex. "metrics:2026-12-22:eu-quero:comment:sent" -> "mc:metrics:...").
  #rawKey(key) { return `${this.prefix}:${key}`; }
  async rawGet(key) { return this.#cmd(["GET", this.#rawKey(key)]); }
  async rawSet(key, value, { ttlSec = null, nx = false } = {}) {
    const cmd = ["SET", this.#rawKey(key), String(value)];
    if (nx) cmd.push("NX");
    if (ttlSec) cmd.push("EX", Math.max(1, Math.floor(ttlSec)));
    return (await this.#cmd(cmd)) === "OK";
  }
  async rawDel(key) { await this.#cmd(["DEL", this.#rawKey(key)]); }
  async rawIncr(key, ttlSec = null) {
    const commands = [["INCR", this.#rawKey(key)]];
    if (ttlSec) commands.push(["EXPIRE", this.#rawKey(key), Math.max(1, Math.floor(ttlSec))]);
    const [value] = await this.#pipeline(commands);
    return Number(value) || 0;
  }
  async rawSAdd(key, member, ttlSec = null) {
    const commands = [["SADD", this.#rawKey(key), String(member)]];
    if (ttlSec) commands.push(["EXPIRE", this.#rawKey(key), Math.max(1, Math.floor(ttlSec))]);
    const [size] = await this.#pipeline(commands);
    return Number(size) || 0;
  }
  async rawSMembers(key) { return (await this.#cmd(["SMEMBERS", this.#rawKey(key)])) || []; }
  async rawZAdd(key, score, member) {
    return Number(await this.#cmd(["ZADD", this.#rawKey(key), Number(score), String(member)])) || 0;
  }
  async rawZRevRange(key, start, stop) {
    return (await this.#cmd(["ZREVRANGE", this.#rawKey(key), start, stop])) || [];
  }
  async rawZRemRangeByRank(key, start, stop) {
    return Number(await this.#cmd(["ZREMRANGEBYRANK", this.#rawKey(key), start, stop])) || 0;
  }
  async rawMGet(keys) {
    if (!keys.length) return [];
    return (await this.#cmd(["MGET", ...keys.map((k) => this.#rawKey(k))])) || keys.map(() => null);
  }
  async getJson(key) {
    const raw = await this.#cmd(["GET", this.#key(key)]);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  async setJson(key, value, ttlSec = null) {
    const cmd = ["SET", this.#key(key), JSON.stringify(value)];
    if (ttlSec) cmd.push("EX", Math.max(1, Math.floor(ttlSec)));
    await this.#cmd(cmd);
  }
  async countSendsSince(iso) {
    const min = Date.parse(iso);
    if (Number.isNaN(min)) return 0;
    return (await this.#cmd(["ZCOUNT", this.#key("sends"), min, "+inf"])) || 0;
  }
}

export function createStore(env = process.env) {
  // 1) Upstash Redis REST — integração KV da Vercel ou conta Upstash direta.
  const upstashUrl = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const upstashToken = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (upstashUrl && upstashToken) {
    return new UpstashStore({ url: upstashUrl, token: upstashToken, prefix: env.MC_STORE_PREFIX || "mc" });
  }
  // 2) Supabase/Postgres.
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    return new SupabaseStore({ url: env.SUPABASE_URL, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY });
  }
  // 3) Memória: só local/teste/dry-run (não persiste em serverless).
  return new MemoryStore();
}
