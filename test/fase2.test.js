import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { createHandler } from "../lib/http-handler.js";
import { loadConfig } from "../lib/config.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";
import { listTemplates, instantiateTemplate } from "../lib/templates.js";
import {
  normalizeEventTs, dateKeyInTz, readDailyCounters, listPersons,
  aggregateMetrics, funnelConversions, touchPerson,
} from "../lib/metrics.js";
import { validateLead, createLead, listLeads, leadsToCsv, csvCell, CONSENT_VERSION } from "../lib/leads.js";
import { validateSnapshot, importSnapshots, getAdsState, saveAdsMap, computeAdsCosts } from "../lib/ads-import.js";
import { funnelMetaForKeyword, conversionPairs } from "../lib/funnels.js";

const quiet = { info() {}, warn() {}, error() {} };
function setup(nowOrConfig) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const isConfig = nowOrConfig && typeof nowOrConfig === "object";
  const engine = new Engine({ config: isConfig ? nowOrConfig : loadConfig(), store, instagram, logger: quiet, ...(!isConfig && nowOrConfig ? { now: nowOrConfig } : {}) });
  return { store, instagram, engine };
}
const leadInput = (over = {}) => ({
  name: "Maria Teste", whatsapp: "+55 82 99999-0000", email: "MARIA@exemplo.com",
  interest: "prompt-mini-eu", automationId: "prompt-mini-eu", keyword: "PROMPT",
  origin: "prompt-mini-eu-page", utm_source: "instagram", utm_medium: "dm",
  utm_campaign: "prompt-mini-eu",
  consent: { accepted: true, version: CONSENT_VERSION }, ...over,
});

test("atribuição: recordAttended carrega keyword/mediaId/eventId/eventTs normalizado", async () => {
  const { engine, store } = setup();
  await engine.processEvent({
    id: "story:s1", origin: "story_reply", personId: "111", username: "pessoa",
    text: "PROMPT", mediaId: "4058037331348203867", timestamp: 1766448000, // segundos
  });
  const [row] = await store.listAttended(1);
  assert.equal(row.keyword, "PROMPT");
  assert.equal(row.mediaId, "4058037331348203867");
  assert.equal(row.eventId, "story:s1");
  assert.equal(row.eventTs, new Date(1766448000 * 1000).toISOString());
  assert.equal(normalizeEventTs(1766448000000), new Date(1766448000000).toISOString()); // ms
  assert.equal(normalizeEventTs(null), null);
});

test("contadores: trigger/no_match/already_attended/duplicate/sent com denominador", async () => {
  const { engine, store } = setup();
  const ev = { id: "message:c1", origin: "dm", personId: "111", username: "p", text: "EU QUERO", mediaId: "m1" };
  await engine.processEvent(ev);
  await engine.processEvent({ id: "postback:c1:obj", origin: "postback", personId: "111", text: "Emagrecer", payload: "FLOW:eu-quero:objetivo:emagrecer" });
  await engine.processEvent({ id: "postback:c1:exp", origin: "postback", personId: "111", text: "Já faço jejum", payload: "FLOW:eu-quero:experiencia:ja-faco-jejum" });
  await engine.processEvent(ev); // duplicado
  await engine.processEvent({ ...ev, id: "message:c2" }); // já atendido
  await engine.processEvent({ id: "message:x1", origin: "dm", personId: "222", text: "oi tudo bem" }); // no_match
  const counters = await readDailyCounters(store, { days: 1 });
  const by = Object.fromEntries(counters.map((c) => [`${c.automationId}:${c.status}`, c.count]));
  assert.equal(by["eu-quero:trigger"], 2);
  assert.equal(by["eu-quero:sent"], 1);
  assert.equal(by["eu-quero:already_attended"], 1);
  assert.equal(by["_none:duplicate_event"], 1);
  assert.equal(by["_none:no_match"], 1);
  assert.equal(counters[0].date, dateKeyInTz(new Date()));
  // no_match/already não poluem a lista de atendidos
  assert.equal((await store.listAttended(10)).length, 1);
});

