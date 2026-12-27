// Insights de lead da DM: enriquecimento de leitura + agregação pura.
// Junta o lead multi-etapas (dm-flow) com o registro de pessoa (metrics:
// username/nome/foto, etapas por palavra, fluxos usados, cliques) e com a
// lista de atendidos (fluxos antigos, antes deste registro existir).
// Nada aqui inventa dado: sem username vira fallback explícito, clique em
// link só existe se passou pelo redirect rastreado (/r/:id) e clique em
// botão/quick-reply é rotulado como botão, nunca como link.

export const DM_STAGES = [
  { id: "entrou", label: "Entrou" },
  { id: "objetivo", label: "Respondeu objetivo" },
  { id: "experiencia", label: "Respondeu experiência" },
  { id: "entregue", label: "Recebeu entrega" },
  { id: "clicou", label: "Clicou no cartão" },
  { id: "whatsapp", label: "Deixou WhatsApp" },
  { id: "instalou", label: "Instalou" },
];

export function maskPersonId(personId) {
  const s = String(personId || "");
  if (!s) return "pessoa";
  return s.length <= 6 ? `…${s}` : `…${s.slice(-6)}`;
}

const ts = (v) => {
  const n = v ? Date.parse(v) : NaN;
  return Number.isNaN(n) ? null : n;
};
const iso = (n) => (n == null ? null : new Date(n).toISOString());

// Fluxos usados pela pessoa a partir de todas as fontes disponíveis:
// person.flows (novo), person.stages/stageMeta (entregas por palavra) e
// atendidos (gatilhos/entregas antigos). Dedupe por automação (ou palavra).
export function flowsForPerson(person, attendedRows = []) {
  const map = new Map();
  const add = (key, data) => {
    if (!key) return;
    const cur = map.get(key) || {
      automationId: data.automationId || null, keyword: data.keyword || null,
      firstAt: null, lastAt: null, count: 0, origins: [],
    };
    if (!cur.automationId && data.automationId) cur.automationId = data.automationId;
    if (!cur.keyword && data.keyword) cur.keyword = data.keyword;
    const at = ts(data.at);
    if (at != null) {
      if (cur.firstAt == null || at < cur.firstAt) cur.firstAt = at;
      if (cur.lastAt == null || at > cur.lastAt) cur.lastAt = at;
    }
    cur.count += data.count || 0;
    if (data.origin && !cur.origins.includes(data.origin)) cur.origins.push(data.origin);
    map.set(key, cur);
  };
  for (const [automationId, f] of Object.entries(person?.flows || {})) {
    add(automationId, {
      automationId, keyword: f?.keyword, at: f?.firstAt, count: f?.count || 0,
    });
    add(automationId, { automationId, at: f?.lastAt });
    for (const origin of f?.origins || []) add(automationId, { automationId, origin });
  }
  for (const [kw, at] of Object.entries(person?.stages || {})) {
    const meta = person?.stageMeta?.[kw] || {};
    add(meta.automationId || `kw:${kw}`, {
      automationId: meta.automationId || null, keyword: meta.keyword || kw,
      at, origin: meta.origin || null,
    });
  }
  for (const r of attendedRows) {
    const automationId = r.automationId || r.automation_id || null;
    if (!automationId || automationId === "exception") continue;
    add(automationId, {
      automationId, keyword: r.keyword || null,
      at: r.createdAt || r.created_at || null, origin: r.origin || null,
    });
  }
  return [...map.values()]
    .map((f) => ({ ...f, firstAt: iso(f.firstAt), lastAt: iso(f.lastAt) }))
    .sort((a, b) => (ts(a.firstAt) ?? Infinity) - (ts(b.firstAt) ?? Infinity));
}

