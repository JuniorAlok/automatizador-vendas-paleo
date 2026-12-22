import { test } from "node:test";
import assert from "node:assert/strict";
import { DynamicConfig, mergeSeedIntoState, normalizeAutomation } from "../lib/dynamic-config.js";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { loadConfig } from "../lib/config.js";

const quiet = { info() {}, warn() {}, error() {} };
const seed = loadConfig();
const legacyState = () => ({
  // Estado antigo de produção: sem seededAutomationIds, EU QUERO editado/pausado
  // pelo dono e exemplo-follow-gate já excluído.
  automations: [
    normalizeAutomation({ ...seed.automations.find((a) => a.id === "eu-quero"), enabled: false, name: "EU QUERO editado pelo dono" }),
    normalizeAutomation(seed.automations.find((a) => a.id === "instalei")),
  ],
  mediaOverrides: {},
});

test("merge: estado antigo sem seededAutomationIds — novo do seed entra ativo, editado preservado, legado excluído não volta", () => {
  const { state, changed, addedIds } = mergeSeedIntoState(legacyState(), seed);
  assert.equal(changed, true);
  assert.deepEqual(addedIds, ["prompt-mini-eu"]);
  const by = Object.fromEntries(state.automations.map((a) => [a.id, a]));
  assert.equal(by["prompt-mini-eu"].enabled, true);
  assert.equal(by["prompt-mini-eu"].keyword, "PROMPT");
  assert.equal(by["prompt-mini-eu"].match, "contains");
  assert.deepEqual(by["prompt-mini-eu"].origins, ["comment", "story_reply", "dm"]);
  assert.equal(by["prompt-mini-eu"].oncePerPerson, true);
  assert.equal(by["prompt-mini-eu"].requireFollow, true); // regra global de verificação
  assert.equal(by["eu-quero"].enabled, false, "editado/pausado pelo dono intocado");
  assert.equal(by["eu-quero"].name, "EU QUERO editado pelo dono");
  assert.ok(!by["exemplo-follow-gate"], "legado excluído não ressuscita");
  for (const id of ["eu-quero", "instalei", "exemplo-follow-gate", "prompt-mini-eu"]) {
    assert.ok(state.seededAutomationIds.includes(id), `marcado: ${id}`);
  }
  for (const msg of Object.values(by["prompt-mini-eu"].messages)) assert.ok(!/https?:\/\//.test(msg), "sem URL no texto");
  assert.deepEqual(by["prompt-mini-eu"].delivery.buttons.map((b) => b.title), ["Passo a passo+prompt", "Paleolítico grátis"]);
  assert.ok(by["prompt-mini-eu"].delivery.buttons.every((b) => b.title.length <= 20));
  assert.ok(by["prompt-mini-eu"].publicReplies.length >= 2);
});

test("merge: segunda leitura não duplica nem muda; excluída pelo dono não ressuscita", async () => {
  const store = new MemoryStore();
  await store.setJson("config", legacyState());
  const dc = new DynamicConfig({ store, seedConfig: seed, cacheMs: 0, logger: quiet });
  const first = await dc.load(true);
  assert.equal(first.automations.filter((a) => a.id === "prompt-mini-eu").length, 1);
  const again = mergeSeedIntoState(structuredClone(first), seed);
  assert.equal(again.changed, false);
  assert.deepEqual(again.addedIds, []);
  await dc.deleteAutomation("prompt-mini-eu");
  const after = await dc.load(true);
  assert.ok(!after.automations.some((a) => a.id === "prompt-mini-eu"), "excluída não volta no merge");
  assert.ok(after.seededAutomationIds.includes("prompt-mini-eu"));
});

test("merge: primeiro evento PROMPT encontra automação ativa via engine (simulação local, dry-run)", async () => {
  const store = new MemoryStore();
  await store.setJson("config", legacyState());
  const dynamicConfig = new DynamicConfig({ store, seedConfig: seed, cacheMs: 0, logger: quiet });
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config: seed, store, instagram, dynamicConfig, logger: quiet });
  const result = await engine.processEvent({
    id: "story:p1", origin: "story_reply", personId: "222", username: "pessoa", text: "prompt",
    mediaId: "4058037331348203867",
  });
  assert.equal(result.action, "sent");
  assert.equal(result.automationId, "prompt-mini-eu");
  assert.equal(instagram.sentLog.length, 1);
  const payload = JSON.stringify(instagram.sentLog[0].payload);
  assert.match(payload, /prompt-mini-eu/);
  assert.match(payload, /Vi teu PROMPT neste story do Mini-eu 3D/);
  assert.match(payload, /utm_content=story-4058037331348203867/);
  // EU QUERO editado/pausado continua pausado (merge não sobrescreve)
  const euQuero = await engine.processEvent({
    id: "comment:c9", origin: "comment", personId: "333", username: "outra", text: "EU QUERO", commentId: "c9",
  });
  assert.equal(euQuero.action, "no_match");
});

