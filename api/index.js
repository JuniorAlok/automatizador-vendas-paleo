// Entrada serverless (Vercel). vercel.json reescreve /webhook, /admin e
// /api/admin/* para cá. Estado em memória NÃO persiste entre invocações:
// em produção configure banco persistente: Upstash (KV_REST_API_URL +
// KV_REST_API_TOKEN) ou Supabase (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
import { loadConfig } from "../lib/config.js";
import { createStore } from "../lib/store.js";
import { createInstagramClient } from "../lib/instagram.js";
import { Engine } from "../lib/engine.js";
import { DynamicConfig } from "../lib/dynamic-config.js";
import { createHandler } from "../lib/http-handler.js";

const store = createStore();
const seedConfig = loadConfig();
const instagram = createInstagramClient();
const dynamicConfig = new DynamicConfig({ store, seedConfig });
const engine = new Engine({ config: seedConfig, store, instagram, dynamicConfig });

export default createHandler({ engine, store, dynamicConfig, instagram });
