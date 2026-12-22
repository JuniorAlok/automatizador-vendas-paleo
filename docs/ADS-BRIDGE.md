# Ponte de anúncios (Meta Ads → Automatizador)

Estado honesto: **não há cruzamento ao vivo**. O token do conector Meta
Marketing API do Muse vive no cofre do Muse e **não** pode ser usado pela
Vercel. O caminho real hoje é importar um *snapshot* de anúncios:

1. **Ponte Muse (recomendada)** — o Muse lê campanhas/insights pelo conector
   `custom.meta-marketing-api` (leitura verificada) e POSTa o snapshot em
   `POST /api/admin/ads/import`.
2. **Manual** — colar o JSON no painel (Leads e métricas → Anúncios →
   Importar snapshot manual), logado com a senha do painel.
3. **Futuro (ação do dono)** — cadastrar um token `ads_read` próprio na
   Vercel pra leitura direta; e/ou `ADS_INGEST_TOKEN` pra ponte automática
   sem sessão do painel. Nenhum dos dois existe ainda por padrão.

## Autenticação do import

- Sessão do painel (cookie/Basic com `ADMIN_PASSWORD`), **ou**
- Header `X-Ads-Ingest-Token: <valor>` (ou `Authorization: Bearer <valor>`)
  **somente se** a env `ADS_INGEST_TOKEN` estiver cadastrada na Vercel.
  Sem a env, token nenhum vale — só login. O valor nunca vai pro Git/chat:
  gerar longo, cadastrar na Vercel + cofre.

## Formato do snapshot

Um objeto, um array, ou `{ "snapshots": [...] }` (1–200 por import).
Cada import vira um lote: `ads:latest` = último lote (o painel calcula custo
sobre ele), `ads:history` guarda até 500 snapshots.

```json
{
  "snapshots": [
    {
      "adAccountId": "act_000000000",
      "campaignId": "120000000000",
      "campaignName": "PROMPT Mini-eu — conversas",
      "adsetId": "120000000001",
      "adId": "120000000002",
      "adName": "Reel Mini-eu v1",
      "mediaId": "18000000000000000",
      "automationId": "prompt-mini-eu",
      "keyword": "PROMPT",
      "spend": 50.00,
      "currency": "BRL",
      "impressions": 4200,
      "clicks": 180,
      "actions": { "onsite_conversion.messaging_conversation_started_7d": 12 },
      "periodStart": "2026-12-15",
      "periodEnd": "2026-12-22",
      "source": "ponte-claude-meta-connector"
    }
  ]
}
```

Obrigatórios: `adId` ou `campaignId`, `spend >= 0`, `periodStart`,
`periodEnd` (ISO, fim >= início). `mediaId`/`automationId` são opcionais e
decidem a qualidade do cruzamento (abaixo).

## Mapeamento e rótulo de custo

Resolução anúncio → automação, nesta ordem:

1. `automationId` no próprio snapshot;
2. mapa editável do painel (`GET/PUT /api/admin/ads/map`): chave = `adId`,
   `campaignId` ou `mediaId` → `{ automationId, matchType: "exact"|"estimated" }`;
3. `mediaId` que aparece nos atendidos → automação daquela mídia.

Custo por gatilho/lead/conversão:

- **exato (mídia)** — snapshot tem `mediaId` e há atendidos/leads daquela
  mídia: denominador é só da mídia. (A ligação anúncio↔mediaId em si ainda
  depende de quem importou informar o `mediaId` certo — plausível via
  `effective_instagram_media_id`/criativo, **não verificado** nesta instalação.)
- **estimado (automação)** — denominador é o total da automação nos
  contadores de 30 dias, sem recorte do período do anúncio.
- **sem mapeamento** — nenhum custo é inventado.

## Roteiro da ponte (Muse)

1. Ler a conta/campanhas/insights pelo conector Meta (só leitura; nada de
   ativar/pausar sem aprovação do dono — regra da casa).
2. Montar o JSON acima por anúncio, com o período exato do insight.
   Preencher `mediaId` só se o criativo confirmar; senão `automationId`
   pela palavra-chave do anúncio ou deixar pro mapa do painel.
3. POSTar com `scripts/ads-import.mjs` (dry-run por padrão) ou direto:

```bash
ADS_INGEST_TOKEN=<do cofre> node scripts/ads-import.mjs snapshot.json --send
# sem token: importar logado no painel (colar o JSON)
```

4. Conferir no painel (Leads e métricas → Anúncios): lote, gasto, mapeados
   e rótulos exato/estimado. Relatar ao dono o que é exato e o que é estimado.

Cadência sugerida: junto das otimizações de tráfego já aprovadas, ou sob
pedido. Snapshot velho continua rotulado com a data do lote — nunca
apresentar como tempo real.
