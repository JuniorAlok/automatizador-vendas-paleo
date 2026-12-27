// Tracking de clique em botão de link (web_url) via redirect próprio.
// A Meta NÃO avisa clique em web_url: sem isto, "clicou no cartão" seria
// invenção. Na entrega, o botão vira {base}/r/{id} com id aleatório
// (UUID, não adivinhável) gravado no store com destino/pessoa/automação.
// GET /r/:id registra o clique e redireciona (302) só p/ destino https
// que NÓS gravamos — sem open redirect (destino nunca vem da query).
// Sem base pública configurada, o botão sai com a URL original e nenhum
// clique é prometido (rótulo honesto no painel).

import { randomUUID } from "node:crypto";
import { isHttpsUrl } from "./link-buttons.js";

export const CLICK_TTL_SEC = 180 * 24 * 3600;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Base pública do próprio serviço. Na Vercel, VERCEL_PROJECT_PRODUCTION_URL
// / VERCEL_URL já vêm na env; CLICK_BASE_URL/PUBLIC_BASE_URL mandam se setadas.
export function clickBaseUrl(env = process.env) {
  const raw = env.CLICK_BASE_URL || env.PUBLIC_BASE_URL
    || env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL || "";
  const value = String(raw).trim().replace(/\/+$/, "");
  if (!value) return null;
  const withScheme = /^https?:\/\//.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : null;
  } catch { return null; }
}

// Cria o registro e devolve a URL rastreada, ou null (usa a original).
export async function createTrackedUrl(store, baseUrl, { automationId, personId, title, url, now = new Date() }) {
  if (!store?.rawSet || !baseUrl || !isHttpsUrl(url)) return null;
  const id = randomUUID();
  const record = {
    id, automationId: automationId || null, personId: personId ? String(personId) : null,
    title: String(title || "").slice(0, 60), url, createdAt: now.toISOString(),
    clicks: 0, firstClickAt: null, lastClickAt: null,
  };
  await store.rawSet(`click:${id}`, JSON.stringify(record), { ttlSec: CLICK_TTL_SEC });
  return `${baseUrl}/r/${id}`;
}

// Mapeia botões p/ URLs rastreadas; qualquer falha mantém a URL original
// (tracking nunca pode quebrar a entrega).
export async function trackButtons(store, baseUrl, buttons, ctx) {
  if (!baseUrl || !buttons?.length) return buttons;
  const out = [];
  for (const b of buttons) {
    try {
      const tracked = await createTrackedUrl(store, baseUrl, { ...ctx, title: b.title, url: b.url });
      out.push(tracked ? { ...b, url: tracked, originalUrl: b.url } : b);
    } catch { out.push(b); }
  }
  return out;
}

// Resolve + registra um clique. Retorna o registro ou null (404).
export async function resolveClick(store, id, { now = new Date() } = {}) {
  if (!store?.rawGet || !ID_RE.test(String(id || ""))) return null;
  let record = null;
  try { record = JSON.parse((await store.rawGet(`click:${id}`)) || "null"); } catch { return null; }
  if (!record || !isHttpsUrl(record.url)) return null;
  record.clicks = (record.clicks || 0) + 1;
  record.firstClickAt = record.firstClickAt || now.toISOString();
  record.lastClickAt = now.toISOString();
  try {
    await store.rawSet(`click:${id}`, JSON.stringify(record), { ttlSec: CLICK_TTL_SEC });
  } catch { /* redirect não pode falhar por causa da contagem */ }
  return record;
}
