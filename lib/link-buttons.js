// Botões de link da entrega (até 3, limite do button template do Instagram).
// Formato canônico: automation.delivery.buttons = [{ title, url }].
// Compatibilidade: formatos antigos de botão único viram lista de 1 —
//   delivery: { buttonTitle|title, url|link }
//   linkButton/button: { title, url } · linkButtons/buttons: [{title,url}]

export const MAX_LINK_BUTTONS = 3;
export const BUTTON_TITLE_MAX = 20; // limite do título no template

function rawButtons(source = {}) {
  const d = source.delivery || {};
  if (Array.isArray(d.buttons)) return d.buttons;
  if (Array.isArray(source.linkButtons)) return source.linkButtons;
  if (Array.isArray(source.buttons)) return source.buttons;
  const single = d.url || d.link
    ? { title: d.buttonTitle || d.title, url: d.url || d.link }
    : source.linkButton || source.button || null;
  return single ? [single] : [];
}

// Extrai sem validar (engine usa em automação já salva; inválido é ignorado
// aqui e a entrega cai no texto — nunca perde a entrega por botão quebrado).
export function extractLinkButtons(source = {}) {
  return rawButtons(source)
    .map((b) => ({ title: String(b?.title || "").trim().slice(0, BUTTON_TITLE_MAX), url: String(b?.url || "").trim() }))
    .filter((b) => b.title && isHttpsUrl(b.url))
    .slice(0, MAX_LINK_BUTTONS);
}

export function isHttpsUrl(value) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

// Valida p/ salvar pelo painel: linha vazia é ignorada, linha pela metade
// ou URL não-https é erro claro, mais de 3 é erro.
export function normalizeLinkButtons(source = {}) {
  const rows = rawButtons(source)
    .map((b) => ({ title: String(b?.title || "").trim(), url: String(b?.url || "").trim() }))
    .filter((b) => b.title || b.url);
  if (rows.length > MAX_LINK_BUTTONS) {
    throw new Error(`no máximo ${MAX_LINK_BUTTONS} botões de link na entrega`);
  }
  return rows.map((b, i) => {
    if (!b.title) throw new Error(`botão ${i + 1}: falta o texto do botão`);
    if (!b.url) throw new Error(`botão ${i + 1} (“${b.title}”): falta o link`);
    if (!isHttpsUrl(b.url)) throw new Error(`botão ${i + 1} (“${b.title}”): o link precisa começar com https://`);
    return { title: b.title.slice(0, BUTTON_TITLE_MAX), url: b.url };
  });
}

// Texto de fallback: mensagem + links que ainda não estejam nela.
export function textWithLinks(text, buttons) {
  const missing = buttons.filter((b) => !text.includes(b.url));
  if (!missing.length) return text;
  return `${text}\n\n${missing.map((b) => `${b.title}: ${b.url}`).join("\n")}`;
}
