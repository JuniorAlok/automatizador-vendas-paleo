import { createHmac, timingSafeEqual } from "node:crypto";

// Handshake de verificação: Meta faz GET com hub.mode/hub.verify_token/hub.challenge.
export function verifyHandshake(query, expectedToken) {
  if (query["hub.mode"] === "subscribe" && expectedToken && query["hub.verify_token"] === expectedToken) {
    return { ok: true, challenge: query["hub.challenge"] };
  }
  return { ok: false };
}

// Assinatura X-Hub-Signature-256: sha256=HMAC_SHA256(rawBody, appSecret)
export function verifySignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signatureHeader));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signBody(rawBody, appSecret) {
  return "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
}

// Normaliza o payload da Meta em eventos internos:
// { id, origin: comment|dm|story_reply|story_mention|postback, personId, username,
//   text, commentId?, mediaId?, payload?, timestamp }
// Formatos cobertos (docs/META-API.md):
//  - entry[].changes[] field=comments|live_comments -> value {id,text,from:{id,username},media:{id}}
//  - entry[].messaging[] -> sender/recipient/timestamp/message{text,quick_reply,reply_to,attachments}
//  - entry[].messaging[] -> postback{payload,title}
export function parseWebhookPayload(body) {
  const events = [];
  for (const entry of body?.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field !== "comments" && change.field !== "live_comments") continue;
      const v = change.value || {};
      if (!v.id || !v.from?.id) continue;
      events.push({
        id: `comment:${v.id}`,
        origin: "comment",
        personId: String(v.from.id),
        username: v.from.username || null,
        text: v.text || "",
        commentId: String(v.id),
        mediaId: v.media?.id ? String(v.media.id) : null,
        live: change.field === "live_comments",
        timestamp: entry.time || null,
      });
    }
    for (const msg of entry.messaging || []) {
      const personId = msg.sender?.id ? String(msg.sender.id) : null;
      if (!personId) continue;
      if (msg.postback?.payload) {
        events.push({
          id: `postback:${personId}:${msg.timestamp}:${msg.postback.payload}`,
          origin: "postback",
          personId,
          username: null,
          text: msg.postback.title || "",
          payload: msg.postback.payload,
          timestamp: msg.timestamp || null,
        });
        continue;
      }
      const m = msg.message;
      if (!m || m.is_echo) continue; // eco das próprias mensagens enviadas: ignorar
      let origin = "dm";
      if (m.reply_to?.story) origin = "story_reply";
      else if ((m.attachments || []).some((a) => a.type === "story_mention")) origin = "story_mention";
      const payload = m.quick_reply?.payload || null;
      events.push({
        id: `message:${m.mid || `${personId}:${msg.timestamp}`}`,
        mediaId: m.reply_to?.story?.id ? String(m.reply_to.story.id) : null,
        origin: payload ? "postback" : origin,
        personId,
        username: null,
        text: m.text || "",
        payload,
        timestamp: msg.timestamp || null,
      });
    }
  }
  return events;
}
