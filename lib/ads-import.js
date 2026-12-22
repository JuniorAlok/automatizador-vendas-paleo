// Cruzamento com anúncios (fase 2) — importação de snapshot, sem fingir
// tempo real: o token do conector Meta do Muse não roda na Vercel, então o
// caminho real hoje é (a) ponte Muse lê o conector e POSTa o snapshot em
// /api/admin/ads/import (sessão admin ou ADS_INGEST_TOKEN) ou (b) import
// manual no painel. Token ads_read na Vercel é ação futura do dono.
// Chaves (prefixo mc:): ads:latest {batchId, importedAt, snapshots[]},
// ads:history [snapshots cap 500], ads:map {adId|campaignId|mediaId: {...}}.
// Custo por gatilho/lead/conversão rotula a base: "exato" só quando o
// snapshot tem mediaId e o denominador é daquela mídia; senão "estimado"
// (total da automação, sem recorte de período/mídia). Sem mapeamento, sem
// custo inventado.

import { randomUUID } from "node:crypto";
import { normalizeKeyword } from "./funnels.js";

export const ADS_HISTORY_CAP = 500;

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const idStr = (v) => {
  const s = clean(String(v ?? ""), 80);
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(s) ? s : "";
};
const num = (v) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

export function validateSnapshot(input) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: { body: "snapshot inválido" }, snapshot: null };
  }
  const adId = idStr(input.adId);
  const campaignId = idStr(input.campaignId);
  if (!adId && !campaignId) errors.adId = "adId ou campaignId obrigatório";
  const spend = num(input.spend);
  if (Number.isNaN(spend) || spend < 0) errors.spend = "spend numérico >= 0 obrigatório";
  const impressions = Math.trunc(num(input.impressions ?? 0));
  const clicks = Math.trunc(num(input.clicks ?? 0));
  if (Number.isNaN(impressions) || impressions < 0) errors.impressions = "impressions >= 0";
  if (Number.isNaN(clicks) || clicks < 0) errors.clicks = "clicks >= 0";
  const periodStart = clean(input.periodStart, 30);
  const periodEnd = clean(input.periodEnd, 30);
  const startMs = Date.parse(periodStart);
  const endMs = Date.parse(periodEnd);
  if (!periodStart || Number.isNaN(startMs)) errors.periodStart = "periodStart ISO obrigatório";
  if (!periodEnd || Number.isNaN(endMs)) errors.periodEnd = "periodEnd ISO obrigatório";
  if (!errors.periodStart && !errors.periodEnd && endMs < startMs) {
    errors.periodEnd = "periodEnd antes de periodStart";
  }
  let actions = null;
  if (input.actions && typeof input.actions === "object" && !Array.isArray(input.actions)) {
    actions = {};
    for (const [k, v] of Object.entries(input.actions).slice(0, 30)) {
      const n = num(v);
      if (!Number.isNaN(n)) actions[clean(k, 60)] = n;
    }
    if (!Object.keys(actions).length) actions = null;
  }
  if (Object.keys(errors).length) return { ok: false, errors, snapshot: null };
  return {
    ok: true,
    errors: {},
    snapshot: {
      adAccountId: idStr(input.adAccountId) || null,
      campaignId: campaignId || null,
      campaignName: clean(input.campaignName, 120) || null,
      adsetId: idStr(input.adsetId) || null,
      adsetName: clean(input.adsetName, 120) || null,
      adId: adId || null,
      adName: clean(input.adName, 120) || null,
      mediaId: idStr(input.mediaId) || null,
      automationId: idStr(input.automationId) || null,
      keyword: clean(input.keyword, 40) || null,
      spend: Math.round(spend * 100) / 100,
      currency: clean(input.currency, 8).toUpperCase() || "BRL",
      impressions, clicks, actions,
      periodStart, periodEnd,
      source: clean(input.source, 40) || "manual",
    },
  };
}

// Aceita 1 snapshot, array, ou { snapshots: [...] }.
export function validateSnapshotBatch(input) {
  const list = Array.isArray(input) ? input
    : Array.isArray(input?.snapshots) ? input.snapshots
    : [input];
  if (!list.length || list.length > 200) {
    return { ok: false, errors: { snapshots: "1 a 200 snapshots por import" }, snapshots: [] };
  }
  const snapshots = [];
  for (let i = 0; i < list.length; i++) {
    const { ok, errors, snapshot } = validateSnapshot(list[i]);
    if (!ok) return { ok: false, errors: { [`snapshots[${i}]`]: errors }, snapshots: [] };
    snapshots.push(snapshot);
  }
  return { ok: true, errors: {}, snapshots };
}

