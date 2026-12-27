# Automatizador de Vendas Paleo 🦴

**Uma palavra, um link, sem mensalidade de plataforma — e o custo real declarado.**
Micro-solução replicável: **comentário, resposta de story ou DM com palavra-chave
vira DM automática** pela API oficial do Instagram, com **entrega sem pedágio de
follow** (convite suave depois da entrega + link da bio como caminho alternativo) — sem taxa de plataforma,
rodando na infraestrutura de quem instala (Vercel + Upstash Redis ou
Supabase, planos grátis para começar). Uma instalação por conta de Instagram.

Nasceu do funil EU QUERO do @junior.paleo (antes varredura manual a cada
30 min): agora o gatilho é webhook em tempo real.

> Estado: app Meta publicado e webhook real testado em dry-run no
> @junior.paleo (2026-12-22). **Antes de ligar pra valer**: plugar banco
> persistente (Upstash ou Supabase) — sem ele o registro de quem já
> recebeu se perde entre invocações serverless e a DM pode duplicar.

## Custo e manutenção (honesto)
Código público e gratuito para quem quer montar sozinho. Rodar exige contas
próprias (Vercel + Upstash/Supabase, planos grátis para começar), app na Meta
e manutenção própria (token, webhook, limites). Quem não quer montar sozinho
pode contratar o setup guiado — o preço paga a instalação acompanhada, não
uma mensalidade de plataforma. Instalação guiada: `PROMPT-INSTALACAO.txt`
(Passo 0 “GitHub sem medo”: repo público instala sem conta GitHub).

## O que faz

- Webhook da Meta com verificação de assinatura (HMAC) e handshake.
- Palavra-chave por origem: comentário em post/reel/live, DM, resposta de
  story, menção em story. Matching sem caixa/acento, com fronteira de palavra.
- Comentário → **private reply** (única mensagem, até 7 dias); DM/story →
  mensagem na janela de 24h. Textos por origem (o texto diz "comentaste" para
  comentário e "respondeste no story" para story).
- **Uma vez por pessoa por gatilho** + idempotência por evento (webhook
  repetido não duplica DM).
- **Entrega em botões de link**: até 3 botões tocáveis (button template
  `web_url`, título até 20 caracteres, URL https) embaixo da mensagem de
  entrega, editáveis no bloco Entrega do construtor com prévia DM. Se a Meta
  recusar o template, cai pra texto+link — a entrega nunca se perde. Texto
  longo na DM vai primeiro e o template curto depois; em comentário é um
  private reply só (template se couber em 640 caracteres, senão texto+links).
  Sem botões configurados, a entrega é o texto puro de sempre.
- **Modelos prontos** (`lib/templates.js`): biblioteca limpa dos produtos
  (Paleolítico Grátis/Plus, INSTALEI, Diagnóstico, Essencial, Performance,
  Diretor de IA, Setup Guiado, Revisão, Afiliados, LINK com convite suave) na aba
  Automações. "Usar modelo" duplica pra lista do dono, **pausado**, com
  link só em botão; ele edita frase/botão e liga no post que quiser
  (Posts → tocar no post → toggle). Status honesto no card: em teste,
  aguardando ativação ou em preparação quando o produto ainda não abriu.
  Resposta pública rotativa curta ao comentário (best-effort, nunca
  derruba a DM).
