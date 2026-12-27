# Roteiro guiado de instalação — Automatizador de Vendas Paleo

Este é o passo a passo que **o Muse do cliente** segue, no navegador do
cliente, com o cliente presente. É a versão de condução da skill
`manychat-proprio-setup` (que traz as microcapturas reais das telas);
em caso de divergência de detalhe técnico, vale a skill. Não duplique
a skill aqui: leia-a inteira antes do Passo 0.

## Regras de condução (valem em todos os passos)

1. **Uma informação por vez.** Pergunte, espere a resposta, avance.
2. **Senha e token nunca no chat.** Nos pontos marcados com
   **⏸ PARE — cliente digita/cola**, pare, diga em qual painel oficial
   o cliente digita/cola e espere o "feito". Nunca peça, leia,
   transcreva ou guarde segredo (senha, 2FA, token, app secret, verify
   token, senha do painel) em chat, arquivo, memória, Git ou print.
3. **Confira a tela antes de clicar.** Rótulos e filtros da Meta variam
   entre tentativas; não decore posição de botão.
4. **Nada envia DM real** antes do teste seco com segunda conta e do
   sim do cliente nos textos exatos. Até lá, `DRY_RUN=1`.
5. **Uma DM por pessoa por gatilho.** Exceção (parceria, reclamação,
   pagamento, pedido individual) sobe para o cliente, sem resposta
   automática.
6. Pare em qualquer limite/bloqueio/revisão da Meta e avise o cliente
   uma vez. Não contorne revisão, permissão ou rate limit.
7. Em cada passo, diga ao cliente: **o que você vai fazer, o que
   conferir na tela e o que precisa dele**.

---

## Passo -1 — GitHub: verificar, criar junto se precisar

- Repo do Automatizador é **público**: clone/download **sem conta**.
  Nunca trave a instalação exigindo GitHub.
- Pergunte uma coisa só: "Você já tem conta no GitHub?" Se sim,
  confirme o nome de usuário e se o conector GitHub do Muse está
  conectado (fluxo oficial de autorização; nunca token no chat).
- Se não tiver/não souber: explique em 2 frases simples e guie a
  criação junto, um passo por vez (github.com/signup → e-mail/senha/
  código digitados **pelo cliente direto no GitHub** → usuário simples
  → confirmar e-mail → 2FA recomendado → conectar ao Muse pelo fluxo
  oficial). **⏸ PARE** em senha/código: cliente digita, você não vê,
  não pede, não guarda.
- Registre só o nome de usuário: é ele que recebe convite de produtos
  privados comprados (liberação manual hoje, até 1 dia útil;
  automática em construção, não prometer). Se ele não quiser criar
  agora, siga com o repo público e registre a pendência (fork/deploy
  automático e produtos privados aguardam a conta).

## Passo 0 — Verificar conexões antes de começar

Não toque em nenhuma tela de configuração antes disto.

- **Pedir (uma por vez):** @ exato da conta profissional; palavra-chave
  e textos aprovados por origem (comentário/story/DM); convite suave de seguidor
  sim/não; segunda conta de teste disponível sim/não.
- **Conferir com o cliente:** extensão do Muse no Chrome instalada,
  logada e com a aba autorizada; Instagram profissional (Business/
  Creator, público, mensagens permitidas) logado no navegador;
  Facebook logado na conta que administra o portfólio; portfólio
  Business contendo a conta IG; conta Vercel logada; página de
  privacidade/termos publicada (URL em mãos).
- **Se algo faltar:** pare e resolva o item do `checklist-previo.md`
  primeiro. Não comece "adiantando" o app na Meta.
- **⏸ PARE** em qualquer login/2FA: quem digita é o cliente, no
  navegador dele.

## Passo 1 — Deploy na Vercel (modo seco)

- Clone/fork do repositório recebido; `npm test` precisa passar 100%
  antes do deploy.
