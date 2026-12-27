import { keywordMatches, findException, neutralizeKeywordMention } from "./normalize.js";
import { automationApplies } from "./dynamic-config.js";
import { extractLinkButtons, textWithLinks } from "./link-buttons.js";
import { BUTTON_TEMPLATE_TEXT_MAX } from "./instagram.js";
import { normalizeEventTs, recordMetric, touchPerson, getPerson, recordPersonClick } from "./metrics.js";
import {
  flowForAutomation, matchedKeyword, validateWhatsappBR,
  getDmLead, saveDmLead, setPendingFlow, getPendingFlow,
  pushLeadEvent, pushLeadClick,
} from "./dm-flow.js";
import { clickBaseUrl, trackButtons } from "./click-tracking.js";

// Motor de automações. Regras duras (herdadas do funil EU QUERO):
//  - uma DM por pessoa por gatilho (oncePerPerson), idempotente por evento
//  - exceção (link quebrado, parceria, reclamação...) sobe sem resposta automática
//  - private reply é a ÚNICA mensagem ao comentário: texto precisa ser completo
//  - convite de seguidor suave (Junior, 26/12): entrega NUNCA fica retida
//    por follow. Checagem só personaliza: seguidor confirmado não recebe
//    convite; quem não segue (ou checagem desconhecida) recebe igual, com
//    convite suave + caminho alternativo no link da bio após o conteúdo.
//    Opt-out explícito no painel (followGateOptOut=true) desliga o convite.
//  - rate limit próprio abaixo do teto da Meta, logs sem texto da pessoa

export class Engine {
  constructor({ config, store, instagram, dynamicConfig = null, logger = console, now = () => new Date(), env = process.env }) {
    this.env = env;
    this.config = config;
    this.dynamicConfig = dynamicConfig;
    this.mediaOverrides = {};
    this.store = store;
    this.ig = instagram;
    this.log = logger;
    this.now = now;
  }

  automations() { return this.config.automations || []; }
  // Config dinâmica (painel) com cache curto; fallback é o arquivo já carregado.
  async refreshConfig() {
    if (!this.dynamicConfig) return;
    const state = await this.dynamicConfig.load();
    if (state?.automations?.length) this.config = { ...this.config, automations: state.automations };
    this.mediaOverrides = state?.mediaOverrides || {};
  }
  findAutomation(id) { return this.automations().find((a) => a.id === id); }

