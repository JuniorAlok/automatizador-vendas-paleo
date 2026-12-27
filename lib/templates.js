// Biblioteca de modelos prontos dos produtos do Junior.
// Modelo NÃO é automação ativa: "Usar modelo" duplica pra automação dele,
// nasce PAUSADA, pronta pra editar frase/link e ligar no post que quiser.
// Regra da casa: link sempre em botão, nunca no meio do texto.
// Funil (fase 2): metadado resolvido pela palavra-chave em lib/funnels.js e
// exposto em listTemplates; NÃO entra na automação instanciada (o editor/
// normalizeAutomation descartaria) — conversão é por palavra, não por id.

import { funnelMetaForKeyword } from "./funnels.js";
import { DEFAULT_DM_FLOW } from "./dm-flow.js";

const ORIGINS = ["comment", "story_reply", "dm"];
const PUBLIC_REPLIES = [
  "Te mandei na DM 🦴 Confere lá!",
  "Pronto! Olha tua DM 👀",
  "Mandei 🦴 Tá na tua DM.",
];
const BIO = "https://junior.paleolitico.com.br/bio";
const WHATS = "https://wa.me/5582981832403";
const CHECKOUT_AUTOMATIZADOR = "https://pay.kirvano.com/7774fec5-dd39-4147-80b6-63ec45b369ad";

function model({ id, name, status = "pronto", note, keyword, aliases = [], match = "contains", requireFollow = true, text, buttons, origins = ORIGINS, flow = null }) {
  const messages = {};
  for (const o of origins) messages[o] = text;
  return {
    id, name, status, note, keyword,
    automation: {
      name, enabled: false, keyword, aliases, match, origins,
      oncePerPerson: true, requireFollow, messages, flow,
      delivery: { buttons },
      publicReplies: PUBLIC_REPLIES,
      gate: {
        openingMessage: "Fala! 🦴 Aqui está o que pediste.",
        buttonTitle: "Quero receber",
        followPrompt: "Se quiser acompanhar, segue o perfil 🦴 Também está no link da bio.",
        alreadyFollowedButton: "Quero acompanhar",
        willFollowButton: "Agora não",
        willFollowMessage: "Beleza 🦴 O conteúdo já está aqui, sem pedágio. Também está no link da bio.",
        maxGateAttempts: 3,
      },
      scope: { mode: "all", mediaIds: [] },
    },
  };
}

