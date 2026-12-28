import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient, buildPrivateReplyPayload } from "../lib/instagram.js";
import { parseWebhookPayload, verifyHandshake, verifySignature, signBody } from "../lib/webhook.js";
import { keywordMatches, neutralizeKeywordMention } from "../lib/normalize.js";
import { loadConfig } from "../lib/config.js";

const quiet = { info() {}, warn() {}, error() {} };
function setup(config = loadConfig()) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config, store, instagram, logger: quiet });
  return { store, instagram, engine };
}
// Completa as 2 perguntas do fluxo EU QUERO/PALEO via postbacks.
async function answerFlow(engine, personId, suffix = "") {
  await engine.processEvent({ id: `postback:${personId}:obj${suffix}`, origin: "postback", personId, text: "Emagrecer", payload: "FLOW:eu-quero:objetivo:emagrecer" });
  return engine.processEvent({ id: `postback:${personId}:exp${suffix}`, origin: "postback", personId, text: "Já faço jejum", payload: "FLOW:eu-quero:experiencia:ja-faco-jejum" });
}
const commentEvent = (over = {}) => ({
  id: "comment:c1", origin: "comment", personId: "111", username: "pessoa",
  text: "EU QUERO", commentId: "c1", ...over,
});

test("handshake do webhook aceita verify_token certo e recusa errado", () => {
  assert.equal(verifyHandshake({ "hub.mode": "subscribe", "hub.verify_token": "segredo", "hub.challenge": "42" }, "segredo").challenge, "42");
  assert.equal(verifyHandshake({ "hub.mode": "subscribe", "hub.verify_token": "x", "hub.challenge": "42" }, "segredo").ok, false);
});

test("assinatura HMAC válida passa, adulterada falha", () => {
  const raw = Buffer.from(JSON.stringify({ entry: [] }));
  assert.equal(verifySignature(raw, signBody(raw, "app-secret"), "app-secret"), true);
  assert.equal(verifySignature(Buffer.from("{}"), signBody(raw, "app-secret"), "app-secret"), false);
  assert.equal(verifySignature(raw, null, "app-secret"), false);
});

test("matching: só palavra isolada/exata dispara (Junior, 28/12/2026)", () => {
  // match:"contains" legado na config não reabre o falso gatilho.
  const a = { keyword: "EU QUERO", match: "contains" };
  // Exata dispara; caixa/acento/pontuação nas bordas também.
  for (const v of ["EU QUERO", "eu quero", "eu quero!!", "  Eu Quero.  ", "PALEO", "paleo", "Paleo!", "PALEOLITICO", "paleolítico", "EUQUERO", "euquero"])
    assert.equal(keywordMatches(v, a), true, v);
  // Frase com a palavra no meio NÃO dispara (falso gatilho de 28/12:
  // frase conversacional contendo "eu quero" disparou o fluxo).
  for (const v of ["Eu Quero o link", "eu quero testar isso", "quero o PALEO", "comenta PALEO aqui", "PALEO por favor", "oi, eu quero"])
    assert.equal(keywordMatches(v, a), false, v);
  // Palavra como parte de outra palavra não dispara.
  for (const v of ["paleoliticos", "xpaleo", "paleozoico", "quero", "eu", "pale", "euqueroo"])
    assert.equal(keywordMatches(v, a), false, v);
  assert.equal(keywordMatches("INSTALEI", { keyword: "INSTALEI", match: "exact" }), true);
  assert.equal(keywordMatches("instalei ontem", { keyword: "INSTALEI", match: "exact" }), false);
  // Variantes de digitação aprovadas do PROMPT (caso real "Piompt" 22/12).
  const prompt = { keyword: "PROMPT", match: "contains" };
  for (const v of ["PROMPT", "Piompt", "promt", "PRONT!"]) assert.equal(keywordMatches(v, prompt), true, v);
  for (const v of ["pronto", "manda o PROMPT", "PROMPT por favor", "prompts"])
    assert.equal(keywordMatches(v, prompt), false, v);
  // Demais automações ativas: isolada dispara, no meio da frase não.
  for (const kw of ["INSTALEI", "ALMA", "AUTOMAÇÃO"]) {
    assert.equal(keywordMatches(kw.toLowerCase() + "!", { keyword: kw }), true, kw);
    assert.equal(keywordMatches(`quero ${kw.toLowerCase()} agora`, { keyword: kw }), false, kw);
  }
  // Texto legado de produção neutralizado sem mudar promessa/link.
  const legacy = "Fala! 🦴 Tu comentaste EU QUERO, então aqui está o Paleolítico, de graça:";
  assert.equal(neutralizeKeywordMention(legacy, a), "Fala! 🦴 Aqui está o Paleolítico, de graça:");
  assert.equal(neutralizeKeywordMention(legacy, prompt), legacy);
});