test("pessoa/etapas + conversão EU QUERO→INSTALEI com balde não atribuído", async () => {
  const { engine, store } = setup();
  await engine.processEvent({ id: "message:a1", origin: "dm", personId: "111", text: "EU QUERO" });
  await engine.processEvent({ id: "message:a2", origin: "dm", personId: "111", text: "INSTALEI" });
  await engine.processEvent({ id: "message:b1", origin: "dm", personId: "222", text: "INSTALEI" }); // sem EU QUERO
  const persons = await listPersons(store);
  assert.equal(persons.length, 2);
  const conv = funnelConversions(persons).find((f) => f.from === "EU QUERO");
  assert.equal(conv.base, 1);
  assert.equal(conv.converted, 1);
  assert.equal(conv.rate, 1);
  assert.equal(conv.unattributed, 1);
});

test("conversão fora da janela de 30d não conta e vira não atribuído", async () => {
  const store = new MemoryStore();
  const t0 = new Date("2026-11-01T12:00:00Z");
  await touchPerson(store, { personId: "1", keyword: "EU QUERO", stage: true, at: t0 });
  await touchPerson(store, { personId: "1", keyword: "INSTALEI", stage: true, at: new Date(t0.getTime() + 31 * 86400_000) });
  const conv = funnelConversions(await listPersons(store)).find((f) => f.from === "EU QUERO");
  assert.equal(conv.converted, 0);
  assert.equal(conv.unattributed, 1);
});

test("falha de métrica nunca quebra entrega", async () => {
  const config = loadConfig();
  config.automations.find((a) => a.id === "eu-quero").flow = { enabled: false };
  const { engine, store, instagram } = setup(config);
  store.rawIncr = async () => { throw new Error("redis caiu"); };
  store.rawSAdd = async () => { throw new Error("redis caiu"); };
  const r = await engine.processEvent({ id: "message:m1", origin: "dm", personId: "111", text: "EU QUERO" });
  assert.equal(r.action, "sent");
  assert.equal(instagram.sentLog.length, 1);
});

test("funis: metadado por palavra e modelos expõem funnel sem vazar pra automação", () => {
  assert.equal(funnelMetaForKeyword("diagnostico").funnelId, "corporativo"); // sem acento casa
  assert.deepEqual(funnelMetaForKeyword("PROMPT").nextKeywords, ["EU QUERO", "INSTALEI"]);
  assert.ok(conversionPairs().some((p) => p.from === "AUTOMAÇÃO"));
  const tpl = listTemplates().find((t) => t.id === "instalei-plus");
  assert.equal(tpl.funnel.stage, "INSTALEI");
  const auto = instantiateTemplate("instalei-plus", []);
  assert.equal(auto.funnel, undefined);
});

test("leads: validação estrita, consentimento versionado, dedupe por WhatsApp", async () => {
  const store = new MemoryStore();
  assert.equal(validateLead(leadInput({ consent: { accepted: false, version: CONSENT_VERSION } })).ok, false);
  assert.equal(validateLead(leadInput({ consent: { accepted: true, version: "velha" } })).ok, false);
  assert.equal(validateLead(leadInput({ whatsapp: "123" })).ok, false);
  assert.equal(validateLead(leadInput({ interest: "hack" })).ok, false);
  const first = await createLead(store, leadInput());
  assert.equal(first.ok, true);
  assert.equal(first.deduped, false);
  assert.equal(first.lead.whatsapp, "5582999990000");
  assert.equal(first.lead.email, "maria@exemplo.com");
  assert.equal(first.lead.consent.version, CONSENT_VERSION);
  const again = await createLead(store, leadInput({ name: "Maria Outra" }));
  assert.equal(again.deduped, true);
  assert.equal(again.lead.id, first.lead.id);
  assert.equal((await listLeads(store)).length, 1);
});

