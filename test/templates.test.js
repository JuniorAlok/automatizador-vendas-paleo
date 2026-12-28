import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES, listTemplates, instantiateTemplate } from "../lib/templates.js";
import { normalizeAutomation } from "../lib/dynamic-config.js";
import { ADMIN_HTML } from "../lib/admin-panel.js";

test("modelos: link sempre em botão, nunca no texto", () => {
  assert.ok(TEMPLATES.length >= 10);
  for (const t of TEMPLATES) {
    for (const msg of Object.values(t.automation.messages)) {
      assert.ok(!/https?:\/\//.test(msg), `${t.id}: URL no texto`);
    }
    assert.ok(t.automation.delivery.buttons.length >= 1, t.id);
    for (const b of t.automation.delivery.buttons) assert.match(b.url, /^https:\/\//);
    assert.equal(t.automation.enabled, false, `${t.id} nasce pausado`);
    assert.ok(t.automation.publicReplies.length >= 2, t.id);
  }
});

test("modelos: status honestos (teste/aguardando/futuro marcados)", () => {
  const by = Object.fromEntries(TEMPLATES.map((t) => [t.id, t.status]));
  assert.equal(by["paleolitico-plus"], "teste");
  assert.equal(by["setup-guiado"], "aguardando");
  assert.equal(by["revisao-evolucao"], "aguardando");
  assert.equal(by["afiliados"], "futuro");
  assert.ok(TEMPLATES.every((t) => t.automation.requireFollow === true), "todos os modelos nascem com verificação");
});

test("usar modelo: duplica pausado com id único e normaliza", () => {
  const a = instantiateTemplate("paleolitico-gratis", []);
  assert.equal(a.id, "paleolitico-gratis");
  assert.equal(a.enabled, false);
  const b = instantiateTemplate("paleolitico-gratis", ["paleolitico-gratis", "paleolitico-gratis-2"]);
  assert.equal(b.id, "paleolitico-gratis-3");
  const n = normalizeAutomation(a);
  assert.equal(n.delivery.buttons[0].url, "https://gratis.paleolitico.com.br");
  assert.ok(n.publicReplies.length >= 2);
  assert.throws(() => instantiateTemplate("nao-existe", []), /modelo não encontrado/);
});

test("paleo-automacoes: AUTOMAÇÃO exact (palavra isolada), 3 origens, botões certos, nasce pausado", () => {
  const t = TEMPLATES.find((x) => x.id === "paleo-automacoes");
  assert.ok(t);
  assert.equal(t.keyword, "AUTOMAÇÃO");
  assert.equal(t.automation.match, "exact");
  assert.deepEqual(t.automation.origins, ["comment", "story_reply", "dm"]);
  assert.equal(t.automation.enabled, false);
  assert.match(t.note, /R\$ 499/);
  assert.deepEqual(t.automation.delivery.buttons, [
    { title: "Garantir setup R$ 499", url: "https://pay.kirvano.com/7774fec5-dd39-4147-80b6-63ec45b369ad" },
    { title: "Ver como funciona", url: "https://junior.paleolitico.com.br/automacoes" },
  ]);
  for (const msg of Object.values(t.automation.messages)) assert.ok(!/https?:\/\//.test(msg));
});

test("lista de modelos não vaza automação inteira", () => {
  const l = listTemplates();
  assert.equal(l.length, TEMPLATES.length);
  assert.ok(l[0].keyword && l[0].buttons.length && !l[0].automation);
});

test("painel tem Modelos prontos e dinâmica por post, sem handler inline", () => {
  assert.match(ADMIN_HTML, /Modelos prontos/);
  assert.match(ADMIN_HTML, /Usar modelo/);
  assert.match(ADMIN_HTML, /publicaste o conteúdo/);
  assert.ok(!/on(click|change)="/.test(ADMIN_HTML));
  const script = ADMIN_HTML.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script); // SyntaxError reprova
});
