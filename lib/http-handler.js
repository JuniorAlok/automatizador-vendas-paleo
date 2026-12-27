import { createHmac, timingSafeEqual } from "node:crypto";
import { verifyHandshake, verifySignature, parseWebhookPayload } from "./webhook.js";
import { ADMIN_HTML } from "./admin-panel.js";
import { listTemplates, instantiateTemplate } from "./templates.js";
import { aggregateMetrics, readDailyCounters, listPersons } from "./metrics.js";
import { createLead, listLeads, leadsToCsv, isHoneypot, checkLeadRateLimit, ipHash } from "./leads.js";
import { listDmLeads, dmLeadsToCsv, getDmLead, saveDmLead, pushLeadClick, pushLeadEvent } from "./dm-flow.js";
import { enrichDmLeads, filterDmLeads, summarizeDmLeads } from "./lead-insights.js";
import { resolveClick } from "./click-tracking.js";
import { recordPersonClick, recordMetric } from "./metrics.js";
import { importSnapshots, getAdsState, saveAdsMap, computeAdsCosts } from "./ads-import.js";

// Handler HTTP compartilhado: servidor local (server.js) e Vercel (api/index.js).
// Rotas:
//   GET  /webhook            handshake da Meta
//   POST /webhook            eventos (assinatura obrigatória se META_APP_SECRET setado)
//   GET  /health
//   GET  /admin              painel simples (Basic auth, ADMIN_PASSWORD)
//   GET  /api/admin/automations | POST (criar) | PATCH /api/admin/automations/:id (pausar/ativar)
//   GET  /api/admin/attended | /api/admin/exceptions
//   POST /api/leads          público (formulário; CORS allowlist, honeypot, rate limit)
//   GET  /api/admin/metrics?days=30 | /api/admin/leads | /api/admin/leads.csv
//   GET  /api/admin/dm-leads | /api/admin/dm-leads.csv (captura multi-etapas na DM)
//   POST /api/admin/ads/import (sessão admin OU ADS_INGEST_TOKEN)
//   GET  /api/admin/ads | GET/PUT /api/admin/ads/map
// Mutações do painel valem em memória nesta instância; em produção a fonte de
// verdade das automações é config/automations.json versionado no Git (ver README).

function readBody(req, limitBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error("corpo grande demais"), { status: 413 }));
        req.destroy?.();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req, limitBytes) {
  const raw = (await readBody(req, limitBytes)).toString("utf8");
  if (!raw.trim()) return {};
  try { return JSON.parse(raw); }
  catch { throw Object.assign(new Error("JSON inválido"), { status: 400 }); }
}

const DEFAULT_LEAD_ORIGINS = [
  "https://junior.paleolitico.com.br",
  "https://www.junior.paleolitico.com.br",
];
function leadCorsHeaders(req, env) {
  const allowed = (env.LEADS_CORS_ORIGINS || DEFAULT_LEAD_ORIGINS.join(","))
    .split(",").map((o) => o.trim()).filter(Boolean);
  const origin = req.headers.origin || "";
  if (!origin || !allowed.includes(origin)) return { allowed: !origin, headers: {} };
  return {
    allowed: true,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    },
  };
}

function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
}