- Importe na Vercel (framework: nenhum/Other, Node ≥ 20). Cadastre as
  env vars de `.env.example` com `DRY_RUN=1`.
  - `META_VERIFY_TOKEN`: frase inventada pelo cliente.
    **⏸ PARE — cliente digita** a frase direto na Vercel (a mesma frase
    será digitada no painel da Meta no Passo 5; ela não passa pelo chat).
  - `ADMIN_PASSWORD`: senha do painel **definida pelo cliente**.
    **⏸ PARE — cliente digita** direto na Vercel. Não sugira a senha
    no chat nem a registre.
- **Proteção de deploy:** projeto novo pode nascer com SSO Protection
  bloqueando o webhook público. Deixe a proteção só em Preview
  (produção pública; `/admin` segue protegido pela senha) e confirme
  com `curl` sem login.
- **Conferir:** `GET /health` → 200; handshake do webhook com o verify
  token → devolve o challenge; token errado → 403; `/admin` sem auth →
  401. Anote a URL pública do deploy (webhook final:
  `https://SEU-DOMINIO/webhook`).

## Passo 2 — Banco persistente (Upstash)

- No projeto Vercel: Storage/integrações → **KV (Upstash Redis)** →
  conectar (plano Free; região São Paulo na instalação real), a
  Production + Preview. A integração injeta `KV_REST_API_URL` +
  `KV_REST_API_TOKEN` sozinha — nenhum segredo passa pelo chat.
- Redeploy após conectar. **Prova de persistência (obrigatória, ainda
  em `DRY_RUN=1`):** evento sintético de comentário com pessoa
  fictícia → registro aparece em atendidos → redeploy → registro
  **sobrevive**. Se sumir, o banco não está ativo neste deploy: não
  avance para ligar. (Logo após criar deployment, `/health` pode
  responder do deploy anterior; espere READY + alias de produção.)
- Sem banco, o estado em memória não persiste e a DM pode duplicar.
  Memória só serve para teste local/dry-run.

## Passo 3 — Criar o app no Meta Developers

- developers.facebook.com logado como o cliente → **Meus apps** →
  **Criar aplicativo** (fluxo de 5 etapas).
- **Nome:** máximo 30 caracteres (ex. real: "Automatizador Paleo";
  adapte ao cliente). Email de contato: confira, mantenha o do cliente.
- **Casos de uso:** Instagram não está em "Em destaque". Filtro
  **"Tudo"** → **"Gerenciar mensagens e conteúdo no Instagram"**.
  Não escolha "Acessar a API do Instagram com o login do Facebook".
- **Portfólio:** pode escolher "Ainda não quero me conectar a um
  portfólio empresarial" e conectar no Passo 4 (foi o caminho real).
- **⏸ PARE — cliente digita:** ao concluir, abre "Digite sua senha
  novamente". Quem digita é o cliente. Nunca peça nem leia a senha.
- **Conferir:** painel do app aberto, status "Não publicado".

## Passo 4 — Login unificado: portfólio, permissões, testador, token

1. No caso de uso, aba **Configuração da API com login unificado**
   (marcada "Recomendado"). O passo 1 exige portfólio: **"+ Portfólio
   empresarial"** → aba **Conectar portfólio empresarial**.
   - **Conferir o portfólio certo pelo `business_id`, não pelo nome:**
     a lista muda a cada abertura. Compare com o `business_id` da aba
     do Meta Business Suite do cliente (em Meus apps, o cartão de um
     app existente mostra "Empresa: X" com link carregando
     `business_id=...`).
   - Selecione o radio certo → **Conectar** → **Concluir**. A URL passa
     a carregar `&business_id=...`.
2. **Configurar seu app:** "Criar nova configuração" → modelo "API do
   Instagram (login unificado)", expiração do token "Nunca". O modelo
   é fixo (permissões legadas pré-selecionadas sem checkbox para
   enxugar nessa tela): crie do modelo e registre a ressalva ao
   cliente; enxugar depois só com decisão dele.
3. **Permissões e recursos** (aba própria): clique **Adicionar** nas
   três — `instagram_business_basic`,
   `instagram_business_manage_comments`,
   `instagram_business_manage_messages`. Cada uma vira "Pronto para
   teste". **Não** clique em "Solicitar acesso avançado" (isso é App
   Review; só com decisão do cliente — ver `limites-e-riscos.md`) e
   não adicione permissão além das três.
