export function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// Variantes de digitação aprovadas por palavra-chave (23/12/2026: "Piompt"
// real no story não disparou). Valem mesmo se a config dinâmica antiga não
// tiver aliases gravados; escopo/origens/oncePerPerson/gate não mudam.
export const KEYWORD_TYPO_ALIASES = {
  PROMPT: ["PIOMPT", "PROMT", "PRONT"],
};

export function automationKeywords(automation) {
  const main = normalizeText(automation?.keyword);
  const extra = [
    ...(Array.isArray(automation?.aliases) ? automation.aliases : []),
    ...(KEYWORD_TYPO_ALIASES[main] || []),
  ].map(normalizeText).filter(Boolean);
  return [...new Set([main, ...extra].filter(Boolean))];
}

export function keywordMatches(text, automation) {
  const haystack = normalizeText(text);
  const needles = automationKeywords(automation);
  if (!haystack || !needles.length) return false;
  if (automation.match === "exact") return needles.includes(haystack);
  // contains com fronteira de palavra: "EU QUERO!" casa, "EUQUERO" não.
  return needles.some((needle) => ` ${haystack} `.includes(` ${needle} `));
}

export function findException(text, exceptionKeywords = []) {
  const haystack = ` ${normalizeText(text)} `;
  return exceptionKeywords.find((k) => haystack.includes(` ${normalizeText(k)} `)) || null;
}
