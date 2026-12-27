---
name: manychat-proprio-setup
description: Instalar e configurar o Automatizador de Vendas Paleo (comentário/story/DM com palavra-chave vira DM pela API oficial do Instagram) no navegador e nas contas do dono — brief prévio, deploy Vercel + banco persistente (Upstash/Supabase), app no Meta Developers, webhook, token no cofre e teste com segunda conta. Use quando o dono pedir para ligar, replicar ou instalar o Automatizador de Vendas Paleo para ele ou para um cliente.
---

# Automatizador de Vendas Paleo — skill tutorial de instalação

Guia prático para qualquer Muse/IA executar a instalação **no navegador do
dono da conta**, com o dono presente para login, senha, 2FA e aprovações.
Nasceu da instalação real no @junior.paleo e foi atualizada com a
microcaptura real de **2026-12-22** (app "Automatizador Paleo" criado
e **publicado**, portfólio conectado, permissões adicionadas, webhook
validado/assinado, conta testadora aceita, token gerado e colado na
Vercel pelo dono, assinatura de webhook por conta ativada, teste real de
story reply EU QUERO recebido em dry-run, banco Upstash plugado com
persistência provada entre redeploys e **ligado pra valer** com
`DRY_RUN=0` só em Production). Confira na tela antes de clicar e
atualize esta skill com o que viu (microcaptura: anote nome exato do
botão/campo e o resultado, sem segredos).

## Regras que nunca quebram

1. **Segredo nunca no chat, no Git, em memória ou em print.** App secret,
   token de acesso, verify token e senha do painel vão direto do dashboard
   para o cofre/Vercel. Se um segredo aparecer na tela, não transcreva.
2. **Nada envia DM real antes do teste com segunda conta** e do sim do dono
   nos textos exatos. Até lá, `DRY_RUN=1` ou sem `IG_ACCESS_TOKEN`.
3. **Uma DM por pessoa por gatilho.** Private reply de comentário é uma
   única mensagem em até 7 dias; DM/story só na janela de 24h após a pessoa
   falar. Sem DM fria, sem lembrete fora da janela.
4. **Exceção sobe, não responde sozinha**: parceria, reclamação, pagamento,
   erro de instalação, pedido individual → registra e avisa o dono.
5. Pare em qualquer limite/bloqueio da Meta e avise o dono uma vez. Não
   tente contornar revisão, permissão ou rate limit.
6. Conta de cliente no mesmo app exige Advanced Access + App Review +
   verificação de negócio. O modelo padrão é **uma instalação por conta**
   (cada cliente com seu app/deploy), que evita a revisão.

## 1. Brief prévio (antes de tocar em qualquer tela)

Pergunte e registre (sem segredos):

- **Objetivo**: o que a palavra-chave entrega? (link, passo a passo, oferta)
- **Palavra(s)-chave** por origem: comentário, story, DM. Ex.: `EU QUERO`
  (entrada) e `INSTALEI` (segundo passo/oferta).
- **Textos exatos aprovados** por origem — o texto de comentário diz
  "comentaste", o de story diz "respondeste no story", o de DM diz
  "mandaste". Texto completo numa mensagem só (link + instrução + próximo
  passo), até 1.000 caracteres.
- **Convite suave de seguidor:** regra global — toda automação começa pelo gate (botão → checagem `is_user_follow_business`); já segue libera direto, não segue pede pra seguir (Já sigo/Vou seguir). Checagem só na primeira vez por pessoa (registro `follower-verified:{person}`); desligar é por automação no painel (`followGateOptOut=true`).
  Default: desligado, salvo pedido explícito.
- **Conta**: @ exato, profissional (Business/Creator) e pública? Acesso a
  mensagens permitido nas configurações do Instagram?
- **Segunda conta de teste** disponível para comentar/responder/mandar DM.
- **Infra**: Vercel e banco persistente do dono — Upstash Redis
  (integração KV da Vercel) ou Supabase; planos grátis servem
  ou do instalador? Quem fica dono do deploy e dos dados?
- **Janela de atendimento** e quem recebe as exceções.

Sem brief fechado e textos aprovados, não configure nada.

## 2. Pré-requisitos no navegador do dono

