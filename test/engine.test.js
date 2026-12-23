import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient, buildPrivateReplyPayload } from "../lib/instagram.js";
import { parseWebhookPayload, verifyHandshake, verifySignature, signBody } from "../lib/webhook.js";
import { keywordMatches } from "../lib/normalize.js";
import { loadConfig } from "../lib/config.js";

const quiet = { info() {}, warn() {}, error() {} };
function setup(config = loadConfig()) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config, store, instagram, logger: quiet });
  return { store, instagram, engine };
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

test("matching: caixa/acento/pontuação casam, palavra colada não", () => {
  const a = { keyword: "EU QUERO", match: "contains" };
  assert.equal(keywordMatches("eu quero!!", a), true);
  assert.equal(keywordMatches("Eu Quero o link", a), true);
  assert.equal(keywordMatches("EUQUERO", a), false);
  assert.equal(keywordMatches("INSTALEI", { keyword: "INSTALEI", match: "exact" }), true);
  assert.equal(keywordMatches("instalei ontem", { keyword: "INSTALEI", match: "exact" }), false);
  // Variantes de digitação aprovadas do PROMPT (caso real "Piompt" 22/12).
  const prompt = { keyword: "PROMPT", match: "contains" };
  for (const v of ["PROMPT", "Piompt", "promt", "PRONT!"]) assert.equal(keywordMatches(v, prompt), true, v);
  assert.equal(keywordMatches("pronto", prompt), false);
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

test("comentário EU QUERO abre gate e, seguidor, entrega texto aprovado e link grátis", async () => {
  const { engine, instagram } = setup();
  instagram.mockFollower = true;
  const opened = await engine.processEvent(commentEvent());
  assert.equal(opened.action, "gate_opened");
  const result = await engine.processEvent({
    id: "postback:111:eu", origin: "postback", personId: "111", text: "Quero o link",
    payload: "FOLLOW_CHECK:eu-quero",
  });
  assert.equal(result.action, "sent");
  const payload = instagram.sentLog.at(-1).payload;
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
  await engine.processEvent({
    id: "postback:111:eu2", origin: "postback", personId: "111", text: "Quero o link",
    payload: "FOLLOW_CHECK:eu-quero",
  });
  const sentBefore = instagram.sentLog.length;
  const second = await engine.processEvent(commentEvent({ id: "comment:c2", commentId: "c2" }));
  assert.equal(second.action, "already_attended");
  assert.equal(instagram.sentLog.length, sentBefore);
});

test("story reply usa variante de story; DM usa variante de DM", async () => {
  const { engine, instagram } = setup();
  await engine.processEvent({ id: "message:s1", origin: "story_reply", personId: "222", text: "EU QUERO" });
  assert.match(instagram.sentLog[0].payload.message.text, /respondeste EU QUERO no story/);
  await engine.processEvent({ id: "message:d1", origin: "dm", personId: "333", text: "EU QUERO" });
  assert.match(instagram.sentLog[1].payload.message.text, /mandaste EU QUERO/);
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

test("follower gate: comentário abre com botão, postback de seguidor libera link", async () => {
  const { engine, instagram } = setup(gateConfig());
  instagram.mockFollower = true;
  const opened = await engine.processEvent(commentEvent({ text: "LINK" }));
  assert.equal(opened.action, "gate_opened");
  assert.equal(instagram.sentLog[0].payload.message.quick_replies[0].payload, "FOLLOW_CHECK:exemplo-follow-gate");
  const released = await engine.processEvent({
    id: "postback:111:1", origin: "postback", personId: "111", text: "Já segui",
    payload: "FOLLOW_CHECK:exemplo-follow-gate",
  });
  assert.equal(released.action, "sent");
  // Exemplo tem botão de link: entrega em button template web_url.
  const att = instagram.sentLog.at(-1).payload.message.attachment;
  assert.equal(att.payload.template_type, "button");
  assert.match(att.payload.buttons[0].url, /example\.com/);
});

test("follower gate: não-seguidor recebe prompt e estoura tentativas vira exceção", async () => {
  const { engine, instagram } = setup(gateConfig());
  instagram.mockFollower = false;
  await engine.processEvent({ id: "message:g1", origin: "dm", personId: "555", text: "LINK" });
  assert.match(instagram.sentLog.at(-1).payload.message.text, /Segue o perfil|não apareceu/);
  let last;
  for (let i = 0; i < 3; i++) {
    last = await engine.processEvent({
      id: `postback:555:${i}`, origin: "postback", personId: "555", text: "Já segui",
      payload: "FOLLOW_CHECK:exemplo-follow-gate",
    });
  }
  assert.equal(last.action, "exception");
});

test("rate limit próprio bloqueia acima do teto configurado", async () => {
  const config = loadConfig();
  config.rateLimit.maxSendsPerHour = 1;
  const { engine } = setup(config);
  await engine.processEvent({ id: "message:r1", origin: "dm", personId: "111", text: "EU QUERO" });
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
