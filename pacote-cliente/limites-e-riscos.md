# Limites e riscos — Automatizador de Vendas Paleo

Leia antes de decidir. Automação própria elimina a mensalidade da
ferramenta; não elimina as regras da Meta. O que está abaixo é o
comportamento real da API oficial do Instagram, não letra miúda nossa.

## Uma instalação por conta; terceiros exigem App Review

- O modelo padrão é **uma instalação por conta do Instagram**: cada
  cliente com seu app no Meta Developers, seu deploy, seu banco. É
  assim que a instalação real do @junior.paleo roda desde 22/12/2026,
  sem App Review, porque a conta é do próprio dono do app (função de
  Testador do Instagram + assinatura de webhook por conta).
- Ligar **contas de terceiros** no mesmo app (ex.: você operar a
  automação de vários clientes a partir de um app só) exige
  **acesso avançado (Advanced Access) + App Review + verificação de
  negócio** na Meta.
- **Sem promessa de aprovação.** A Meta pode aprovar, pedir ajustes,
  demorar ou negar. Ninguém — nem o Junior, nem o seu Muse — pode
  garantir prazo ou resultado de revisão. Se o seu plano de negócio
  depende de operar contas de terceiros num app só, considere esse
  risco antes de comprar o setup.
- Publicar o app não é o mesmo que ter permissões aprovadas: mesmo
  publicado, permissões não aprovadas só funcionam para pessoas com
  função no app. É por isso que o modelo é um app por conta.

## Janelas da Meta: story 24h, comentário 7 dias, uma DM

- **Story e DM:** a automação só responde dentro da **janela de 24h**
  depois que a pessoa fala com você (responde o story ou manda DM).
  Story some em 24h e a janela fecha junto: quem responder tarde pode
  não receber a DM automática.
- **Comentário:** gera **uma única DM privada** (private reply) em até
  **7 dias** do comentário. Uma mensagem só — não é uma conversa.
- **Continuação** só se a pessoa responder à DM, e aí vale a janela de
  24h a partir da resposta dela.
- **Uma DM por pessoa por gatilho.** Repetir a palavra-chave não gera
  segunda DM da mesma automação. Sem DM fria (para quem nunca falou
  com você), sem lembrete fora da janela, sem "só passando para
  lembrar".
- O **convite de seguidor é suave**: a entrega nunca fica retida por
  follow. A checagem só personaliza — quem já segue recebe sem convite;
  quem não segue, ou quando a checagem é desconhecida, recebe igual,
  com convite depois da entrega e caminho alternativo pelo link da
  bio. Exigir follow para liberar conteúdo é tratado como spam pela
  política da Meta, por isso não existe pedágio de follow.

## Anti-spam e limites de volume

- Valem integralmente as **políticas da Meta** para mensagens e
  automação. Palavra-chave com entrega de link para quem pediu é o uso
  previsto; DM em massa, spam, isca enganosa, compra de seguidores ou
  qualquer contorno de limite pode gerar restrição ou banimento da
  conta/app — responsabilidade de quem opera.
- Existem **rate limits** da Meta para DMs automáticas e private
  replies; o motor tem limite próprio (padrão 180/h) abaixo da
  referência da plataforma, mas volume muito alto pode enfileirar ou
  ser recusado pela Meta. Automação não é canal de disparo.
- Exceções (parceria, reclamação, pagamento, pedido individual) **não**
  recebem resposta automática: sobem para você. Se ninguém olhar o
  painel, exceção fica sem resposta — defina quem olha e com que
  frequência.

## Infra é sua (e isso tem os dois lados)

- O bot roda na **sua Vercel** com **seu banco Upstash**: você é dono
  dos dados e ninguém cobra mensalidade pela automação. Em troca, a
  disponibilidade é a dessas contas: webhook fora do ar = gatilho pode
  se perder (a Meta reenvia por um tempo, não para sempre).
- Sem banco persistente plugado, a idempotência quebra e a DM pode
  **duplicar**. Por isso o roteiro prova persistência entre redeploys
  antes de ligar — não pule essa prova.
- Planos gratuitos de Vercel/Upstash servem para começar; se o volume
  crescer, eventual custo é dessas plataformas, na sua conta.
- Token, app secret, verify token e senha do painel ficam **só** nos
  painéis oficiais (Meta/Vercel), digitados por você. Se um segredo
  vazar (print, chat, Git), troque-o imediatamente: quem tem o token
  fala pela sua conta.

## Conteúdo e responsabilidade

- Os textos e links das automações são **seus** e aprovados por você
  antes de ligar. Promessa feita na DM (preço, prazo, resultado) é
  responsabilidade de quem vende, não da automação.
- **Crianças e imagem:** se o seu conteúdo envolve imagem de criança
  (ex.: escola, esporte infantil), regras específicas podem se aplicar
  — no Brasil, a divulgação de imagem de criança/adolescente em
  contexto comercial pode exigir alvará judicial, além da autorização
  dos responsáveis. Este pacote não resolve isso: automação nenhuma
  torna lícita uma imagem que não poderia ser publicada. Em caso de
  dúvida, consulte um advogado antes de divulgar o CTA.
- Privacidade: você processa dados de quem interage (username, origem,
  atendimento). Mantenha política de privacidade e termos publicados e
  honestos, e exclua dados a pedido do titular.

## O que este produto não promete

- Não promete aprovação da Meta (App Review, acesso avançado,
  verificação de negócio).
- Não promete alcance, vendas ou crescimento de seguidores: entrega a
  DM certa para quem usou a palavra-chave, dentro das janelas da Meta.
- Não substitui atendimento humano: exceção e conversa de verdade são
  suas.
- Preço de lançamento (R$ 499, setup único) foi **confirmado** por Junior em 2026-12-22 e precisa
  ser confirmado com o Junior antes de qualquer checkout.