- Conta do dono **logada no navegador** que a IA vai operar: Instagram,
  Facebook/Meta (developers.facebook.com), Vercel e Upstash/Supabase.
- **Extensão Muse instalada** nesse navegador e aba compartilhada/autorizada
  pelo dono ("use this browser" / posse da aba).
- Comando de acionamento sugerido para o dono colar no Muse dele:

  > Instala o Automatizador de Vendas Paleo seguindo a skill manychat-proprio-setup:
  > brief já fechado, conta logada neste navegador, textos aprovados em
  > anexo. Não exponha segredos no chat e para antes de qualquer envio real.

- Segunda conta de teste logada no celular ou em outro navegador.
- Se login/2FA travar: pare e peça ao dono; nunca peça senha/código no chat.

## 3. Deploy (Vercel + banco persistente)

1. Clone/fork do repo `manychat-proprio`. Copie
   `config/automations.example.json` para `config/automations.json` (fora do
   Git) com as palavras/textos do brief, ou edite o exemplo se a instalação
   for só do dono.
2. Rode `npm test` — precisa passar 100% antes do deploy.
3. **Banco persistente — antes de ligar pra valer.** Ordem do código:
   Upstash > Supabase > memória.
   - **Recomendado na Vercel**: projeto → Storage/integrações → **KV
     (Upstash Redis)** → conectar ao projeto; a integração injeta
     `KV_REST_API_URL` + `KV_REST_API_TOKEN` nas env vars (caso real:
     plano **Free**, região **São Paulo**, conectado a Production +
     Preview). Alternativa:
     conta direta no Upstash e cadastrar `UPSTASH_REDIS_REST_URL` +
     `UPSTASH_REDIS_REST_TOKEN`. Sem schema: as chaves `mc:*` nascem no
     primeiro evento (evento NX 30d, sent sem expiração, listas de
     atendidos/exceções cap 1000, gate 30d, sends p/ rate limit).
   - **Alternativa Supabase**: crie o projeto, rode `supabase/schema.sql`
     no SQL Editor, guarde `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
     só no servidor.
   - **Sem banco** o estado em memória não persiste entre invocações
     serverless: idempotência e uma-vez-por-pessoa quebram e a DM pode
     **duplicar** — memória só para local/teste/dry-run. Produção exige
     banco plugado e redeploy feito **antes** de tirar o `DRY_RUN`.
   - **Prova de persistência (obrigatória)**: ainda em `DRY_RUN=1`,
     dispare um evento sintético de comentário EU QUERO com pessoa
     fictícia, confira o registro em `/api/admin/attended`, faça
     **redeploy** e confira que o registro **sobreviveu**. Se sumir,
     o banco não está ativo neste deploy (env não pegou ou alias ainda
     no deploy antigo) — não tire o `DRY_RUN`. Atenção: logo após criar
     o deployment, `/health` pode responder do deploy anterior; espere
     o estado READY com o alias de produção antes de concluir.
4. **Vercel**: importe o repo (framework: nenhum/Other, Node ≥ 20) ou faça
   deploy dos arquivos. Cadastre as env vars de `.env.example`:
   `META_VERIFY_TOKEN` e `ADMIN_PASSWORD` gerados aleatórios fortes,
   `DRY_RUN=1` até o teste passar. Segredos reais só aqui/cofre.
   - **Proteção de deploy**: projeto novo na Vercel pode nascer com SSO
     Protection em `all_except_custom_domains`, o que bloqueia o webhook
     público da Meta (302 para login). Deixe a proteção só em **Preview**
     (produção pública; `/admin` segue protegido pela senha do painel) e
     confirme com `curl` sem login antes de cadastrar o webhook.
5. Verifique a URL pública **sem login**: `GET /health` → 200 ok;
   handshake `GET /webhook?hub.mode=subscribe&hub.verify_token=<verify>&hub.challenge=123`
   → 200 devolvendo `123`; token errado → 403; `/admin` sem auth → 401.
   Webhook final: `https://SEU-DOMINIO/webhook`. (Confirmado ao vivo em
   2026-12-22 no deploy dry-run.)

## 4. App no Meta Developers (no navegador do dono)