test("CSV: escape anti formula-injection e aspas", () => {
  assert.equal(csvCell("=2+2"), "'=2+2");
  assert.equal(csvCell("+5582999990000"), "'+5582999990000");
  assert.equal(csvCell("@handle"), "'@handle");
  assert.equal(csvCell('a"b'), '"a""b"');
  const csv = leadsToCsv([{ id: "1", name: "=cmd", whatsapp: "5582", consent: { version: "v", ts: "t" } }]);
  assert.match(csv, /'=cmd/);
  assert.match(csv, /^﻿id,createdAt,name/);
});

test("agregação: por automação/origem/mídia, leads e próximo passo", () => {
  const agg = aggregateMetrics({
    counters: [
      { date: "2026-12-22", automationId: "prompt-mini-eu", origin: "comment", status: "trigger", count: 10 },
      { date: "2026-12-22", automationId: "prompt-mini-eu", origin: "comment", status: "sent", count: 8 },
      { date: "2026-12-22", automationId: "_none", origin: "dm", status: "no_match", count: 3 },
    ],
    attended: [
      { automationId: "prompt-mini-eu", personId: "1", origin: "comment", status: "sent", keyword: "PROMPT", mediaId: "m1" },
      { automationId: "prompt-mini-eu", personId: "2", origin: "comment", status: "sent", keyword: "PROMPT", mediaId: "m1" },
    ],
    leads: [{ automationId: "prompt-mini-eu", keyword: "PROMPT", interest: "prompt-mini-eu", mediaId: "m1" }],
    persons: [{ personId: "1", stages: { PROMPT: "2026-12-22T10:00:00Z", "EU QUERO": "2026-12-22T11:00:00Z" } }],
    automations: [{ id: "prompt-mini-eu", name: "PROMPT", keyword: "PROMPT" }],
  });
  assert.equal(agg.totals.triggers, 10);
  assert.equal(agg.totals.noMatch, 3);
  assert.equal(agg.byAutomation[0].uniquePersons, 2);
  assert.equal(agg.byAutomation[0].leads, 1);
  assert.equal(agg.byAutomation[0].nextStep.converted, 1);
  assert.equal(agg.byMedia[0].mediaId, "m1");
  assert.equal(agg.byMedia[0].leads, 1);
  assert.equal(agg.leads.byInterest["prompt-mini-eu"], 1);
});

test("ads: validação, import com histórico/latest, mapa e custo exato vs estimado", async () => {
  const store = new MemoryStore();
  assert.equal(validateSnapshot({ spend: 10 }).ok, false); // sem adId/campaignId e sem período
  const agg = aggregateMetrics({
    counters: [{ date: "2026-12-22", automationId: "prompt-mini-eu", origin: "comment", status: "trigger", count: 20 }],
    attended: [
      { automationId: "prompt-mini-eu", personId: "1", status: "sent", keyword: "PROMPT", mediaId: "m1" },
      { automationId: "prompt-mini-eu", personId: "2", status: "sent", keyword: "PROMPT", mediaId: "m1" },
    ],
    leads: [{ automationId: "prompt-mini-eu", mediaId: "m1", interest: "prompt-mini-eu" }],
    automations: [{ id: "prompt-mini-eu", name: "PROMPT", keyword: "PROMPT" }],
  });
  const imported = await importSnapshots(store, { snapshots: [
    { adId: "ad1", campaignId: "c1", spend: 50, impressions: 1000, clicks: 40, mediaId: "m1", periodStart: "2026-12-15", periodEnd: "2026-12-22", source: "teste" },
    { adId: "ad2", campaignId: "c1", spend: 100, impressions: 2000, clicks: 50, periodStart: "2026-12-15", periodEnd: "2026-12-22" },
    { adId: "ad3", spend: 10, impressions: 100, clicks: 1, periodStart: "2026-12-15", periodEnd: "2026-12-22" },
  ] });
  assert.equal(imported.ok, true);
  await saveAdsMap(store, { ad2: { automationId: "prompt-mini-eu", matchType: "estimated" } });
  const state = await getAdsState(store);
  assert.equal(state.historyCount, 3);
  assert.equal(state.latest.snapshots.length, 3);
  const costs = computeAdsCosts({ snapshots: state.latest.snapshots, map: state.map, metricsAgg: agg });
  const [r1, r2, r3] = costs.rows;
  assert.equal(r1.basis, "exato-media");
  assert.equal(r1.costPerTrigger, 25); // 50 / 2 gatilhos da mídia
  assert.equal(r1.costPerLead, 50);
  assert.equal(r2.basis, "estimado-automacao");
  assert.equal(r2.costPerTrigger, 5); // 100 / 20 gatilhos da automação
  assert.equal(r3.basis, "sem-mapeamento");
  assert.equal(r3.costPerTrigger, null);
  assert.equal(costs.totals.spend, 160);
});

// ---- HTTP: leads público + admin metrics/leads/csv/ads ----
async function bootHttp(env = {}) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config: loadConfig(), store, instagram, logger: quiet });
  const server = createServer(createHandler({
    engine, store, env: { ADMIN_PASSWORD: "admin-123", ...env }, logger: quiet,
  }));
  await new Promise((r) => server.listen(0, r));
  return { store, server, base: `http://127.0.0.1:${server.address().port}` };
}
const AUTH = { Authorization: "Basic " + Buffer.from("admin:admin-123").toString("base64") };
const ORIGIN = { Origin: "https://junior.paleolitico.com.br", "Content-Type": "application/json" };

