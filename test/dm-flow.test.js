import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { loadConfig } from "../lib/config.js";
import { getDmLead, listDmLeads, validateWhatsappBR, dmLeadsToCsv } from "../lib/dm-flow.js";
import { createHandler } from "../lib/http-handler.js";

const quiet = { info() {}, warn() {}, error() {} };
function setup(config = loadConfig()) {
  const store = new MemoryStore();
  const instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config, store, instagram, logger: quiet });
  return { store, instagram, engine };
}
const dm = (over = {}) => ({ id: "message:1", origin: "dm", personId: "111", text: "PALEO", ...over });
const tap = (personId, step, value, suffix = "") => ({
  id: `postback:${personId}:${step}${suffix}`, origin: "postback", personId,
  text: value, payload: `FLOW:eu-quero:${step}:${value}`,
});
const texts = (instagram) => instagram.sentLog.map((s) => s.payload.message.text || "");

test("fluxo completo: objetivo + experiência + entrega com botão + WhatsApp salvo", async () => {
  const config = loadConfig();
  // Produção entrega com botão "Começar grátis" (link só em botão).
  config.automations.find((a) => a.id === "eu-quero").delivery = {
    buttons: [{ title: "Começar grátis", url: "https://gratis.paleolitico.com.br" }],
  };
  const { engine, instagram, store } = setup(config);
  const r1 = await engine.processEvent(dm({ username: "maria" }));
  assert.equal(r1.action, "flow_started");
  assert.match(texts(instagram)[0], /objetivo principal/);
  assert.equal(instagram.sentLog[0].payload.message.quick_replies.length, 4);

  const r2 = await engine.processEvent(tap("111", "objetivo", "emagrecer"));
  assert.equal(r2.action, "flow_question");
  assert.match(texts(instagram).at(-1), /como estás hoje/);

  const r3 = await engine.processEvent(tap("111", "experiencia", "ja-faco-jejum"));
  assert.equal(r3.action, "sent");
  // Entrega com botão de link + pergunta de WhatsApp em seguida.
  assert.ok(instagram.sentLog.some((s) => s.payload.message.attachment?.payload?.buttons?.[0]?.title === "Começar grátis"));
  assert.match(texts(instagram).at(-1), /acompanhe no WhatsApp/);

  const r4 = await engine.processEvent(dm({ id: "message:wa", text: "(82) 99999-1234" }));
  assert.equal(r4.action, "flow_whatsapp_saved");
  const lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.username, "maria");
  assert.equal(lead.keyword, "PALEO");
  assert.equal(lead.objetivo, "emagrecer");
  assert.equal(lead.experiencia, "ja-faco-jejum");
  assert.equal(lead.whatsapp, "5582999991234");
  assert.equal(lead.status, "entregue");
  assert.ok(lead.startedAt && lead.answeredAt && lead.deliveredAt);
  assert.equal((await listDmLeads(store)).length, 1);
  assert.match(dmLeadsToCsv([lead]), /emagrecer,ja-faco-jejum,5582999991234/);
});

test("abandono no meio: lead fica iniciou/respondeu, sem entrega; voltar entrega", async () => {
  const { engine, instagram, store } = setup();
  await engine.processEvent(dm());
  await engine.processEvent(tap("111", "objetivo", "ganhar-massa"));
  let lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.status, "respondeu");
  assert.equal(lead.deliveredAt, null);
  // Volta depois com qualquer mensagem: fallback entrega sem re-perguntar.
  const r = await engine.processEvent(dm({ id: "message:volta", text: "oi, voltei" }));
  assert.equal(r.action, "sent");
  lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.status, "entregue");
  assert.equal(lead.objetivo, "ganhar-massa");
  assert.equal(lead.experiencia, null);
});

test("fallback: texto fora do roteiro na 1ª pergunta entrega na hora", async () => {
  const { engine, store } = setup();
  await engine.processEvent(dm());
  const r = await engine.processEvent(dm({ id: "message:x", text: "manda logo o link" }));
  assert.equal(r.action, "sent");
  const lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.status, "entregue");
  assert.equal(lead.objetivo, null);
});

test("resposta digitada igual à opção avança a etapa", async () => {
  const { engine, store } = setup();
  await engine.processEvent(dm());
  const r = await engine.processEvent(dm({ id: "message:t", text: "Emagrecer" }));
  assert.equal(r.action, "flow_question");
  assert.equal((await getDmLead(store, "eu-quero", "111")).objetivo, "emagrecer");
});

