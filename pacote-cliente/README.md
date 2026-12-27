# Automatizador de Vendas Paleo

**Automação de Instagram no seu Muse — sem mensalidade de plataforma de automação de DM.**

Comentário, resposta de story ou DM com palavra-chave vira DM automática
com botões de link, rodando nas **suas** contas (seu Muse, sua Vercel,
seu banco Upstash, seu app no Meta Developers). Você é dono da
instalação e dos dados; ninguém cobra mensalidade pela automação em si.

> **Badge:** Feito para o seu Muse
> (co-assinatura verbal do ecossistema Paleo; sem logomarca do Muse e
> sem sugestão de parceria oficial com a Meta ou com o Muse.)

## Prova real

Rodando de verdade na conta **@junior.paleo desde 22/12/2026**:

- App Meta **publicado**, permissões `instagram_business_basic`,
  `instagram_business_manage_comments` e
  `instagram_business_manage_messages`;
- Webhook assinado para comentários, mensagens e respostas de story
  (`comments`, `live_comments`, `mentions`, `messages`,
  `messaging_postbacks`);
- Token pelo login unificado (`graph.facebook.com`), colado direto na
  Vercel pelo dono — nunca passou pelo chat;
- Banco **Upstash Redis** (persistência provada entre redeploys);
- Painel visual em `/admin` no domínio do deploy.

## O que inclui

- **Gatilhos por palavra-chave** em 3 origens: comentário em post/reel,
  resposta de story e DM direta. Texto certo por origem ("comentaste",
  "respondeste no story", "mandaste").
- **DM com botões de link** (até 3 botões, título até 20 caracteres,
  URL https validada). Se a Meta recusar o template de botões, cai
  automaticamente para texto + link — a entrega não se perde.
- **Convite de seguidor (suave)**: a entrega nunca fica retida por
  follow. Quem já segue recebe direto; quem não segue recebe igual e,
  depois da entrega, um convite suave para acompanhar o perfil, com o
  caminho alternativo pelo link da bio. A checagem só personaliza a
  mensagem, nunca bloqueia o conteúdo.
- **Painel visual `/admin`** (identidade brasa, sem framework):
  - **Início** — cards de automações ligadas, DMs enviadas, posts/stories
    com automação e exceções;
  - **Automações** — cards com palavra-chave, origens, escopo, convite suave e
    toggle grande; busca, editar, duplicar (nasce pausada), excluir com
    confirmação;
  - **Construtor de fluxo** — nós conectados (gatilho → abertura →
    convite suave de seguidor → entrega) com prévia de conversa estilo DM
    do Instagram atualizando ao digitar;
  - **Posts** — grade de posts/reels e stories ativos; tocar num post
    liga/desliga cada automação **só naquele post**;
  - **Atendidos** — quem foi respondido e as exceções que sobem para
    você sem resposta automática.
- **Biblioteca de modelos prontos**: cards com palavra-chave sugerida e
  destino em botão; "Usar modelo" duplica para a sua lista **pausado**,
  pronto para editar frase/link e ligar no post escolhido.
- **Uma DM por pessoa por gatilho**, com registro persistente
  (idempotência no Upstash) — repetir o gatilho não duplica a DM.
- **Exceções sobem, não respondem sozinhas**: parceria, reclamação,
  pagamento ou pedido individual ficam registrados para você, sem
  resposta automática.
- **Modo seco (`DRY_RUN`)** para testar tudo sem enviar DM real, e
  teste com segunda conta antes de divulgar o CTA.
- **Skill de instalação guiada** (`manychat-proprio-setup`): o roteiro
  que o seu Muse segue no seu navegador, com você presente para login,
  senha e aprovações. Este pacote referencia a skill; não a duplica.

## Como funciona a instalação

1. Você confere o `checklist-previo.md` (contas e acessos). GitHub:
   o repositório do Automatizador é público e baixa **sem conta**;
   conta gratuita só é necessária para sua cópia/deploy automático e
   para produtos privados (ex.: Plus), e o seu Muse cria/conecta
   junto com você se você ainda não tiver — senha nunca no chat.
   Liberação de produto privado hoje é manual (até 1 dia útil);
   automática em construção, ainda não ativa.
2. Você cola o `prompt-instalacao.txt` no **seu** Muse.
3. O seu Muse segue o `roteiro-guiado.md`, pedindo **uma informação por
   vez** e parando nos pontos em que **você** digita senha ou cola token
   direto nos painéis oficiais (Meta, Vercel). Senha e token **nunca**
   passam pelo chat.
4. Teste seco com segunda conta → seu sim nos textos exatos → liga.

Tempo típico: uma sessão guiada, com você presente. O gargalo costuma
ser login/2FA e conferência de portfólio, não o código.

## Preço proposto

> **Setup único de lançamento: R$ 499** — *confirmado por Junior em 2026-12-22 (limite Kirvano R$ 500); confirmar com o
> Junior antes de qualquer checkout.* Não pague por link nenhum que não
> tenha sido confirmado por ele.

Sem mensalidade do Automatizador de Vendas Paleo. Custos de terceiros, se houver,
são das suas contas: Vercel e Upstash têm planos gratuitos que servem
para começar (foi o caso da instalação real); domínio próprio é
opcional. Se um dia o volume exigir plano pago dessas plataformas, o
custo é delas, na sua conta, sem intermediação.

## Limites (resumo honesto)

Detalhe completo em `limites-e-riscos.md`. O essencial:

- **Uma instalação por conta do Instagram.** Ligar contas de terceiros
  no mesmo app exige App Review / acesso avançado da Meta — **sem
  promessa de aprovação**.
- Story só responde dentro da **janela de 24h** após a pessoa falar;
  comentário gera **uma** DM privada em até 7 dias. Sem DM fria.
- **Uma DM por pessoa por gatilho.** Sem lembrete fora da janela.
- Regras anti-spam da Meta valem integralmente; automação não é
  ferramenta de spam nem de DM em massa.
- Webhook fora do ar = gatilho pode se perder (a Meta reenvia por um
  tempo, não para sempre).

## Arquivos deste pacote

| Arquivo | Para quem |
|---|---|
| `README.md` | Você: o que é, o que inclui, preço proposto, limites |
| `prompt-instalacao.txt` | Você cola no seu Muse para começar |
| `checklist-previo.md` | Você confere antes da sessão de instalação |
| `roteiro-guiado.md` | O seu Muse segue passo a passo |
| `limites-e-riscos.md` | Você lê antes de decidir |
| `capa-paleo-automacoes.png` (1200×630) e `capa-paleo-automacoes-quadrada.png` (1080×1080) | Capa do produto |

A skill completa de instalação é a `manychat-proprio-setup`
(no repositório, em `skills/manychat-proprio-setup/SKILL.md`; na
instalação do Junior, em `~/workspace/custom-skills/manychat-proprio-setup/SKILL.md`).
Este pacote é a porta de entrada do cliente; a skill é o manual técnico
que o Muse segue, incluindo as microcapturas reais das telas da Meta.