test("HTTP leads: CORS, honeypot 202 sem gravar, validação, dedupe, origem negada", async () => {
  const { store, server, base } = await bootHttp();
  try {
    const opt = await fetch(`${base}/api/leads`, { method: "OPTIONS", headers: { Origin: ORIGIN.Origin } });
    assert.equal(opt.status, 204);
    assert.equal(opt.headers.get("access-control-allow-origin"), ORIGIN.Origin);

    const honey = await fetch(`${base}/api/leads`, {
      method: "POST", headers: ORIGIN, body: JSON.stringify(leadInput({ website: "http://spam" })),
    });
    assert.equal(honey.status, 202);
    assert.equal((await listLeads(store)).length, 0);

    const bad = await fetch(`${base}/api/leads`, {
      method: "POST", headers: ORIGIN, body: JSON.stringify(leadInput({ consent: false })),
    });
    assert.equal(bad.status, 400);

    const evil = await fetch(`${base}/api/leads`, {
      method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify(leadInput()),
    });
    assert.equal(evil.status, 403);
    assert.equal((await listLeads(store)).length, 0);

    const ok = await fetch(`${base}/api/leads`, { method: "POST", headers: ORIGIN, body: JSON.stringify(leadInput()) });
    assert.equal(ok.status, 201);
    const dup = await fetch(`${base}/api/leads`, { method: "POST", headers: ORIGIN, body: JSON.stringify(leadInput()) });
    assert.equal(dup.status, 200);
    assert.equal((await dup.json()).deduped, true);
    assert.equal((await listLeads(store)).length, 1);
  } finally { server.closeAllConnections(); server.close(); }
});

test("HTTP leads: rate limit por IP hasheado", async () => {
  const { server, base } = await bootHttp();
  try {
    let last;
    for (let i = 0; i < 7; i++) {
      last = await fetch(`${base}/api/leads`, {
        method: "POST", headers: ORIGIN,
        body: JSON.stringify(leadInput({ whatsapp: `55829999900${10 + i}` })),
      });
    }
    assert.equal(last.status, 429);
  } finally { server.closeAllConnections(); server.close(); }
});

test("HTTP admin: metrics/leads/csv/ads com auth; ingest token só se env existir", async () => {
  const { server, base } = await bootHttp({ ADS_INGEST_TOKEN: "token-de-teste-longo" });
  try {
    assert.equal((await fetch(`${base}/api/admin/metrics`)).status, 401);
    assert.equal((await fetch(`${base}/api/admin/leads.csv`)).status, 401);

    await fetch(`${base}/api/leads`, { method: "POST", headers: ORIGIN, body: JSON.stringify(leadInput()) });
    const metrics = await (await fetch(`${base}/api/admin/metrics`, { headers: AUTH })).json();
    assert.equal(metrics.totals.leads, 1);
    assert.equal(metrics.ads.hasSnapshot, false);
    assert.equal(metrics.ads.note, "sem snapshot importado");
    assert.equal(metrics.ads.ingestTokenConfigured, true);

    const csv = await fetch(`${base}/api/admin/leads.csv`, { headers: AUTH });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get("content-type"), /text\/csv/);
    assert.match(await csv.text(), /Maria Teste/);

    const snapshot = { snapshots: [{ adId: "ad1", spend: 30, impressions: 500, clicks: 10, automationId: "prompt-mini-eu", periodStart: "2026-12-15", periodEnd: "2026-12-22" }] };
    const noAuth = await fetch(`${base}/api/admin/ads/import`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(snapshot),
    });
    assert.equal(noAuth.status, 401);
    const wrongToken = await fetch(`${base}/api/admin/ads/import`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Ads-Ingest-Token": "errado" },
      body: JSON.stringify(snapshot),
    });
    assert.equal(wrongToken.status, 401);
    const withToken = await fetch(`${base}/api/admin/ads/import`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Ads-Ingest-Token": "token-de-teste-longo" },
      body: JSON.stringify(snapshot),
    });
    assert.equal(withToken.status, 201);

    const mapPut = await fetch(`${base}/api/admin/ads/map`, {
      method: "PUT", headers: { ...AUTH, "Content-Type": "application/json" },
      body: JSON.stringify({ map: { ad1: { automationId: "prompt-mini-eu", matchType: "exact" } } }),
    });
    assert.equal(mapPut.status, 200);
    const ads = await (await fetch(`${base}/api/admin/ads`, { headers: AUTH })).json();
    assert.equal(ads.hasSnapshot, true);
    assert.equal(ads.rows[0].automationId, "prompt-mini-eu");
  } finally { server.closeAllConnections(); server.close(); }
});

