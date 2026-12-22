import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../lib/store.js";
import { DynamicConfig, normalizeAutomation } from "../lib/dynamic-config.js";
import { Engine } from "../lib/engine.js";
import { InstagramClient, buildLinkButtonsPayload } from "../lib/instagram.js";
import { extractLinkButtons, normalizeLinkButtons, textWithLinks } from "../lib/link-buttons.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";

const BUTTONS = [
  { title: "Abrir grátis", url: "https://gratis.paleolitico.com.br" },
  { title: "Ver o Plus", url: "https://plus.paleolitico.com.br" },
];

function baseAutomation(extra = {}) {
  return normalizeAutomation({
    id: "link-test", name: "LINK", keyword: "LINK", origins: ["comment", "dm", "story_reply"],
    messages: { comment: "Aqui está 👇", dm: "Aqui está 👇", story_reply: "Aqui está 👇" },
    delivery: { buttons: BUTTONS },
    ...extra,
  });
}

async function boot(automations) {
  const store = new MemoryStore();
  const seedConfig = { automations, exceptionKeywords: [], rateLimit: { maxSendsPerHour: 180 } };
  const dynamicConfig = new DynamicConfig({ store, seedConfig, cacheMs: 0 });
  const instagram = new InstagramClient({ igUserId: "999", accessToken: "tok", dryRun: true });
  const engine = new Engine({ config: seedConfig, store, instagram, dynamicConfig });
  return { store, dynamicConfig, instagram, engine };
}

test("template montado: button template com web_url, até 3 botões", () => {
  const payload = buildLinkButtonsPayload({ id: "p1" }, "Aqui está 👇", BUTTONS);
  assert.equal(payload.recipient.id, "p1");
  const att = payload.message.attachment;
  assert.equal(att.type, "template");
  assert.equal(att.payload.template_type, "button");
  assert.equal(att.payload.text, "Aqui está 👇");
  assert.deepEqual(att.payload.buttons, [
    { type: "web_url", title: "Abrir grátis", url: "https://gratis.paleolitico.com.br" },
    { type: "web_url", title: "Ver o Plus", url: "https://plus.paleolitico.com.br" },
  ]);
  const comment = buildLinkButtonsPayload({ comment_id: "c1" }, "x", BUTTONS);
  assert.equal(comment.recipient.comment_id, "c1");
});

test("validação: https obrigatório, título obrigatório, máximo 3, linha vazia ignorada", () => {
  assert.throws(() => normalizeLinkButtons({ delivery: { buttons: [{ title: "X", url: "http://a.com" }] } }), /https/);
  assert.throws(() => normalizeLinkButtons({ delivery: { buttons: [{ title: "", url: "https://a.com" }] } }), /texto do botão/);
  assert.throws(() => normalizeLinkButtons({ delivery: { buttons: [{ title: "X", url: "" }] } }), /falta o link/);
  const four = Array.from({ length: 4 }, (_, i) => ({ title: `B${i}`, url: "https://a.com" }));
  assert.throws(() => normalizeLinkButtons({ delivery: { buttons: four } }), /máximo 3/);
  assert.deepEqual(normalizeLinkButtons({ delivery: { buttons: [{ title: "", url: "" }] } }), []);
  assert.deepEqual(normalizeLinkButtons({}), []);
});

test("compat: botão único antigo vira lista de 1; sem botão segue sem botão", () => {
  const legacy = normalizeAutomation({
    id: "legado", keyword: "LINK", origins: ["dm"], messages: { dm: "oi" },
    delivery: { buttonTitle: "Abrir", url: "https://example.com" },
  });
  assert.deepEqual(legacy.delivery.buttons, [{ title: "Abrir", url: "https://example.com" }]);
  assert.deepEqual(extractLinkButtons({ linkButton: { title: "Abrir", url: "https://example.com" } }),
    [{ title: "Abrir", url: "https://example.com" }]);
  const plain = normalizeAutomation({ id: "plain", keyword: "OI", origins: ["dm"], messages: { dm: "oi" } });
  assert.deepEqual(plain.delivery.buttons, []);
});

test("engine DM: entrega em botões e registra modo", async () => {
  const { engine, instagram, store } = await boot([baseAutomation()]);
  const r = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "LINK" });
  assert.equal(r.action, "sent");
  assert.equal(r.deliveryMode, "buttons");
  const payload = instagram.sentLog.at(-1).payload;
  assert.equal(payload.message.attachment.payload.template_type, "button");
  assert.equal(payload.message.attachment.payload.buttons.length, 2);
  assert.equal((await store.listAttended())[0].detail, "buttons");
});

