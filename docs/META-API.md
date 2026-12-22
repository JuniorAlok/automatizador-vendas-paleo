# API oficial do Instagram — o que foi confirmado e o que validar no app

Levantamento em 22/12/2026. A documentação oficial vive em Meta for Developers
(developers.facebook.com, produto Instagram / Instagram Platform); os resumos
abaixo foram conferidos contra guias recentes que citam essas páginas — links
no fim. **Antes de ligar em produção, reconfirme cada item no App Dashboard**,
porque a Meta muda setups, nomes de permissão e versões sem aviso longo.

## Setups (escolha um por instalação)

| Setup | Host | Token | Permissões |
|---|---|---|---|
| Instagram Login (Business Login for Instagram) | `graph.instagram.com` | token do usuário Instagram (longa duração ~60 dias, renovável) | `instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages` |
| Unified Login (recomendado pela Meta p/ integrações novas) | `graph.facebook.com` | Business Integration System User token | `instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages` |
| Facebook Login for Business | `graph.facebook.com` | Page access token | `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement` (+ mensagens) |

Este código suporta os dois hosts via `IG_GRAPH_HOST`; endpoint de envio é o
mesmo formato: `POST /{IG_USER_ID}/messages` com `Authorization: Bearer <token>`.

## Confirmado (documentação Meta, via fontes abaixo)

- **Conta profissional obrigatória** (Business ou Creator), pública para
  webhooks de comentários; "Allow access to messages" ligado nas configurações
  do Instagram, senão chamadas de mensagem falham.
- **Webhooks**: handshake GET `hub.mode/hub.verify_token/hub.challenge`;
  POST assinado com `X-Hub-Signature-256` (HMAC-SHA256 do corpo cru com o
  App Secret). Campos usados aqui: `comments`, `live_comments`, `messages`,
  `messaging_postbacks`. Assinatura dos campos é feita no App Dashboard e/ou
  via `POST /{IG_USER_ID}/subscribed_apps?subscribed_fields=comments,messages,messaging_postbacks`.
- **Comentário → DM = private reply**: `POST /{IG_USER_ID}/messages` com
  `recipient: { comment_id }`. **Uma única mensagem por comentário, em até
  7 dias** (Live: só durante a transmissão). Cai na caixa de entrada se a
  pessoa segue o perfil, senão em Solicitações. Continuação só se a pessoa
  responder, dentro da janela de 24h aberta pela resposta dela.
- **DM/story**: respostas a story e menções em story chegam pelo campo
  `messages` (com `reply_to.story` / attachment `story_mention`) e abrem a
  janela padrão de 24h. Não existe DM fria: só escreve quem comentou,
  respondeu story ou mandou DM primeiro.
- **Texto**: UTF-8, máximo **1.000 bytes** por mensagem. Os textos aprovados
  EU QUERO (606 bytes), story (607) e INSTALEI (876) cabem.
- **Follower check**: User Profile API, `GET /{IGSID}?fields=is_user_follow_business`.
  **Só responde depois de consentimento**: a pessoa precisa ter mandado DM ou
  tocado em botão/icebreaker. Comentário sozinho NÃO habilita — por isso o
  fluxo do gate é: private reply de abertura com botão → toque (postback) →
  checagem → libera ou pede para seguir. Pode haver atraso de segundos para
  um follow novo refletir; o fluxo limita tentativas e sobe exceção.
- **Limites citados nas fontes**: até ~750 private replies/hora por conta
  (posts/reels) e tetos de chamadas de mensagem bem acima do nosso uso. O
  mapeamento original falava em ~200 DMs/hora; este repo usa rate limit
  próprio conservador (180/hora, configurável) abaixo de qualquer teto.
- **Acesso**: Standard Access cobre contas próprias/gerenciadas adicionadas
  ao app (teste sem revisão). **Advanced Access + App Review + verificação
  de negócio** são exigidos para atender contas de terceiros (clientes) e,
  segundo as fontes, para receber notificações `comments`/`live_comments`
  fora do modo de teste — app precisa estar Live e a conta pública.

## A validar no app do Junior (não confirmado por este MVP)

1. Qual setup o App Dashboard oferece hoje (Unified Login pode ser o único
   caminho novo) e quais permissões ele libera sem revisão.
2. Se `comments` chega em Standard Access com a conta dele como testadora,
   ou se já exige Advanced Access mesmo para a própria conta.
3. Se quick replies renderizam dentro de private reply; se não, a abertura
   do gate deve pedir resposta digitada (o motor já trata DM normal).
4. Versão atual da Graph API a fixar em `IG_API_VERSION` (default v23.0).
5. Renovação do token de longa duração antes dos ~60 dias (rotina manual ou
   job; fora do escopo deste MVP).
6. Lembrete para quem não abre o link: fora da janela de 24h não há envio
   promocional pela API — lembrete só dentro da janela ou via outro canal.

## Fontes consultadas (22/12/2026)

- https://www.tryadeli.com/blog/instagram-private-replies-api
- https://www.tryadeli.com/blog/instagram-api-comments
- https://www.dmpop.com/instagram-api-permissions
- https://www.dmpop.com/instagram-follow-check-api
- https://elevion.cc/guides/instagram-comment-to-dm
- https://easycoexistence.com/docs/instagram/webhook-fields
- https://cometodm.link/en/blog/create-meta-app-instagram-api
- https://vivadialog.com/articles/instagram-messaging-api-limits/
