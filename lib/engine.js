import { keywordMatches, findException } from "./normalize.js";
import { automationApplies } from "./dynamic-config.js";
import { extractLinkButtons, textWithLinks } from "./link-buttons.js";
import { BUTTON_TEMPLATE_TEXT_MAX } from "./instagram.js";
import { normalizeEventTs, recordMetric, touchPerson } from "./metrics.js";

// Motor de automações. Regras duras (herdadas do funil EU QUERO):
//  - uma DM por pessoa por gatilho (oncePerPerson), idempotente por evento
//  - exceção (link quebrado, parceria, reclamação...) sobe sem resposta automática
//  - private reply é a ÚNICA mensagem ao comentário: texto precisa ser completo
//  - verificação de seguidor é regra global (Junior, 22/12): TODA automação
//    começa pelo gate, salvo desligamento explícito no painel
//    (followGateOptOut=true). requireFollow=false legado NÃO desliga.
//  - checagem só na primeira vez por pessoa: seguidor confirmado grava
//    registro persistente e pula o gate em todas as próximas automações.
//  - comentário não dá consentimento p/ checar seguidor; o fluxo manda
//    abertura com botão, a pessoa toca (postback) e aí sim checa e libera
//  - rate limit próprio abaixo do teto da Meta, logs sem texto da pessoa

