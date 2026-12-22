import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { loadConfig } from "../lib/config.js";
import { MemoryStore } from "../lib/store.js";
import { DynamicConfig, automationApplies } from "../lib/dynamic-config.js";
import { Engine } from "../lib/engine.js";
import { InstagramClient } from "../lib/instagram.js";
import { createHandler } from "../lib/http-handler.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";

const env = { META_VERIFY_TOKEN: "verify-123", ADMIN_PASSWORD: "admin-123" };

async function boot() {
  const store = new MemoryStore();
  const seedConfig = loadConfig();
  const dynamicConfig = new DynamicConfig({ store, seedConfig, cacheMs: 0 });
  const instagram = new InstagramClient({ igUserId: "999", accessToken: "tok", dryRun: true });
  instagram.listMedia = async () => [{ id: "m1", caption: "post um", media_type: "IMAGE", thumbnail_url: "https://x/t.jpg", permalink: "https://instagram.com/p/1", timestamp: "2026-12-22T00:00:00Z", comments_count: 2, like_count: 10 }];
  instagram.listStories = async () => { throw new Error("stories negado"); };
  const engine = new Engine({ config: seedConfig, store, instagram, dynamicConfig });
  const server = createServer(createHandler({ engine, store, dynamicConfig, instagram, env }));
  await new Promise((r) => server.listen(0, r));
  return { base: `http://127.0.0.1:${server.address().port}`, server, store, dynamicConfig, engine, instagram };
}