Microcaptura real de 2026-12-22. **Rótulos e filtros variam entre
tentativas** (ex.: "Nome do aplicativo" → "Nome do app"; filtros de casos
de uso mudaram; lista de portfólios muda a cada abertura) — confira na
tela, não decore posição.

### 4.1 Criar o app (fluxo de 5 etapas)

1. developers.facebook.com logado como o dono → **Meus apps** →
   **Criar aplicativo**.
2. **Nome**: máximo **30 caracteres** (ex. real: "Automatizador Paleo"). **Email de contato** vem pré-preenchido com o da conta;
   confira e mantenha o do dono.
3. **Casos de uso**: Instagram **não** está em "Em destaque". Use o
   filtro **"Tudo"** e escolha **"Gerenciar mensagens e conteúdo no
   Instagram"** ("Publique posts, compartilhe stories, responda a
   comentários, mensagens diretas e muito mais com a API do Instagram").
   **Não** escolha "Acessar a API do Instagram com o login do Facebook".
4. **Empresa/portfólio**: pode escolher **"Ainda não quero me conectar a
   um portfólio empresarial"** e conectar depois (foi o caminho real).
   Se conectar aqui, confira o portfólio certo pelo `business_id` (ver
   4.3).
5. **Requisitos**: no caso real, "Não há requisitos para os casos de uso
   deste app."
6. **Visão geral** → **Criar aplicativo** abre o diálogo **"Digite sua
   senha novamente"** (conta do dono, botões Cancelar/Enviar). **Quem
   digita é o dono**, no navegador dele; nunca peça nem leia a senha.

### 4.2 Dashboard e caso de uso

- Painel do app: menu esquerdo com Painel, Ações necessárias, Casos de
  uso, Login do Facebook para Empresas, Configurações do app
  (Básico/Avançado), Funções do app, alertas, Registro de atividades e
  **Publicar (Não publicado)**. Status nasce **"Não publicado"**.
- Clique no item **"Personalizar o caso de uso 'Gerenciar mensagens e
  conteúdo no Instagram'"** → seletor "API do Instagram" com abas:
  **Permissões e recursos** / **Configuração da API com login unificado**
  (marcada "Recomendado") / **Configuração da API com login do
  Facebook** / **Adicionar mais ao caso de uso**.
- Login do Facebook (alternativa): exige Página do Facebook vinculada à
  conta profissional + token de usuário. O caminho real foi o
  **unificado**.

### 4.3 Login unificado: portfólio primeiro

1. Aba **Configuração da API com login unificado**: o passo 1 exige
   portfólio — "Para usar o login unificado, primeiro adicione um
   portfólio empresarial ao seu app." Botão **"+ Portfólio
   empresarial"** → diálogo "Adicionar um portfólio empresarial" com
   abas **Criar portfólio empresarial** / **Conectar portfólio
   empresarial** e lista de radios.
2. **A lista muda a cada abertura** (portfólios somem/aparecem, vários
   "Unverified"). Não confie no nome de memória: confira o
   **`business_id`**. Truque confirmado: em **Meus apps**, o cartão de
   um app existente mostra **"Empresa: X"** e o link dessa empresa
   carrega `business_id=...` — compare com o `business_id` da aba do
   Meta Business Suite do dono. Caso real: portfólio **"Criadores de
   conteúdo"**, `business_id` 1224621348758931 (dono do @junior.paleo).
3. Selecione o radio certo → **Conectar** → diálogo "Você conectou um
   portfólio empresarial..." → **Concluir**. A URL passa a carregar
   `&business_id=...`, confirmando a conexão.
