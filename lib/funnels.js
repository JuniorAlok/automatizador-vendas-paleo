// Funis por palavra-chave (etapa), NÃO por id de automação: os ids variam
// (seed eu-quero→instalei; modelos paleolitico-gratis→instalei-plus), a
// palavra-chave é o denominador estável. A definição vive fora da automação
// porque normalizeAutomation/editor descartariam um campo `funnel` dentro dela.
//
// Etapa: { keyword, label, next: [palavras que contam como próximo passo],
//          nextStep: texto do próximo passo, capture: campos que vale capturar }
// Conversão: pessoa com a etapa A e depois qualquer etapa de `next` dentro de
// windowDays. Etapa B sem A prévio dentro da janela = balde "não atribuído".

import { normalizeText } from "./normalize.js";

export const FUNNELS = [
  {
    id: "paleolitico",
    name: "Paleolítico grátis → Plus",
    windowDays: 30,
    stages: [
      {
        keyword: "EU QUERO", label: "Pediu o grátis", next: ["INSTALEI"],
        nextStep: "Instalar e responder INSTALEI",
        capture: ["nome", "whatsapp", "email"],
      },
      {
        keyword: "INSTALEI", label: "Instalou", next: ["PLUS", "SETUP", "REVISÃO"],
        nextStep: "Conhecer o Plus (R$ 29/mês)",
        capture: ["nome", "whatsapp", "email"],
      },
      {
        keyword: "PLUS", label: "Pediu o Plus", next: ["SETUP", "REVISÃO"],
        nextStep: "Assinar / Setup Guiado / Revisão",
        capture: ["nome", "whatsapp", "email"],
      },
      {
        keyword: "SETUP", label: "Pediu Setup Guiado", next: [],
        nextStep: "Fechar Setup Guiado (R$ 97)",
        capture: ["nome", "whatsapp"],
      },
      {
        keyword: "REVISÃO", label: "Pediu Revisão", next: [],
        nextStep: "Fechar Revisão de Evolução (R$ 147)",
        capture: ["nome", "whatsapp"],
      },
    ],
  },
  {
    id: "prompt-mini-eu",
    name: "PROMPT Mini-eu → Paleolítico",
    windowDays: 30,
    stages: [
      {
        keyword: "PROMPT", label: "Pediu o prompt", next: ["EU QUERO", "INSTALEI"],
        nextStep: "Copiar o prompt; depois EU QUERO (grátis) ou INSTALEI",
        capture: ["nome", "whatsapp", "email", "interesse"],
      },
    ],
  },
  {
    id: "corporativo",
    name: "Empresas: diagnóstico → sistema",
    windowDays: 30,
    stages: [
      {
        keyword: "AUTOMAÇÃO", label: "Pediu o Automatizador", next: ["DIAGNÓSTICO", "ESSENCIAL", "PERFORMANCE", "DIRETOR"],
        nextStep: "Diagnóstico ou pacote corporativo",
        capture: ["nome", "whatsapp", "empresa", "interesse"],
      },
      {
        keyword: "DIAGNÓSTICO", label: "Pediu Diagnóstico", next: ["ESSENCIAL", "PERFORMANCE", "DIRETOR"],
        nextStep: "Fechar Essencial/Performance/Diretor de IA",
        capture: ["nome", "whatsapp", "empresa"],
      },
      {
        keyword: "ESSENCIAL", label: "Pediu Essencial", next: ["PERFORMANCE", "DIRETOR"],
        nextStep: "Reunião e fechamento no WhatsApp",
        capture: ["nome", "whatsapp", "empresa"],
      },
      {
        keyword: "PERFORMANCE", label: "Pediu Performance", next: ["DIRETOR"],
        nextStep: "Reunião e fechamento no WhatsApp",
        capture: ["nome", "whatsapp", "empresa"],
      },
      {
        keyword: "DIRETOR", label: "Pediu Diretor de IA", next: [],
        nextStep: "Reunião e fechamento no WhatsApp",
        capture: ["nome", "whatsapp", "empresa"],
      },
    ],
  },
  {
    id: "link-gate",
    name: "LINK com verificação",
    windowDays: 30,
    stages: [
      {
        keyword: "LINK", label: "Pediu o link", next: [],
        nextStep: "Abrir o link liberado",
        capture: ["nome", "whatsapp"],
      },
    ],
  },
  {
    id: "afiliados",
    name: "Afiliados",
    windowDays: 30,
    stages: [
      {
        keyword: "AFILIADO", label: "Pediu afiliados", next: ["PLUS"],
        nextStep: "Conhecer o Plus enquanto o programa não abre",
        capture: ["nome", "whatsapp", "email"],
      },
    ],
  },
];

export function normalizeKeyword(keyword) {
  return normalizeText(keyword || "");
}

// Índice palavra normalizada -> { funnel, stage } (primeiro funil que contém).
const STAGE_INDEX = new Map();
for (const funnel of FUNNELS) {
  for (const stage of funnel.stages) {
    const key = normalizeKeyword(stage.keyword);
    if (!STAGE_INDEX.has(key)) STAGE_INDEX.set(key, { funnel, stage });
  }
}

export function stageForKeyword(keyword) {
  return STAGE_INDEX.get(normalizeKeyword(keyword)) || null;
}

export function funnelForKeyword(keyword) {
  return stageForKeyword(keyword)?.funnel || null;
}

// Metadado de funil de um modelo (templates.js): resolvido pela palavra-chave
// do modelo, então modelo novo com palavra conhecida ganha funil sozinho.
export function funnelMetaForKeyword(keyword) {
  const hit = stageForKeyword(keyword);
  if (!hit) return null;
  const { funnel, stage } = hit;
  return {
    funnelId: funnel.id,
    funnelName: funnel.name,
    windowDays: funnel.windowDays,
    stage: stage.keyword,
    stageLabel: stage.label,
    nextKeywords: [...stage.next],
    nextStep: stage.nextStep,
    captureFields: [...(stage.capture || [])],
  };
}

// Pares de conversão únicos (uma etapa pode aparecer em 2 funis; a conversão
// é contada uma vez, com a janela do primeiro funil que a define).
export function conversionPairs() {
  const seen = new Set();
  const pairs = [];
  for (const funnel of FUNNELS) {
    for (const stage of funnel.stages) {
      if (!stage.next?.length) continue;
      const key = normalizeKeyword(stage.keyword);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({
        funnelId: funnel.id,
        funnelName: funnel.name,
        from: stage.keyword,
        fromLabel: stage.label,
        to: [...stage.next],
        nextStep: stage.nextStep,
        windowDays: funnel.windowDays,
      });
    }
  }
  return pairs;
}
