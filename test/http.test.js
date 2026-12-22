import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Engine } from "../lib/engine.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { createHandler } from "../lib/http-handler.js";
import { signBody } from "../lib/webhook.js";
import { loadConfig } from "../lib/config.js";

const env = { META_VERIFY_TOKEN: "verify-123", META_APP_SECRET: "app-secret", ADMIN_PASSWORD: "admin-123" };
let server, base, instagram;

before(async () => {
  const store = new MemoryStore();
  instagram = new InstagramClient({ igUserId: "999", dryRun: true });
  const engine = new Engine({ config: loadConfig(), store, instagram, logger: { info() {}, warn() {} } });
  server = createServer(createHandler({ engine, store, env, logger: { error() {} } }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("GET /webhook devolve challenge com token certo", async () => {
  const res = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=verify-123&hub.challenge=abc`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "abc");
});

test("POST /webhook sem assinatura válida é recusado", async () => {
  const res = await fetch(`${base}/webhook`, { method: "POST", body: JSON.stringify({ entry: [] }) });
  assert.equal(res.status, 401);
});

test("POST /webhook assinado processa comentário EU QUERO", async () => {
  const body = JSON.stringify({ entry: [{ changes: [{ field: "comments", value: { id: "hc1", text: "EU QUERO", from: { id: "777", username: "teste" }, media: { id: "m" } } }] }] });
  const res = await fetch(`${base}/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-hub-signature-256": signBody(Buffer.from(body), "app-secret") },
    body,
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.results[0].action, "gate_opened"); // regra global: comentário abre verificação
  assert.equal(instagram.sentLog.length, 1);
});

test("painel exige senha e lista automações com senha", async () => {
  assert.equal((await fetch(`${base}/api/admin/automations`)).status, 401);
  const auth = "Basic " + Buffer.from("admin:admin-123").toString("base64");
  const res = await fetch(`${base}/api/admin/automations`, { headers: { Authorization: auth } });
  assert.equal(res.status, 200);
  const autos = await res.json();
  assert.ok(autos.some((a) => a.id === "eu-quero"));
  const patch = await fetch(`${base}/api/admin/automations/eu-quero`, {
    method: "PATCH", headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal((await patch.json()).enabled, false);
});