4. **Testador do Instagram:** no passo "Gerar tokens de acesso",
   **Adicionar conta** → radio **Testador do Instagram** → pesquisar o
   @ exato → **Adicionar**.
   - **⏸ PARE — cliente aceita:** o cliente aceita o convite em
     instagram.com/accounts/manage_access/ → aba **Convites do
     testador** → **Aceitar** (no iPhone a aba fica escondida depois de
     "Removido"; arraste as abas). Se já constar "Autorizado para você
     em <data>" com botão Remover, já está aceito.
5. **Token:** recarregue o passo 2 → tabela Conta/Token/Assinatura do
   webhook → **Gerar token** → popup OAuth ("Continuar com o
   Instagram" → "Entrar como @..." → selecionar o portfólio →
   selecionar **só** a conta do Instagram, nenhuma conta de anúncios →
   Continuar → tela do que o app poderá fazer → **Salvar**).
   - **⏸ PARE — cliente cola:** no diálogo "Token gerado" (mostrado uma
     única vez, caixa "Estou ciente" habilita Copiar), o **cliente**
     copia e cola direto na Vercel como `IG_ACCESS_TOKEN`
     (Secret/Production; Settings > Environments > Production >
     Environment Variables). O token nunca passa pelo chat. Cadastre
     também `IG_USER_ID` com o ID exibido na tabela (esse ID não é
     segredo). Depois **Concluir** e redeploy.
6. **Assinatura do webhook por conta:** na mesma tabela, ligue o
   interruptor "Assinatura do webhook" (nasce Desativado; vira
   "Ativado" azul). Sem isso o evento real não chega, mesmo com os
   campos assinados no Passo 5.

## Passo 5 — Webhook: verify token e campos assinados

1. Aba **Adicionar mais ao caso de uso** → cartão **Webhooks** →
   **Adicionar** (o produto não vem pronto).
2. Seletor de produto: clique **Instagram** (abrir a URL com
   `business_id` pode cair no produto User; reclicque em Instagram).
3. **URL de callback** = `https://SEU-DOMINIO/webhook`.
   **Verificar token** = a mesma frase que o cliente cadastrou como
   `META_VERIFY_TOKEN` na Vercel.
   - **⏸ PARE — cliente digita** a frase no campo (ela não passa pelo
     chat). Interruptor de certificado de cliente fica desligado.
     Não recarregue a página antes de salvar (perde os campos).
4. **Verificar e salvar.** Erro "Não foi possível validar o URL de
   callback ou o token de verificação..." = frase divergente entre
   painel e servidor (ou handshake quebrado): ajuste os dois lados
   para a mesma frase, verifique o handshake e salve de novo.
5. Após salvar, a página volta para o produto User: reclicque em
   Instagram. Callback mantida + token mascarado + interruptores
   liberados = validado.
6. **Assine os campos:** `comments`, `live_comments`, `mentions`,
   `messages`, `messaging_postbacks` (interruptor vira "Assinado").
   Deixe os demais desligados salvo necessidade do brief.
7. **Teste do painel:** linha `comments` → **Testar** → **Enviar para
   servidor** → aviso verde de sucesso. Confirma que o servidor recebe
   o POST. (App não publicado só recebe teste do painel — comentário/
   DM reais só depois de publicar, Passo 6.)

## Passo 6 — Privacidade, termos e publicação

1. **Configurações do app > Básico:** confira nome de exibição e email;
   preencha **URL de Política de Privacidade** e **URL de Termos de
   Serviço** (páginas publicadas e honestas do cliente). Salvar
   alterações.
   - **Nunca clique em "Mostrar"** no segredo do aplicativo sem
     necessidade; nunca transcreva segredo.
2. Menu **Publicar (Não publicado)** lista as pendências reais (na
   instalação real faltava só a URL de privacidade; não exigiu ícone,
   categoria, verificação de negócio nem App Review).