- **Convite suave de seguidor (gate suave desde 26/12/2026)**: a entrega
  **nunca** fica retida por follow. A checagem `is_user_follow_business` só
  personaliza: quem já segue recebe sem convite; quem não segue (ou checagem
  desconhecida) recebe igual, com convite suave no fim da entrega e o link
  da bio como caminho alternativo. Sem “Já sigo/Vou seguir” como bloqueio,
  sem tentativas como pedágio, sem exceção bloqueando entrega. Desligar o
  convite é por automação, no painel (interruptor "Convite de seguidor
  (suave)", grava `followGateOptOut=true`).
- Exceções (link quebrado, parceria, reclamação, pagamento…) **sobem sem
  resposta automática**, registradas para revisão humana.
- Rate limit próprio (default 180 envios/hora), logs sem texto das pessoas.
- **Painel visual v3** (`/admin`, senha `ADMIN_PASSWORD`, cookie httpOnly
  30 dias): app fluxo visual simplificado, com funções próprias com identidade escuro brasa —
  sidebar no desktop / barra inferior no celular (Início, Automações, Nova,
  Posts, Atendidos); Início com cards de estatísticas e atalhos; automações
  em cards com busca, toggle grande, editar/duplicar/excluir (com confirmação);
  construtor de fluxo em nós conectados (gatilho → entrega → convite suave de seguidor) com prévia de conversa
  estilo DM ao lado; grade de posts/reels/stories com badge de automações
  ativas e folha de toggles **por post específico**; atendidos e exceções.
  Config dinâmica persiste no Upstash (seed do arquivo na 1ª leitura), sem
  redeploy pra mudar automação.
- Storage abstraído: Upstash Redis REST (recomendado na Vercel) >
  Supabase/Postgres > memória (só local/teste/dry-run).

Exemplo versionado em `config/automations.example.json`: EU QUERO → link do
Paleolítico grátis, INSTALEI → oferta Plus (textos aprovados em 20–21/12/2026;
a variante de DM "Tu mandaste EU QUERO" é adaptação da aprovada e pede o sim
do dono antes de ir ao ar) e um exemplo desligado de convite suave.

## Rodar local (sem conta Meta)

Requer Node ≥ 20. Sem dependências para instalar.

```bash
npm test          # 49 testes: assinatura, matching, idempotência, gate, botões de link, storage…
npm run simulate  # injeta payloads de exemplo em dry-run e mostra o que enviaria
npm start         # http://localhost:3000 — /health, /webhook, /admin
```

Sem `IG_ACCESS_TOKEN` o cliente roda em **dry-run**: nenhum envio real.

## Replicar para uma conta (GitHub → Vercel → Meta)

1. **Clone/fork** deste repo. Copie `config/automations.example.json` para
   `config/automations.json` (fora do Git) e ajuste palavras/textos, ou edite
   o exemplo se a instalação for só sua.
2. **Banco persistente (antes de ligar pra valer)**: na Vercel, adicione a
   integração **KV/Upstash** ao projeto — ela injeta `KV_REST_API_URL` +
   `KV_REST_API_TOKEN` (ou crie conta no Upstash e cadastre
   `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`). Alternativa:
   Supabase — crie o projeto, rode `supabase/schema.sql` e guarde
   `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`. Sem banco o estado fica
   em memória e **não persiste** em serverless: idempotência e
   uma-vez-por-pessoa quebram e a DM pode duplicar.
3. **Vercel**: importe o repo, cadastre as variáveis de `.env.example`
   (segredos reais só aqui/cofre, nunca no Git nem no chat) e faça deploy.
   Webhook público: `https://SEU-DOMINIO/webhook`.
4. **App na Meta** (developers.facebook.com): crie o app, adicione o produto
   Instagram, escolha o setup que o dashboard oferecer (Unified Login é o
   caminho novo; Instagram Login dispensa Página do Facebook). Conta precisa
   ser profissional (Business/Creator) e pública, com acesso a mensagens
   permitido nas configurações do Instagram.
5. **Permissões**: comentários + mensagens do setup escolhido
   (ver tabela em `docs/META-API.md`). Para a própria conta, Standard Access
   + conta adicionada como testadora costuma bastar para testar.
6. **Webhook no App Dashboard**: objeto Instagram, callback
   `https://SEU-DOMINIO/webhook`, verify token = `META_VERIFY_TOKEN`, campos
   `comments`, `live_comments`, `messages`, `messaging_postbacks`. Assine
   também a conta via `subscribed_apps` se o dashboard pedir.
7. **Token**: gere o token da conta, cadastre `IG_USER_ID`, `IG_ACCESS_TOKEN`,
   `META_APP_SECRET` na Vercel e redeploy. Token de longa duração expira em
   ~60 dias: agende a renovação.
8. **Teste com segunda conta**: comente a palavra-chave num post/reel,
   responda um story e mande DM; confira a DM única, o registro no painel
   (`/admin`) e que repetir não duplica. Só então divulgue o CTA.

## Leads, métricas e anúncios (fase 2)

- **Atribuição**: cada atendido grava palavra-chave, `mediaId`, `eventId` e
  timestamp do evento normalizado. Contadores diários sem PII
  (`mc:metrics:{data America/Maceio}:{automação}:{origem}:{status}`) incluem
  `trigger` (denominador), `sent`, `no_match`, `already_attended`,
  `duplicate_event`, exceções e erros. Pessoa/etapas (`mc:person:{id}`,
  EX 180d) alimentam a conversão de funil **por palavra-chave**
  (`lib/funnels.js`: EU QUERO→INSTALEI, PROMPT→EU QUERO/INSTALEI,
  AUTOMAÇÃO/DIAGNÓSTICO→pacotes, janela 30d); próximo passo sem etapa
  anterior cai no balde **não atribuído**, nunca no numerador. Falha de
  métrica nunca quebra a entrega.
- **Leads com contato**: `POST /api/leads` público p/ formulário opcional da
  página (nunca trava o conteúdo grátis): validação estrita, consentimento
  explícito versionado, honeypot (202 sem gravar), rate limit por IP
  hasheado, dedupe por WhatsApp hasheado, CORS só das origens em
  `LEADS_CORS_ORIGINS` (default junior.paleolitico.com.br + www). Painel
  lista e exporta CSV autenticado (escape anti formula-injection).
- **Leads da DM (fluxo multi-etapas, 23/12/2026)**: o EU QUERO/PALEO
  pergunta objetivo e experiência com quick replies antes da entrega e
  WhatsApp opcional depois (`lib/dm-flow.js`). A entrega nunca fica refém:
  texto fora do roteiro ou re-disparo da palavra entrega na hora; abandono
  espera a pessoa voltar (sem cron de timeout, janela de 24h da Meta);
  "Agora não"/número inválido encerra sem insistir; exceção escala como
  sempre. Lead persistido no store (`mc:dm-lead:{automação}:{pessoa}` +
  índice `mc:dm-leads`): pessoa, username, origem, palavra usada, objetivo,
  experiência, WhatsApp opcional, status iniciou/respondeu/entregue/
  instalou e datas de cada etapa. INSTALEI marca o mesmo lead como
  instalou. Configurável por automação via campo `flow` (JSON na API do
  painel; etapas/opções/textos), `flow:{enabled:false}` desliga; sem
  `flow` gravado, o EU QUERO usa o padrão aprovado. Editor visual ainda
  não edita as etapas — só preserva.
- **Painel "Leads e métricas"**: agregados por automação/palavra/origem/
  mídia, funis, leads da DM, leads do formulário e seção de anúncios
  (lazy load).
- **Insights do lead da DM (24/12/2026)**: cada lead mostra nome/@/foto
  quando o webhook (comentário) ou a User Profile API (DM/story/postback,
  best-effort com cache) trazem — sem @ vira "sem @ registrado" + ID
  mascarado, nunca inventado. Card com status visual, etapa alcançada
  (entrou → objetivo → experiência → entrega → clicou → WhatsApp →
  instalou), linha do tempo, fluxos usados (primeiro fluxo x recorrente,
  do registro de pessoa + atendidos), objetivo/experiência, WhatsApp e
  cliques. Visão geral por período (hoje/7/30/tudo): KPIs, funil por
  etapa com taxas, taxa de clique, novos x recorrentes, por palavra/
  origem, busca e filtro por status/fluxo. CSV com os campos novos.
- **Clique no cartão (link)**: a Meta não avisa clique em botão `web_url`.
  Com base pública (`CLICK_BASE_URL`/`PUBLIC_BASE_URL`, ou a URL que a
  Vercel injeta), o botão da entrega vira redirect próprio `/r/{uuid}`
  que registra o clique e redireciona só p/ destino https gravado na
  entrega (sem open redirect). Sem base, sai a URL original e nenhum
  clique é prometido. Toque em quick-reply/postback conta separado,
  rotulado como botão. Entrega antiga (antes do tracking) não tem
  clique registrado — o painel diz isso, não estima.
- **Anúncios**: snapshot importado (`POST /api/admin/ads/import`, sessão ou
  `ADS_INGEST_TOKEN` se cadastrado), mapa anúncio→automação editável e
  custo por gatilho/lead/conversão rotulado **exato (mídia)** vs
  **estimado (automação)**. Não é tempo real: o token do conector Meta do
  Muse não roda na Vercel — ponte e limites em `docs/ADS-BRIDGE.md`.
- APIs: `GET /api/admin/metrics?days=30`, `GET /api/admin/leads`,
  `GET /api/admin/leads.csv`,
  `GET /api/admin/dm-leads?days=1|7|30&q=&status=&automation=&origin=`
  (leads enriquecidos + `summary`), `GET /api/admin/dm-leads.csv?days=`,
  `GET /r/{uuid}` (redirect rastreado), `GET /api/admin/ads`,
  `GET/PUT /api/admin/ads/map`, `POST /api/admin/ads/import`.
- Supabase: rode o `supabase/schema.sql` atualizado (colunas de atribuição +
  `mc_kv`); sem rodar, atendido grava no formato antigo e métricas/leads
  degradam best-effort. Produção recomendada segue Upstash.

## Limites honestos

- Private reply: **uma** mensagem por comentário — o texto precisa estar
  completo (link + instrução + próximo passo). Continuação só após a pessoa
  responder, em 24h. Sem DM fria, sem lembrete fora da janela.
- Convite de seguidor é suave e pós-entrega: seguir nunca é condição para
  receber. A checagem só personaliza quem vê o convite.
- Atender **contas de clientes** no mesmo app exige Advanced Access, App
  Review e verificação de negócio na Meta. O modelo replicável por cliente
  (cada um com sua instalação/app) evita a revisão, mas multiplica setup.
- Detalhes e fontes: `docs/META-API.md`.

## Modelo da micro-solução

- **Grátis (base)**: este repo — 1 conta, palavra-chave → DM, painel mínimo.
  Bom de verdade para uso real; gera prova e aprendizado.
- **Pago (Plus/serviço)**: instalação guiada, convite suave + fluxos com
  botões, lembretes dentro da janela, relatórios de conversão
  (comentário → DM → resposta → venda), multi-automação por mídia/campanha e
  suporte de App Review para operar contas de clientes.

## Estrutura

```
api/index.js        entrada serverless (Vercel)
server.js           servidor local
lib/engine.js       motor: matching, gate, exceções, rate limit, idempotência
lib/webhook.js      handshake, assinatura, parser dos payloads da Meta
lib/instagram.js    cliente Graph API (mockável/dry-run)
lib/store.js        Upstash Redis REST + Supabase (PostgREST) + memória
lib/http-handler.js rotas /webhook, /admin, /api/admin/*
lib/admin-panel.js  painel visual v3 fluxo visual próprio (sem framework)
lib/dynamic-config.js config dinâmica no store + overrides por mídia
lib/link-buttons.js botões de link da entrega (validação https, compat botão único)
lib/templates.js    biblioteca de modelos prontos dos produtos (duplica pausado)
lib/funnels.js      funis por palavra-chave (etapas, próximo passo, captura)
lib/metrics.js      contadores diários, pessoa/etapas, agregação e conversão
lib/leads.js        leads com consentimento, dedupe, rate limit e CSV seguro
lib/dm-flow.js      fluxo multi-etapas na DM + lead da DM (captura e CSV)
lib/ads-import.js   snapshot de anúncios, mapa e custo exato vs estimado
config/             automações (exemplo versionado; real fora do Git)
supabase/schema.sql tabelas mc_events, mc_attended, mc_gate_state
test/               node --test (sem dependências)
docs/META-API.md    API confirmada vs a validar, com fontes
docs/ADS-BRIDGE.md  ponte Meta Ads → snapshot (roteiro, sem tempo real)
scripts/ads-import.mjs  valida/envia snapshot (dry-run por padrão)
```