4. Depois de conectar, a tela vira **"Configurar o login unificado"**
   com 4 passos:
   1. **Configurar seu app** — botão "Criar nova configuração" abre o
      diálogo "Criar uma configuração a partir do modelo" (nome "API do
      Instagram (login unificado)", ativos Contas do Instagram,
      expiração do token **"Nunca"**). **O modelo é fixo**: as
      permissões legadas pré-selecionadas (`instagram_basic`,
      `instagram_manage_messages`, `instagram_manage_comments`,
      `instagram_content_publish`, `ads_management`, `ads_read`) **não
      têm checkbox para enxugar** nessa tela — crie do modelo e registre
      a ressalva; enxugar de verdade seria editar depois em Login do
      Facebook para Empresas > Configurações/Modelos, só com decisão
      do dono. Resultado: cartão da configuração "Selecionado" com
      "Identificação da configuração"; URL de redirecionamento pode
      ficar vazia para este fluxo.
   2. **Gerar tokens de acesso** — divergência real: **não** é token de
      usuário do sistema. A tela pede adicionar a conta do Instagram
      com função de **Testador do Instagram**: botão "Adicionar conta"
      → diálogo "Atribuir uma função neste app" → radio **Testador do
      Instagram** → pesquisar o @ exato → **Adicionar** → "A solicitação
      foi enviada para @...". O dono aceita o convite em
      **instagram.com/accounts/manage_access/** → aba **Convites do
      testador** → **Aceitar** (no iPhone a aba fica escondida depois
      de "Removido", arrastar as abas; no caso real o convite já
      aparecia "Autorizado para você em <data>" com botão Remover =
      aceito). Recarregue o passo 2: tabela Conta/Token/Assinatura do
      webhook com a conta e link **"Gerar token"** → popup OAuth:
      "Continuar com o Instagram" → "Entrar como @..." → selecionar o
      portfólio → selecionar **só** a conta do Instagram (nenhuma conta
      de anúncios) → Continuar → tela do que o app poderá fazer →
      **Salvar** → diálogo **"Token gerado"**: token mascarado, caixa
      **"Estou ciente"** habilita **Copiar**, aviso de que só é
      mostrado uma vez. Token **nunca** copiar/reportar no chat: o dono
      cola direto na Vercel (`IG_ACCESS_TOKEN` Secret/Production; na UI
      atual fica em Settings > Environments > Production > Environment
      Variables > Add Environment Variable) e cadastra `IG_USER_ID`
      com o ID exibido na tabela; depois **Concluir** e redeploy.
   2b. **Assinatura do webhook por conta** — na mesma tabela do passo
      2, o interruptor "Assinatura do webhook" nasce **Desativado**;
      ligue após copiar o token (mostra "Carregando...", vira
      "Ativado" azul e aviso verde). Sem isso o evento real não chega,
      mesmo com campos assinados no produto Webhooks.
   3. **Configurar webhooks** (ver 4.5).
   4. **Análise do app** — "Depois de testar sua integração, envie-a
      para análise do app." Só com decisão do dono.

### 4.4 Permissões e recursos

- Aba **Permissões e recursos**: tabela Permissão/Chamadas 30
  dias/Descrição/Acesso/Ação. Clique **Adicionar** (mostra
  "Carregando") nas três: **`instagram_business_basic`**,
  **`instagram_business_manage_comments`**,
  **`instagram_business_manage_messages`**. Cada uma vira Acesso
  **"Pronto para teste"** e a ação vira **"Solicitar acesso
  avançado"** — isso é App Review; **não clique sem decisão do dono**.
- Não adicione permissões além das necessárias (a lista inclui
  publicação, insights, ads, WhatsApp etc. — fora do escopo do bot).

### 4.5 Webhooks (produto adicionado à parte)

1. O produto Webhooks **não** vem pronto: aba **Adicionar mais ao caso
   de uso** → cartão **Webhooks** → **Adicionar**. Cria a aba
   "Webhooks" no caso de uso.
2. Seletor de produto (User/Page/Permissions/Application/**Instagram**/
   Whatsapp Business Account/...): clique **Instagram**. Divergência
   real: abrir a URL com `&business_id=...` pode cair no produto
   **User** mesmo com `view=instagram` — reclicque em Instagram.
3. Preencha **URL de callback** = `https://SEU-DOMINIO/webhook` e
   **Verificar token** = frase inventada pelo dono, com o servidor
   ajustado para a **mesma frase** (`META_VERIFY_TOKEN` na Vercel).
   Não é senha da conta; mesmo assim não transcreva em skill/Git.
   Interruptor "Anexe um certificado de cliente" fica desligado.
   **"Verificar e salvar"** fica desabilitado até preencher o token.
   Recarregar a página antes de salvar perde os campos.
