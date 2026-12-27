// Cliente da API oficial do Instagram, encapsulado e mockável (fetchImpl injetável).
// Dois setups suportados via env (ver docs/META-API.md):
//  - Instagram Login: host graph.instagram.com, permissões instagram_business_*
//  - Unified/Facebook Login: host graph.facebook.com, permissões instagram_*
// Em ambos: POST /{IG_USER_ID}/messages
//  - private reply: recipient = { comment_id } (uma por comentário, até 7 dias)
//  - DM normal:     recipient = { id: IGSID } (janela de 24h após a pessoa escrever)

export function buildPrivateReplyPayload(commentId, text) {
  return { recipient: { comment_id: commentId }, message: { text } };
}

// Button template: texto (até 640 caracteres) + 1 a 3 botões web_url que
// abrem o link no navegador interno do Instagram.
export const BUTTON_TEMPLATE_TEXT_MAX = 640;
export function buildLinkButtonsPayload(recipient, text, buttons) {
  return {
    recipient,
    message: {
      attachment: {
        type: "template",
        payload: {
          template_type: "button",
          text: String(text).slice(0, BUTTON_TEMPLATE_TEXT_MAX),
          buttons: buttons.slice(0, 3).map((b) => ({
            type: "web_url",
            title: String(b.title).slice(0, 20),
            url: b.url,
          })),
        },
      },
    },
  };
}

export function buildMessagePayload(igsid, text, quickReplies) {
  const message = { text };
  if (quickReplies?.length) {
    message.quick_replies = quickReplies.map((q) => ({
      content_type: "text",
      title: q.title.slice(0, 20),
      payload: q.payload,
    }));
  }
  return { recipient: { id: igsid }, message };
}

export class InstagramClient {
  constructor({
    igUserId,
    accessToken,
    host = "graph.facebook.com",
    apiVersion = "v23.0",
    fetchImpl = fetch,
    dryRun = false,
  }) {
    this.igUserId = igUserId;
    this.accessToken = accessToken;
    this.host = host;
    this.apiVersion = apiVersion;
    this.fetch = fetchImpl;
    this.dryRun = dryRun;
    this.sentLog = []; // só em dry-run/mock: payloads que SERIAM enviados
  }

  #altHost() { return this.host === "graph.facebook.com" ? "graph.instagram.com" : "graph.facebook.com"; }

  async #post(path, payload, host = this.host) {
    if (this.dryRun) {
      this.sentLog.push({ path, payload });
      return { recipient_id: payload.recipient.id || "dry-run", message_id: `dry-${this.sentLog.length}` };
    }
    const res = await this.fetch(`https://${host}/${this.apiVersion}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Token do outro setup (unified x Instagram Login): tenta o outro host
      // só em erro de autenticação, antes de qualquer envio ter acontecido.
      if (host === this.host && (res.status === 401 || data?.error?.code === 190)) {
        return this.#post(path, payload, this.#altHost());
      }
      const err = new Error(data?.error?.message || `Graph API ${res.status}`);
      err.code = data?.error?.code;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // Resposta pública ao comentário (rotativa, curta). Best-effort no engine.
  replyToComment(commentId, text) {
    return this.#post(`/${commentId}/replies`, { message: text });
  }

  sendPrivateReply(commentId, text) {
    return this.#post(`/${this.igUserId}/messages`, buildPrivateReplyPayload(commentId, text));
  }

  // Private reply com quick reply (botão). A VALIDAR no app real: se a Meta não
  // renderizar quick replies em private reply, o texto de abertura deve pedir
  // uma resposta digitada, que também abre consentimento e a janela de 24h.
  sendPrivateReplyWithButton(commentId, text, quickReplies) {
    const payload = buildPrivateReplyPayload(commentId, text);
    if (quickReplies?.length) {
      payload.message.quick_replies = quickReplies.map((q) => ({
        content_type: "text", title: q.title.slice(0, 20), payload: q.payload,
      }));
    }
    return this.#post(`/${this.igUserId}/messages`, payload);
  }

  sendMessage(igsid, text, quickReplies) {
    return this.#post(`/${this.igUserId}/messages`, buildMessagePayload(igsid, text, quickReplies));
  }

  // Entrega com botões de link. recipient: { id } na DM ou { comment_id }
  // no private reply do comentário.
  sendLinkButtons(recipient, text, buttons) {
    return this.#post(`/${this.igUserId}/messages`, buildLinkButtonsPayload(recipient, text, buttons));
  }

  async #get(path, host = this.host) {
    const res = await this.fetch(`https://${host}/${this.apiVersion}${path}`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (host === this.host && (res.status === 401 || data?.error?.code === 190)) {
        return this.#get(path, this.#altHost());
      }
      const err = new Error(data?.error?.message || `Graph API ${res.status}`);
      err.code = data?.error?.code; err.status = res.status;
      throw err;
    }
    return data;
  }

  // Posts/reels da conta pro painel visual (thumbnail, legenda, contadores).
  async listMedia(limit = 24) {
    if (this.dryRun && !this.accessToken) return [];
    const fields = "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,comments_count,like_count";
    const data = await this.#get(`/${this.igUserId}/media?fields=${fields}&limit=${Math.min(50, limit)}`);
    return data.data || [];
  }

  // Stories ativos (24h). Permissão/escopo pode negar: erro sobe pro handler
  // tratar sem quebrar o painel.
  async listStories() {
    if (this.dryRun && !this.accessToken) return [];
    const fields = "id,media_type,media_url,thumbnail_url,permalink,timestamp";
    const data = await this.#get(`/${this.igUserId}/stories?fields=${fields}`);
    return data.data || [];
  }

  // User Profile API: só responde depois que a pessoa manda DM ou toca num
  // botão/icebreaker (consentimento). Comentário sozinho NÃO habilita.
  // Best-effort: qualquer erro/sem consentimento vira null e o fluxo segue.
  // Campos pedidos são os documentados p/ perfil do usuário da conversa.
  async getUserProfile(igsid) {
    if (this.dryRun) return this.mockProfile ?? null;
    try {
      const fields = "name,username,profile_pic,is_user_follow_business";
      let res = await this.fetch(
        `https://${this.host}/${this.apiVersion}/${igsid}?fields=${fields}`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      if (res.status === 401) {
        res = await this.fetch(
          `https://${this.#altHost()}/${this.apiVersion}/${igsid}?fields=${fields}`,
          { headers: { Authorization: `Bearer ${this.accessToken}` } }
        );
      }
      if (!res.ok) return null;
      const data = await res.json();
      const profile = {
        name: data.name || null,
        username: data.username || null,
        profilePic: data.profile_pic || null,
        isFollower: typeof data.is_user_follow_business === "boolean"
          ? data.is_user_follow_business : null,
      };
      return profile.name || profile.username || profile.isFollower != null ? profile : null;
    } catch {
      return null;
    }
  }

  // Retorna true/false, ou null quando a Meta não responde.
  async checkFollower(igsid) {
    if (this.dryRun) return "mockFollower" in this ? this.mockFollower : true;
    const profile = await this.getUserProfile(igsid);
    return profile?.isFollower ?? null;
  }
}

export function createInstagramClient(env = process.env) {
  return new InstagramClient({
    igUserId: env.IG_USER_ID,
    accessToken: env.IG_ACCESS_TOKEN,
    host: env.IG_GRAPH_HOST || "graph.facebook.com",
    apiVersion: env.IG_API_VERSION || "v23.0",
    dryRun: env.DRY_RUN === "1" || !env.IG_ACCESS_TOKEN,
  });
}
