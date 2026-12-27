// Fluxo multi-etapas de captura de lead na DM (Junior, 23/12/2026).
// Perguntas curtas com quick replies antes da entrega, WhatsApp opcional
// depois. A entrega nunca fica refém: qualquer mensagem fora do roteiro
// durante as perguntas entrega na hora (fallback), e abandono só espera a
// pessoa voltar — sem cron de timeout (janela de 24h da Meta).
//
// Persistência (prefixo mc: do store):
//   dm-lead:{automationId}:{personId}  JSON do lead (sem expiração)
//   dm-leads                           ZSET score=epoch ms da última atualização
//   dm-flow-pending:{personId}         automationId aguardando resposta (30d)
// Dados só no store do dono; leitura só via /api/admin/* (senha).

import { automationKeywords, normalizeText } from "./normalize.js";
import { csvCell } from "./leads.js";

export const DM_LEAD_CAP = 5000;
const PENDING_TTL_SEC = 30 * 24 * 3600;

// Fluxo padrão do EU QUERO/PALEO. Vale mesmo se a config dinâmica antiga
// não tiver "flow" gravado (produção), igual às variantes de digitação.
// Desliga com flow:{enabled:false} na automação (painel/API).
export const DEFAULT_DM_FLOW = {
  enabled: true,
  steps: [
    {
      id: "objetivo", field: "objetivo",
      question: "Boa! 🦴 Antes de te mandar o sistema grátis: qual é o teu objetivo principal?",
      options: [
        { value: "emagrecer", label: "Emagrecer" },
        { value: "ganhar-massa", label: "Ganhar massa" },
        { value: "jejum-energia", label: "Jejum e energia" },
        { value: "organizar-alimentacao", label: "Organizar comida" },
      ],
    },
    {
      id: "experiencia", field: "experiencia",
      question: "E como estás hoje?",
      options: [
        { value: "comecando-do-zero", label: "Começando do zero" },
        { value: "ja-faco-paleo", label: "Já faço paleo" },
        { value: "ja-faco-jejum", label: "Já faço jejum" },
        { value: "performance", label: "Quero performance" },
      ],
    },
  ],
  whatsapp: {
    enabled: true,
    question: "Queres que eu te acompanhe no WhatsApp? Manda teu número com DDD, ou toca em Agora não.",
    skipLabel: "Agora não",
    thanks: "Recebido! 🦴 Te chamo por lá. Bom treino, caçador.",
  },
};

const slugOk = (v) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(String(v || ""));

// Normaliza flow vindo da config/painel. Inválido vira null (sem fluxo),
// nunca quebra a automação. Quick reply: título até 20 caracteres (Meta).
export function normalizeFlow(flow) {
  if (!flow || typeof flow !== "object" || flow.enabled === false) return null;
  const steps = [];
  for (const s of Array.isArray(flow.steps) ? flow.steps.slice(0, 5) : []) {
    if (!slugOk(s?.id) || !slugOk(s?.field) || !String(s?.question || "").trim()) continue;
    const options = (Array.isArray(s.options) ? s.options.slice(0, 8) : [])
      .filter((o) => slugOk(o?.value) && String(o?.label || "").trim())
      .map((o) => ({ value: o.value, label: String(o.label).trim().slice(0, 20) }));
    if (options.length < 2) continue;
    steps.push({ id: s.id, field: s.field, question: String(s.question).trim().slice(0, 500), options });
  }
  if (!steps.length) return null;
  const wa = flow.whatsapp || {};
  return {
    enabled: true,
    steps,
    whatsapp: {
      enabled: wa.enabled !== false,
      question: String(wa.question || DEFAULT_DM_FLOW.whatsapp.question).trim().slice(0, 500),
      skipLabel: String(wa.skipLabel || "Agora não").trim().slice(0, 20),
      thanks: String(wa.thanks || DEFAULT_DM_FLOW.whatsapp.thanks).trim().slice(0, 500),
    },
  };
}

// Fluxo efetivo da automação: config explícita manda; EU QUERO sem flow
// gravado usa o padrão aprovado. flow:{enabled:false} desliga de verdade.
export function flowForAutomation(automation) {
  if (automation?.flow && typeof automation.flow === "object") {
    return automation.flow.enabled === false ? null : normalizeFlow(automation.flow);
  }
  if (automation?.id === "eu-quero") return normalizeFlow(DEFAULT_DM_FLOW);
  return null;
}