4. Erro real de validação: "Não foi possível validar o URL de callback
   ou o token de verificação..." = frase divergente entre painel e
   servidor (ou handshake quebrado). Ajuste os dois lados para a mesma
   frase, verifique o handshake com curl e salve de novo.
5. Após salvar, a página recarrega e **volta para o produto User** —
   reclicque em Instagram: callback mantida, token mascarado,
   interruptores dos campos liberados = validado.
6. **Assine os campos** (ligar o interruptor mostra "Carregando" e o
   rótulo vira "Assinado"; v27.0 no caso real): `comments`,
   `live_comments`, `mentions`, `messages`, `messaging_postbacks`.
   Deixe desligados os demais (`message_edit`, `message_reactions`,
   `messaging_handover`, `messaging_referral`, `messaging_seen`,
   `standby`, `story_insights`) salvo necessidade do brief.
7. **Teste do painel**: linha `comments`, coluna Testar → **Testar** →
   diálogo "Exemplo do campo comments" (JSON de exemplo) → **"Enviar
   para servidor"** → aviso verde "O teste foi concluído com sucesso
   às HH:MM:SS." Confirma que o servidor recebe e responde ao POST.
8. **Aviso da Meta na tela**: app **não publicado** só recebe webhooks
   de **teste do painel** — sem dados de produção, nem de
   administradores/desenvolvedores/testadores. Publicar é o que libera
   comentário/DM reais (ver 4.6). Também consta que configurações de
   webhook da API do Instagram com login da empresa são aceitas apenas
   dentro do próprio produto.

### 4.6 Publicação

- Menu esquerdo **Publicar (Não publicado)** lista as pendências reais.
  No caso de 2026-12-22 faltava **só a URL de Política de
  Privacidade**; a tela **não** exigiu ícone, categoria, verificação
  de negócio nem App Review das permissões. Botão **Publicar**
  desabilitado enquanto houver pendência.
- **Configurações do app > Básico**: Nome de exibição, Namespace, ID
  do aplicativo, **Segredo do aplicativo mascarado** (botão Mostrar —
  **nunca clique sem necessidade** e nunca transcreva), Domínios do
  aplicativo, Email de contato, **URL de Política de Privacidade**,
  **URL de Termos de Serviço**, upload de ícone 1024x1024
  (JPG/GIF/PNG) ou ícone gerado, "Adicionar plataforma",
  Salvar alterações.
- Página de privacidade/termos precisa estar publicada e honesta
  (dados processados, finalidade, retenção, exclusão a pedido, sem
  venda de dados, contato). Exemplo real publicado:
  `junior.paleolitico.com.br/privacidade` e `/termos` (PT/ES/EN).
- Com a privacidade salva: "Alterações foram salvas." e a tela
  Publicar passa a dizer "Todas as configurações necessárias do app
  foram concluídas..." com **Publicar habilitado**. Publicar é decisão
  do dono. Ao clicar **Publicar** (sem pedir senha no caso real):
  diálogo "Você publicou seu app! Agora, seu app pode ser acessado por
  pessoas que não têm uma função nele. As permissões e os recursos que
  não foram aprovados só estarão acessíveis para pessoas com uma
  função no app." → **Concluir** → Painel com selo **Publicado**.
- Mesmo publicado, o passo 4 do login unificado sinaliza **Análise do
  app** para dados ao vivo/permissões não aprovadas. No caso real,
  com a conta do dono como **Testador do Instagram** + assinatura por
  conta ativada, o evento real (story reply EU QUERO) **chegou** em
  dry-run sem App Review — para a conta do próprio dono tende a
  bastar; cliente terceiro continua exigindo App Review.

## 5. Teste com segunda conta (antes de divulgar o CTA)

1. Pré-condições: app **publicado** (sem publicar, só teste do painel —
   nenhum comentário/DM real chega), token no cofre/Vercel, assinatura
   por conta ativada e **banco persistente plugado** (Upstash
   `KV_REST_API_*` ou Supabase aplicado) com persistência provada
   entre redeploys (seção 3). Teste real primeiro **em dry-run**:
   gatilho com segunda conta, evento chega e ação é preparada sem
   enviar (caso real: story reply EU QUERO às 17:21, automação certa).