  // Atribuição (fase 2): toda linha de atendido carrega palavra/mídia/evento.
  #attribution(event, automation) {
    return {
      keyword: automation?.keyword || null,
      mediaId: event.mediaId ? String(event.mediaId) : null,
      eventId: event.id || null,
      eventTs: normalizeEventTs(event.timestamp),
    };
  }
  // Métrica/pessoa são best-effort: falha aqui nunca quebra a entrega.
  async #metric(automationId, origin, status) {
    try { await recordMetric(this.store, { automationId, origin, status, at: this.now() }); }
    catch (err) { this.log.warn?.(`[metrics] ${err.message}`); }
  }
  async #touch(event, automation, stage = false, flowUse = false) {
    try {
      await touchPerson(this.store, {
        personId: event.personId, username: event.username || null,
        name: event.name || null, profilePic: event.profilePic || null,
        mediaId: event.mediaId || null, keyword: automation?.keyword || null,
        automationId: automation?.id || null, origin: event.origin, stage, flowUse,
        at: this.now(),
      });
    } catch (err) { this.log.warn?.(`[metrics] pessoa: ${err.message}`); }
  }
  // Perfil (@/nome/foto): comentário já traz username no webhook; DM/story/
  // postback não trazem — busca na User Profile API (consentimento existe
  // porque a pessoa escreveu/tocou). Cache no registro de pessoa: só busca
  // se ainda não temos username. Falha nunca quebra o fluxo.
  async #enrichProfile(event) {
    if (event.username || !this.ig.getUserProfile) return event;
    if (!["dm", "story_reply", "story_mention", "postback"].includes(event.origin)) return event;
    try {
      const known = await getPerson(this.store, event.personId);
      if (known?.username) {
        return { ...event, username: known.username, name: known.name || null, profilePic: known.profilePic || null };
      }
      const profile = await this.ig.getUserProfile(event.personId);
      if (profile) {
        return { ...event, username: profile.username, name: profile.name, profilePic: profile.profilePic };
      }
    } catch (err) { this.log.warn?.(`[profile] ${err.message}`); }
    return event;
  }
  // Clique mensurável (botão/quick-reply ou link rastreado): pessoa + lead
  // da DM se existir. Best-effort, nunca quebra a conversa.
  async #recordClick(event, automation, { type = "button", label = "botão" } = {}) {
    try {
      const at = this.now(); // mesmo ts pessoa+lead: dedupe na leitura
      await recordPersonClick(this.store, {
        personId: event.personId, automationId: automation?.id || null,
        type, label, at,
        username: event.username || null, name: event.name || null, profilePic: event.profilePic || null,
      });
      if (automation?.id) {
        const lead = await getDmLead(this.store, automation.id, event.personId);
        if (lead) {
          pushLeadClick(lead, { type, label, automationId: automation.id, at });
          pushLeadEvent(lead, "clique",
            type === "link" ? `Clicou no cartão: ${label}` : `Tocou no botão: ${label}`, at);
          if (event.username && !lead.username) lead.username = event.username;
          if (event.name && !lead.name) lead.name = event.name;
          if (event.profilePic && !lead.profilePic) lead.profilePic = event.profilePic;
          await saveDmLead(this.store, lead, { now: this.now() });
        }
      }
      await this.#metric(automation?.id || null, event.origin || "postback",
        type === "link" ? "link_click" : "button_click");
    } catch (err) { this.log.warn?.(`[click] ${err.message}`); }
  }
  // recordAttended enriquecido + contador do status (+ etapa se entregue).
  async #record(event, automation, record) {
    const row = await this.store.recordAttended({
      ...record, ...this.#attribution(event, automation),
    });
    await this.#metric(record.automationId, record.origin, record.status);
    if (record.status === "sent" && automation) await this.#touch(event, automation, true);
    return row;
  }

  async #rateLimited() {
    const max = this.config.rateLimit?.maxSendsPerHour ?? 180;
    const since = new Date(this.now().getTime() - 3600_000).toISOString();
    return (await this.store.countSendsSince(since)) >= max;
  }

  async processEvent(event) {
    await this.refreshConfig();
    if (await this.store.hasEvent(event.id)) {
      await this.#metric(null, event.origin, "duplicate_event");
      return { action: "duplicate_event" };
    }
    await this.store.recordEvent(event);
    event = await this.#enrichProfile(event);

    if (event.origin === "postback") return this.#handlePostback(event);

    const exception = findException(event.text, this.config.exceptionKeywords);
    const automation = this.automations().find(
      (a) => automationApplies(a, event, this.mediaOverrides) && keywordMatches(event.text, a)
    );
    // Denominador: gatilho conta antes de exceção/uma-vez/limite; sem match
    // também conta (contador, sem linha na lista de atendidos).
    if (automation) {
      await this.#metric(automation.id, event.origin, "trigger");
      await this.#touch(event, automation, false, true);
    }

    if (exception && (event.origin === "dm" || event.origin === "story_reply")) {
      await this.#record(event, automation, {
        automationId: automation?.id || "exception", personId: event.personId,
        username: event.username, name: event.name || null, origin: event.origin, status: "exception", detail: exception,
      });
      this.log.warn?.(`[exception] origin=${event.origin} keyword=${exception}`);
      return { action: "exception", exception };
    }
    // Fluxo multi-etapas aguardando resposta: texto digitado avança a etapa
    // (se casar com uma opção) ou entrega na hora (fallback, nunca prende).
    // Exceção acima já escalou sem resposta. INSTALEI no meio das perguntas
    // entrega o grátis e em seguida o passo do Plus, na mesma conversa.
    if (["dm", "story_reply", "story_mention"].includes(event.origin)) {
      const pendingId = await getPendingFlow(this.store, event.personId);
      const pendingAuto = pendingId ? this.findAutomation(pendingId) : null;
      if (pendingAuto?.enabled && flowForAutomation(pendingAuto)) {
        const lead = await getDmLead(this.store, pendingId, event.personId);
        if (lead?.awaiting === "whatsapp" && automation?.id === pendingId) {
          await setPendingFlow(this.store, event.personId, null);
          lead.awaiting = null;
          lead.whatsappStatus = lead.whatsappStatus || "nao_informado";
          await saveDmLead(this.store, lead, { now: this.now() });
          await this.#metric(pendingId, event.origin, "already_attended");
          return { action: "already_attended", automationId: pendingId };
        }
        if (lead?.awaiting === "whatsapp" && automation && automation.id !== pendingId) {
          await setPendingFlow(this.store, event.personId, null);
          lead.awaiting = null;
          lead.whatsappStatus = lead.whatsappStatus || "nao_informado";
          await saveDmLead(this.store, lead, { now: this.now() });
        } else if (lead?.awaiting) {
          const flowResult = await this.#handleFlowText(pendingAuto, event, lead);
          if (automation?.id === "instalei" && flowResult.action === "sent") {
            return this.#gateOrDeliver(automation, event);
          }
          return flowResult;
        }
      }
    }
    if (!automation) {
      await this.#metric(null, event.origin, "no_match");
      // Sem PII/texto: origem + mídia bastam pra diagnosticar escopo/keyword.
      this.log.info?.(`[event] origin=${event.origin} media=${event.mediaId || "-"} action=no_match`);
      return { action: "no_match" };
    }

    if (automation.oncePerPerson && (await this.store.hasAttended(automation.id, event.personId))) {
      await this.#metric(automation.id, event.origin, "already_attended");
      this.log.info?.(`[event] origin=${event.origin} media=${event.mediaId || "-"} action=already_attended automation=${automation.id}`);
      return { action: "already_attended", automationId: automation.id };
    }
    if (await this.#rateLimited()) {
      await this.#record(event, automation, {
        automationId: automation.id, personId: event.personId, username: event.username, name: event.name || null,
        origin: event.origin, status: "rate_limited",
      });
      return { action: "rate_limited", automationId: automation.id };
    }

    const result = await this.#gateOrDeliver(automation, event);
    if (event.origin === "comment" && ["sent", "gate_opened", "flow_started"].includes(result.action)) {
      await this.#publicReply(automation, event);
    }
    return result;
  }

  // Gate vale pra toda automação, exceto opt-out explícito do painel.
  #followGateOn(automation) { return automation.followGateOptOut !== true; }
  async #isVerifiedFollower(personId) {
    try { return !!(await this.store.rawGet?.(`follower-verified:${personId}`)); }
    catch (err) { this.log.warn?.(`[gate] leitura verificado: ${err.message}`); return false; }
  }
  async #markVerifiedFollower(personId) {
    try { await this.store.rawSet?.(`follower-verified:${personId}`, new Date(this.now()).toISOString()); }
    catch (err) { this.log.warn?.(`[gate] gravar verificado: ${err.message}`); }
  }
  async #gateOrDeliver(automation, event) {
    // Lead nasce no gatilho, mesmo se o gate de seguidor ainda for checar.
    if (flowForAutomation(automation)) {
      try { await this.#ensureDmLead(automation, event); }
      catch (err) { this.log.warn?.(`[flow] criar lead: ${err.message}`); }
    }
    if (!this.#followGateOn(automation)) return this.#flowOrDeliver(automation, event);
    if (await this.#isVerifiedFollower(event.personId)) return this.#flowOrDeliver(automation, event);
    let follows = null;
    try { follows = await this.ig.checkFollower(event.personId); }
    catch (err) { this.log.warn?.(`[gate-suave] checagem: ${err.message}`); }
    if (follows === true) {
      await this.#markVerifiedFollower(event.personId);
      return this.#flowOrDeliver(automation, event);
    }
    // Não segue ou desconhecido: entrega igual, convite suave no fim.
    return this.#flowOrDeliver(automation, { ...event, softFollowInvite: true });
  }

  // Entrega final. Com botões de link: button template (web_url). Se a Meta
  // recusar o template, cai pra texto+link — a entrega nunca se perde por
  // causa do botão. Comentário = private reply único, então é um payload só:
  // template quando o texto cabe (640), senão texto completo com os links.
  // DM/story com texto longo: texto primeiro, template curto com os botões.
  async #sendDelivery(automation, event, text) {
    // Botão de link vira redirect rastreado quando há base pública
    // (CLICK_BASE_URL/PUBLIC_BASE_URL ou URL da Vercel); sem base, URL
    // original e nenhum clique é prometido. Falha mantém a original.
    const buttons = await trackButtons(
      this.store, clickBaseUrl(this.env), extractLinkButtons(automation),
      { automationId: automation.id, personId: event.personId, now: this.now() });
    const isComment = event.origin === "comment";
    const recipient = isComment ? { comment_id: event.commentId } : { id: event.personId };
    const sendText = (t) => isComment
      ? this.ig.sendPrivateReply(event.commentId, t)
      : this.ig.sendMessage(event.personId, t);
    if (!buttons.length || !this.ig.sendLinkButtons) {
      await sendText(buttons.length ? textWithLinks(text, buttons) : text);
      return buttons.length ? "text_fallback" : "text";
    }
    if (text.length <= BUTTON_TEMPLATE_TEXT_MAX) {
      try {
        await this.ig.sendLinkButtons(recipient, text, buttons);
        return "buttons";
      } catch (err) {
        this.log.warn?.(`[buttons] template recusado (${err.code || err.message}), fallback texto+link`);
        await sendText(textWithLinks(text, buttons));
        return "text_fallback";
      }
    }
    if (isComment) {
      await sendText(textWithLinks(text, buttons));
      return "text_fallback";
    }
    await sendText(text);
    try {
      await this.ig.sendLinkButtons(recipient, "Toca num botão pra abrir 👇", buttons);
      return "buttons";
    } catch (err) {
      this.log.warn?.(`[buttons] template recusado (${err.code || err.message}), fallback texto+link`);
      await sendText(buttons.map((b) => `${b.title}: ${b.url}`).join("\n"));
      return "text_fallback";
    }
  }

  // Resposta pública rotativa ao comentário; falha aqui nunca derruba a DM.
  async #publicReply(automation, event) {
    const replies = (automation.publicReplies || []).filter(Boolean);
    if (!replies.length || !this.ig.replyToComment || !event.commentId) return;
    const seed = [...String(event.personId || event.commentId)].reduce((n, c) => n + c.charCodeAt(0), 0);
    try { await this.ig.replyToComment(event.commentId, replies[seed % replies.length]); }
    catch (err) { this.log.warn?.(`[public-reply] ${err.code || err.message}`); }
  }

  // ---- Fluxo multi-etapas de captura (dm-flow.js) ----
  async #ensureDmLead(automation, event) {
    const now = this.now();
    let lead = await getDmLead(this.store, automation.id, event.personId);
    if (!lead) {
      lead = {
        personId: String(event.personId), username: event.username || null,
        name: event.name || null, profilePic: event.profilePic || null,
        automationId: automation.id, keyword: matchedKeyword(event.text, automation),
        origin: event.origin, mediaId: event.mediaId ? String(event.mediaId) : null,
        status: "iniciou", answers: {}, objetivo: null, experiencia: null,
        softFollowInvite: !!event.softFollowInvite,
        whatsapp: null, whatsappStatus: null, awaiting: null, stepIndex: null,
        startedAt: now.toISOString(), answeredAt: null, deliveredAt: null,
        installedAt: null, whatsappAskedAt: null, whatsappAt: null,
        answerAt: {}, clicks: [], events: [],
      };
      pushLeadEvent(lead, "entrou",
        `Entrou (${lead.keyword || automation.keyword || automation.id}) via ${event.origin}`, now);
    } else {
      if (event.softFollowInvite) lead.softFollowInvite = true;
      if (event.username && !lead.username) lead.username = event.username;
      if (event.name && !lead.name) lead.name = event.name;
      if (event.profilePic && !lead.profilePic) lead.profilePic = event.profilePic;
    }
    return saveDmLead(this.store, lead, { now });
  }

  async #flowOrDeliver(automation, event) {
    const flow = flowForAutomation(automation);
    if (!flow) return this.#deliver(automation, event);
    const lead = await this.#ensureDmLead(automation, event);
    if (lead.deliveredAt || lead.status === "entregue" || lead.status === "instalou") {
      return { action: "already_attended", automationId: automation.id };
    }
    // Re-disparou a palavra no meio das perguntas: entrega (fallback).
    if (lead.awaiting && lead.awaiting !== "whatsapp") {
      return this.#deliverFlow(automation, event, lead, flow);
    }
    return this.#askFlowStep(automation, event, lead, flow, 0);
  }

  async #askFlowStep(automation, event, lead, flow, stepIndex) {
    const step = flow.steps[stepIndex];
    lead.awaiting = step.id;
    lead.stepIndex = stepIndex;
    await saveDmLead(this.store, lead, { now: this.now() });
    await setPendingFlow(this.store, event.personId, automation.id);
    const quickReplies = step.options.map((o) => ({
      title: o.label, payload: `FLOW:${automation.id}:${step.id}:${o.value}`,
    }));
    try {
      if (event.origin === "comment" && this.ig.sendPrivateReplyWithButton) {
        await this.ig.sendPrivateReplyWithButton(event.commentId, step.question, quickReplies);
      } else {
        await this.ig.sendMessage(event.personId, step.question, quickReplies);
      }
    } catch (err) {
      // Pergunta falhou: entrega direto, captura nunca trava o link.
      this.log.warn?.(`[flow] pergunta falhou (${err.code || err.message}), entregando`);
      return this.#deliverFlow(automation, { ...event, origin: "dm" }, lead, flow);
    }
    await this.#metric(automation.id, event.origin, "flow_question");
    return { action: stepIndex === 0 ? "flow_started" : "flow_question", automationId: automation.id, step: step.id };
  }

  async #advanceFlow(automation, event, lead, flow, step, value) {
    lead.answers = { ...(lead.answers || {}), [step.field]: value };
    lead[step.field] = value;
    lead.answeredAt = this.now().toISOString();
    lead.answerAt = { ...(lead.answerAt || {}), [step.field]: lead.answeredAt };
    pushLeadEvent(lead, step.id, `Respondeu ${step.id}: ${value}`, this.now());
    if (lead.status === "iniciou") lead.status = "respondeu";
    const next = (lead.stepIndex ?? 0) + 1;
    await saveDmLead(this.store, lead, { now: this.now() });
    if (next < flow.steps.length) return this.#askFlowStep(automation, event, lead, flow, next);
    return this.#deliverFlow(automation, event, lead, flow);
  }

  async #deliverFlow(automation, event, lead, flow) {
    const deliveryEvent = { ...(event.origin === "comment" && lead.origin !== "comment"
      ? { ...event, origin: "dm" } : event), softFollowInvite: event.softFollowInvite || lead.softFollowInvite };
    const result = await this.#deliver(automation, deliveryEvent);
    if (result.action !== "sent") {
      lead.awaiting = "delivery";
      await saveDmLead(this.store, lead, { now: this.now() });
      await setPendingFlow(this.store, event.personId, automation.id);
      return result;
    }
    lead.status = lead.installedAt ? "instalou" : "entregue";
    if (!lead.deliveredAt) pushLeadEvent(lead, "entregue", "Recebeu a entrega", this.now());
    lead.deliveredAt = lead.deliveredAt || this.now().toISOString();
    lead.awaiting = null;
    lead.stepIndex = null;
    if (flow.whatsapp?.enabled && !lead.whatsappAskedAt && !lead.whatsapp) {
      lead.whatsappAskedAt = this.now().toISOString();
      lead.awaiting = "whatsapp";
      await saveDmLead(this.store, lead, { now: this.now() });
      await setPendingFlow(this.store, event.personId, automation.id);
      try {
        await this.ig.sendMessage(event.personId, flow.whatsapp.question, [
          { title: flow.whatsapp.skipLabel, payload: `FLOW_SKIP_WHATSAPP:${automation.id}` },
        ]);
      } catch (err) {
        this.log.warn?.(`[flow] pergunta WhatsApp falhou (${err.code || err.message})`);
        lead.awaiting = null;
        await saveDmLead(this.store, lead, { now: this.now() });
        await setPendingFlow(this.store, event.personId, null);
      }
    } else {
      await saveDmLead(this.store, lead, { now: this.now() });
      await setPendingFlow(this.store, event.personId, null);
    }
    return result;
  }

  async #handleFlowText(automation, event, lead) {
    const flow = flowForAutomation(automation);
    if (lead.awaiting === "whatsapp") {
      const whatsapp = validateWhatsappBR(event.text);
      lead.awaiting = null;
      if (whatsapp) {
        lead.whatsapp = whatsapp;
        lead.whatsappStatus = "informado";
        lead.whatsappAt = this.now().toISOString();
        pushLeadEvent(lead, "whatsapp", "Deixou WhatsApp", this.now());
        await saveDmLead(this.store, lead, { now: this.now() });
        await setPendingFlow(this.store, event.personId, null);
        try { await this.ig.sendMessage(event.personId, flow.whatsapp.thanks); } catch { /* best-effort */ }
        return { action: "flow_whatsapp_saved", automationId: automation.id };
      }
      // Outra coisa qualquer: não insiste, não responde, fluxo encerra.
      lead.whatsappStatus = "nao_informado";
      await saveDmLead(this.store, lead, { now: this.now() });
      await setPendingFlow(this.store, event.personId, null);
      return { action: "flow_whatsapp_skipped", automationId: automation.id };
    }
    if (lead.awaiting === "delivery") return this.#deliverFlow(automation, event, lead, flow);
    const step = flow.steps[lead.stepIndex ?? 0];
    const norm = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
    const option = step?.options.find((o) => norm(o.label) === norm(event.text) || norm(o.value) === norm(event.text));
    if (step && option) return this.#advanceFlow(automation, event, lead, flow, step, option.value);
    // Fora do roteiro: entrega na hora, sem prender a pessoa nas perguntas.
    return this.#deliverFlow(automation, event, lead, flow);
  }

  async #markInstalled(event) {
    try {
      const lead = await this.#ensureDmLead({ id: "eu-quero", keyword: "EU QUERO" }, event);
      lead.status = "instalou";
      if (!lead.installedAt) pushLeadEvent(lead, "instalou", "Instalou (INSTALEI)", this.now());
      lead.installedAt = lead.installedAt || this.now().toISOString();
      if (lead.awaiting && lead.awaiting !== "whatsapp") lead.awaiting = null;
      await saveDmLead(this.store, lead, { now: this.now() });
    } catch (err) { this.log.warn?.(`[flow] marcar instalou: ${err.message}`); }
  }

  async #deliver(automation, event) {
    let text = neutralizeKeywordMention(
      automation.messages?.[event.origin] || automation.messages?.dm, automation);
    if (text && event.softFollowInvite) {
      const custom = automation.gate?.followPrompt || "";
      const blocking = /j[aá] sigo|j[aá] segui|liber|segue o perfil|confiro|ainda n[aã]o apareceu/i.test(custom);
      const invite = (!blocking && custom.trim())
        ? custom.trim()
        : "Se quiser acompanhar, segue o perfil 🦴 Também está no link da bio.";
      if (!text.includes(invite)) text = `${text}\n\n${invite}`;
    }
    if (!text) return { action: "no_message_configured", automationId: automation.id };
    let deliveryMode;
    try {
      deliveryMode = await this.#sendDelivery(automation, event, text);
    } catch (err) {
      await this.#record(event, automation, {
        automationId: automation.id, personId: event.personId, username: event.username, name: event.name || null,
        origin: event.origin, status: "send_error", detail: String(err.code || err.message).slice(0, 120),
      });
      return { action: "send_error", automationId: automation.id, error: err.message };
    }
    await this.#record(event, automation, {
      automationId: automation.id, personId: event.personId, username: event.username, name: event.name || null,
      origin: event.origin, status: "sent", detail: deliveryMode,
    });
    if (automation.id === "instalei") await this.#markInstalled(event);
    this.log.info?.(`[sent] automation=${automation.id} origin=${event.origin} mode=${deliveryMode}`);
    return { action: "sent", automationId: automation.id, deliveryMode };
  }

  async #handlePostback(event) {
    await this.refreshConfig();
    const skipWa = /^FLOW_SKIP_WHATSAPP:(.+)$/.exec(event.payload || "");
    if (skipWa) {
      const automation = this.findAutomation(skipWa[1]);
      if (!automation?.enabled) return { action: "automation_disabled" };
      await this.#recordClick(event, automation, { label: event.text || "Agora não" });
      const lead = await getDmLead(this.store, automation.id, event.personId);
      if (lead?.awaiting === "whatsapp") {
        lead.awaiting = null;
        lead.whatsappStatus = "agora_nao";
        await saveDmLead(this.store, lead, { now: this.now() });
      }
      await setPendingFlow(this.store, event.personId, null);
      return { action: "flow_whatsapp_skipped", automationId: automation.id };
    }
    const flowAnswer = /^FLOW:([^:]+):([^:]+):(.+)$/.exec(event.payload || "");
    if (flowAnswer) {
      const automation = this.findAutomation(flowAnswer[1]);
      if (!automation?.enabled) return { action: "automation_disabled" };
      const flow = flowForAutomation(automation);
      const step = flow?.steps.find((s) => s.id === flowAnswer[2]);
      const option = step?.options.find((o) => o.value === flowAnswer[3]);
      if (!flow || !step || !option) return { action: "unknown_postback" };
      await this.#recordClick(event, automation, { label: option.label });
      const lead = await this.#ensureDmLead(automation, event);
      if (lead.deliveredAt) return { action: "already_attended", automationId: automation.id };
      // Toque repetido/atrasado de etapa já respondida: atualiza o campo,
      // sem duplicar lead, pergunta ou entrega.
      if (lead.answers?.[step.field] && lead.awaiting !== step.id) {
        lead.answers[step.field] = option.value;
        lead[step.field] = option.value;
        await saveDmLead(this.store, lead, { now: this.now() });
        return { action: "flow_answer_updated", automationId: automation.id, step: step.id };
      }
      lead.stepIndex = flow.steps.indexOf(step);
      return this.#advanceFlow(automation, { ...event, origin: "dm" }, lead, flow, step, option.value);
    }
    const legacy = /^FOLLOW_(?:LATER|CHECK):(.+)$/.exec(event.payload || "");
    if (!legacy) return { action: "unknown_postback" };
    const automation = this.findAutomation(legacy[1]);
    if (!automation?.enabled) return { action: "automation_disabled" };
    await this.#recordClick(event, automation, { label: event.text || "Quero receber" });
    if (automation.oncePerPerson && (await this.store.hasAttended(automation.id, event.personId))) {
      await this.#metric(automation.id, "postback", "already_attended");
      return { action: "already_attended", automationId: automation.id };
    }
    // Botões antigos de gate: nunca bloqueiam; entregam com convite suave.
    return this.#gateOrDeliver(automation, { ...event, origin: "dm" });
  }
}
