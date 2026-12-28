// Config dinâmica persistida no store (Upstash em produção): automações CRUD
// + overrides por mídia, editáveis pelo painel visual sem redeploy.
// Seed: na primeira leitura, grava as automações do arquivo de config.
// Merge de seed: automação nova do arquivo entra no estado dinâmico já
// existente (ativa conforme o seed); existente só é atualizada se o seed
// trouxer seedRevision maior (preservando o enabled do dono); revisão
// igual/menor nunca sobrescreve edição do dono e excluída não ressuscita
// (seededAutomationIds).
// Cache curto (5s) + fallback pro arquivo se o store falhar — o bot nunca
// fica sem config por erro de banco.

import { normalizeLinkButtons } from "./link-buttons.js";
import { normalizeFlow } from "./dm-flow.js";

const ORIGINS = ["comment", "dm", "story_reply", "story_mention"];

export function normalizeAutomation(data, existing = {}) {
  const a = { ...existing, ...data };
  if (!a.id || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(a.id)) throw new Error("id inválido (use letras minúsculas, números e hífen)");
  if (!a.keyword?.trim()) throw new Error("palavra-chave obrigatória");
  const origins = (a.origins || ["comment", "dm"]).filter((o) => ORIGINS.includes(o));
  if (!origins.length) throw new Error("selecione ao menos uma origem");
  const messages = {};
  for (const [k, v] of Object.entries(a.messages || {})) {
    if (ORIGINS.includes(k) && typeof v === "string" && v.trim()) messages[k] = v;
  }
  if (!Object.keys(messages).length) throw new Error("mensagem de entrega obrigatória");
  const scopeMode = a.scope?.mode === "selected" ? "selected" : "all";
  return {
    id: a.id,
    name: a.name?.trim() || a.keyword.trim(),
    enabled: a.enabled !== false,
    keyword: a.keyword.trim(),
    // Variantes de digitação da palavra-chave (ex.: PIOMPT/PROMT/PRONT
    // para PROMPT); o motor também aplica as aprovadas por padrão.
    aliases: [...new Set((Array.isArray(a.aliases) ? a.aliases : [])
      .map((v) => String(v).trim()).filter(Boolean)
      .filter((v) => v.toUpperCase() !== a.keyword.trim().toUpperCase()))].slice(0, 10),
    // Palavra isolada/exata sempre (Junior, 28/12/2026): config antiga
    // com "contains" é normalizada pra "exact" na leitura/escrita.
    match: "exact",
    // Fluxo multi-etapas de captura (perguntas + WhatsApp opcional).
    // Sem flow gravado, o EU QUERO usa o padrão do motor (dm-flow.js);
    // flow:{enabled:false} desliga e é preservado aqui.
    flow: a.flow && typeof a.flow === "object"
      ? (a.flow.enabled === false ? { enabled: false } : normalizeFlow(a.flow))
      : null,
    origins,
    oncePerPerson: a.oncePerPerson !== false,
    // Regra global (22/12): verificação de seguidor ligada em toda
    // automação. Só desliga com opt-out explícito do painel
    // (followGateOptOut=true); requireFollow=false legado não desliga.
    followGateOptOut: a.followGateOptOut === true,
    requireFollow: a.followGateOptOut !== true,
    messages,
    // Botões de link da entrega (até 3); formato antigo de botão único
    // é convertido aqui, sem migração manual.
    delivery: { buttons: normalizeLinkButtons(a) },
    gate: {
      openingMessage: a.gate?.openingMessage || "Fala! 🦴 Aqui está o que pediste.",
      buttonTitle: (a.gate?.buttonTitle || "Quero o link").slice(0, 20),
      followPrompt: a.gate?.followPrompt || "Se quiser acompanhar, segue o perfil 🦴 Também está no link da bio.",
      alreadyFollowedButton: (a.gate?.alreadyFollowedButton || "Quero acompanhar").slice(0, 20),
      willFollowButton: (a.gate?.willFollowButton || "Agora não").slice(0, 20),
      willFollowMessage: a.gate?.willFollowMessage || "Beleza 🦴 O conteúdo já está aqui, sem pedágio. Também está no link da bio.",
      maxGateAttempts: Math.min(10, Math.max(1, Number(a.gate?.maxGateAttempts) || 3)),
    },
    publicReplies: (Array.isArray(a.publicReplies) ? a.publicReplies : [])
      .map((r) => String(r).trim().slice(0, 200)).filter(Boolean).slice(0, 5),
    scope: {
      mode: scopeMode,
      mediaIds: scopeMode === "selected" ? [...new Set((a.scope?.mediaIds || []).map(String))] : [],
    },
    // Revisão do seed: só o arquivo de seed sobe esse número; painel
    // preserva (normalize com existing). Merge aplica seed com revisão
    // maior sobre a automação existente, mantendo o enabled do dono.
    seedRevision: Math.max(0, Math.floor(Number(a.seedRevision) || 0)),
  };
}