2. **Ligar pra valer**: com o sim do dono, `DRY_RUN=0` **só em
   Production** (se a env cobre Production+Preview, separe: Production
   `0`, Preview continua `1`), redeploy, espere READY + alias e
   reverifique `/health`, handshake e atendidos persistidos. **Não**
   dispare evento sintético depois de ligar (tentaria envio real para
   pessoa fictícia). **A varredura antiga/manual só desliga depois de
   prova real** do webhook com a segunda conta — e, ao ligar, ela
   deve parar de enviar para não duplicar com o bot.
3. Com a segunda conta: comente a palavra-chave num post/reel, responda um
   story com ela e mande DM com ela. Confira: DM única em cada origem,
   texto certo por origem, registro no painel `/admin` (senha do cofre).
4. Repita o gatilho: **não pode duplicar**. Mande o segundo gatilho
   (ex.: `INSTALEI`): recebe a oferta uma vez.
5. Teste uma exceção (ex.: "quero parceria"): nenhuma resposta automática,
   registro de exceção visível para o dono.
6. Convite suave de seguidor (regra global, primeira vez por pessoa): sem seguir → pede follow; seguindo →
   libera. Follow novo pode demorar segundos para refletir.
7. Só com tudo verde o dono divulga o CTA ("comenta EU QUERO"). Proof/CTA
   só vale com o bot realmente no ar e testado.

## 6. Limites honestos para dizer ao dono/cliente

- Private reply: **uma** mensagem por comentário, até 7 dias. Continuação
  só se a pessoa responder, em 24h.
- Follower check só após DM ou toque em botão; comentário sozinho não
  habilita. Resultado desconhecido vira exceção, nunca libera no escuro.
- Rate limits da Meta existem (~200 DMs automáticas/hora é a referência
  antiga; private replies têm teto próprio — confirme em
  `docs/META-API.md`). O motor tem rate limit próprio (default 180/h).
- Uma instalação por conta. Multi-cliente no mesmo app = App Review.
- Webhook fora do ar = gatilho perdido (a Meta reenvia por um tempo, não
  para sempre). Mantenha `/health` monitorável.

## 7. Operação e exceções

- Painel `/admin`: listar/pausar/ativar automações, ver atendidos e
  exceções. Mutações do painel são por instância; a fonte de verdade em
  produção é o `config` versionado — mudou texto, redeploy.
- Exceções sobem para o dono com username e origem; a IA não responde.
- Troca de texto/palavra = novo sim do dono no texto exato antes de subir.
- Ao terminar a instalação, atualize esta skill com as microcapturas reais
  (nomes de botões/campos que diferiram) e commite sem segredos.

## Checklist final

- [ ] Brief fechado e textos aprovados por origem
- [ ] `npm test` verde; deploy no ar; `/health` e handshake verificados
- [ ] Banco persistente plugado (Upstash KV ou Supabase com schema);
      env vars só na Vercel/cofre; redeploy após plugar
- [ ] App Meta criado (caso de uso Instagram via filtro "Tudo"), portfólio
      certo conectado (conferido por `business_id`), 3 permissões
      `instagram_business_*` adicionadas
- [ ] Webhook validado, campos assinados e teste do painel OK
- [ ] Privacidade/termos publicados e salvos no app; app publicado com
      sim do dono
- [ ] Configuração criada do modelo (fixo, sem enxugar na tela) e
      token cadastrado direto no cofre/Vercel (nunca no chat);
      testador aceito e assinatura do webhook por conta ativada
- [ ] Persistência provada entre redeploys em dry-run; `DRY_RUN=0`
      só em Production com sim do dono; health/handshake reverificados
- [ ] Teste segunda conta: 3 origens, sem duplicar, exceção sem resposta
- [ ] Dono aprovou divulgar o CTA; skill atualizada com microcapturas

## Painel visual (v3 — fluxo visual simplificado, com funções próprias)

- `/admin` no domínio do deploy, login com `ADMIN_PASSWORD` (cookie httpOnly
  assinado, 30 dias; Basic auth também aceito na API). A senha é do dono:
  gerada na instalação e trocada por ele na Vercel se quiser — nunca imprimir
  no chat.