test("frase conversacional com 'eu quero' no meio não dispara nem envia DM", async () => {
  const { engine, instagram } = setup();
  const r = await engine.processEvent({
    id: "dm:falso-gatilho", origin: "dm", personId: "777", username: "conhecido",
    text: "eu quero testar isso depois",
  });
  assert.equal(r.action, "no_match");
  assert.equal(instagram.sentLog.length, 0);
});

test("parser: comentário, story reply, DM, postback e eco ignorado", () => {
  const events = parseWebhookPayload({ entry: [{
    changes: [{ field: "comments", value: { id: "c9", text: "EU QUERO", from: { id: "1", username: "a" }, media: { id: "m" } } }],
    messaging: [
      { sender: { id: "2" }, timestamp: 1, message: { mid: "x1", text: "EU QUERO", reply_to: { story: { id: "s" } } } },
      { sender: { id: "3" }, timestamp: 2, message: { mid: "x2", text: "oi", attachments: [{ type: "story_mention" }] } },
      { sender: { id: "4" }, timestamp: 3, postback: { payload: "FOLLOW_CHECK:eu-quero", title: "Já segui" } },
      { sender: { id: "999" }, timestamp: 4, message: { mid: "x3", text: "EU QUERO", is_echo: true } },
    ],
  }] });
  assert.deepEqual(events.map((e) => e.origin), ["comment", "story_reply", "story_mention", "postback"]);
});

test("comentário EU QUERO abre fluxo direto e entrega texto aprovado e link grátis", async () => {
  const { engine, instagram } = setup();
  instagram.mockFollower = true;
  const opened = await engine.processEvent(commentEvent());
  assert.equal(opened.action, "flow_started");
  const delivered = await answerFlow(engine, "111");
  assert.equal(delivered.action, "sent");
  const payload = instagram.sentLog.find((s) => /gratis\.paleolitico/.test(s.payload.message.text || "")).payload;
  assert.deepEqual(payload.recipient, { id: "111" });
  assert.match(payload.message.text, /gratis\.paleolitico\.com\.br/);
  assert.match(payload.message.text, /INSTALEI/);
  assert.ok(Buffer.byteLength(payload.message.text) <= 1000, "texto dentro do limite de 1000 bytes");
});

test("payload de private reply no formato da Graph API", () => {
  assert.deepEqual(buildPrivateReplyPayload("c1", "oi"), { recipient: { comment_id: "c1" }, message: { text: "oi" } });
});

test("idempotência: mesmo evento duas vezes envia uma só", async () => {
  const { engine, instagram } = setup();
  await engine.processEvent(commentEvent());
  const again = await engine.processEvent(commentEvent());
  assert.equal(again.action, "duplicate_event");
  assert.equal(instagram.sentLog.length, 1);
});

test("uma vez por pessoa: segundo comentário da mesma pessoa não reenvia", async () => {
  const { engine, instagram } = setup();
  instagram.mockFollower = true;
  await engine.processEvent(commentEvent());
  await answerFlow(engine, "111");
  const sentBefore = instagram.sentLog.length;
  const second = await engine.processEvent(commentEvent({ id: "comment:c2", commentId: "c2" }));
  assert.equal(second.action, "already_attended");
  assert.equal(instagram.sentLog.length, sentBefore);
});

