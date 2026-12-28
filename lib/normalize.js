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
// EU QUERO ganhou PALEO como palavra curta aprovada por Junior em
// 23/12/2026 (duas palavras erram mais; 2 de 3 erraram no teste PROMPT),
// mais PALEOLITICO e EUQUERO. Mesma automação: quem recebeu por uma
// palavra não recebe de novo pela outra (oncePerPerson por automação).
export const KEYWORD_TYPO_ALIASES = {
  PROMPT: ["PIOMPT", "PROMT", "PRONT"],
  "EU QUERO": ["PALEO", "PALEOLITICO", "EUQUERO"],
};

// Texto de entrega neutro p/ automação com mais de uma palavra: quem
// digita PALEO não pode ler "Tu comentaste EU QUERO". Neutraliza só a
// menção à palavra-chave, sem mudar promessa, link nem botão. Vale p/
// qualquer gatilho da automação (inclusive entrega pós-gate, quando o
// evento já não carrega a palavra digitada).
export function neutralizeKeywordMention(text, automation) {
  if (!text || normalizeText(automation?.keyword) !== "EU QUERO") return text;
  return String(text)
    .replace(/Tu (?:comentaste|mandaste|respondeste) EU QUERO(?: no story)?, então aqui está/g, "Aqui está")
    .replace(/\bEU QUERO\b/g, "a palavra-chave");
}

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
  // Regra de Junior (28/12/2026, após falso gatilho em conversa comum):
  // só dispara com a palavra/frase-chave ISOLADA. Normalização tolera
  // caixa, acentos e pontuação nas bordas ("eu quero!", "PALEO 🦴"),
  // mas frase contendo a palavra no meio ("eu quero testar isso")
  // NÃO dispara — mesmo se config antiga trouxer match:"contains".
  return needles.includes(haystack);
}

export function findException(text, exceptionKeywords = []) {
  const haystack = ` ${normalizeText(text)} `;
  return exceptionKeywords.find((k) => haystack.includes(` ${normalizeText(k)} `)) || null;
}