- **Layout de app**: sidebar no desktop, barra inferior no celular —
  Início, Automações, Nova automação, Posts, Atendidos. Identidade escuro
  brasa (bg `#0c0a09`, ember `#ff6b35`, gold `#d9a441`), sem framework.
- **Início**: cards (automações ligadas, DMs enviadas, posts/stories com
  automação, exceções), lista rápida com toggle e atalhos.
- **Automações**: cards com nome, palavra-chave, origens com ícones, escopo,
  gate, status e toggle grande; busca; editar, duplicar (nasce pausada) e
  excluir com confirmação.
- **Construtor de fluxo**: nós conectados por linha — 1 gatilho
  (palavra-chave, contém/exata, origens, todos os posts ou selecionados),
  2 abertura com botão + interruptor de convite suave de seguidor,
  3 verificação (mensagem e botões **Já sigo** / **Vou seguir**, rechecagem
  via `is_user_follow_business` com tentativas limitadas), 4 entrega
  (mensagem, **botões de link até 3** — adicionar/remover no construtor,
  título até 20 caracteres + URL https validada, prévia mostra os botões
  embaixo da bolha como no Instagram —, uma vez por pessoa, ligada/pausada).
  Envio via button template `web_url`; se a Meta recusar, fallback automático
  pra texto+link (entrega nunca se perde). Texto longo na DM: texto primeiro,
  template curto depois; em comentário, private reply único. Automação sem
  botões segue entregando texto puro, sem migração. Prévia de conversa
  estilo DM do Instagram ao lado (abaixo no celular) atualiza ao digitar.
  Editar sem mexer na mensagem preserva textos aprovados por origem.
- **Modelos prontos** (aba Automações, `lib/templates.js`): cards
  minimalistas dos produtos com palavra-chave sugerida e destino em botão;
  "Usar modelo" duplica pra lista do dono **pausado**, pronto pra editar
  frase/link e ligar no post escolhido. Link nunca no meio do texto.
  Modelo de produto não aberto nasce marcado (em teste / aguardando
  ativação / em preparação) e continua pausado até o dono abrir.
  Dinâmica por post: publicar → Posts → tocar no post → ligar a automação
  só nele. Resposta pública rotativa curta ao comentário é best-effort.
- **Posts**: grade de posts/reels com thumbnail grande, legenda, contadores
  e badge de quantas automações valem ali; stories ativos em fileira de
  círculos. Tocar abre folha com toggle por automação **naquele post**:
  desligar grava override por mídia no Upstash e o bot ignora só aquele post.
- **Atendidos**: quem foi respondido (status em português) e exceções que
  sobem sem resposta automática.
- Sem handlers inline no HTML do painel (data-* + delegação): handler inline
  com aspas dentro de template literal já quebrou o script inteiro uma vez;
  teste de regressão compila o script e reprova `onclick=`/`onchange=`.
- Config dinâmica: seed do `config/automations.example.json` na primeira
  leitura, depois a fonte da verdade é o Upstash (`mc:config`); engine lê com
  cache de 5s e fallback pro arquivo. Defaults preservados: EU QUERO ligado,
  `requireFollow=false` até o dono ligar no painel.
- **Merge de seed** (operação): automação nova adicionada ao seed entra no
  estado dinâmico na próxima leitura (ativa conforme o seed, sem redeploy de
  painel nem clique) — foi assim que `prompt-mini-eu` (PROMPT) entrou ao vivo
  em 2026-12-22. Excluída pelo dono não ressuscita (`seededAutomationIds` no
  `mc:config`; estado antigo sem o campo trata presentes + legados
  `eu-quero`/`instalei`/`exemplo-follow-gate` como já semeados). Pra lançar
  gatilho novo: adicionar ao seed + modelo em `lib/templates.js`, `npm test`
  verde, deploy, conferir `/health` — o primeiro evento já encontra a
  automação ativa.
