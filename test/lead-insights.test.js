import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { loadConfig } from "../lib/config.js";
import { getDmLead, dmLeadsToCsv } from "../lib/dm-flow.js";
import { enrichDmLead, enrichDmLeads, summarizeDmLeads, filterDmLeads, maskPersonId } from "../lib/lead-insights.js";
import { clickBaseUrl, createTrackedUrl, resolveClick, trackButtons } from "../lib/click-tracking.js";
import { createHandler } from "../lib/http-handler.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";

const quiet = { info() {}, warn() {}, error() {} };
const baseLead = (over = {}) => ({
  personId: "123456789", username: null, automationId: "eu-quero", keyword: "PALEO",
  origin: "story_reply", status: "entregue", objetivo: "emagrecer", experiencia: null,
  whatsapp: null, startedAt: "2026-12-24T10:00:00.000Z",
  answeredAt: "2026-12-24T10:01:00.000Z", deliveredAt: "2026-12-24T10:02:00.000Z",
  installedAt: null, updatedAt: "2026-12-24T10:02:00.000Z", ...over,
});

test("fallback sem username: nunca inventa @, mascara ID e marca etapa", () => {
  const lead = enrichDmLead(baseLead());
  assert.equal(lead.hasUsername, false);
  assert.equal(lead.handle, null);
  assert.equal(lead.displayName, "Sem @ registrado");
  assert.equal(lead.maskedId, "…456789");
  assert.equal(maskPersonId("123"), "…123");
  assert.equal(lead.stageId, "entregue");
  assert.equal(lead.stageFlags.objetivo, true);
  assert.equal(lead.stageFlags.experiencia, false);
  assert.equal(lead.clickedCard, false);
  assert.equal(lead.isFirstFlow, true);
  assert.ok(lead.timeline.some((e) => e.type === "entrou"));
});

test("enriquecimento: perfil da pessoa, recorrente, cliques e timeline", () => {
  const person = {
    personId: "123456789", username: "maria.paleo", name: "Maria", profilePic: "https://x/p.jpg",
    stages: { PROMPT: "2026-12-20T10:00:00.000Z" },
    stageMeta: { PROMPT: { keyword: "PROMPT", automationId: "prompt-mini-eu", origin: "comment" } },
    flows: { "eu-quero": { keyword: "EU QUERO", firstAt: "2026-12-24T10:00:00.000Z", lastAt: "2026-12-24T10:00:00.000Z", count: 1, origins: ["story_reply"] } },
    clicks: [
      { type: "button", label: "Emagrecer", automationId: "eu-quero", at: "2026-12-24T10:01:00.000Z" },
      { type: "link", label: "Começar grátis", automationId: "eu-quero", at: "2026-12-24T10:03:00.000Z" },
    ],
  };
  const lead = enrichDmLead(baseLead({ whatsapp: "5582999991234" }), { person });
  assert.equal(lead.username, "maria.paleo");
  assert.equal(lead.name, "Maria");
  assert.equal(lead.isRecurring, true);
  assert.equal(lead.flowCount, 2);
  assert.deepEqual(lead.flowsUsed.map((f) => f.automationId), ["prompt-mini-eu", "eu-quero"]);
  assert.equal(lead.clickedCard, true);
  assert.equal(lead.linkClickCount, 1);
  assert.equal(lead.buttonClickCount, 1);
  assert.equal(lead.stageId, "whatsapp");
  assert.ok(lead.timeline.some((e) => e.label.includes("Clicou no cartão")));
});