test("painel fase 2: Leads e métricas, lazy, CSV, ads vazio honesto, sem handler inline", () => {
  assert.match(ADMIN_HTML, /Leads e métricas/);
  assert.match(ADMIN_HTML, /id="metricsWrap"/);
  assert.match(ADMIN_HTML, /\/api\/admin\/leads\.csv/);
  assert.match(ADMIN_HTML, /Sem snapshot importado/);
  assert.match(ADMIN_HTML, /loadMetrics/);
  assert.match(ADMIN_HTML, /metricsLoaded/);
  assert.ok(!/on(click|change)=\"/.test(ADMIN_HTML));
  const script = ADMIN_HTML.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script);
});

test("upstash primitivas: chaves mc:metrics/person/lead com comandos certos", async () => {
  const { UpstashStore } = await import("../lib/store.js");
  const commands = [];
  const strings = new Map(); const sets = new Map(); const zsets = new Map();
  const run = ([cmd, key, ...args]) => {
    commands.push([cmd, key, ...args]);
    switch (cmd) {
      case "GET": return strings.get(key) ?? null;
      case "SET": if (args.includes("NX") && strings.has(key)) return null; strings.set(key, args[0]); return "OK";
      case "DEL": strings.delete(key); return 1;
      case "INCR": { const n = (Number(strings.get(key)) || 0) + 1; strings.set(key, String(n)); return n; }
      case "EXPIRE": return 1;
      case "SADD": { const s = sets.get(key) || new Set(); s.add(args[0]); sets.set(key, s); return s.size; }
      case "SMEMBERS": return [...(sets.get(key) || [])];
      case "ZADD": { const z = zsets.get(key) || new Map(); z.set(args[1], Number(args[0])); zsets.set(key, z); return 1; }
      case "ZREVRANGE": return [...(zsets.get(key) || new Map()).entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m);
      case "ZREMRANGEBYRANK": return 0;
      case "MGET": return [key, ...args].map((k) => strings.get(k) ?? null);
      default: throw new Error(`cmd ${cmd}`);
    }
  };
  const store = new UpstashStore({
    url: "https://redis.example.com", token: "tok",
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      const payload = url.endsWith("/pipeline") ? body.map((c) => ({ result: run(c) })) : { result: run(body) };
      return { ok: true, status: 200, json: async () => payload };
    },
  });
  const { recordMetric } = await import("../lib/metrics.js");
  await recordMetric(store, { automationId: "eu-quero", origin: "comment", status: "trigger", at: new Date("2026-12-22T15:00:00Z") });
  assert.ok(commands.some((c) => c[0] === "INCR" && c[1] === "mc:metrics:2026-12-22:eu-quero:comment:trigger"));
  const created = await createLead(store, leadInput());
  assert.equal(created.ok, true);
  assert.ok(commands.some((c) => c[0] === "ZADD" && c[1] === "mc:leads"));
  assert.ok([...strings.keys()].some((k) => k.startsWith("mc:lead-by-contact:")));
  assert.equal((await listLeads(store)).length, 1);
});