test("WhatsApp: Agora não e número inválido encerram sem insistir", async () => {
  const { engine, instagram, store } = setup();
  await engine.processEvent(dm());
  await engine.processEvent(tap("111", "objetivo", "emagrecer"));
  await engine.processEvent(tap("111", "experiencia", "comecando-do-zero"));
  const before = instagram.sentLog.length;
  const r = await engine.processEvent({
    id: "postback:111:skip", origin: "postback", personId: "111", text: "Agora não",
    payload: "FLOW_SKIP_WHATSAPP:eu-quero",
  });
  assert.equal(r.action, "flow_whatsapp_skipped");
  assert.equal(instagram.sentLog.length, before, "sem DM extra ao recusar");
  assert.equal((await getDmLead(store, "eu-quero", "111")).whatsappStatus, "agora_nao");

  const s2 = setup();
  await s2.engine.processEvent(dm({ personId: "222" }));
  await s2.engine.processEvent(tap("222", "objetivo", "emagrecer"));
  await s2.engine.processEvent(tap("222", "experiencia", "ja-faco-paleo"));
  const bad = await s2.engine.processEvent(dm({ id: "message:bad", personId: "222", text: "123" }));
  assert.equal(bad.action, "flow_whatsapp_skipped");
  const lead2 = await getDmLead(s2.store, "eu-quero", "222");
  assert.equal(lead2.whatsapp, null);
  assert.equal(lead2.whatsappStatus, "nao_informado");
});

test("validação de WhatsApp BR", () => {
  assert.equal(validateWhatsappBR("+55 82 99999-1234"), "5582999991234");
  assert.equal(validateWhatsappBR("82 3333-4444"), "558233334444");
  assert.equal(validateWhatsappBR("99999-1234"), null);
  assert.equal(validateWhatsappBR("00 99999-1234"), null);
  assert.equal(validateWhatsappBR("oi"), null);
});

test("INSTALEI marca o lead como instalou cruzando os dados", async () => {
  const { engine, store } = setup();
  await engine.processEvent(dm());
  await engine.processEvent(tap("111", "objetivo", "jejum-energia"));
  await engine.processEvent(tap("111", "experiencia", "performance"));
  await engine.processEvent(dm({ id: "message:skip", text: "Agora não" }));
  const r = await engine.processEvent(dm({ id: "message:inst", text: "INSTALEI" }));
  assert.equal(r.action, "sent");
  const lead = await getDmLead(store, "eu-quero", "111");
  assert.equal(lead.status, "instalou");
  assert.ok(lead.installedAt);
  assert.equal(lead.objetivo, "jejum-energia");
});

test("idempotência: re-disparo e toque repetido não duplicam lead nem entrega", async () => {
  const { engine, instagram, store } = setup();
  await engine.processEvent(dm());
  await engine.processEvent(tap("111", "objetivo", "emagrecer"));
  // Toque repetido na etapa já respondida só atualiza o campo.
  const upd = await engine.processEvent(tap("111", "objetivo", "ganhar-massa", "-2"));
  assert.equal(upd.action, "flow_answer_updated");
  await engine.processEvent(tap("111", "experiencia", "ja-faco-paleo"));
  const sentBefore = instagram.sentLog.length;
  const again = await engine.processEvent(dm({ id: "message:again", text: "EU QUERO" }));
  assert.equal(again.action, "already_attended");
  const lateTap = await engine.processEvent(tap("111", "objetivo", "emagrecer", "-3"));
  assert.equal(lateTap.action, "already_attended");
  assert.equal(instagram.sentLog.length, sentBefore);
  assert.equal((await listDmLeads(store)).length, 1);
  assert.equal((await getDmLead(store, "eu-quero", "111")).objetivo, "ganhar-massa");
});

test("exceção no meio do fluxo escala sem resposta automática", async () => {
  const { engine, instagram, store } = setup();
  await engine.processEvent(dm());
  const before = instagram.sentLog.length;
  const r = await engine.processEvent(dm({ id: "message:exc", text: "quero falar de parceria e pagamento" }));
  assert.equal(r.action, "exception");
  assert.equal(instagram.sentLog.length, before);
  assert.equal((await getDmLead(store, "eu-quero", "111")).deliveredAt, null);
});

test("flow desligado na automação volta à entrega direta", async () => {
  const config = loadConfig();
  config.automations.find((a) => a.id === "eu-quero").flow = { enabled: false };
  const { engine, instagram } = setup(config);
  const r = await engine.processEvent(dm());
  assert.equal(r.action, "sent");
  assert.doesNotMatch(texts(instagram)[0], /objetivo principal/);
});

test("admin: leads da DM só com senha, JSON e CSV", async () => {
  const { engine, store } = setup();
  await engine.processEvent(dm({ username: "maria" }));
  await engine.processEvent(tap("111", "objetivo", "emagrecer"));
  const handler = createHandler({
    engine, store, env: { ADMIN_PASSWORD: "segredo" }, logger: quiet,
  });
  const call = async (path, headers = {}) => {
    let status, body = "";
    const res = {
      writeHead(s) { status = s; },
      end(b) { body = b || ""; },
    };
    await handler({ url: path, method: "GET", headers }, res);
    return { status, body };
  };
  assert.equal((await call("/api/admin/dm-leads")).status, 401);
  const auth = { authorization: "Basic " + Buffer.from("admin:segredo").toString("base64") };
  const ok = await call("/api/admin/dm-leads", auth);
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).leads[0].objetivo, "emagrecer");
  const csv = await call("/api/admin/dm-leads.csv", auth);
  assert.equal(csv.status, 200);
  assert.match(csv.body, /personId,username/);
  assert.match(csv.body, /maria/);
});