test("agregação: funil, taxa de clique, novos x recorrentes, período e filtro", () => {
  const now = new Date("2026-12-24T12:00:00.000Z");
  const leads = enrichDmLeads([
    baseLead({ personId: "1", username: "maria", experiencia: "ja-faco-jejum", whatsapp: "5582999991234",
      clicks: [{ type: "link", label: "Começar grátis", automationId: "eu-quero", at: "2026-12-24T10:03:00.000Z" }] }),
    baseLead({ personId: "2", status: "respondeu", deliveredAt: null }),
    baseLead({ personId: "3", startedAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-01T10:00:00.000Z" }),
  ], { persons: [{ personId: "1", username: "maria", flows: {
    "eu-quero": { keyword: "EU QUERO", firstAt: "2026-12-24T10:00:00.000Z", lastAt: "2026-12-24T10:00:00.000Z", count: 1, origins: [] },
    "prompt-mini-eu": { keyword: "PROMPT", firstAt: "2026-12-20T10:00:00.000Z", lastAt: "2026-12-20T10:00:00.000Z", count: 1, origins: [] },
  } }] });
  const s = summarizeDmLeads(leads, { days: 7, now });
  assert.equal(s.total, 2);
  assert.equal(s.funnel.find((f) => f.id === "entrou").count, 2);
  assert.equal(s.funnel.find((f) => f.id === "entregue").count, 1);
  assert.equal(s.funnel.find((f) => f.id === "clicou").count, 1);
  assert.equal(s.clickRate, 1);
  assert.equal(s.recurring, 1);
  assert.equal(s.newLeads, 1);
  assert.equal(s.withoutUsername, 1);
  assert.equal(s.byKeyword[0].key, "PALEO");
  assert.equal(filterDmLeads(leads, { days: 7, q: "@maria", now }).length, 1);
  assert.equal(filterDmLeads(leads, { status: "clicou", now }).length, 1);
  const csv = dmLeadsToCsv(leads);
  assert.match(csv, /stageLabel/);
  assert.match(csv, /clickedCard/);
  assert.match(csv, /PROMPT \| PALEO/);
});

test("click tracking: base, redirect gravado, inválido e fallback sem base", async () => {
  assert.equal(clickBaseUrl({}), null);
  assert.equal(clickBaseUrl({ VERCEL_PROJECT_PRODUCTION_URL: "auto.exemplo.com" }), "https://auto.exemplo.com");
  assert.equal(clickBaseUrl({ CLICK_BASE_URL: "https://auto.exemplo.com/" }), "https://auto.exemplo.com");
  const store = new MemoryStore();
  const url = await createTrackedUrl(store, "https://auto.exemplo.com",
    { automationId: "eu-quero", personId: "111", title: "Começar grátis", url: "https://gratis.exemplo.com" });
  assert.match(url, /^https:\/\/auto\.exemplo\.com\/r\/[0-9a-f-]{36}$/);
  const id = url.split("/r/")[1];
  const rec = await resolveClick(store, id);
  assert.equal(rec.url, "https://gratis.exemplo.com");
  assert.equal(rec.clicks, 1);
  assert.equal(await resolveClick(store, "nao-e-uuid"), null);
  assert.equal(await createTrackedUrl(store, null, { url: "https://x.com", title: "x" }), null);
  const buttons = await trackButtons(store, null, [{ title: "A", url: "https://a.com" }], {});
  assert.equal(buttons[0].url, "https://a.com");
});

test("perfil Meta: campos pedidos, falha vira null sem quebrar", async () => {
  let seenUrl = "";
  const ok = new InstagramClient({ igUserId: "9", accessToken: "t", fetchImpl: async (url) => {
    seenUrl = url;
    return { ok: true, json: async () => ({ name: "Maria", username: "maria", profile_pic: "https://x/p.jpg", is_user_follow_business: true }) };
  } });
  const profile = await ok.getUserProfile("111");
  assert.match(seenUrl, /fields=name,username,profile_pic,is_user_follow_business/);
  assert.deepEqual(profile, { name: "Maria", username: "maria", profilePic: "https://x/p.jpg", isFollower: true });
  const bad = new InstagramClient({ igUserId: "9", accessToken: "t",
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({}) }) });
  assert.equal(await bad.getUserProfile("111"), null);
  assert.equal(await bad.checkFollower("111"), null);
});

test("engine: enriquece @ da DM, grava toque em botão e botão rastreado; /r registra clique", async () => {
  const config = loadConfig();
  config.automations.find((a) => a.id === "eu-quero").delivery = {
    buttons: [{ title: "Começar grátis", url: "https://gratis.paleolitico.com.br" }],
  };
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  instagram.mockProfile = { name: "Maria Paleo", username: "maria.paleo", profilePic: null, isFollower: true };
  const env = { ADMIN_PASSWORD: "segredo", CLICK_BASE_URL: "https://auto.exemplo.com" };
  const engine = new Engine({ config, store, instagram, logger: quiet, env });
  await engine.processEvent({ id: "m1", origin: "dm", personId: "111", text: "PALEO" });
  let lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.username, "maria.paleo");
  assert.equal(lead.name, "Maria Paleo");
  await engine.processEvent({ id: "p1", origin: "postback", personId: "111", text: "Emagrecer", payload: "FLOW:eu-quero:objetivo:emagrecer" });
  await engine.processEvent({ id: "p2", origin: "postback", personId: "111", text: "Já faço jejum", payload: "FLOW:eu-quero:experiencia:ja-faco-jejum" });
  lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.clicks.filter((c) => c.type === "button").length, 2);
  assert.ok(lead.answerAt.objetivo && lead.answerAt.experiencia);
  const delivery = instagram.sentLog.find((s) => s.payload.message.attachment?.payload?.buttons);
  const tracked = delivery.payload.message.attachment.payload.buttons[0].url;
  assert.match(tracked, /^https:\/\/auto\.exemplo\.com\/r\/[0-9a-f-]{36}$/);

  const handler = createHandler({ engine, store, env, logger: quiet });
  const { createServer } = await import("node:http");
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const id = tracked.split("/r/")[1];
    // Query maliciosa não muda o destino (sem open redirect).
    const res = await fetch(`${base}/r/${id}?to=https://malicioso.example`, { redirect: "manual" });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://gratis.paleolitico.com.br");
    assert.equal((await fetch(`${base}/r/00000000-0000-0000-0000-000000000000`, { redirect: "manual" })).status, 404);
    const auth = { headers: { Authorization: "Basic " + Buffer.from("admin:segredo").toString("base64") } };
    const data = await (await fetch(`${base}/api/admin/dm-leads?days=30`, auth)).json();
    assert.equal(data.leads[0].username, "maria.paleo");
    assert.equal(data.leads[0].clickedCard, true);
    assert.equal(data.leads[0].linkClickCount, 1);
    assert.equal(data.summary.clicked, 1);
    assert.equal(data.summary.clickRate, 1);
    const csv = await (await fetch(`${base}/api/admin/dm-leads.csv`, auth)).text();
    assert.match(csv, /maria\.paleo/);
    assert.match(csv, /true,1,2/);
  } finally { server.close(); }
});

test("painel: funil, período, filtros e card rico sem handler inline", () => {
  assert.match(ADMIN_HTML, /Funil da DM/);
  assert.match(ADMIN_HTML, /dm-period/);
  assert.match(ADMIN_HTML, /primeiro fluxo/);
  assert.match(ADMIN_HTML, /clicou no cartão/);
  assert.match(ADMIN_HTML, /Sem @ registrado/);
  assert.doesNotMatch(ADMIN_HTML, / onclick=/);
});
