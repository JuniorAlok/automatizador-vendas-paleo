import { createServer } from "node:http";
import { loadConfig } from "./lib/config.js";
import { createStore } from "./lib/store.js";
import { createInstagramClient } from "./lib/instagram.js";
import { Engine } from "./lib/engine.js";
import { DynamicConfig } from "./lib/dynamic-config.js";
import { createHandler } from "./lib/http-handler.js";

const store = createStore();
const instagram = createInstagramClient();
const seedConfig = loadConfig();
const dynamicConfig = new DynamicConfig({ store, seedConfig });
const engine = new Engine({ config: seedConfig, store, instagram, dynamicConfig });
const port = Number(process.env.PORT || 3000);

createServer(createHandler({ engine, store, dynamicConfig, instagram })).listen(port, () => {
  console.log(`manychat-proprio ouvindo em http://localhost:${port}`);
  console.log(`webhook: POST /webhook | painel: /admin | dry-run: ${instagram.dryRun}`);
  if (instagram.dryRun) console.log("SEM token do Instagram: nenhum envio real acontece (dry-run).");
});