// Token de ingestão de anúncios: só vale se ADS_INGEST_TOKEN existir na env.
// Comparação em tempo constante; header Authorization: Bearer ou X-Ads-Ingest-Token.
function ingestAuthorized(req, env) {
  if (!env.ADS_INGEST_TOKEN) return false;
  const bearer = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const provided = req.headers["x-ads-ingest-token"] || bearer;
  if (!provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(env.ADS_INGEST_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

function send(res, status, body, type = "application/json", headers = {}) {
  res.writeHead(status, { "Content-Type": type, ...headers });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

const COOKIE = "mc_admin";
function signSession(env, exp) {
  return createHmac("sha256", env.ADMIN_PASSWORD).update(`mc-admin:${exp}`).digest("hex");
}
function sessionCookie(env) {
  const exp = Date.now() + 30 * 24 * 3600_000;
  return `${COOKIE}=${exp}.${signSession(env, exp)}; HttpOnly; Path=/; Max-Age=${30 * 24 * 3600}; SameSite=Lax; Secure`;
}
function authorized(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const cookie = (req.headers.cookie || "").split(";").map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + "="));
  if (cookie) {
    const [exp, sig] = cookie.slice(COOKIE.length + 1).split(".");
    if (Number(exp) > Date.now() && sig) {
      const a = Buffer.from(sig), b = Buffer.from(signSession(env, exp));
      if (a.length === b.length && timingSafeEqual(a, b)) return true;
    }
  }
  const [scheme, encoded] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Basic" || !encoded) return false;
  const [, password] = Buffer.from(encoded, "base64").toString().split(":");
  return password === env.ADMIN_PASSWORD;
}

export function createHandler({ engine, store, dynamicConfig = null, instagram = null, env = process.env, logger = console }) {
  async function automations() {
    return dynamicConfig ? dynamicConfig.listAutomations() : engine.automations();
  }
  async function metricsPayload(days) {
    const [counters, attended, leads, persons, autos, ads] = await Promise.all([
      readDailyCounters(store, { days }).catch(() => []),
      store.listAttended(1000).catch(() => []),
      listLeads(store, 1000).catch(() => []),
      listPersons(store, 2000).catch(() => []),
      automations().catch(() => []),
      getAdsState(store).catch(() => ({ latest: null, historyCount: 0, map: {} })),
    ]);
    const agg = aggregateMetrics({ counters, attended, leads, persons, automations: autos });
    const costs = computeAdsCosts({
      snapshots: ads.latest?.snapshots || [], map: ads.map, metricsAgg: agg,
    });
    return {
      generatedAt: new Date().toISOString(),
      windowDays: days,
      ...agg,
      ads: {
        hasSnapshot: Boolean(ads.latest),
        latest: ads.latest ? { batchId: ads.latest.batchId, importedAt: ads.latest.importedAt, count: ads.latest.snapshots.length } : null,
        historyCount: ads.historyCount,
        map: ads.map,
        ingestTokenConfigured: Boolean(env.ADS_INGEST_TOKEN),
        ...costs,
      },
    };
  }
  // Leads da DM enriquecidos: perfil/fluxos/cliques do registro de pessoa
  // + atendidos (fluxos antigos). Leitura nunca inventa @ nem clique.
  async function dmLeadsEnriched(limit = 1000) {
    const [leads, persons, attended] = await Promise.all([
      listDmLeads(store, limit).catch(() => []),
      listPersons(store, 2000).catch(() => []),
      store.listAttended(1000).catch(() => []),
    ]);
    return enrichDmLeads(leads, { persons, attended });
  }
  return async function handler(req, res) {
    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname === "/health") {
        // Best-effort: dispara o merge de seed (automação nova entra ativa
        // já no deploy, sem esperar o primeiro evento). Health nunca cai
        // por causa do store — load() já tem fallback pro arquivo.
        try { await dynamicConfig?.load(); } catch { /* health segue ok */ }
        return send(res, 200, { ok: true });
      }

      if (url.pathname === "/webhook" && req.method === "GET") {
        const query = Object.fromEntries(url.searchParams);
        const result = verifyHandshake(query, env.META_VERIFY_TOKEN);
        if (!result.ok) return send(res, 403, { error: "verify_token inválido" });
        return send(res, 200, String(result.challenge ?? ""), "text/plain");
      }

      if (url.pathname === "/webhook" && req.method === "POST") {
        const raw = await readBody(req);
        if (env.META_APP_SECRET) {
          const ok = verifySignature(raw, req.headers["x-hub-signature-256"], env.META_APP_SECRET);
          if (!ok) return send(res, 401, { error: "assinatura inválida" });
        }
        let body;
        try { body = JSON.parse(raw.toString("utf8")); }
        catch { return send(res, 400, { error: "JSON inválido" }); }
        const events = parseWebhookPayload(body);
        const results = [];
        for (const event of events) results.push(await engine.processEvent(event));
        return send(res, 200, { received: events.length, results });
      }

      // Redirect rastreado do botão de link: registra clique e manda pro
      // destino gravado na entrega (nunca destino vindo da query).
      const clickRoute = /^\/r\/([0-9a-f-]{36})$/i.exec(url.pathname);
      if (clickRoute && req.method === "GET") {
        const record = await resolveClick(store, clickRoute[1]).catch(() => null);
        if (!record) return send(res, 404, "link não encontrado", "text/plain; charset=utf-8");
        try {
          const now = new Date();
          if (record.personId) {
            await recordPersonClick(store, {
              personId: record.personId, automationId: record.automationId,
              type: "link", label: record.title || "cartão", at: now,
            });
            if (record.automationId) {
              const lead = await getDmLead(store, record.automationId, record.personId);
              if (lead) {
                pushLeadClick(lead, { type: "link", label: record.title || "cartão", automationId: record.automationId, at: now });
                pushLeadEvent(lead, "clique", `Clicou no cartão: ${record.title || "cartão"}`, now);
                await saveDmLead(store, lead, { now });
              }
            }
          }
          await recordMetric(store, { automationId: record.automationId, origin: "link", status: "link_click", at: now });
        } catch (err) { logger.warn?.(`[click] ${err.message}`); }
        res.writeHead(302, { Location: record.url, "Cache-Control": "no-store" });
        return res.end();
      }

      if (url.pathname === "/admin" && req.method === "GET") {
        return send(res, 200, ADMIN_HTML, "text/html; charset=utf-8");
      }

      if (url.pathname === "/api/leads") {
        const cors = leadCorsHeaders(req, env);
        if (req.method === "OPTIONS") {
          res.writeHead(204, cors.headers);
          return res.end();
        }
        if (req.method !== "POST") return send(res, 405, { error: "método não permitido" }, "application/json", cors.headers);
        if (!cors.allowed) return send(res, 403, { error: "origem não autorizada" });
        const data = await readJson(req, 16_384);
        // Honeypot: robô preencheu campo oculto -> 202 silencioso, nada grava.
        if (isHoneypot(data)) return send(res, 202, { ok: true }, "application/json", cors.headers);
        const rate = await checkLeadRateLimit(store, ipHash(clientIp(req), env.LEAD_IP_SALT || ""));
        if (!rate.allowed) {
          return send(res, 429, { error: "muitas tentativas, espera um pouco" },
            "application/json", { ...cors.headers, "Retry-After": "3600" });
        }
        const result = await createLead(store, data);
        if (!result.ok) {
          return send(res, 400, { error: "confere os campos", fields: result.errors },
            "application/json", cors.headers);
        }
        // Sem PII na resposta/log: só id e se já existia.
        return send(res, result.deduped ? 200 : 201,
          { ok: true, id: result.lead.id, deduped: result.deduped },
          "application/json", cors.headers);
      }

      if (url.pathname.startsWith("/api/admin/")) {
        if (url.pathname === "/api/admin/login" && req.method === "POST") {
          const data = JSON.parse((await readBody(req)).toString("utf8") || "{}");
          if (!env.ADMIN_PASSWORD || data.password !== env.ADMIN_PASSWORD) {
            return send(res, 401, { error: "senha inválida" });
          }
          return send(res, 200, { ok: true }, "application/json", { "Set-Cookie": sessionCookie(env) });
        }
        const isAdsImport = url.pathname === "/api/admin/ads/import" && req.method === "POST";
        if (!authorized(req, env) && !(isAdsImport && ingestAuthorized(req, env))) {
          return send(res, 401, { error: "autenticação necessária" });
        }
        if (url.pathname === "/api/admin/logout" && req.method === "POST") {
          return send(res, 200, { ok: true }, "application/json",
            { "Set-Cookie": `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure` });
        }
        if (url.pathname === "/api/admin/state" && req.method === "GET") {
          const attended = await store.listAttended(1000);
          return send(res, 200, {
            automations: await automations(),
            mediaOverrides: dynamicConfig ? await dynamicConfig.mediaOverrides() : {},
            stats: {
              sent: attended.filter((a) => a.status === "sent").length,
              exceptions: attended.filter((a) => a.status === "exception").length,
            },
          });
        }
        if (url.pathname === "/api/admin/media" && req.method === "GET") {
          if (!instagram?.listMedia) return send(res, 200, { media: [], stories: [], storiesError: "sem cliente Instagram" });
          const media = await instagram.listMedia(24);
          let stories = [], storiesError = null;
          try { stories = await instagram.listStories(); }
          catch (err) { storiesError = String(err.message).slice(0, 200); }
          return send(res, 200, { media, stories, storiesError });
        }
        const mediaToggle = /^\/api\/admin\/media\/([^/]+)\/automations\/([^/]+)$/.exec(url.pathname);
        if (mediaToggle && req.method === "PUT") {
          if (!dynamicConfig) return send(res, 501, { error: "config dinâmica indisponível" });
          const data = JSON.parse((await readBody(req)).toString("utf8") || "{}");
          const overrides = await dynamicConfig.setMediaOverride(
            decodeURIComponent(mediaToggle[1]), decodeURIComponent(mediaToggle[2]),
            data.enabled === null ? null : data.enabled === true);
          return send(res, 200, overrides);
        }
        if (url.pathname === "/api/admin/templates" && req.method === "GET") {
          return send(res, 200, listTemplates());
        }
        const tplUse = /^\/api\/admin\/templates\/([^/]+)\/use$/.exec(url.pathname);
        if (tplUse && req.method === "POST") {
          const existing = (await automations()).map((a) => a.id);
          const data = instantiateTemplate(decodeURIComponent(tplUse[1]), existing);
          if (dynamicConfig) return send(res, 201, await dynamicConfig.createAutomation(data));
          engine.config.automations.push(data);
          return send(res, 201, data);
        }
        if (url.pathname === "/api/admin/automations" && req.method === "GET") {
          return send(res, 200, await automations());
        }
        if (url.pathname === "/api/admin/automations" && req.method === "POST") {
          const data = JSON.parse((await readBody(req)).toString("utf8"));
          if (dynamicConfig) return send(res, 201, await dynamicConfig.createAutomation(data));
          if (!data.id || !data.keyword || !data.messages) return send(res, 400, { error: "id, keyword e messages são obrigatórios" });
          if (engine.findAutomation(data.id)) return send(res, 409, { error: "id já existe" });
          const automation = { enabled: true, match: "contains", origins: ["comment", "dm"], oncePerPerson: true, requireFollow: true, ...data };
          engine.config.automations.push(automation);
          return send(res, 201, automation);
        }
        const autoRoute = /^\/api\/admin\/automations\/([^/]+)$/.exec(url.pathname);
        if (autoRoute && ["PUT", "PATCH", "DELETE"].includes(req.method)) {
          const id = decodeURIComponent(autoRoute[1]);
          if (req.method === "DELETE") {
            if (!dynamicConfig) return send(res, 501, { error: "config dinâmica indisponível" });
            return send(res, 200, await dynamicConfig.deleteAutomation(id));
          }
          const data = JSON.parse((await readBody(req)).toString("utf8") || "{}");
          if (dynamicConfig) {
            if (req.method === "PATCH") {
              const current = (await automations()).find((a) => a.id === id);
              if (!current) return send(res, 404, { error: "automação não encontrada" });
              return send(res, 200, await dynamicConfig.updateAutomation(id, { ...current, ...data }));
            }
            return send(res, 200, await dynamicConfig.updateAutomation(id, data));
          }
          const automation = engine.findAutomation(id);
          if (!automation) return send(res, 404, { error: "automação não encontrada" });
          if (typeof data.enabled === "boolean") automation.enabled = data.enabled;
          return send(res, 200, automation);
        }
        if (url.pathname === "/api/admin/metrics" && req.method === "GET") {
          const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 30));
          return send(res, 200, await metricsPayload(days));
        }
        if (url.pathname === "/api/admin/leads" && req.method === "GET") {
          const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit")) || 200));
          return send(res, 200, { leads: await listLeads(store, limit) });
        }
        if (url.pathname === "/api/admin/leads.csv" && req.method === "GET") {
          const csv = leadsToCsv(await listLeads(store, 1000));
          return send(res, 200, csv, "text/csv; charset=utf-8", {
            "Content-Disposition": 'attachment; filename="leads.csv"',
            "Cache-Control": "no-store",
          });
        }
        if (url.pathname === "/api/admin/dm-leads" && req.method === "GET") {
          const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit")) || 500));
          const daysRaw = Number(url.searchParams.get("days"));
          const days = [1, 7, 30].includes(daysRaw) ? daysRaw : 0; // 0 = tudo
          const enriched = await dmLeadsEnriched(1000);
          const leads = filterDmLeads(enriched, {
            days,
            q: url.searchParams.get("q") || "",
            status: url.searchParams.get("status") || "",
            automationId: url.searchParams.get("automation") || "",
            origin: url.searchParams.get("origin") || "",
          }).slice(0, limit);
          return send(res, 200, {
            leads, summary: summarizeDmLeads(enriched, { days }),
            total: enriched.length, windowDays: days || null,
          });
        }
        if (url.pathname === "/api/admin/dm-leads.csv" && req.method === "GET") {
          const daysRaw = Number(url.searchParams.get("days"));
          const days = [1, 7, 30].includes(daysRaw) ? daysRaw : 0;
          const csv = dmLeadsToCsv(filterDmLeads(await dmLeadsEnriched(1000), { days }));
          return send(res, 200, csv, "text/csv; charset=utf-8", {
            "Content-Disposition": 'attachment; filename="leads-dm.csv"',
            "Cache-Control": "no-store",
          });
        }
        if (url.pathname === "/api/admin/ads" && req.method === "GET") {
          const payload = await metricsPayload(30);
          return send(res, 200, payload.ads);
        }
        if (isAdsImport) {
          const data = await readJson(req, 512_000);
          const result = await importSnapshots(store, data);
          if (!result.ok) return send(res, 400, { error: "snapshot inválido", fields: result.errors });
          return send(res, 201, { ok: true, batchId: result.batchId, importedAt: result.importedAt, count: result.count });
        }
        if (url.pathname === "/api/admin/ads/map" && req.method === "GET") {
          const ads = await getAdsState(store);
          return send(res, 200, { map: ads.map });
        }
        if (url.pathname === "/api/admin/ads/map" && req.method === "PUT") {
          const data = await readJson(req, 64_000);
          const result = await saveAdsMap(store, data.map ?? data);
          if (!result.ok) return send(res, 400, { error: "mapa inválido", fields: result.errors });
          return send(res, 200, { ok: true, map: result.map });
        }
        if (url.pathname === "/api/admin/attended") {
          const [rows, persons] = await Promise.all([
            store.listAttended(100), listPersons(store, 2000).catch(() => []),
          ]);
          const byId = new Map(persons.map((p) => [String(p.personId), p]));
          return send(res, 200, rows.map((r) => {
            const person = byId.get(String(r.personId || r.person_id || ""));
            return person ? {
              ...r, username: r.username || person.username || null,
              name: r.name || person.name || null, profilePic: person.profilePic || null,
              flowCount: Object.keys(person.flows || {}).length,
            } : r;
          }));
        }
        if (url.pathname === "/api/admin/exceptions") return send(res, 200, await store.listExceptions(100));
        return send(res, 404, { error: "rota não encontrada" });
      }

      return send(res, 404, { error: "rota não encontrada" });
    } catch (err) {
      if (err.status) return send(res, err.status, { error: err.message });
      if (/obrigat|inválid|selecione/.test(err.message)) return send(res, 400, { error: err.message });
      logger.error?.("[http]", err.message);
      return send(res, 500, { error: "erro interno" });
    }
  };
}
