export function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function keywordMatches(text, automation) {
  const haystack = normalizeText(text);
  const needle = normalizeText(automation.keyword);
  if (!haystack || !needle) return false;
  if (automation.match === "exact") return haystack === needle;
  // contains com fronteira de palavra: "EU QUERO!" casa, "EUQUERO" não.
  return ` ${haystack} `.includes(` ${needle} `);
}

export function findException(text, exceptionKeywords = []) {
  const haystack = ` ${normalizeText(text)} `;
  return exceptionKeywords.find((k) => haystack.includes(` ${normalizeText(k)} `)) || null;
}
