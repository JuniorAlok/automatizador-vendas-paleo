import { test } from "node:test";
import assert from "node:assert/strict";
import { UpstashStore, SupabaseStore, MemoryStore, createStore } from "../lib/store.js";

// Fake mínimo da API REST do Upstash: POST / (comando) e POST /pipeline.
function fakeUpstash() {
  const strings = new Map();
  const lists = new Map();
  const zsets = new Map();
  const calls = [];
  const run = ([cmd, key, ...args]) => {
    switch (cmd) {
      case "EXISTS": return strings.has(key) ? 1 : 0;
      case "GET": return strings.get(key) ?? null;
      case "SET": {
        if (args.includes("NX") && strings.has(key)) return null;
        strings.set(key, args[0]);
        return "OK";
      }
      case "LPUSH": {
        const list = lists.get(key) || [];
        list.unshift(args[0]);
        lists.set(key, list);
        return list.length;
      }
      case "LTRIM": {
        const list = lists.get(key) || [];
        lists.set(key, list.slice(args[0], args[1] + 1));
        return "OK";
      }
      case "LRANGE": return (lists.get(key) || []).slice(args[0], args[1] + 1);
      case "ZADD": {
        const z = zsets.get(key) || new Map();
        z.set(args[1], Number(args[0]));
        zsets.set(key, z);
        return 1;
      }
      case "ZREMRANGEBYSCORE": {
        const z = zsets.get(key) || new Map();
        let removed = 0;
        for (const [member, score] of z) if (score <= Number(args[1])) { z.delete(member); removed++; }
        return removed;
      }
      case "ZCOUNT": {
        const z = zsets.get(key) || new Map();
        return [...z.values()].filter((s) => s >= Number(args[0])).length;
      }
      default: throw new Error(`comando não suportado no fake: ${cmd}`);
    }
  };
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const body = JSON.parse(options.body);
    const payload = url.endsWith("/pipeline")
      ? body.map((command) => ({ result: run(command) }))
      : { result: run(body) };
    return { ok: true, status: 200, json: async () => payload };
  };
  return { fetchImpl, calls, strings, lists, zsets };
}

function makeStore() {
  const fake = fakeUpstash();
  const store = new UpstashStore({ url: "https://redis.example.com/", token: "tok", fetchImpl: fake.fetchImpl });
  return { store, fake };
}

test("upstash: evento idempotente com SET NX EX e hasEvent", async () => {
  const { store, fake } = makeStore();
  assert.equal(await store.hasEvent("e1"), false);
  await store.recordEvent({ id: "e1", origin: "comment" });
  assert.equal(await store.hasEvent("e1"), true);
  await store.recordEvent({ id: "e1", origin: "comment" }); // repetido não quebra
  const set = fake.calls.map((c) => JSON.parse(c.options.body)).find((b) => b[0] === "SET");
  assert.ok(set.includes("NX") && set.includes("EX"));
  assert.equal(fake.calls[0].options.headers.Authorization, "Bearer tok");
  assert.equal(fake.calls[0].url, "https://redis.example.com");
});

test("upstash: hasAttended só após sent; listas e exceções em ordem recente", async () => {
  const { store } = makeStore();
  assert.equal(await store.hasAttended("eu-quero", "p1"), false);
  await store.recordAttended({ automationId: "eu-quero", personId: "p1", origin: "dm", status: "gate_opened" });
  assert.equal(await store.hasAttended("eu-quero", "p1"), false);
  await store.recordAttended({ automationId: "eu-quero", personId: "p1", origin: "dm", status: "sent" });
  assert.equal(await store.hasAttended("eu-quero", "p1"), true);
  assert.equal(await store.hasAttended("eu-quero", "p2"), false);
  await store.recordAttended({ automationId: "exception", personId: "p9", origin: "dm", status: "exception", detail: "parceria" });
  const attended = await store.listAttended(2);
  assert.equal(attended.length, 2);
  assert.equal(attended[0].status, "exception");
  assert.ok(attended[0].createdAt);
  const exceptions = await store.listExceptions(10);
  assert.equal(exceptions.length, 1);
  assert.equal(exceptions[0].detail, "parceria");
});

test("upstash: gate state JSON e countSendsSince", async () => {
  const { store } = makeStore();
  assert.equal(await store.getGateState("gate", "p1"), null);
  await store.setGateState("gate", "p1", { attempts: 2, status: "pending" });
  assert.deepEqual(await store.getGateState("gate", "p1"), { attempts: 2, status: "pending" });
  await store.recordAttended({ automationId: "a", personId: "p1", origin: "dm", status: "sent" });
  await store.recordAttended({ automationId: "a", personId: "p2", origin: "dm", status: "sent" });
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  assert.equal(await store.countSendsSince(hourAgo), 2);
  assert.equal(await store.countSendsSince(new Date(Date.now() + 3600_000).toISOString()), 0);
});

test("upstash: erro da API vira exceção sem vazar token", async () => {
  const store = new UpstashStore({
    url: "https://redis.example.com", token: "segredo",
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: "unauthorized" }) }),
  });
  await assert.rejects(() => store.hasEvent("e1"), /Upstash 401: unauthorized/);
});

test("createStore: ordem Upstash > Supabase > memória, com aliases KV/UPSTASH", () => {
  assert.ok(createStore({ KV_REST_API_URL: "https://r", KV_REST_API_TOKEN: "t",
    SUPABASE_URL: "https://s", SUPABASE_SERVICE_ROLE_KEY: "k" }) instanceof UpstashStore);
  assert.ok(createStore({ UPSTASH_REDIS_REST_URL: "https://r", UPSTASH_REDIS_REST_TOKEN: "t" }) instanceof UpstashStore);
  assert.ok(createStore({ SUPABASE_URL: "https://s", SUPABASE_SERVICE_ROLE_KEY: "k" }) instanceof SupabaseStore);
  assert.ok(createStore({ KV_REST_API_URL: "https://r" }) instanceof MemoryStore); // sem token não usa
  assert.ok(createStore({}) instanceof MemoryStore);
});