// Palavra que a pessoa realmente digitou (PALEO x EU QUERO x variante).
export function matchedKeyword(text, automation) {
  const haystack = ` ${normalizeText(text)} `;
  return automationKeywords(automation).find((k) => haystack.includes(` ${k} `)) || automation?.keyword || null;
}

// WhatsApp BR: aceita com/sem +55, DDD válido e 8/9 dígitos locais.
// Retorna só dígitos com 55 na frente, ou null.
export function validateWhatsappBR(text) {
  let digits = String(text || "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  const local = digits.slice(2);
  if (local.length === 9 && !local.startsWith("9")) return null;
  if (/^(\d)\1+$/.test(digits)) return null;
  return `55${digits}`;
}

const leadKey = (automationId, personId) => `dm-lead:${automationId}:${personId}`;
const pendingKey = (personId) => `dm-flow-pending:${personId}`;

export async function getDmLead(store, automationId, personId) {
  if (!store?.rawGet) return null;
  try {
    const raw = await store.rawGet(leadKey(automationId, personId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function saveDmLead(store, lead, { now = new Date() } = {}) {
  lead.updatedAt = now.toISOString();
  await store.rawSet(leadKey(lead.automationId, lead.personId), JSON.stringify(lead));
  await store.rawZAdd("dm-leads", now.getTime(), `${lead.automationId}:${lead.personId}`);
  await store.rawZRemRangeByRank("dm-leads", 0, -(DM_LEAD_CAP + 1));
  return lead;
}

export async function setPendingFlow(store, personId, automationId) {
  if (automationId) await store.rawSet(pendingKey(personId), automationId, { ttlSec: PENDING_TTL_SEC });
  else await store.rawDel(pendingKey(personId));
}
export async function getPendingFlow(store, personId) {
  if (!store?.rawGet) return null;
  try { return await store.rawGet(pendingKey(personId)); } catch { return null; }
}

// Linha do tempo + cliques no próprio lead (tetos p/ não explodir o JSON).
export function pushLeadEvent(lead, type, label, at = new Date()) {
  lead.events = [...(lead.events || []),
    { type, label: String(label).slice(0, 120), at: at.toISOString() }].slice(-50);
  return lead;
}
export function pushLeadClick(lead, { type = "button", label = "botão", automationId = null, at = new Date() }) {
  lead.clicks = [...(lead.clicks || []),
    { type, label: String(label).slice(0, 60), automationId, at: at.toISOString() }].slice(-100);
  return lead;
}

export async function listDmLeads(store, limit = 200) {
  if (!store?.rawZRevRange) return [];
  const members = (await store.rawZRevRange("dm-leads", 0, Math.max(0, limit - 1))) || [];
  if (!members.length) return [];
  const keys = members.map((m) => {
    const i = m.indexOf(":");
    return leadKey(m.slice(0, i), m.slice(i + 1));
  });
  const values = store.rawMGet ? await store.rawMGet(keys) : await Promise.all(keys.map((k) => store.rawGet(k)));
  const leads = [];
  for (const raw of values || []) {
    try { const l = JSON.parse(raw || "null"); if (l) leads.push(l); } catch { /* ignora */ }
  }
  return leads;
}

export const DM_LEAD_CSV_COLUMNS = [
  "personId", "username", "name", "automationId", "keyword", "origin", "status",
  "stageLabel", "objetivo", "experiencia", "whatsapp", "whatsappStatus",
  "clickedCard", "linkClickCount", "buttonClickCount", "lastClickAt",
  "isRecurring", "flowCount", "flowsUsed", "firstFlowAt", "lastFlowAt",
  "startedAt", "answeredAt", "deliveredAt", "installedAt", "updatedAt",
];

// Aceita lead cru ou enriquecido (lead-insights): campos novos vazios no cru.
export function dmLeadsToCsv(leads = []) {
  const lines = [DM_LEAD_CSV_COLUMNS.join(",")];
  for (const lead of leads) {
    const row = {
      ...lead,
      flowsUsed: Array.isArray(lead.flowsUsed)
        ? lead.flowsUsed.map((f) => f.keyword || f.automationId).filter(Boolean).join(" | ")
        : "",
    };
    lines.push(DM_LEAD_CSV_COLUMNS.map((c) => csvCell(row[c])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
