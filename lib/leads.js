// Leads com contato (fase 2): formulário opcional da página grava aqui.
// Chaves (prefixo mc: do store):
//   lead:{id}                  JSON do lead
//   leads                      ZSET score=epoch ms, member=id (teto 5000)
//   lead-by-contact:{hash}     id (dedupe por WhatsApp hasheado, sem PII na chave)
//   lead-rl:{ipHash}:{bucket}  contador de rate limit por IP hasheado
// Consentimento explícito e versionado é obrigatório; honeypot preenchido
// responde 202 sem gravar (handler). Nenhum log com PII.

import { createHash, randomUUID } from "node:crypto";

export const CONSENT_VERSION = "lead-consent-v1-2026-12-22";
export const LEAD_CAP = 5000;
export const LEAD_RATE_LIMIT = 5; // por IP por hora
export const INTERESTS = [
  "prompt-mini-eu", "paleolitico-gratis", "paleolitico-plus",
  "automacao-instagram", "diagnostico", "trafego", "outro",
];

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slug = (v, max = 64) => {
  const s = clean(v, max);
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(s) ? s : "";
};

export function isHoneypot(input) {
  return Boolean(clean(input?.website, 200) || clean(input?.company, 200) || clean(input?.url2, 200));
}

export function contactHash(whatsappDigits) {
  return createHash("sha256").update(`wa:${whatsappDigits}`).digest("hex");
}

export function ipHash(ip, salt = "") {
  return createHash("sha256").update(`ip:${salt}:${ip || "unknown"}`).digest("hex").slice(0, 32);
}

// Validação estrita. Retorna { ok, errors: {campo: msg}, lead } sem gravar.
export function validateLead(input, { now = new Date() } = {}) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: { body: "JSON inválido" }, lead: null };
  }
  const name = clean(input.name, 80);
  if (name.length < 2) errors.name = "nome obrigatório (mín. 2 caracteres)";

  const whatsapp = String(input.whatsapp || "").replace(/\D/g, "");
  if (whatsapp.length < 10 || whatsapp.length > 15) {
    errors.whatsapp = "WhatsApp obrigatório com DDD/país (10 a 15 dígitos)";
  }

  let email = clean(input.email, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.email = "e-mail inválido";
    email = "";
  }

  const interest = clean(input.interest, 40) || "outro";
  if (!INTERESTS.includes(interest)) errors.interest = "interesse inválido";

  // Consentimento: { consent: { accepted: true, version } } ou
  // { consent: true, consentVersion }. Versão precisa ser a vigente —
  // texto de finalidade mudou, formulário antigo não grava em silêncio.
  const consentAccepted = input.consent === true || input.consent?.accepted === true;
  const consentVersion = clean(input.consent?.version || input.consentVersion, 60);
  if (!consentAccepted) errors.consent = "consentimento obrigatório";
  else if (consentVersion !== CONSENT_VERSION) errors.consent = "versão de consentimento desatualizada";

  const utm = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
    const v = clean(input[k], 120).replace(/[\u0000-\u001f\u007f]/g, "");
    if (v) utm[k] = v;
  }

  if (Object.keys(errors).length) return { ok: false, errors, lead: null };
  return {
    ok: true,
    errors: {},
    lead: {
      name,
      whatsapp,
      email: email || null,
      interest,
      automationId: slug(input.automationId) || null,
      keyword: clean(input.keyword, 40) || null,
      origin: slug(input.origin, 40) || slug(input.source, 40) || "formulario",
      source: slug(input.source, 40) || null,
      lang: slug(input.lang, 10) || null,
      mediaId: slug(input.mediaId, 64) || null,
      ...utm,
      consent: { version: consentVersion, ts: now.toISOString() },
      status: "novo",
    },
  };
}

export async function checkLeadRateLimit(store, hash, { now = new Date(), limit = LEAD_RATE_LIMIT } = {}) {
  if (!store?.rawIncr) return { allowed: true, count: 0 };
  const bucket = Math.floor(now.getTime() / 3600_000);
  const count = await store.rawIncr(`lead-rl:${hash}:${bucket}`, 3600);
  return { allowed: count <= limit, count, limit };
}

// Grava com dedupe por contato: mesmo WhatsApp de novo devolve o lead
// existente (deduped=true) em vez de duplicar a lista.
export async function createLead(store, input, { now = new Date() } = {}) {
  const { ok, errors, lead } = validateLead(input, { now });
  if (!ok) return { ok: false, errors };
  const hash = contactHash(lead.whatsapp);
  const claimKey = `lead-by-contact:${hash}`;
  const existingId = await store.rawGet(claimKey);
  if (existingId) {
    const raw = await store.rawGet(`lead:${existingId}`);
    if (raw) {
      try { return { ok: true, deduped: true, lead: JSON.parse(raw) }; } catch { /* regrava abaixo */ }
    }
  }
  const id = randomUUID();
  const record = { id, ...lead, createdAt: now.toISOString() };
  const claimed = await store.rawSet(claimKey, id, { nx: true });
  if (!claimed) {
    const winnerId = await store.rawGet(claimKey);
    const raw = winnerId ? await store.rawGet(`lead:${winnerId}`) : null;
    if (raw) {
      try { return { ok: true, deduped: true, lead: JSON.parse(raw) }; } catch { /* segue */ }
    }
    return { ok: true, deduped: true, lead: record };
  }
  try {
    await store.rawSet(`lead:${id}`, JSON.stringify(record));
    await store.rawZAdd("leads", now.getTime(), id);
    await store.rawZRemRangeByRank("leads", 0, -(LEAD_CAP + 1));
  } catch (err) {
    try { await store.rawDel(claimKey); } catch { /* best-effort */ }
    throw err;
  }
  return { ok: true, deduped: false, lead: record };
}

export async function listLeads(store, limit = 200) {
  if (!store?.rawZRevRange) return [];
  const ids = (await store.rawZRevRange("leads", 0, Math.max(0, limit - 1))) || [];
  if (!ids.length) return [];
  const keys = ids.map((id) => `lead:${id}`);
  const values = store.rawMGet ? await store.rawMGet(keys) : await Promise.all(keys.map((k) => store.rawGet(k)));
  const leads = [];
  for (const raw of values || []) {
    try { const l = JSON.parse(raw || "null"); if (l) leads.push(l); } catch { /* ignora */ }
  }
  return leads;
}

// CSV com escape anti formula-injection: célula começando com = + - @ (ou
// tab/CR) ganha apóstrofo na frente — planilha não executa como fórmula.
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const LEAD_CSV_COLUMNS = [
  "id", "createdAt", "name", "whatsapp", "email", "interest", "automationId",
  "keyword", "origin", "source", "lang", "mediaId",
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "consentVersion", "consentTs", "status",
];

export function leadsToCsv(leads = []) {
  const lines = [LEAD_CSV_COLUMNS.join(",")];
  for (const lead of leads) {
    const row = { ...lead, consentVersion: lead.consent?.version || "", consentTs: lead.consent?.ts || "" };
    lines.push(LEAD_CSV_COLUMNS.map((c) => csvCell(row[c])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