async function readJsonKey(store, key, fallback) {
  try {
    const raw = await store.rawGet(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

export async function importSnapshots(store, input, { now = new Date() } = {}) {
  const { ok, errors, snapshots } = validateSnapshotBatch(input);
  if (!ok) return { ok: false, errors };
  const batchId = randomUUID();
  const importedAt = now.toISOString();
  const stamped = snapshots.map((s) => ({ ...s, batchId, importedAt }));
  const history = await readJsonKey(store, "ads:history", []);
  const nextHistory = [...(Array.isArray(history) ? history : []), ...stamped].slice(-ADS_HISTORY_CAP);
  await store.rawSet("ads:history", JSON.stringify(nextHistory));
  const latest = { batchId, importedAt, snapshots: stamped };
  await store.rawSet("ads:latest", JSON.stringify(latest));
  return { ok: true, batchId, importedAt, count: stamped.length };
}

export function validateAdsMap(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: { map: "mapa deve ser objeto {id: {automationId, matchType}}" }, map: null };
  }
  const entries = Object.entries(input);
  if (entries.length > 200) return { ok: false, errors: { map: "máximo 200 entradas" }, map: null };
  const map = {};
  for (const [key, value] of entries) {
    const k = idStr(key);
    if (!k) return { ok: false, errors: { map: `chave inválida: ${String(key).slice(0, 40)}` }, map: null };
    if (!value || typeof value !== "object") {
      return { ok: false, errors: { map: `valor inválido p/ ${k}` }, map: null };
    }
    const automationId = idStr(value.automationId);
    if (!automationId) return { ok: false, errors: { map: `automationId obrigatório p/ ${k}` }, map: null };
    map[k] = {
      automationId,
      keyword: clean(value.keyword, 40) || null,
      matchType: value.matchType === "exact" ? "exact" : "estimated",
      note: clean(value.note, 160) || null,
    };
  }
  return { ok: true, errors: {}, map };
}

export async function getAdsState(store) {
  if (!store?.rawGet) return { latest: null, historyCount: 0, map: {} };
  const [latest, history, map] = await Promise.all([
    readJsonKey(store, "ads:latest", null),
    readJsonKey(store, "ads:history", []),
    readJsonKey(store, "ads:map", {}),
  ]);
  return {
    latest: latest?.snapshots ? latest : null,
    historyCount: Array.isArray(history) ? history.length : 0,
    map: map && typeof map === "object" && !Array.isArray(map) ? map : {},
  };
}

export async function saveAdsMap(store, input) {
  const { ok, errors, map } = validateAdsMap(input);
  if (!ok) return { ok: false, errors };
  await store.rawSet("ads:map", JSON.stringify(map));
  return { ok: true, map };
}

// Custos por snapshot do último lote. metricsAgg = aggregateMetrics(...).
export function computeAdsCosts({ snapshots = [], map = {}, metricsAgg = null } = {}) {
  const byAutomation = new Map((metricsAgg?.byAutomation || []).map((b) => [b.automationId, b]));
  const byMedia = new Map((metricsAgg?.byMedia || []).map((b) => [String(b.mediaId), b]));
  const funnels = metricsAgg?.funnels || [];

  const rows = snapshots.map((s) => {
    let automationId = s.automationId || null;
    let mappedBy = automationId ? "snapshot" : null;
    let matchType = automationId ? "estimated" : null;
    if (!automationId) {
      for (const [kind, key] of [["adId", s.adId], ["campaignId", s.campaignId], ["mediaId", s.mediaId]]) {
        if (key && map[key]?.automationId) {
          automationId = map[key].automationId;
          mappedBy = kind;
          matchType = map[key].matchType || "estimated";
          break;
        }
      }
    }
    const mediaBucket = s.mediaId ? byMedia.get(String(s.mediaId)) : null;
    if (!automationId && mediaBucket?.automationId) {
      automationId = mediaBucket.automationId;
      mappedBy = "mediaId-atendidos";
      matchType = "estimated";
    }
    const autoBucket = automationId ? byAutomation.get(automationId) : null;
    const keyword = s.keyword || autoBucket?.keyword || null;

    // Denominador: mídia exata quando há mediaId com atendidos; senão total
    // da automação (estimado: período do anúncio ≠ janela das métricas).
    let basis = "sem-mapeamento";
    let triggers = null, sent = null, leads = null, conversions = null;
    if (mediaBucket && (mediaBucket.triggers > 0 || mediaBucket.leads > 0)) {
      basis = "exato-media";
      triggers = mediaBucket.triggers;
      sent = mediaBucket.sent;
      leads = mediaBucket.leads;
    } else if (autoBucket) {
      basis = "estimado-automacao";
      triggers = autoBucket.triggers;
      sent = autoBucket.sent;
      leads = autoBucket.leads;
    }
    if (keyword) {
      const conv = funnels.find((f) => normalizeKeyword(f.from) === normalizeKeyword(keyword));
      if (conv) conversions = conv.converted;
    }
    const per = (n) => (n != null && n > 0 ? Math.round((s.spend / n) * 100) / 100 : null);
    return {
      ...s,
      automationId, keyword, mappedBy, matchType, basis,
      triggers, sent, leads, conversions,
      costPerTrigger: per(triggers),
      costPerLead: per(leads),
      costPerConversion: basis === "exato-media" ? null : per(conversions),
      ctr: s.impressions > 0 ? s.clicks / s.impressions : null,
      cpc: s.clicks > 0 ? Math.round((s.spend / s.clicks) * 100) / 100 : null,
    };
  });

  const totals = rows.reduce((acc, r) => ({
    spend: acc.spend + r.spend,
    impressions: acc.impressions + r.impressions,
    clicks: acc.clicks + r.clicks,
    mapped: acc.mapped + (r.automationId ? 1 : 0),
  }), { spend: 0, impressions: 0, clicks: 0, mapped: 0 });
  totals.spend = Math.round(totals.spend * 100) / 100;

  return {
    rows, totals,
    note: snapshots.length
      ? "exato-media = denominador daquela mídia (lista de atendidos); estimado-automacao = total da automação, sem recorte de período — não é cruzamento ao vivo"
      : "sem snapshot importado",
  };
}
