// Simulação local sem conta Meta: injeta payloads de exemplo no motor em dry-run.
// Uso: npm run simulate
import { loadConfig } from "../lib/config.js";
import { MemoryStore } from "../lib/store.js";
import { InstagramClient } from "../lib/instagram.js";
import { Engine } from "../lib/engine.js";
import { parseWebhookPayload } from "../lib/webhook.js";

const store = new MemoryStore();
const instagram = new InstagramClient({ igUserId: "0", dryRun: true });
const engine = new Engine({ config: loadConfig(), store, instagram });

const payloads = [
  { entry: [{ time: 1, changes: [{ field: "comments", value: { id: "c1", text: "EU QUERO!", from: { id: "111", username: "pessoa.teste" }, media: { id: "m1" } } }] }] },
  { entry: [{ messaging: [{ sender: { id: "222" }, timestamp: 2, message: { mid: "mid1", text: "eu quero", reply_to: { story: { id: "s1" } } } }] }] },
  { entry: [{ messaging: [{ sender: { id: "111" }, timestamp: 3, message: { mid: "mid2", text: "INSTALEI" } }] }] },
];

for (const payload of payloads) {
  for (const event of parseWebhookPayload(payload)) {
    console.log(event.origin, await engine.processEvent(event));
  }
}
console.log("\nPayloads que SERIAM enviados (dry-run):");
for (const sent of instagram.sentLog) console.log(JSON.stringify(sent.payload).slice(0, 220), "…");