test("merge: GET /health dispara o merge e persiste prompt-mini-eu ativa", async () => {
  const { createServer } = await import("node:http");
  const { createHandler } = await import("../lib/http-handler.js");
  const store = new MemoryStore();
  await store.setJson("config", legacyState());
  const dynamicConfig = new DynamicConfig({ store, seedConfig: seed, cacheMs: 0, logger: quiet });
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config: seed, store, instagram, dynamicConfig, logger: quiet });
  const server = createServer(createHandler({ engine, store, dynamicConfig, instagram, env: {}, logger: quiet }));
  await new Promise((r) => server.listen(0, r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    assert.equal(res.status, 200);
    const persisted = await store.getJson("config");
    const auto = persisted.automations.find((a) => a.id === "prompt-mini-eu");
    assert.ok(auto && auto.enabled === true, "merge persistido no store via /health");
    assert.ok(persisted.seededAutomationIds.includes("prompt-mini-eu"));
  } finally { server.close(); }
});

const promptSeed = () => seed.automations.find((a) => a.id === "prompt-mini-eu");

test("seedRevision: revisão maior atualiza escopo/texto preservando enabled=false do dono", () => {
  const state = {
    automations: [
      normalizeAutomation({ ...promptSeed(), seedRevision: 1, scope: { mode: "all", mediaIds: [] }, enabled: false, name: "PROMPT antigo" }),
    ],
    seededAutomationIds: ["eu-quero", "instalei", "exemplo-follow-gate", "prompt-mini-eu"],
    mediaOverrides: {},
  };
  const { state: merged, changed, updatedIds } = mergeSeedIntoState(state, seed);
  assert.equal(changed, true);
  assert.deepEqual(updatedIds, ["prompt-mini-eu"]);
  const auto = merged.automations.find((a) => a.id === "prompt-mini-eu");
  assert.equal(auto.seedRevision, 2);
  assert.equal(auto.enabled, false, "enabled do dono preservado");
  assert.deepEqual(auto.scope, { mode: "selected", mediaIds: ["4058037331348203867"] });
  assert.match(auto.messages.story_reply, /neste story do Mini-eu 3D/);
  assert.match(auto.delivery.buttons[0].url, /utm_content=story-4058037331348203867/);
  const again = mergeSeedIntoState(structuredClone(merged), seed);
  assert.equal(again.changed, false, "segunda leitura estável");
  assert.deepEqual(again.updatedIds, []);
});

test("seedRevision: revisão igual não sobrescreve edição do dono", () => {
  const edited = normalizeAutomation({
    ...promptSeed(), seedRevision: 2, name: "Editado pelo dono",
    messages: { ...promptSeed().messages, story_reply: "Texto do dono" },
    scope: { mode: "all", mediaIds: [] },
  });
  const state = { automations: [edited], seededAutomationIds: ["eu-quero", "instalei", "exemplo-follow-gate", "prompt-mini-eu"], mediaOverrides: {} };
  const { state: merged, updatedIds } = mergeSeedIntoState(state, seed);
  assert.deepEqual(updatedIds, []);
  const auto = merged.automations.find((a) => a.id === "prompt-mini-eu");
  assert.equal(auto.name, "Editado pelo dono");
  assert.equal(auto.messages.story_reply, "Texto do dono");
  assert.equal(auto.scope.mode, "all");
});