- **Atualização versionada de seed** (`seedRevision`, inteiro na automação):
  pra mudar automação já existente em produção pelo arquivo (ex.: vincular
  escopo a um story específico), suba o `seedRevision` no seed — o merge
  aplica os campos do seed (nome, keyword, origens, mensagens, botões,
  escopo, publicReplies) preservando o `enabled` atual do dono. Revisão
  igual/menor nunca sobrescreve edição do painel; excluída não volta mesmo
  com revisão maior. Caso real 2026-12-22: `prompt-mini-eu` rev 2 com
  `scope selected` no story `4058037331348203867` (resposta "prompt" nesse
  story recebe DM específica + botão com `utm_content=story-<id>`; DM segue
  valendo, comentário em post fora do escopo não dispara). Desfazer: painel
  → escopo "todos os posts", ou nova revisão no seed.

- **ID de mídia composto**: o webhook entrega `reply_to.story.id`/`media.id`
  no formato Graph `<pk>_<ownerId>`, enquanto a URL do story/post traz só o
  pk. Escopo selected e override comparam normalizando pra parte antes do
  `_` (`normalizeMediaId`/`mediaIdMatches` em `lib/dynamic-config.js`) — sem
  isso o vínculo por id da URL dá `no_match` silencioso (caso real
  2026-12-22, teste @noahads.ia). `no_match`/`already_attended` agora logam
  `[event] origin=… media=… action=…` sem PII pra diagnóstico nos logs.

## Leads, métricas e anúncios (fase 2 — 2026-12-22)

- **Painel**: aba **Leads e métricas** (ex-Atendidos), lazy load. Agregados
  por automação/palavra/origem/mídia, funis, leads com contato + CSV
  autenticado (`/api/admin/leads.csv`, escape anti formula-injection),
  atendidos/exceções embaixo. Sem handlers inline (regra de sempre).
- **Métricas**: contadores diários sem PII
  `mc:metrics:{data America/Maceio}:{automação}:{origem}:{status}` com
  `trigger` como denominador + `no_match`/`already_attended`/`duplicate_event`
  (contador só, sem poluir atendidos). Atendido carrega
  keyword/mediaId/eventId/eventTs. Pessoa/etapas `mc:person:{id}` EX 180d.
  Conversão é **por palavra-chave** (`lib/funnels.js`, janela 30d):
  EU QUERO→INSTALEI, PROMPT→EU QUERO/INSTALEI, AUTOMAÇÃO/DIAGNÓSTICO→pacotes.
  INSTALEI sem EU QUERO prévio = **não atribuído**, nunca numerador.
  Por mídia vem da lista de atendidos (teto 1000) — rotulado no painel.
- **Leads**: `POST /api/leads` público (formulário opcional
  junior.paleolitico.com.br/prompt-mini-eu PT/ES/EN, âncora #lead; copiar
  prompt nunca travado). Validação estrita, consentimento versionado
  (`lead-consent-v1-2026-12-22`), honeypot→202 sem gravar, rate limit
  5/h por IP hasheado, dedupe por WhatsApp hasheado, CORS allowlist
  (`LEADS_CORS_ORIGINS`, default junior + www), sem PII em log/resposta.
  Chaves `mc:lead:{id}`, `mc:leads` (ZSET teto 5000),
  `mc:lead-by-contact:{hash}`.
- **Anúncios — sem fingir tempo real**: snapshot importado via
  `POST /api/admin/ads/import` (sessão admin ou `ADS_INGEST_TOKEN` **se**
  cadastrado na Vercel; sem env, só login) ou colando JSON no painel.
  Ponte: Muse lê o conector Meta (token do cofre não roda na Vercel) e
  POSTa — roteiro e formato em `docs/ADS-BRIDGE.md`,
  `scripts/ads-import.mjs` dry-run por padrão. Mapa anúncio→automação
  editável (`/api/admin/ads/map`); custo/gatilho/lead/conversão rotulado
  **exato (mídia)** só com `mediaId` + denominador da mídia, senão
  **estimado (automação)**; sem mapeamento, sem custo inventado. Estado
  vazio honesto: "sem snapshot importado".
- **Pendente do dono**: cadastrar `ADS_INGEST_TOKEN` na Vercel (ponte
  automática) e, se quiser leitura direta, token `ads_read` próprio na
  Vercel; confirmar mapeamento anúncio↔mediaId quando houver campanha.
- Supabase: schema atualizado (colunas de atribuição + `mc_kv`); produção
  segue Upstash. APIs: `/api/admin/metrics|leads|leads.csv|ads|ads/map|ads/import`.