export const TEMPLATES = [
  model({
    id: "paleolitico-gratis", name: "Paleolítico Grátis", keyword: "EU QUERO",
    aliases: ["PALEO", "PALEOLITICO", "EUQUERO"],
    note: "Base grátis no Muse da pessoa · captura objetivo, experiência e WhatsApp opcional",
    flow: DEFAULT_DM_FLOW,
    text: "Fala! 🦴 Aqui está o Paleolítico, de graça: formulário rápido de 1 minuto, ele monta teu texto de instalação e tu colas no teu Muse. Instalou? Responde INSTALEI aqui que eu mando o próximo passo. 👊",
    buttons: [{ title: "Começar grátis", url: "https://gratis.paleolitico.com.br" }],
  }),
  model({
    id: "instalei-plus", name: "INSTALEI → Plus", keyword: "INSTALEI", match: "exact",
    origins: ["dm", "story_reply"], note: "Pós-instalação, apresenta o Plus",
    text: "Boa, instalou! 🦴 Registra a primeira refeição com foto e marca a última do dia que o jejum começa sozinho. Quando quiseres ir além da base grátis, o Plus é R$ 29/mês: relatório semanal, ajuste de metas, biblioteca de refeições e mais. Sem pressa nenhuma. 👊",
    buttons: [{ title: "Conhecer o Plus", url: "https://plus.paleolitico.com.br" }],
  }),
  model({
    id: "paleolitico-plus", name: "Paleolítico Plus", keyword: "PLUS", status: "teste",
    note: "R$ 29/mês · checkout em teste, divulgar leve",
    text: "Fala! 🦴 O Paleolítico Plus é a versão completa no teu Muse: relatório semanal com teus números, ajuste de metas, biblioteca de refeições, jejum de 24h guiado, comparador de evolução e receitas. R$ 29/mês, cancela quando quiseres.",
    buttons: [{ title: "Ver o Plus", url: "https://plus.paleolitico.com.br" }],
  }),
  model({
    id: "diagnostico", name: "Diagnóstico de Aquisição", keyword: "DIAGNÓSTICO",
    note: "R$ 497 abatível · empresas",
    text: "Fala! 🦴 O Diagnóstico de Aquisição mapeia onde teu negócio perde cliente entre Instagram, DM e WhatsApp, e entrega o plano de correção. R$ 497, abatível se fechares o sistema comigo. Toca num botão pra falar comigo.",
    buttons: [
      { title: "Falar no WhatsApp", url: WHATS },
      { title: "Ver serviços", url: BIO },
    ],
  }),
  model({
    id: "essencial", name: "Essencial — Tráfego", keyword: "ESSENCIAL",
    note: "Setup R$ 1.500 + R$ 1.500/mês",
    text: "Fala! 🦴 O Essencial é gestão de tráfego Meta pra quem vende por Instagram e WhatsApp: campanhas, criativos e leitura semanal, sem tu precisares virar especialista. Setup R$ 1.500 + R$ 1.500/mês. Toca num botão pra conversar.",
    buttons: [
      { title: "Falar no WhatsApp", url: WHATS },
      { title: "Ver serviços", url: BIO },
    ],
  }),
  model({
    id: "performance", name: "Performance", keyword: "PERFORMANCE",
    note: "Setup R$ 2.500 + R$ 2.500/mês",
    text: "Fala! 🦴 O Performance é o sistema de aquisição completo: tráfego, comentário vira DM, WhatsApp, conteúdo e painel no teu Muse. Setup R$ 2.500 + R$ 2.500/mês. Toca num botão pra conversar.",
    buttons: [
      { title: "Falar no WhatsApp", url: WHATS },
      { title: "Ver serviços", url: BIO },
    ],
  }),
  model({
    id: "diretor-ia", name: "Diretor de IA", keyword: "DIRETOR",
    note: "Setup R$ 5.000 + R$ 4.500/mês",
    text: "Fala! 🦴 Diretor de IA é eu dentro da tua operação: micro-soluções de IA no Muse da tua empresa pra tráfego, atendimento e conteúdo, com estratégia de mercado junto. Setup R$ 5.000 + R$ 4.500/mês. Toca num botão pra conversar.",
    buttons: [
      { title: "Falar no WhatsApp", url: WHATS },
      { title: "Ver serviços", url: BIO },
    ],
  }),
  model({
    id: "setup-guiado", name: "Setup Guiado", keyword: "SETUP", status: "aguardando",
    note: "R$ 97 · aguardando ativação no checkout",
    text: "Fala! 🦴 O Setup Guiado é eu contigo na instalação e nos primeiros ajustes do Paleolítico, sem tu travares em tela nenhuma. R$ 97, uma vez só.",
    buttons: [{ title: "Ver o Plus", url: "https://plus.paleolitico.com.br" }],
  }),
  model({
    id: "revisao-evolucao", name: "Revisão de Evolução", keyword: "REVISÃO", status: "aguardando",
    note: "R$ 147 · aguardando ativação no checkout",
    text: "Fala! 🦴 A Revisão de Evolução é a leitura dos teus números e fotos com ajuste de rota: o que manter, o que corrigir e o próximo passo. R$ 147.",
    buttons: [{ title: "Ver o Plus", url: "https://plus.paleolitico.com.br" }],
  }),
  model({
    id: "afiliados", name: "Afiliados", keyword: "AFILIADO", status: "futuro",
    note: "Programa em preparação, ainda não aberto",
    text: "Fala! 🦴 O programa de afiliados do Paleolítico está em preparação. Por enquanto, conhece o produto e fica de olho que eu aviso quando abrir.",
    buttons: [{ title: "Conhecer o Plus", url: "https://plus.paleolitico.com.br" }],
  }),
  model({
    id: "paleo-automacoes", name: "Automatizador de Vendas Paleo", keyword: "AUTOMAÇÃO",
    note: "Setup único R$ 499 lançamento · sem mensalidade de plataforma",
    text: "Fala! 🦴 O Automatizador de Vendas Paleo é a automação de Instagram que roda na minha conta, instalada no teu Muse: comentário vira DM com botões de link, verificação de seguidor e painel por post — sem mensalidade de plataforma. Setup único de lançamento: R$ 499. Toca em Garantir setup pra fechar no checkout seguro, ou em Ver como funciona pra conhecer antes.",
    buttons: [
      { title: "Garantir setup R$ 499", url: CHECKOUT_AUTOMATIZADOR },
      { title: "Ver como funciona", url: "https://junior.paleolitico.com.br/automacoes" },
    ],
  }),
  model({
    id: "prompt-mini-eu", name: "PROMPT → Mini-eu 3D no Muse", keyword: "PROMPT", aliases: ["PIOMPT", "PROMT", "PRONT"],
    note: "Isca visual · prompt pronto na página, foto no Muse da pessoa",
    text: "Fala! 🦴 Bora fazer teu Mini-eu 3D no Muse: toca em “Passo a passo+prompt”, copia o prompt da página, abre teu Muse, anexa uma foto boa tua (rosto visível, corpo inteiro) e cola o prompt junto da foto. Depois pede os ajustes que quiseres. 👊",
    buttons: [
      { title: "Passo a passo+prompt", url: "https://junior.paleolitico.com.br/prompt-mini-eu?utm_source=instagram&utm_medium=dm&utm_campaign=prompt-mini-eu" },
      { title: "Paleolítico grátis", url: "https://gratis.paleolitico.com.br" },
    ],
  }),
  model({
    id: "alma-socio-franco", name: "ALMA → Sócio franco no Muse", keyword: "ALMA",
    note: "Isca de captação · prompt sócio franco 51/49 na página",
    text: "Fala! 🦴 Teu Muse não precisa te agradar, precisa ser teu sócio. Toca em “Prompt sócio franco”, copia o prompt da página e cola no teu Muse: ele registra o combinado na alma dele e passa a filtrar tuas ideias com franqueza e números. Depois testa com uma ideia real tua. 👊",
    buttons: [
      { title: "Prompt sócio franco", url: "https://junior.paleolitico.com.br/alma?utm_source=instagram&utm_medium=dm&utm_campaign=alma" },
      { title: "Paleolítico grátis", url: "https://gratis.paleolitico.com.br" },
    ],
  }),
  model({
    id: "link-com-gate", name: "LINK com convite suave", keyword: "LINK",
    note: "Entrega pra todo mundo, convite suave · troca o botão pelo teu link",
    text: "Aqui está! 🦴 Toca no botão pra abrir.",
    buttons: [{ title: "Abrir link", url: "https://gratis.paleolitico.com.br" }],
  }),
];

export function listTemplates() {
  return TEMPLATES.map(({ id, name, status, note, keyword, automation }) => ({
    id, name, status, note, keyword,
    requireFollow: automation.requireFollow,
    buttons: automation.delivery.buttons,
    funnel: funnelMetaForKeyword(keyword),
  }));
}

// Duplica o modelo numa automação nova, pausada, com id único.
export function instantiateTemplate(templateId, existingIds = []) {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw Object.assign(new Error("modelo não encontrado"), { status: 404 });
  let id = t.id, n = 2;
  while (existingIds.includes(id)) id = `${t.id}-${n++}`;
  return structuredClone({ ...t.automation, id, enabled: false });
}