function clicksOf(lead, person) {
  const seen = new Set();
  const out = [];
  for (const c of [...(lead?.clicks || []), ...(person?.clicks || [])]) {
    if (!c || typeof c !== "object") continue;
    const key = `${c.type || ""}|${c.label || ""}|${c.at || ""}|${c.automationId || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      type: c.type || "button", // link | button
      label: c.label || c.title || "botão",
      automationId: c.automationId || null,
      at: c.at || null,
    });
  }
  return out.sort((a, b) => (ts(a.at) ?? 0) - (ts(b.at) ?? 0));
}

function timelineOf(lead, clicks) {
  const events = [];
  const push = (type, label, at) => { if (at) events.push({ type, label, at }); };
  if (Array.isArray(lead?.events) && lead.events.length) {
    for (const e of lead.events) push(e.type || "evento", e.label || e.type || "evento", e.at);
  } else {
    push("entrou", `Entrou (${lead?.keyword || lead?.automationId || "fluxo"})`, lead?.startedAt);
    push("objetivo", lead?.objetivo ? `Objetivo: ${lead.objetivo}` : "Respondeu objetivo",
      lead?.answerAt?.objetivo || (lead?.objetivo ? lead?.answeredAt : null));
    push("experiencia", lead?.experiencia ? `Experiência: ${lead.experiencia}` : "Respondeu experiência",
      lead?.answerAt?.experiencia || (lead?.experiencia ? lead?.answeredAt : null));
    push("entregue", "Recebeu a entrega", lead?.deliveredAt);
    push("whatsapp", "Deixou WhatsApp", lead?.whatsappAt || (lead?.whatsapp ? lead?.updatedAt : null));
    push("instalou", "Instalou", lead?.installedAt);
  }
  for (const c of clicks) {
    if (!events.some((e) => e.type === "clique" && e.at === c.at && e.label.includes(c.label))) {
      push("clique", c.type === "link" ? `Clicou no cartão: ${c.label}` : `Tocou no botão: ${c.label}`, c.at);
    }
  }
  return events.sort((a, b) => (ts(a.at) ?? 0) - (ts(b.at) ?? 0));
}

// Etapa mais avançada alcançada (índice em DM_STAGES) + flags por etapa.
export function stageFlags(lead, clicks = []) {
  const objetivo = Boolean(lead?.objetivo || lead?.answers?.objetivo);
  const experiencia = Boolean(lead?.experiencia || lead?.answers?.experiencia);
  const entregue = Boolean(lead?.deliveredAt || ["entregue", "instalou"].includes(lead?.status));
  const clicou = clicks.some((c) => c.type === "link");
  const whatsapp = Boolean(lead?.whatsapp);
  const instalou = Boolean(lead?.installedAt || lead?.status === "instalou");
  const flags = { entrou: true, objetivo, experiencia, entregue, clicou, whatsapp, instalou };
  let stageIndex = 0;
  DM_STAGES.forEach((s, i) => { if (flags[s.id]) stageIndex = Math.max(stageIndex, i); });
  // Aguardando resposta conta como etapa atual visível, sem inflar o funil.
  const awaitingLabel = lead?.awaiting === "objetivo" ? "Aguardando objetivo"
    : lead?.awaiting === "experiencia" ? "Aguardando experiência"
    : lead?.awaiting === "whatsapp" ? "Aguardando WhatsApp (opcional)"
    : lead?.awaiting ? `Aguardando: ${lead.awaiting}` : null;
  return { flags, stageIndex, stage: DM_STAGES[stageIndex], awaitingLabel };
}

// Enriquece um lead da DM p/ painel/CSV. ctx: { person, attended } da pessoa.
export function enrichDmLead(lead, { person = null, attended = [] } = {}) {
  const username = lead?.username || person?.username || null;
  const name = lead?.name || person?.name || null;
  const profilePic = lead?.profilePic || person?.profilePic || null;
  const clicks = clicksOf(lead, person);
  const linkClicks = clicks.filter((c) => c.type === "link");
  const buttonClicks = clicks.filter((c) => c.type !== "link");
  const flows = flowsForPerson(person, attended);
  // O próprio fluxo do lead sempre conta, mesmo sem registro de pessoa.
  if (lead?.automationId && !flows.some((f) => f.automationId === lead.automationId)) {
    flows.unshift({
      automationId: lead.automationId, keyword: lead.keyword || null,
      firstAt: lead.startedAt || null, lastAt: lead.updatedAt || lead.startedAt || null,
      count: 1, origins: lead.origin ? [lead.origin] : [],
    });
  }
  // Palavra que a pessoa realmente digitou neste fluxo (PALEO x EU QUERO).
  for (const f of flows) if (f.automationId === lead?.automationId && lead?.keyword) f.keyword = lead.keyword;
  const firstFlow = flows[0] || null;
  const isRecurring = flows.length > 1;
  const { flags, stageIndex, stage, awaitingLabel } = stageFlags(lead, clicks);
  return {
    ...lead,
    username, name, profilePic,
    displayName: name || (username ? `@${username}` : "Sem @ registrado"),
    handle: username ? `@${username}` : null,
    maskedId: maskPersonId(lead?.personId),
    hasUsername: Boolean(username),
    stageId: stage.id, stageLabel: awaitingLabel || stage.label, stageIndex,
    stageFlags: flags, awaitingLabel,
    timeline: timelineOf(lead, clicks),
    clicks, clickCount: clicks.length,
    linkClickCount: linkClicks.length, buttonClickCount: buttonClicks.length,
    clickedCard: linkClicks.length > 0,
    lastClickAt: clicks.at(-1)?.at || null,
    flowsUsed: flows, flowCount: flows.length,
    isFirstFlow: !isRecurring, isRecurring,
    firstFlowAt: firstFlow?.firstAt || lead?.startedAt || null,
    lastFlowAt: flows.reduce((acc, f) => {
      const n = ts(f.lastAt); return n != null && (acc == null || n > acc) ? n : acc;
    }, null) ? iso(flows.reduce((acc, f) => Math.max(acc ?? 0, ts(f.lastAt) ?? 0), 0)) : null,
  };
}

export function enrichDmLeads(leads = [], { persons = [], attended = [] } = {}) {
  const personById = new Map(persons.map((p) => [String(p.personId), p]));
  const attendedByPerson = new Map();
  for (const r of attended) {
    const pid = String(r.personId || r.person_id || "");
    if (!pid) continue;
    if (!attendedByPerson.has(pid)) attendedByPerson.set(pid, []);
    attendedByPerson.get(pid).push(r);
  }
  return leads.map((lead) => enrichDmLead(lead, {
    person: personById.get(String(lead.personId)) || null,
    attended: attendedByPerson.get(String(lead.personId)) || [],
  }));
}

const inWindow = (lead, days, now) => {
  if (!days) return true;
  const start = ts(lead.startedAt) ?? ts(lead.updatedAt);
  if (start == null) return false;
  return start >= now.getTime() - days * 24 * 3600_000;
};

export function filterDmLeads(leads = [], { days = 0, q = "", status = "", automationId = "", origin = "", now = new Date() } = {}) {
  const needle = String(q || "").trim().toLowerCase().replace(/^@/, "");
  return leads.filter((l) => {
    if (!inWindow(l, days, now)) return false;
    if (status && l.status !== status && l.stageId !== status && !(status === "clicou" && l.clickedCard)) return false;
    if (automationId && l.automationId !== automationId) return false;
    if (origin && l.origin !== origin) return false;
    if (needle) {
      const hay = [l.username, l.name, l.personId, l.keyword, l.whatsapp, l.objetivo, l.experiencia]
        .filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  }).sort((a, b) => (ts(b.updatedAt || b.startedAt) ?? 0) - (ts(a.updatedAt || a.startedAt) ?? 0));
}

// Visão geral mensurável dos leads da DM no período.
export function summarizeDmLeads(leads = [], { days = 0, now = new Date() } = {}) {
  const scoped = leads.filter((l) => inWindow(l, days, now));
  const funnel = DM_STAGES.map((s) => ({
    id: s.id, label: s.label,
    count: scoped.filter((l) => l.stageFlags?.[s.id]).length,
  }));
  funnel.forEach((f, i) => {
    f.rateFromStart = funnel[0].count > 0 ? f.count / funnel[0].count : null;
    f.rateFromPrev = i === 0 ? null
      : funnel[i - 1].count > 0 ? f.count / funnel[i - 1].count : null;
  });
  const by = (keyOf) => {
    const map = new Map();
    for (const l of scoped) {
      const k = keyOf(l) || "—";
      const row = map.get(k) || { key: k, leads: 0, delivered: 0, clicked: 0, whatsapp: 0, installed: 0 };
      row.leads++;
      if (l.stageFlags?.entregue) row.delivered++;
      if (l.clickedCard) row.clicked++;
      if (l.whatsapp) row.whatsapp++;
      if (l.stageFlags?.instalou) row.installed++;
      map.set(k, row);
    }
    return [...map.values()].sort((a, b) => b.leads - a.leads);
  };
  const delivered = funnel.find((f) => f.id === "entregue")?.count || 0;
  const clicked = funnel.find((f) => f.id === "clicou")?.count || 0;
  return {
    windowDays: days || null,
    total: scoped.length,
    funnel,
    delivered, clicked,
    clickRate: delivered > 0 ? clicked / delivered : null,
    linkClicks: scoped.reduce((n, l) => n + (l.linkClickCount || 0), 0),
    buttonClicks: scoped.reduce((n, l) => n + (l.buttonClickCount || 0), 0),
    whatsapp: scoped.filter((l) => l.whatsapp).length,
    installed: scoped.filter((l) => l.stageFlags?.instalou).length,
    newLeads: scoped.filter((l) => !l.isRecurring).length,
    recurring: scoped.filter((l) => l.isRecurring).length,
    withUsername: scoped.filter((l) => l.hasUsername).length,
    withoutUsername: scoped.filter((l) => !l.hasUsername).length,
    byAutomation: by((l) => l.automationId),
    byKeyword: by((l) => l.keyword),
    byOrigin: by((l) => l.origin),
    byStatus: by((l) => l.status),
    notes: {
      click: "clique no cartão = link rastreado (/r/); botão/quick-reply conta separado; entrega antiga sem tracking não tem clique registrado",
      username: "sem @ registrado = webhook/API não trouxe username (comum em DM antiga); nunca é inventado",
      recurring: "recorrente = pessoa já usou outro fluxo além deste (registro de pessoa + atendidos)",
    },
  };
}
