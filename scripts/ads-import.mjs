#!/usr/bin/env node
// Ponte de anúncios: envia um snapshot JSON p/ POST /api/admin/ads/import.
// Dry-run por padrão (só valida e mostra o resumo). Para enviar de verdade:
//   ADS_INGEST_TOKEN=<valor do cofre> node scripts/ads-import.mjs snapshot.json --send
//   ADS_IMPORT_URL=https://manychat-proprio-psi.vercel.app (default)
// Sem ADS_INGEST_TOKEN na Vercel, o endpoint só aceita login do painel —
// nesse caso cole o JSON no painel (Leads e métricas → Importar snapshot).
// Nunca commite o token nem o snapshot com dados de cliente sem necessidade.
import { readFileSync } from "node:fs";
import { validateSnapshotBatch } from "../lib/ads-import.js";

const [file, ...flags] = process.argv.slice(2);
if (!file) {
  console.error("uso: node scripts/ads-import.mjs <snapshot.json> [--send]");
  process.exit(2);
}
const data = JSON.parse(readFileSync(file, "utf8"));
const { ok, errors, snapshots } = validateSnapshotBatch(data);
if (!ok) {
  console.error("snapshot inválido:", JSON.stringify(errors, null, 2));
  process.exit(1);
}
const spend = snapshots.reduce((n, s) => n + s.spend, 0);
console.log(`válido: ${snapshots.length} anúncio(s), gasto total ${spend.toFixed(2)} ${snapshots[0].currency}`);
for (const s of snapshots) {
  console.log(`- ${s.adName || s.campaignName || s.adId || s.campaignId} · ${s.spend} · ${s.periodStart}..${s.periodEnd}` +
    `${s.mediaId ? ` · mídia ${s.mediaId}` : ""}${s.automationId ? ` · automação ${s.automationId}` : ""}`);
}
if (!flags.includes("--send")) {
  console.log("dry-run: nada enviado. Repete com --send (e ADS_INGEST_TOKEN) pra importar.");
  process.exit(0);
}
const token = process.env.ADS_INGEST_TOKEN;
if (!token) {
  console.error("ADS_INGEST_TOKEN ausente no ambiente — sem ele, importa logado no painel.");
  process.exit(1);
}
const base = (process.env.ADS_IMPORT_URL || "https://manychat-proprio-psi.vercel.app").replace(/\/$/, "");
const res = await fetch(`${base}/api/admin/ads/import`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Ads-Ingest-Token": token },
  body: JSON.stringify({ snapshots }),
});
const body = await res.json().catch(() => ({}));
console.log(res.status, JSON.stringify(body));
process.exit(res.ok ? 0 : 1);
