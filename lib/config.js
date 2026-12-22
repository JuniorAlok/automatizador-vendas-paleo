import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// config/automations.json (privado, fora do Git) tem prioridade;
// senão usa o exemplo versionado config/automations.example.json.
export function loadConfig() {
  const real = join(root, "config", "automations.json");
  const example = join(root, "config", "automations.example.json");
  const path = existsSync(real) ? real : example;
  return JSON.parse(readFileSync(path, "utf8"));
}
