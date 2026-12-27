// Métricas e atribuição (fase 2). Contadores diários SEM PII + registro de
// pessoa/etapas p/ conversão de funil. Chaves (prefixo mc: do store):
//   metrics:{AAAA-MM-DD America/Maceio}:{automationId}:{origin}:{status}  INCR
//   metrics-index:{data}  SET de "automationId|origin|status" (p/ ler sem SCAN)
//   person:{personId}     JSON {username, firstMediaId, stages:{PALAVRA:ts},
//                               stageMeta, updatedAt}  EX 180d (renova a cada toque)
//   persons               SET de personIds (índice p/ agregar conversão)
// Falha de métrica NUNCA quebra entrega: quem chama (engine) envolve em
// try/catch; aqui dentro também nada lança por dado malformado na leitura.

import { conversionPairs, normalizeKeyword } from "./funnels.js";

export const METRICS_TTL_SEC = 400 * 24 * 3600; // ~13 meses de contadores
export const PERSON_TTL_SEC = 180 * 24 * 3600;

const TZ = "America/Maceio";
const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});

export function dateKeyInTz(date = new Date()) {
  return dateFmt.format(date); // AAAA-MM-DD
}

export function lastDateKeys(days, now = new Date()) {
  const keys = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(dateKeyInTz(new Date(now.getTime() - i * 24 * 3600_000)));
  }
  return [...new Set(keys)];
}