export class Engine {
  constructor({ config, store, instagram, dynamicConfig = null, logger = console, now = () => new Date() }) {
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
  async #touch(event, automation, stage = false) {
    try {
      await touchPerson(this.store, {
        personId: event.personId, username: event.username || null,
        mediaId: event.mediaId || null, keyword: automation?.keyword || null,
        automationId: automation?.id || null, origin: event.origin, stage,
        at: this.now(),
      });
    } catch (err) { this.log.warn?.(`[metrics] pessoa: ${err.message}`); }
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

    if (event.origin === "postback") return this.#handlePostback(event);

    const exception = findException(event.text, this.config.exceptionKeywords);
    const automation = this.automations().find(
      (a) => automationApplies(a, event, this.mediaOverrides) && keywordMatches(event.text, a)
    );
    // Denominador: gatilho conta antes de exceção/uma-vez/limite; sem match
    // também conta (contador, sem linha na lista de atendidos).
    if (automation) {
      await this.#metric(automation.id, event.origin, "trigger");
      await this.#touch(event, automation, false);
    }

    if (exception && (event.origin === "dm" || event.origin === "story_reply")) {
      await this.#record(event, automation, {
        automationId: automation?.id || "exception", personId: event.personId,
        username: event.username, origin: event.origin, status: "exception", detail: exception,
      });
      this.log.warn?.(`[exception] origin=${event.origin} keyword=${exception}`);
      return { action: "exception", exception };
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
        automationId: automation.id, personId: event.personId, username: event.username,
        origin: event.origin, status: "rate_limited",
      });
      return { action: "rate_limited", automationId: automation.id };
    }

    const result = await this.#gateOrDeliver(automation, event);
    if (event.origin === "comment" && (result.action === "sent" || result.action === "gate_opened")) {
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
    if (!this.#followGateOn(automation)) return this.#deliver(automation, event);
    // Já verificado seguidor uma vez: entrega direto, sem checar de novo.
    if (await this.#isVerifiedFollower(event.personId)) return this.#deliver(automation, event);
    return this.#startGate(automation, event);
  }

  // Entrega final. Com botões de link: button template (web_url). Se a Meta
  // recusar o template, cai pra texto+link — a entrega nunca se perde por
  // causa do botão. Comentário = private reply único, então é um payload só:
  // template quando o texto cabe (640), senão texto completo com os links.
  // DM/story com texto longo: texto primeiro, template curto com os botões.
  async #sendDelivery(automation, event, text) {
    const buttons = extractLinkButtons(automation);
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

  async #deliver(automation, event) {
    const text = automation.messages?.[event.origin] || automation.messages?.dm;
    if (!text) return { action: "no_message_configured", automationId: automation.id };
    let deliveryMode;
    try {
      deliveryMode = await this.#sendDelivery(automation, event, text);
    } catch (err) {
      await this.#record(event, automation, {
        automationId: automation.id, personId: event.personId, username: event.username,
        origin: event.origin, status: "send_error", detail: String(err.code || err.message).slice(0, 120),
      });
      return { action: "send_error", automationId: automation.id, error: err.message };
    }
    await this.#record(event, automation, {
      automationId: automation.id, personId: event.personId, username: event.username,
      origin: event.origin, status: "sent", detail: deliveryMode,
    });
    this.log.info?.(`[sent] automation=${automation.id} origin=${event.origin} mode=${deliveryMode}`);
    return { action: "sent", automationId: automation.id, deliveryMode };
  }

  async #startGate(automation, event) {
    const gate = automation.gate || {};
    // DM/story: consentimento já existe, checa direto.
    if (event.origin !== "comment") {
      const follows = await this.ig.checkFollower(event.personId);
      if (follows === true) {
        await this.#markVerifiedFollower(event.personId);
        return this.#deliver(automation, event);
      }
      if (follows === false) {
        await this.store.setGateState(automation.id, event.personId, { attempts: 1, status: "pending" });
        await this.ig.sendMessage(event.personId, gate.followPrompt || "Segue o perfil e toca em Já sigo.", this.#gateButtons(automation));
        await this.#metric(automation.id, event.origin, "gate_prompt");
        return { action: "gate_prompt", automationId: automation.id };
      }
      // null = Meta não respondeu: não liberar nem negar; registra p/ revisão.
      await this.#record(event, automation, {
        automationId: automation.id, personId: event.personId, username: event.username,
        origin: event.origin, status: "exception", detail: "follower_check_unknown",
      });
      return { action: "exception", exception: "follower_check_unknown" };
    }
    // Comentário: private reply única com botão; o toque abre consentimento.
    await this.store.setGateState(automation.id, event.personId, { attempts: 0, status: "pending" });
    try {
      // Private reply com quick reply: payload via mensagem (recipient.comment_id + quick_replies)
      await this.ig.sendPrivateReplyWithButton
        ? this.ig.sendPrivateReplyWithButton(event.commentId, gate.openingMessage, [
            { title: gate.buttonTitle || "Quero o link", payload: `FOLLOW_CHECK:${automation.id}` },
          ])
        : this.ig.sendPrivateReply(event.commentId, gate.openingMessage);
    } catch (err) {
      return { action: "send_error", automationId: automation.id, error: err.message };
    }
    await this.#record(event, automation, {
      automationId: automation.id, personId: event.personId, username: event.username,
      origin: event.origin, status: "gate_opened",
    });
    return { action: "gate_opened", automationId: automation.id };
  }

  #gateButtons(automation) {
    const gate = automation.gate || {};
    return [
      { title: gate.alreadyFollowedButton || "Já sigo", payload: `FOLLOW_CHECK:${automation.id}` },
      { title: gate.willFollowButton || "Vou seguir", payload: `FOLLOW_LATER:${automation.id}` },
    ];
  }

  async #handlePostback(event) {
    await this.refreshConfig();
    const later = /^FOLLOW_LATER:(.+)$/.exec(event.payload || "");
    if (later) {
      const automation = this.findAutomation(later[1]);
      if (!automation?.enabled) return { action: "automation_disabled" };
      const gate = automation.gate || {};
      await this.ig.sendMessage(event.personId,
        gate.willFollowMessage || "Beleza 🦴 Segue o perfil e depois toca em Já sigo aqui que eu libero na hora.",
        [{ title: gate.alreadyFollowedButton || "Já sigo", payload: `FOLLOW_CHECK:${automation.id}` }]);
      return { action: "gate_will_follow", automationId: automation.id };
    }
    const match = /^FOLLOW_CHECK:(.+)$/.exec(event.payload || "");
    if (!match) return { action: "unknown_postback" };
    const automation = this.findAutomation(match[1]);
    if (!automation?.enabled) return { action: "automation_disabled" };
    if (automation.oncePerPerson && (await this.store.hasAttended(automation.id, event.personId))) {
      await this.#metric(automation.id, "postback", "already_attended");
      return { action: "already_attended", automationId: automation.id };
    }
    const gate = automation.gate || {};
    const state = (await this.store.getGateState(automation.id, event.personId)) || { attempts: 0 };
    if (await this.#isVerifiedFollower(event.personId)) {
      return this.#deliver(automation, { ...event, origin: "dm" });
    }
    const follows = await this.ig.checkFollower(event.personId);
    if (follows === true) {
      await this.#markVerifiedFollower(event.personId);
      await this.store.setGateState(automation.id, event.personId, { attempts: state.attempts, status: "passed" });
      return this.#deliver(automation, { ...event, origin: "dm" });
    }
    const attempts = (state.attempts || 0) + 1;
    await this.store.setGateState(automation.id, event.personId, { attempts, status: "pending" });
    if (attempts >= (gate.maxGateAttempts || 3)) {
      await this.#record(event, automation, {
        automationId: automation.id, personId: event.personId, origin: "postback",
        status: "exception", detail: "follower_gate_max_attempts",
      });
      return { action: "exception", exception: "follower_gate_max_attempts" };
    }
    await this.ig.sendMessage(event.personId, gate.followPrompt || "Segue o perfil e toca em Já sigo.", this.#gateButtons(automation));
    await this.#metric(automation.id, "postback", "gate_prompt");
    return { action: "gate_prompt", automationId: automation.id, attempts };
  }
}