test("engine comentário: private reply único com template", async () => {
  const { engine, instagram } = await boot([baseAutomation()]);
  await engine.store.rawSet("follower-verified:p1", "2026-12-22T00:00:00Z"); // já verificado: pula gate
  const r = await engine.processEvent({ id: "e1", origin: "comment", personId: "p1", commentId: "c1", mediaId: "m1", text: "LINK" });
  assert.equal(r.deliveryMode, "buttons");
  assert.equal(instagram.sentLog.length, 1);
  assert.equal(instagram.sentLog[0].payload.recipient.comment_id, "c1");
});

test("fallback: template recusado cai pra texto+link, entrega não se perde", async () => {
  const { engine, instagram } = await boot([baseAutomation()]);
  instagram.sendLinkButtons = async () => { throw Object.assign(new Error("template recusado"), { code: 100 }); };
  const r = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "LINK" });
  assert.equal(r.action, "sent");
  assert.equal(r.deliveryMode, "text_fallback");
  const text = instagram.sentLog.at(-1).payload.message.text;
  assert.match(text, /Abrir grátis: https:\/\/gratis\.paleolitico\.com\.br/);
  assert.match(text, /Ver o Plus: https:\/\/plus\.paleolitico\.com\.br/);
});

test("texto longo na DM: texto primeiro, template curto com botões depois", async () => {
  const long = "x".repeat(700);
  const auto = baseAutomation({ messages: { dm: long } });
  const { engine, instagram } = await boot([auto]);
  const r = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "LINK" });
  assert.equal(r.deliveryMode, "buttons");
  assert.equal(instagram.sentLog.length, 2);
  assert.equal(instagram.sentLog[0].payload.message.text, long);
  assert.equal(instagram.sentLog[1].payload.message.attachment.payload.buttons.length, 2);
});

test("texto longo em comentário: private reply único texto+links", async () => {
  const long = "x".repeat(700);
  const auto = baseAutomation({ messages: { comment: long } });
  const { engine, instagram } = await boot([auto]);
  await engine.store.rawSet("follower-verified:p1", "2026-12-22T00:00:00Z");
  const r = await engine.processEvent({ id: "e1", origin: "comment", personId: "p1", commentId: "c1", mediaId: "m1", text: "LINK" });
  assert.equal(r.deliveryMode, "text_fallback");
  assert.equal(instagram.sentLog.length, 1);
  assert.match(instagram.sentLog[0].payload.message.text, /https:\/\/gratis\.paleolitico\.com\.br/);
});

test("gate + botões: só entrega depois de seguir; oncePerPerson respeitado", async () => {
  const auto = baseAutomation({ requireFollow: true });
  const { engine, instagram } = await boot([auto]);
  instagram.mockFollower = false;
  const r1 = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "LINK" });
  assert.equal(r1.action, "gate_prompt");
  instagram.mockFollower = true;
  const r2 = await engine.processEvent({ id: "e2", origin: "postback", personId: "p1", payload: "FOLLOW_CHECK:link-test", text: "Já sigo" });
  assert.equal(r2.action, "sent");
  assert.equal(r2.deliveryMode, "buttons");
  const r3 = await engine.processEvent({ id: "e3", origin: "dm", personId: "p1", text: "LINK" });
  assert.equal(r3.action, "already_attended");
});

test("sem botões: entrega texto puro como antes (EU QUERO/Preço intactos)", async () => {
  const auto = normalizeAutomation({
    id: "eu-quero", keyword: "EU QUERO", origins: ["dm"],
    messages: { dm: "link https://gratis.paleolitico.com.br" },
  });
  const { engine, instagram } = await boot([auto]);
  const r = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "EU QUERO" });
  assert.equal(r.deliveryMode, "text");
  assert.equal(instagram.sentLog[0].payload.message.text, "link https://gratis.paleolitico.com.br");
});

test("textWithLinks não duplica link já presente na mensagem", () => {
  assert.equal(textWithLinks("vai https://a.com", [{ title: "Abrir", url: "https://a.com" }]), "vai https://a.com");
});

test("painel: editor de botões, prévia e validação presentes, sem handler inline", () => {
  assert.match(ADMIN_HTML, /id="linkBtns"/);
  assert.match(ADMIN_HTML, /id="addLinkBtn"/);
  assert.match(ADMIN_HTML, /class="link-btn-row"/);
  assert.match(ADMIN_HTML, /collectLinkButtons/);
  assert.match(ADMIN_HTML, /dm-link-btn/);
  assert.match(ADMIN_HTML, /Botões de link \(até 3\)/);
  assert.doesNotMatch(ADMIN_HTML, /on(change|click)="/);
  const match = ADMIN_HTML.match(/<script>([\s\S]*)<\/script>/);
  assert.doesNotThrow(() => new Function(match[1]));
});