test("seedRevision: excluída pelo dono não volta mesmo com revisão maior no seed", () => {
  const state = { automations: [], seededAutomationIds: ["eu-quero", "instalei", "exemplo-follow-gate", "prompt-mini-eu"], mediaOverrides: {} };
  const { state: merged, addedIds, updatedIds } = mergeSeedIntoState(state, seed);
  assert.ok(!merged.automations.some((a) => a.id === "prompt-mini-eu"));
  assert.deepEqual(addedIds, []);
  assert.deepEqual(updatedIds, []);
});

test("vínculo story específico: story certo casa, outra mídia não, DM continua (simulação local)", async () => {
  const store = new MemoryStore();
  // Estado de produção antes do vínculo: prompt-mini-eu rev1, escopo all, ativa
  await store.setJson("config", {
    automations: [normalizeAutomation({ ...promptSeed(), seedRevision: 1, scope: { mode: "all", mediaIds: [] } })],
    seededAutomationIds: ["eu-quero", "instalei", "exemplo-follow-gate", "prompt-mini-eu"],
    mediaOverrides: {},
  });
  const dynamicConfig = new DynamicConfig({ store, seedConfig: seed, cacheMs: 0, logger: quiet });
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config: seed, store, instagram, dynamicConfig, logger: quiet });

  const hit = await engine.processEvent({
    id: "story:s1", origin: "story_reply", personId: "111", username: "a", text: "prompt",
    mediaId: "4058037331348203867",
  });
  assert.equal(hit.action, "sent");
  assert.equal(hit.automationId, "prompt-mini-eu");
  assert.match(JSON.stringify(instagram.sentLog.at(-1).payload), /neste story do Mini-eu 3D/);

  const miss = await engine.processEvent({
    id: "story:s2", origin: "story_reply", personId: "222", username: "b", text: "prompt",
    mediaId: "9999999999999999999",
  });
  assert.equal(miss.action, "no_match", "outra mídia fora do escopo selected");

  const comment = await engine.processEvent({
    id: "comment:c1", origin: "comment", personId: "333", username: "c", text: "prompt",
    commentId: "c1", mediaId: "1234567890123456789",
  });
  assert.equal(comment.action, "no_match", "comentário em post fora do escopo selected");

  const dm = await engine.processEvent({
    id: "dm:d1", origin: "dm", personId: "444", username: "d", text: "prompt",
  });
  assert.equal(dm.action, "sent", "DM não é afetada pelo escopo");
  assert.equal(dm.automationId, "prompt-mini-eu");
});

test("escopo: mediaId composto do webhook (<pk>_<owner>) casa com id puro da URL do story", async () => {
  const { automationApplies, mediaIdMatches } = await import("../lib/dynamic-config.js");
  const auto = normalizeAutomation(seed.automations.find((a) => a.id === "prompt-mini-eu"));
  const base = { origin: "story_reply", text: "Prompt" };
  assert.equal(mediaIdMatches("4058037331348203867", "4058037331348203867_123456789"), true);
  assert.equal(mediaIdMatches("4058037331348203867_123456789", "4058037331348203867"), true);
  assert.equal(mediaIdMatches("4058037331348203867", "9999999999999999999_123456789"), false);
  assert.equal(automationApplies(auto, { ...base, mediaId: "4058037331348203867_123456789" }), true, "formato Graph casa");
  assert.equal(automationApplies(auto, { ...base, mediaId: "4058037331348203867" }), true, "id puro casa");
  assert.equal(automationApplies(auto, { ...base, mediaId: "1111111111111111111_123456789" }), false, "outro story não casa");
  assert.equal(automationApplies(auto, { ...base, mediaId: null }), false, "sem mídia não casa em selected");
  // Override gravado com id puro vale pro evento composto e vice-versa.
  assert.equal(automationApplies(auto, { ...base, mediaId: "4058037331348203867_123456789" },
    { "4058037331348203867": { "prompt-mini-eu": false } }), false, "override por id puro desliga evento composto");
});