test("PALEO no story e EU QUERO na DM entregam texto neutro, sem desencontro de palavra", async () => {
  const { engine, instagram } = setup();
  await engine.processEvent({ id: "message:s1", origin: "story_reply", personId: "222", text: "PALEO" });
  await answerFlow(engine, "222");
  const delivery222 = instagram.sentLog.find((s) => s.payload.recipient.id === "222" && /Paleolítico/.test(s.payload.message.text || ""));
  assert.match(delivery222.payload.message.text, /Aqui está o Paleolítico, de graça/);
  assert.doesNotMatch(delivery222.payload.message.text, /EU QUERO/);
  await engine.processEvent({ id: "message:d1", origin: "dm", personId: "333", text: "EU QUERO" });
  await answerFlow(engine, "333");
  const delivery333 = instagram.sentLog.find((s) => s.payload.recipient.id === "333" && /Paleolítico/.test(s.payload.message.text || ""));
  assert.match(delivery333.payload.message.text, /Aqui está o Paleolítico, de graça/);
  // Mesma automação: quem já recebeu por PALEO não recebe de novo por EU QUERO.
  const again = await engine.processEvent({ id: "message:d2", origin: "dm", personId: "222", text: "EU QUERO" });
  assert.equal(again.action, "already_attended");
});

test("INSTALEI envia oferta Plus uma única vez", async () => {
  const { engine, instagram } = setup();
  const r1 = await engine.processEvent({ id: "message:i1", origin: "dm", personId: "111", text: "INSTALEI" });
  assert.equal(r1.action, "sent");
  assert.match(instagram.sentLog[0].payload.message.text, /plus\.paleolitico\.com\.br/);
  const r2 = await engine.processEvent({ id: "message:i2", origin: "dm", personId: "111", text: "INSTALEI" });
  assert.equal(r2.action, "already_attended");
  assert.equal(instagram.sentLog.length, 1);
});

test("exceção sobe sem resposta automática", async () => {
  const { engine, instagram, store } = setup();
  const r = await engine.processEvent({ id: "message:e1", origin: "dm", personId: "444", text: "o link não abre, erro na instalação" });
  assert.equal(r.action, "exception");
  assert.equal(instagram.sentLog.length, 0);
  assert.equal((await store.listExceptions()).length, 1);
});

test("sem palavra-chave não envia nada", async () => {
  const { engine, instagram } = setup();
  assert.equal((await engine.processEvent(commentEvent({ text: "top demais" }))).action, "no_match");
  assert.equal(instagram.sentLog.length, 0);
});

function gateConfig() {
  const config = loadConfig();
  config.automations = config.automations.filter((a) => a.id === "exemplo-follow-gate");
  config.automations[0].enabled = true;
  return config;
}

test("convite suave: comentário de seguidor entrega link sem convite", async () => {
  const { engine, instagram } = setup(gateConfig());
  instagram.mockFollower = true;
  const r = await engine.processEvent(commentEvent({ text: "LINK" }));
  assert.equal(r.action, "sent");
  const att = instagram.sentLog.at(-1).payload.message.attachment;
  assert.equal(att.payload.template_type, "button");
  assert.match(att.payload.buttons[0].url, /example\.com/);
});

test("convite suave: não-seguidor recebe link e convite, sem exceção por tentativas", async () => {
  const { engine, instagram } = setup(gateConfig());
  instagram.mockFollower = false;
  const r = await engine.processEvent({ id: "message:g1", origin: "dm", personId: "555", text: "LINK" });
  assert.equal(r.action, "sent");
  const att = instagram.sentLog.at(-1).payload.message.attachment;
  assert.match(att.payload.text, /link da bio/);
  const again = await engine.processEvent({
    id: "postback:555:0", origin: "postback", personId: "555", text: "Já segui",
    payload: "FOLLOW_CHECK:exemplo-follow-gate",
  });
  assert.equal(again.action, "already_attended");
});

test("rate limit próprio bloqueia acima do teto configurado", async () => {
  const config = loadConfig();
  config.rateLimit.maxSendsPerHour = 1;
  const { engine } = setup(config);
  await engine.processEvent({ id: "message:r1", origin: "dm", personId: "111", text: "EU QUERO" });
  await answerFlow(engine, "111");
  const blocked = await engine.processEvent({ id: "message:r2", origin: "dm", personId: "999", text: "EU QUERO" });
  assert.equal(blocked.action, "rate_limited");
});

test("automação pausada não dispara", async () => {
  const config = loadConfig();
  config.automations[0].enabled = false;
  const { engine, instagram } = setup(config);
  assert.equal((await engine.processEvent(commentEvent())).action, "no_match");
  assert.equal(instagram.sentLog.length, 0);
});