// ID de mídia da Meta vem em dois formatos: o pk puro (URL do story/post,
// ex. "4058037331348203867") e o id Graph composto "<pk>_<ownerId>" que o
// webhook entrega em reply_to.story.id / media.id. Comparação de escopo e
// override normaliza os dois lados pra parte antes do "_" — sem isso, story
// vinculado pelo id da URL nunca casa com o evento real (no_match silencioso,
// caso real 2026-12-22).
export function normalizeMediaId(id) {
  return id ? String(id).split("_")[0] : null;
}
export function mediaIdMatches(a, b) {
  const na = normalizeMediaId(a);
  return !!na && na === normalizeMediaId(b);
}

// Automação vale pra este evento? Override por mídia manda; senão enabled +
// escopo (all = qualquer post; selected = só mídias escolhidas, em comentário/story).
export function automationApplies(automation, event, mediaOverrides = {}) {
  if (!automation.origins.includes(event.origin)) return false;
  const override = event.mediaId
    ? mediaOverrides?.[event.mediaId]?.[automation.id] ??
      mediaOverrides?.[normalizeMediaId(event.mediaId)]?.[automation.id]
    : undefined;
  if (typeof override === "boolean") return override;
  if (!automation.enabled) return false;
  if (automation.scope?.mode === "selected" && (event.origin === "comment" || event.origin === "story_reply" || event.origin === "story_mention")) {
    return !!event.mediaId && automation.scope.mediaIds.some((id) => mediaIdMatches(id, event.mediaId));
  }
  return true;
}

// Ids do seed original (antes de existir seededAutomationIds). Num estado
// antigo sem esse campo, eles contam como já semeados mesmo se o dono os
// excluiu — só automação de seed posterior a eles entra no merge.
const LEGACY_SEEDED_IDS = ["eu-quero", "instalei", "exemplo-follow-gate"];

// Merge seguro seed -> estado dinâmico. Puro (não grava): devolve o estado
// ajustado, se mudou e quais ids entraram/foram atualizados. Regras:
//  - id presente com seedRevision do seed MAIOR que a do estado: aplica os
//    campos do seed (nome, keyword, origens, mensagens, botões, escopo,
//    publicReplies etc.) preservando o enabled atual do dono;
//  - id presente com revisão igual/menor: intocado (edição do dono manda);
//  - id em seededAutomationIds mas ausente: foi excluído, não volta,
//    mesmo com revisão maior no seed;
//  - id novo do seed: entra normalizado, como está no seed (enabled idem);
//  - estado antigo sem seededAutomationIds: presentes + legados contam como
//    semeados; só os novos do seed entram; todos ficam marcados.
export function mergeSeedIntoState(state, seedConfig) {
  const seedAutos = (seedConfig?.automations || []).map((a) => normalizeAutomation(a));
  const existingById = new Map((state.automations || []).map((a) => [a.id, a]));
  const hadSeeded = Array.isArray(state.seededAutomationIds);
  const seeded = new Set(hadSeeded ? state.seededAutomationIds : [...existingById.keys(), ...LEGACY_SEEDED_IDS]);
  const added = [];
  const updated = [];
  for (const auto of seedAutos) {
    const existing = existingById.get(auto.id);
    if (existing) {
      const currentRevision = Math.max(0, Math.floor(Number(existing.seedRevision) || 0));
      if (auto.seedRevision > currentRevision) {
        const idx = state.automations.findIndex((a) => a.id === auto.id);
        state.automations[idx] = { ...auto, enabled: existing.enabled !== false };
        updated.push(auto.id);
      }
      continue;
    }
    if (seeded.has(auto.id)) continue;
    state.automations.push(auto);
    existingById.set(auto.id, auto);
    added.push(auto.id);
  }
  for (const auto of seedAutos) seeded.add(auto.id);
  const seededAutomationIds = [...seeded];
  const changed = !hadSeeded || added.length > 0 || updated.length > 0 ||
    seededAutomationIds.length !== state.seededAutomationIds.length ||
    seededAutomationIds.some((id) => !state.seededAutomationIds.includes(id));
  state.seededAutomationIds = seededAutomationIds;
  return { state, changed, addedIds: added, updatedIds: updated };
}