3. **Publicar é decisão do cliente:** peça o sim explícito. Ao
   publicar, a Meta avisa que permissões não aprovadas só ficam
   acessíveis para pessoas com função no app → **Concluir** → selo
   **Publicado**.
4. Mesmo publicado, para a conta do próprio cliente como Testador +
   assinatura por conta ativada, o evento real chega sem App Review
   (provado na instalação real). Conta de terceiro continua exigindo
   App Review — não prometa o contrário.

## Passo 7 — Teste seco com segunda conta

Pré-condições: app publicado, token na Vercel, assinatura por conta
ativada, banco plugado com persistência provada, `DRY_RUN=1`.

- Com a **segunda conta**: comente a palavra-chave num post/reel,
  responda um story com ela e mande DM com ela.
- **Conferir:** nas 3 origens o evento chega, a automação certa é
  reconhecida e a ação é preparada **sem enviar** (dry-run); registro
  aparece no painel `/admin` (login com a senha que o cliente definiu —
  **⏸ PARE — cliente digita** a senha do painel).
- Repita o gatilho: **não pode duplicar** o registro de atendimento.
- Teste uma exceção (ex.: "quero parceria"): nenhuma resposta
  automática; exceção visível no painel.
- Convite suave: sem seguir → recebe a entrega igual, com convite
  depois e caminho pelo link da bio; seguindo → recebe sem convite.
  A entrega nunca fica retida por follow.

## Passo 8 — Ligar pra valer

- Só com o **sim explícito do cliente nos textos exatos**: `DRY_RUN=0`
  **só em Production** (Preview continua `1`), redeploy, espere READY
  + alias e reverifique `/health`, handshake e atendidos persistidos.
- **Não** dispare evento sintético depois de ligar (tentaria envio real
  para pessoa fictícia).
- Se existir varredura manual/antiga respondendo gatilhos, ela só
  desliga **depois** da prova real do webhook — e, ao ligar o bot, deve
  parar de enviar para não duplicar.
- Prova real final com a segunda conta nas 3 origens: DM única em cada
  uma, texto certo por origem, registro no painel. Só então o cliente
  divulga o CTA ("comenta EU QUERO").

## Passo 9 — Primeira automação modelo e ativar por post

1. No painel `/admin`, aba **Automações** → **biblioteca de modelos**:
   escolha um modelo, **Usar modelo** (duplica para a lista do cliente
   **pausado**).
2. Edite frase e botões de link (até 3; título até 20 caracteres; URL
   https). Link vai em botão, nunca no meio do texto. Confira a prévia
   de conversa ao lado. Modelo de produto ainda não aberto nasce
   marcado (em teste/aguardando ativação/em preparação) e continua
   pausado até o cliente abrir.
3. Defina escopo: todos os posts ou posts selecionados; convite suave
   de seguidor ligado/desligado conforme a decisão do Passo 0.
4. **Ativar por post:** publique o post/reel → painel **Posts** →
   toque no post → ligue a automação **só nele** (toggle por automação
   naquele post; desligar grava override e o bot ignora só aquele
   post). Stories ativos aparecem em fileira de círculos na mesma aba.
5. Teste o post ativado com a segunda conta antes de divulgar.
6. Feche a sessão resumindo ao cliente: o que está ligado, em quais
   posts, onde ver atendidos/exceções e como pausar tudo (toggle no
   painel; em emergência, `DRY_RUN=1` na Vercel + redeploy).

## Se travar

- Login/2FA/senha: pare e peça ao cliente. Nunca peça código no chat.
- Webhook não valida: frase divergente ou produção protegida por SSO
  (Passos 1 e 5).
- Evento real não chega: app publicado? testador aceito? assinatura
  por conta ativada? campos assinados no produto Instagram (não no
  User)?
- DM duplicou ou registro sumiu após redeploy: banco não está ativo
  neste deploy — volte ao Passo 2 e não divulgue o CTA.
- Qualquer limite/bloqueio da Meta: pare, avise uma vez, não contorne.
