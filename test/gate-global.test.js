import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { normalizeAutomation } from "../lib/dynamic-config.js";
import { TEMPLATES, instantiateTemplate } from "../lib/templates.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";

// Regra do Junior (22/12): TODA automação começa com verificação de
// seguidor. Já segue -> libera direto. Não segue -> pede pra seguir
// (Já sigo/Vou seguir) e só libera após confirmar. Checagem só na
// primeira vez por pessoa: verificado uma vez pula o gate pra sempre.

const quiet = { info() {}, warn() {}, error() {} };
function auto(extra = {}) {
  return {
    id: "eu-quero", name: "EU QUERO", enabled: true, keyword: "EU QUERO",
    match: "contains", origins: ["comment", "dm", "story_reply"],
    oncePerPerson: true,
    // requireFollow=false legado NÃO desliga a regra global.
    requireFollow: false,
    messages: { comment: "entrega", dm: "entrega", story_reply: "entrega" },
    gate: {
      openingMessage: "Toca pra liberar", buttonTitle: "Quero receber",
      followPrompt: "Segue o perfil e toca em Já sigo",
      alreadyFollowedButton: "Já sigo", willFollowButton: "Vou seguir",
      willFollowMessage: "Beleza, segue e toca em Já sigo", maxGateAttempts: 3,
    },
    ...extra,
  };
}
function setup(automations = [auto()]) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const config = { automations, exceptionKeywords: [], rateLimit: { maxSendsPerHour: 180 } };
  const engine = new Engine({ config, store, instagram, logger: quiet });
  return { store, instagram, engine };
}
const dm = (over = {}) => ({ id: "message:1", origin: "dm", personId: "111", text: "EU QUERO", ...over });

test("seguidor recebe direto e fica marcado verificado", async () => {
  const { engine, instagram, store } = setup();
  instagram.mockFollower = true;
  const r = await engine.processEvent(dm());
  assert.equal(r.action, "sent");
  assert.ok(await store.rawGet("follower-verified:111"), "registro persistente de verificado");
});

test("não-seguidor não recebe: prompt Já sigo/Vou seguir; seguindo, libera e marca", async () => {
  const { engine, instagram, store } = setup();
  instagram.mockFollower = false;
  const r1 = await engine.processEvent(dm());
  assert.equal(r1.action, "gate_prompt");
  assert.equal(await store.rawGet("follower-verified:111"), null);
  const titles = instagram.sentLog.at(-1).payload.message.quick_replies.map((q) => q.title);
  assert.deepEqual(titles, ["Já sigo", "Vou seguir"]);
  // Vou seguir reoferece Já sigo, sem liberar.
  const r2 = await engine.processEvent({
    id: "postback:1", origin: "postback", personId: "111", payload: "FOLLOW_LATER:eu-quero", text: "Vou seguir",
  });
  assert.equal(r2.action, "gate_will_follow");
  // Seguiu e tocou Já sigo: libera e marca verificado.
  instagram.mockFollower = true;
  const r3 = await engine.processEvent({
    id: "postback:2", origin: "postback", personId: "111", payload: "FOLLOW_CHECK:eu-quero", text: "Já sigo",
  });
  assert.equal(r3.action, "sent");
  assert.ok(await store.rawGet("follower-verified:111"));
});

test("já verificado pula o gate nas próximas automações, mesmo comentando", async () => {
  const outra = auto({ id: "alma", keyword: "ALMA", messages: { comment: "alma", dm: "alma" } });
  const { engine, instagram, store } = setup([auto(), outra]);
  instagram.mockFollower = true;
  assert.equal((await engine.processEvent(dm())).action, "sent"); // verifica aqui
  instagram.mockFollower = false; // mesmo se a checagem dissesse não, não checa de novo
  const r = await engine.processEvent({
    id: "comment:a1", origin: "comment", personId: "111", commentId: "a1", text: "ALMA",
  });
  assert.equal(r.action, "sent"); // direto, sem abertura de gate
  assert.ok(await store.rawGet("follower-verified:111"));
});

test("comentário de quem nunca verificou abre com botão; postback de seguidor libera", async () => {
  const { engine, instagram, store } = setup();
  instagram.mockFollower = true;
  const opened = await engine.processEvent({
    id: "comment:c1", origin: "comment", personId: "222", commentId: "c1", text: "EU QUERO",
  });
  assert.equal(opened.action, "gate_opened");
  const released = await engine.processEvent({
    id: "postback:222", origin: "postback", personId: "222", payload: "FOLLOW_CHECK:eu-quero", text: "Quero receber",
  });
  assert.equal(released.action, "sent");
  assert.ok(await store.rawGet("follower-verified:222"));
});

test("opt-out explícito desliga só naquela automação; legado false não desliga", async () => {
  const livre = auto({ id: "livre", keyword: "LIVRE", followGateOptOut: true, messages: { dm: "livre" } });
  const { engine, instagram } = setup([auto(), livre]);
  instagram.mockFollower = false;
  assert.equal((await engine.processEvent(dm({ id: "m1", text: "LIVRE" }))).action, "sent");
  assert.equal((await engine.processEvent(dm({ id: "m2", personId: "333" }))).action, "gate_prompt");
});

test("normalize: padrão ligado; só followGateOptOut desliga", () => {
  const base = { id: "x", keyword: "X", origins: ["dm"], messages: { dm: "oi" } };
  assert.equal(normalizeAutomation(base).requireFollow, true);
  assert.equal(normalizeAutomation({ ...base, requireFollow: false }).requireFollow, true);
  const off = normalizeAutomation({ ...base, followGateOptOut: true });
  assert.equal(off.requireFollow, false);
  assert.equal(off.followGateOptOut, true);
});

test("modelos todos nascem com verificação ligada", () => {
  assert.ok(TEMPLATES.length >= 10);
  for (const t of TEMPLATES) assert.equal(t.automation.requireFollow, true, t.id);
  assert.equal(instantiateTemplate("alma-socio-franco", []).requireFollow, true);
});

test("painel: interruptor vem ligado e texto diz primeira vez", () => {
  assert.match(ADMIN_HTML, /Verificação de seguidor \(primeira vez\)/);
  assert.match(ADMIN_HTML, /followGateOptOut:!\\\$?\("f-requireFollow"\)\.checked|followGateOptOut:!/);
  assert.match(ADMIN_HTML, /requireFollow:true/); // nova automação nasce ligada
});