export class DynamicConfig {
  constructor({ store, seedConfig, cacheMs = 5000, logger = console }) {
    this.store = store;
    this.seed = seedConfig;
    this.cacheMs = cacheMs;
    this.log = logger;
    this.cached = null;
    this.cachedAt = 0;
  }

  #seedState() {
    return {
      automations: (this.seed.automations || []).map((a) => normalizeAutomation(a)),
      seededAutomationIds: (this.seed.automations || []).map((a) => a.id),
      mediaOverrides: {},
      seededAt: new Date().toISOString(),
    };
  }

  async load(force = false) {
    if (!force && this.cached && Date.now() - this.cachedAt < this.cacheMs) return this.cached;
    try {
      let state = this.store.getJson ? await this.store.getJson("config") : null;
      if (!state?.automations) {
        state = this.#seedState();
        if (this.store.setJson) await this.store.setJson("config", state);
      } else {
        // Merge de seed a cada leitura (cache curto): automação nova do
        // arquivo entra ativa sem tocar nas existentes/editadas.
        const merged = mergeSeedIntoState(state, this.seed);
        state = merged.state;
        if (merged.changed && this.store.setJson) {
          state.updatedAt = new Date().toISOString();
          await this.store.setJson("config", state);
          if (merged.addedIds.length) this.log.info?.(`[config] seed merge: entrou ${merged.addedIds.join(", ")}`);
          if (merged.updatedIds?.length) this.log.info?.(`[config] seed merge: atualizou ${merged.updatedIds.join(", ")}`);
        }
      }
      this.cached = state;
    } catch (err) {
      this.log.warn?.(`[config] store falhou, usando arquivo: ${err.message}`);
      this.cached = this.cached || this.#seedState();
    }
    this.cachedAt = Date.now();
    return this.cached;
  }

  async save(state) {
    state.updatedAt = new Date().toISOString();
    if (this.store.setJson) await this.store.setJson("config", state);
    this.cached = state;
    this.cachedAt = Date.now();
    return state;
  }

  async listAutomations() { return (await this.load()).automations; }
  async mediaOverrides() { return (await this.load()).mediaOverrides || {}; }

  async createAutomation(data) {
    const state = await this.load(true);
    const automation = normalizeAutomation(data);
    if (state.automations.some((a) => a.id === automation.id)) throw Object.assign(new Error("id já existe"), { status: 409 });
    state.automations.push(automation);
    await this.save(state);
    return automation;
  }

  async updateAutomation(id, data) {
    const state = await this.load(true);
    const idx = state.automations.findIndex((a) => a.id === id);
    if (idx < 0) throw Object.assign(new Error("automação não encontrada"), { status: 404 });
    const updated = normalizeAutomation({ ...data, id }, state.automations[idx]);
    state.automations[idx] = updated;
    await this.save(state);
    return updated;
  }

  async deleteAutomation(id) {
    const state = await this.load(true);
    const before = state.automations.length;
    state.automations = state.automations.filter((a) => a.id !== id);
    if (state.automations.length === before) throw Object.assign(new Error("automação não encontrada"), { status: 404 });
    for (const mediaId of Object.keys(state.mediaOverrides || {})) delete state.mediaOverrides[mediaId][id];
    // Excluída pelo dono não ressuscita no merge de seed.
    state.seededAutomationIds = [...new Set([...(state.seededAutomationIds || []), id])];
    await this.save(state);
    return { deleted: id };
  }

  // Toggle por post: enabled=null remove o override (volta ao padrão da automação).
  async setMediaOverride(mediaId, automationId, enabled) {
    const state = await this.load(true);
    if (!state.automations.some((a) => a.id === automationId)) {
      throw Object.assign(new Error("automação não encontrada"), { status: 404 });
    }
    state.mediaOverrides = state.mediaOverrides || {};
    if (enabled === null) {
      if (state.mediaOverrides[mediaId]) delete state.mediaOverrides[mediaId][automationId];
    } else {
      state.mediaOverrides[mediaId] = { ...(state.mediaOverrides[mediaId] || {}), [automationId]: enabled === true };
    }
    await this.save(state);
    return state.mediaOverrides;
  }
}
