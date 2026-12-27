# Checklist prévio — Automatizador de Vendas Paleo

Confira tudo **antes** da sessão de instalação. Cada item travado no
meio do caminho custa tempo de sessão; com isto pronto, a instalação é
uma sessão guiada só.

> Regra de ouro: senha, código de 2FA e token você digita/cola **direto
> nos painéis oficiais** (Meta, Vercel). Nunca no chat, nunca para o
> Junior, nunca para o Muse.

## GitHub (não trave aqui)

- [ ] **Você NÃO precisa de conta no GitHub para baixar o
      Automatizador**: o repositório é público
      (github.com/JuniorAlok/automatizador-vendas-paleo) e o seu Muse
      clona sem conta.
- [ ] **Conta GitHub gratuita (recomendada, criada junto com o seu
      Muse na sessão se você ainda não tiver)**: serve para guardar a
      sua cópia do código, conectar a Vercel (atualização automática) e
      receber produtos **privados** comprados (ex.: Paleolítico Plus),
      liberados para o seu nome de usuário GitHub. Sem conta, produto
      privado não tem para quem liberar.
- [ ] Se já tiver conta, tenha em mãos só o **nome de usuário** (nunca
      senha/token). Criação e login acontecem direto em github.com,
      digitados por você; conexão com o Muse pelo fluxo oficial de
      autorização, sem colar token no chat.
- [ ] Liberação de produto privado hoje é **manual** (convite após a
      compra, até 1 dia útil). A liberação automática está em
      construção e ainda não está ativa.

## Navegador e Muse

- [ ] **Extensão do Muse no Chrome instalada e logada** no navegador
      que será usado na instalação, com a aba compartilhada/autorizada
      ("use this browser" / posse da aba) quando o seu Muse pedir.
- [ ] Você presente durante a sessão para login, senha, 2FA e
      aprovações. A instalação não anda sozinha nesses pontos — por
      desenho, não por limitação.

## Instagram e Facebook

- [ ] **Instagram profissional logado no navegador**: conta Business ou
      Creator (conta pessoal não serve), pública, com acesso a
      mensagens permitido nas configurações do Instagram.
- [ ] **@ exato** da conta anotado (é ele que recebe a automação).
- [ ] **Facebook logado** no mesmo navegador, na conta que administra o
      portfólio da conta IG (é com ela que você entra no Meta
      Developers).
- [ ] **Portfólio Business (Meta Business Suite) com a conta do
      Instagram dentro dele.** Se a conta IG ainda não estiver em
      nenhum portfólio, crie/adicione antes: o login unificado exige
      portfólio conectado ao app. Confira qual é o portfólio certo —
      na instalação real, a lista de portfólios mudava a cada abertura
      da tela, e a conferência segura foi pelo `business_id`, não pelo
      nome de memória.
- [ ] Acesso ao **Meta Developers** (developers.facebook.com) com essa
      mesma conta do Facebook.

## Infra (suas contas, seus dados)

- [ ] **Conta Vercel** criada e logada (plano gratuito serve para
      começar). É onde o bot e o painel `/admin` vão morar.
- [ ] **Conta Upstash via marketplace da Vercel**: o banco Redis é
      conectado pelo próprio projeto na Vercel (Storage/integrações →
      KV/Upstash Redis, plano Free, região São Paulo na instalação
      real). Você não precisa criar conta separada antes — só estar
      logado na Vercel para autorizar a conexão. Sem banco persistente
      a automação **não** pode ligar pra valer (a DM pode duplicar).
- [ ] **Domínio próprio (opcional)**: sem domínio, o endereço é o
      `*.vercel.app` do deploy e funciona igual (webhook e painel).
      Com domínio, o webhook fica `https://seu-dominio/webhook` e o
      painel `https://seu-dominio/admin`. Se for usar, tenha acesso ao
      DNS para apontar quando o roteiro pedir.
- [ ] **Página de Política de Privacidade e Termos publicada** (URL
      pública e honesta: dados processados, finalidade, retenção,
      exclusão a pedido, contato). A Meta exige a URL de privacidade
      para publicar o app. Se você não tiver, o roteiro para aqui até
      publicar — não use página falsa nem de terceiros.

## Conteúdo da primeira automação

- [ ] **Palavra(s)-chave** definidas (ex.: `EU QUERO`).
- [ ] **Textos exatos aprovados por origem** — comentário, story e DM
      têm textos próprios; mensagem completa numa DM só (link/instrução
      + próximo passo), até 1.000 caracteres. Botões de link: até 3,
      título até 20 caracteres, URL https.
- [ ] Decisão sobre **convite suave de seguidor**: a entrega nunca é
      retida por follow; o convite vai depois da entrega, com caminho
      alternativo pelo link da bio. Pode desligar por automação.

## Teste

- [ ] **Segunda conta do Instagram para teste**, logada no celular ou
      em outro navegador, para comentar, responder story e mandar DM
      com a palavra-chave. Sem ela, não há teste real — e sem teste
      real, a automação não liga.

## O que NÃO preparar

- Não anote senha/token em bloco de notas para "passar" na sessão.
  Token nasce na tela da Meta e vai direto para a Vercel, pelas suas
  mãos, no passo certo do roteiro.
- Não crie o app na Meta por conta própria antes: o roteiro cria do
  zero, na ordem certa (caso de uso, portfólio, permissões, webhook,
  publicação). App criado fora da ordem costuma precisar ser refeito.