test("script inline do painel tem sintaxe válida (regressão: aspas quebradas)", () => {
  const match = ADMIN_HTML.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(match, "painel sem bloco <script>");
  // Compila sem executar: SyntaxError aqui = painel em branco no navegador.
  assert.doesNotThrow(() => new Function(match[1]));
  // Handler inline com id entre aspas dentro do template literal foi a causa;
  // toggles/botões usam data-* + delegação.
  assert.doesNotMatch(ADMIN_HTML, /on(change|click)="/);
  assert.match(ADMIN_HTML, /class="media-toggle" data-media=/);
  assert.match(ADMIN_HTML, /addEventListener\("change"/);
});

test("seed dinâmico: EU QUERO enabled e verificação de seguidor ligada (regra global)", async () => {
  const { dynamicConfig, server } = await boot();
  const autos = await dynamicConfig.listAutomations();
  const eu = autos.find((a) => a.id === "eu-quero");
  assert.equal(eu.enabled, true);
  assert.equal(eu.requireFollow, true);
  assert.equal(eu.followGateOptOut, false);
  assert.match(eu.messages.comment, /gratis\.paleolitico\.com\.br/);
  server.closeAllConnections(); server.close();
});

test("CRUD + override por mídia + escopo selected", async () => {
  const { base, server, dynamicConfig } = await boot();
  const auth = { Authorization: "Basic " + Buffer.from("admin:admin-123").toString("base64"), "Content-Type": "application/json" };
  const created = await fetch(`${base}/api/admin/automations`, { method: "POST", headers: auth, body: JSON.stringify({
    id: "link-post", name: "LINK post", keyword: "LINK", origins: ["comment"], requireFollow: true,
    messages: { comment: "https://example.com" }, scope: { mode: "selected", mediaIds: ["m1"] },
  }) });
  assert.equal(created.status, 201);
  const auto = (await dynamicConfig.listAutomations()).find((a) => a.id === "link-post");
  assert.equal(automationApplies(auto, { origin: "comment", mediaId: "m1" }, {}), true);
  assert.equal(automationApplies(auto, { origin: "comment", mediaId: "m2" }, {}), false);
  // override desliga no m1 e liga no m2
  await fetch(`${base}/api/admin/media/m1/automations/link-post`, { method: "PUT", headers: auth, body: JSON.stringify({ enabled: false }) });
  await fetch(`${base}/api/admin/media/m2/automations/link-post`, { method: "PUT", headers: auth, body: JSON.stringify({ enabled: true }) });
  const ov = await dynamicConfig.mediaOverrides();
  assert.equal(automationApplies(auto, { origin: "comment", mediaId: "m1" }, ov), false);
  assert.equal(automationApplies(auto, { origin: "comment", mediaId: "m2" }, ov), true);
  const del = await fetch(`${base}/api/admin/automations/link-post`, { method: "DELETE", headers: auth });
  assert.equal(del.status, 200);
  server.closeAllConnections(); server.close();
});

test("login cookie + media API com stories falhando sem quebrar", async () => {
  const { base, server } = await boot();
  assert.equal((await fetch(`${base}/api/admin/media`)).status, 401);
  const login = await fetch(`${base}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: "admin-123" }) });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const media = await (await fetch(`${base}/api/admin/media`, { headers: { Cookie: cookie } })).json();
  assert.equal(media.media[0].id, "m1");
  assert.deepEqual(media.stories, []);
  assert.match(media.storiesError, /stories negado/);
  const admin = await fetch(`${base}/admin`);
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Automatizador de Vendas/);
  server.closeAllConnections(); server.close();
});

test("gate com botões Já sigo/Vou seguir e FOLLOW_LATER", async () => {
  const { engine, instagram, dynamicConfig, server } = await boot();
  await dynamicConfig.updateAutomation("eu-quero", {
    ...(await dynamicConfig.listAutomations()).find((a) => a.id === "eu-quero"),
    requireFollow: true,
  });
  instagram.mockFollower = false;
  const r1 = await engine.processEvent({ id: "e1", origin: "dm", personId: "p1", text: "EU QUERO" });
  assert.equal(r1.action, "gate_prompt");
  const buttons = instagram.sentLog.at(-1).payload.message.quick_replies.map((q) => q.title);
  assert.deepEqual(buttons, ["Já segui", "Vou seguir"]);
  const r2 = await engine.processEvent({ id: "e2", origin: "postback", personId: "p1", payload: "FOLLOW_LATER:eu-quero", text: "Vou seguir" });
  assert.equal(r2.action, "gate_will_follow");
  instagram.mockFollower = true;
  const r3 = await engine.processEvent({ id: "e3", origin: "postback", personId: "p1", payload: "FOLLOW_CHECK:eu-quero", text: "Já sigo" });
  assert.equal(r3.action, "sent");
  server.closeAllConnections(); server.close();
});

test("override desligado impede entrega em comentário daquele post", async () => {
  const { engine, dynamicConfig, server } = await boot();
  await dynamicConfig.setMediaOverride("m9", "eu-quero", false);
  const r = await engine.processEvent({ id: "c9", origin: "comment", personId: "p9", commentId: "c9", mediaId: "m9", text: "EU QUERO" });
  assert.equal(r.action, "no_match");
  const r2 = await engine.processEvent({ id: "c10", origin: "comment", personId: "p10", commentId: "c10", mediaId: "m10", text: "EU QUERO" });
  assert.equal(r2.action, "gate_opened"); // comentário abre verificação de seguidor
  server.closeAllConnections(); server.close();
});

test("painel v3: app com sidebar, início, construtor em nós e prévia DM", () => {
  for (const view of ["home", "autos", "posts", "new", "attended"]) {
    assert.match(ADMIN_HTML, new RegExp(`data-view="${view}"`));
    assert.match(ADMIN_HTML, new RegExp(`id="view-${view}"`));
  }
  assert.match(ADMIN_HTML, /id="statCards"/); // cards do início
  assert.match(ADMIN_HTML, /id="autoSearch"/); // busca de automações
  assert.match(ADMIN_HTML, /class="icon-btn dup-auto"/); // duplicar
  assert.match(ADMIN_HTML, /confirmDelete/); // confirmação própria antes de excluir
  assert.match(ADMIN_HTML, /openSheet/); // folha de toggles por post
  for (const node of ["Gatilho", "Abertura com botão", "Verificação de seguidor", "Entrega"]) {
    assert.ok(ADMIN_HTML.includes(node), `nó ${node} ausente`);
  }
  assert.match(ADMIN_HTML, /class="connector"/); // nós conectados
  assert.match(ADMIN_HTML, /id="dmPreview"/); // prévia de conversa
  assert.match(ADMIN_HTML, /renderPreview/);
  assert.match(ADMIN_HTML, /@media\(max-width:760px\)/); // barra inferior no celular
});