// Timestamp do evento Meta: comentário vem em segundos (entry.time),
// mensagem/postback em ms. Normaliza p/ ISO; inválido -> null.
export function normalizeEventTs(ts) {
  if (ts == null || ts === "") return null;
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) {
    const parsed = Date.parse(String(ts));
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  const ms = n < 1e12 ? n * 1000 : n;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const seg = (v, fallback = "_none") =>
  String(v || fallback).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || fallback;

export async function recordMetric(store, { automationId, origin, status, at = new Date() }) {
  if (!store?.rawIncr || !status) return;
  const date = dateKeyInTz(at);
  const auto = seg(automationId);
  const org = seg(origin, "unknown");
  const st = seg(status);
  await store.rawIncr(`metrics:${date}:${auto}:${org}:${st}`, METRICS_TTL_SEC);
  await store.rawSAdd(`metrics-index:${date}`, `${auto}|${org}|${st}`, METRICS_TTL_SEC);
}

export async function readDailyCounters(store, { days = 30, now = new Date() } = {}) {
  if (!store?.rawSMembers) return [];
  const rows = [];
  for (const date of lastDateKeys(days, now)) {
    const members = await store.rawSMembers(`metrics-index:${date}`);
    if (!members?.length) continue;
    const keys = members.map((m) => {
      const [auto, org, st] = String(m).split("|");
      return `metrics:${date}:${auto}:${org}:${st}`;
    });
    const values = store.rawMGet ? await store.rawMGet(keys) : await Promise.all(keys.map((k) => store.rawGet(k)));
    members.forEach((m, i) => {
      const [automationId, origin, status] = String(m).split("|");
      const count = Number(values?.[i]) || 0;
      if (count > 0) rows.push({ date, automationId, origin, status, count });
    });
  }
  return rows;
}

export async function getPerson(store, personId) {
  if (!store?.rawGet || !personId) return null;
  try {
    return JSON.parse((await store.rawGet(`person:${encodeURIComponent(String(personId))}`)) || "null");
  } catch { return null; }
}

async function savePerson(store, person, iso) {
  person.updatedAt = iso;
  await store.rawSet(`person:${encodeURIComponent(String(person.personId))}`,
    JSON.stringify(person), { ttlSec: PERSON_TTL_SEC });
  await store.rawSAdd("persons", String(person.personId), PERSON_TTL_SEC);
  return person;
}

function blankPerson(personId, iso) {
  return {
    personId: String(personId), username: null, name: null, profilePic: null,
    firstMediaId: null, stages: {}, stageMeta: {}, flows: {}, clicks: [],
    firstSeenAt: iso,
  };
}

// Toque de pessoa: perfil (username/nome/foto quando webhook/API trazem),
// mídia de origem, fluxo usado (no gatilho) e etapa quando entregue (sent).
// Etapa guarda o PRIMEIRO ts (conversão mede a partir da primeira vez).
export async function touchPerson(store, {
  personId, username = null, name = null, profilePic = null, mediaId = null,
  keyword = null, automationId = null, origin = null, stage = false,
  flowUse = false, at = new Date(),
}) {
  if (!store?.rawGet || !personId) return null;
  const iso = at.toISOString();
  let person = await getPerson(store, personId);
  person = person && typeof person === "object" ? person : blankPerson(personId, iso);
  person.stages = person.stages || {};
  person.stageMeta = person.stageMeta || {};
  person.flows = person.flows || {};
  person.clicks = person.clicks || [];
  if (username) person.username = username;
  if (name) person.name = name;
  if (profilePic) person.profilePic = profilePic;
  if (username || name) person.profileAt = iso;
  if (mediaId && !person.firstMediaId) person.firstMediaId = String(mediaId);
  if (mediaId) person.lastMediaId = String(mediaId);
  if (origin) person.lastOrigin = origin;
  if (flowUse && automationId) {
    const flow = person.flows[automationId] || {
      keyword: keyword || null, firstAt: iso, lastAt: iso, count: 0, origins: [],
    };
    flow.keyword = flow.keyword || keyword || null;
    flow.lastAt = iso;
    flow.count = (flow.count || 0) + 1;
    if (origin && !flow.origins.includes(origin)) flow.origins.push(origin);
    person.flows[automationId] = flow;
  }
  if (stage && keyword) {
    const kw = normalizeKeyword(keyword);
    if (kw && !person.stages[kw]) {
      person.stages[kw] = iso;
      person.stageMeta[kw] = {
        keyword, automationId: automationId || null,
        mediaId: mediaId ? String(mediaId) : null, origin: origin || null,
      };
    }
  }
  return savePerson(store, person, iso);
}

// Clique mensurável da pessoa: type "link" (cartão, via /r/) ou "button"
// (quick-reply/postback). Teto de 100 p/ registro não explodir.
export async function recordPersonClick(store, {
  personId, automationId = null, type = "button", label = "botão", at = new Date(),
  username = null, name = null, profilePic = null,
}) {
  if (!store?.rawGet || !personId) return null;
  const iso = at.toISOString();
  let person = await getPerson(store, personId);
  person = person && typeof person === "object" ? person : blankPerson(personId, iso);
  person.clicks = [...(person.clicks || []),
    { type, label: String(label).slice(0, 60), automationId, at: iso }].slice(-100);
  if (username) person.username = username;
  if (name) person.name = name;
  if (profilePic) person.profilePic = profilePic;
  return savePerson(store, person, iso);
}

export async function listPersons(store, limit = 2000) {
  if (!store?.rawSMembers) return [];
  const ids = (await store.rawSMembers("persons")) || [];
  const slice = ids.slice(0, limit);
  if (!slice.length) return [];
  const keys = slice.map((id) => `person:${encodeURIComponent(String(id))}`);
  const values = store.rawMGet ? await store.rawMGet(keys) : await Promise.all(keys.map((k) => store.rawGet(k)));
  const persons = [];
  for (const raw of values || []) {
    try { const p = JSON.parse(raw || "null"); if (p) persons.push(p); } catch { /* ignora */ }
  }
  return persons;
}

// ---- agregação pura (testável sem store) ----

const attendedField = (row, camel, snake) => row?.[camel] ?? row?.[snake] ?? null;

export function normalizeAttendedRow(row) {
  return {
    automationId: attendedField(row, "automationId", "automation_id"),
    personId: attendedField(row, "personId", "person_id"),
    username: row?.username || null,
    origin: row?.origin || null,
    status: row?.status || null,
    keyword: row?.keyword || null,
    mediaId: attendedField(row, "mediaId", "media_id"),
    createdAt: attendedField(row, "createdAt", "created_at"),
  };
}

function blankBucket(extra = {}) {
  return {
    triggers: 0, sent: 0, gateOpened: 0, alreadyAttended: 0, noMatch: 0,
    exceptions: 0, rateLimited: 0, sendError: 0, duplicate: 0, leads: 0,
    linkClicks: 0, buttonClicks: 0,
    uniquePersons: 0, ...extra,
  };
}

function addStatus(bucket, status, count) {
  if (status === "trigger") bucket.triggers += count;
  else if (status === "sent") bucket.sent += count;
  else if (status === "gate_opened") bucket.gateOpened += count;
  else if (status === "already_attended") bucket.alreadyAttended += count;
  else if (status === "no_match") bucket.noMatch += count;
  else if (status === "exception") bucket.exceptions += count;
  else if (status === "rate_limited") bucket.rateLimited += count;
  else if (status === "send_error") bucket.sendError += count;
  else if (status === "duplicate_event") bucket.duplicate += count;
  else if (status === "link_click") bucket.linkClicks += count;
  else if (status === "button_click") bucket.buttonClicks += count;
}

// Conversão de funil a partir das etapas da pessoa.
// base = pessoas com etapa `from`; converted = com etapa `to` dentro da
// janela após `from`; unattributed = com etapa `to` sem `from` válido antes
// (ex.: INSTALEI sem EU QUERO prévio) — nunca entra no numerador.
export function funnelConversions(persons = []) {
  return conversionPairs().map((pair) => {
    const fromKey = normalizeKeyword(pair.from);
    const toKeys = pair.to.map(normalizeKeyword);
    const windowMs = pair.windowDays * 24 * 3600_000;
    let base = 0, converted = 0, unattributed = 0, toTotal = 0;
    for (const person of persons) {
      const stages = person?.stages || {};
      const fromTs = stages[fromKey] ? Date.parse(stages[fromKey]) : NaN;
      const toTsList = toKeys.map((k) => (stages[k] ? Date.parse(stages[k]) : NaN)).filter((n) => !Number.isNaN(n));
      const toTs = toTsList.length ? Math.min(...toTsList) : NaN;
      if (!Number.isNaN(fromTs)) {
        base++;
        if (!Number.isNaN(toTs) && toTs >= fromTs && toTs - fromTs <= windowMs) converted++;
      }
      if (!Number.isNaN(toTs)) {
        toTotal++;
        const attributed = !Number.isNaN(fromTs) && toTs >= fromTs && toTs - fromTs <= windowMs;
        if (!attributed) unattributed++;
      }
    }
    return {
      ...pair, base, converted, unattributed, toTotal,
      rate: base > 0 ? converted / base : null,
    };
  });
}

export function aggregateMetrics({
  counters = [], attended = [], leads = [], persons = [], automations = [],
} = {}) {
  const rows = attended.map(normalizeAttendedRow);
  const autoById = new Map(automations.map((a) => [a.id, a]));
  const keywordOf = (automationId, rowKeyword) =>
    rowKeyword || autoById.get(automationId)?.keyword || null;

  const totals = blankBucket();
  const byAutomation = new Map();
  const byKeyword = new Map();
  const byOrigin = new Map();
  const byMedia = new Map();
  const daily = new Map();
  const personsByAuto = new Map();
  const personsByMedia = new Map();
  const personsByKeyword = new Map();

  const bucketFor = (map, key, extra) => {
    if (!map.has(key)) map.set(key, blankBucket(extra));
    return map.get(key);
  };
  const addPerson = (map, key, personId) => {
    if (!personId) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(String(personId));
  };

  for (const c of counters) {
    addStatus(totals, c.status, c.count);
    if (c.automationId && c.automationId !== "_none") {
      const b = bucketFor(byAutomation, c.automationId, {
        automationId: c.automationId,
        name: autoById.get(c.automationId)?.name || c.automationId,
        keyword: keywordOf(c.automationId),
      });
      addStatus(b, c.status, c.count);
      const kw = keywordOf(c.automationId);
      if (kw) addStatus(bucketFor(byKeyword, normalizeKeyword(kw), { keyword: kw }), c.status, c.count);
    }
    addStatus(bucketFor(byOrigin, c.origin || "unknown", { origin: c.origin || "unknown" }), c.status, c.count);
    const d = bucketFor(daily, c.date, { date: c.date });
    addStatus(d, c.status, c.count);
  }

  // Atendidos (janela da lista, teto 1000): únicos por automação/mídia e
  // denominadores por mídia — contadores não guardam mediaId (sem PII e sem
  // explosão de chaves), então mídia vem daqui e é rotulada como amostra.
  for (const r of rows) {
    if (r.automationId) addPerson(personsByAuto, r.automationId, r.personId);
    const kw = keywordOf(r.automationId, r.keyword);
    if (kw) addPerson(personsByKeyword, normalizeKeyword(kw), r.personId);
    if (r.mediaId) {
      const b = bucketFor(byMedia, String(r.mediaId), { mediaId: String(r.mediaId) });
      // Na lista, cada linha é um desfecho; gatilho por mídia ≈ linhas da mídia.
      b.triggers++;
      addStatus(b, r.status, 1);
      if (r.automationId && !b.automationId) {
        b.automationId = r.automationId;
        b.keyword = kw;
      }
      addPerson(personsByMedia, String(r.mediaId), r.personId);
    }
  }

  const leadsByInterest = {};
  for (const lead of leads) {
    totals.leads++;
    const interest = lead.interest || "outro";
    leadsByInterest[interest] = (leadsByInterest[interest] || 0) + 1;
    if (lead.automationId) {
      const b = bucketFor(byAutomation, lead.automationId, {
        automationId: lead.automationId,
        name: autoById.get(lead.automationId)?.name || lead.automationId,
        keyword: keywordOf(lead.automationId, lead.keyword),
      });
      b.leads++;
    }
    const kw = keywordOf(lead.automationId, lead.keyword);
    if (kw) bucketFor(byKeyword, normalizeKeyword(kw), { keyword: kw }).leads++;
    if (lead.mediaId) bucketFor(byMedia, String(lead.mediaId), { mediaId: String(lead.mediaId) }).leads++;
  }

  const conversions = funnelConversions(persons);
  const conversionByFrom = new Map(conversions.map((c) => [normalizeKeyword(c.from), c]));

  const finish = (map, personsMap) => [...map.entries()].map(([key, b]) => ({
    ...b, uniquePersons: personsMap?.get(key)?.size || 0,
  }));

  const automationRows = finish(byAutomation, personsByAuto).map((b) => {
    const conv = b.keyword ? conversionByFrom.get(normalizeKeyword(b.keyword)) : null;
    return {
      ...b,
      deliveryRate: b.triggers > 0 ? b.sent / b.triggers : null,
      nextStep: conv ? {
        from: conv.from, to: conv.to, base: conv.base, converted: conv.converted,
        unattributed: conv.unattributed, rate: conv.rate, windowDays: conv.windowDays,
        label: conv.nextStep,
      } : null,
    };
  }).sort((a, b) => b.triggers - a.triggers || b.sent - a.sent);

  return {
    totals: { ...totals, uniquePersons: persons.length },
    byAutomation: automationRows,
    byKeyword: finish(byKeyword, personsByKeyword)
      .sort((a, b) => b.triggers - a.triggers || b.sent - a.sent),
    byOrigin: [...byOrigin.values()].sort((a, b) => b.triggers - a.triggers),
    byMedia: finish(byMedia, personsByMedia)
      .sort((a, b) => b.triggers - a.triggers || b.sent - a.sent),
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    funnels: conversions,
    leads: { total: leads.length, byInterest: leadsByInterest },
    notes: {
      triggers: "gatilho = evento que casou com automação ativa (antes de uma-vez-por-pessoa/limite)",
      media: "por mídia vem da lista de atendidos (teto 1000 linhas), não dos contadores",
      conversion: "conversão por pessoa/etapa em até 30 dias; próximo passo sem etapa anterior cai em não atribuído",
    },
  };
}
