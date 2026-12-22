# Meta Pixel no checkout

O Pixel `1444679157372640` cobre o carrinho/checkout e o retorno de pagamento.
O navegador e a Conversions API usam o UUID do pedido como `eventID`/`event_id`.
`Purchase` só é enviado para `approved`/`captured`; Pix aguardando, boleto gerado,
cartão em análise e demais estados não aprovados não geram compra.

## Isolamento real do modo de teste

- O frontend fica **desligado por padrão** (`VITE_META_PIXEL_MODE=off`).
  Enquanto desligado, não carrega o script, não cria `window.fbq`, não captura
  atribuição e não salva contexto de compra Meta no navegador.
- `VITE_META_PIXEL_MODE=test` **nunca** usa o Pixel de produção `1444679157372640`.
  Exige um build de homologação com `VITE_META_PIXEL_TEST_ID=<ID numérico de um
dataset de teste dedicado, diferente do ID de produção>` e `?meta_pixel_test=1`
  na URL. Sem esse ID, o frontend falha fechado: não inicializa `fbq`, não injeta
  `fbevents.js`, não escreve `_fbc` nem `localStorage` e não emite eventos.
  O parâmetro `?meta_pixel_test=1` é propagado no retorno do provedor.
- Configure no projeto Supabase de homologação os secrets
  `META_CAPI_MODE=test`, `META_CAPI_ACCESS_TOKEN` (token da Conversions API do
  dataset de teste) e `META_CAPI_TEST_EVENT_CODE` (código exibido em Gerenciador
  de Eventos → Conjuntos de dados → Testar eventos). Sem os secrets, a
  Conversions API fica desligada. Nunca grave os valores no repositório ou os
  envie no chat.

## Corte de ativação (sem `Purchase` retroativo)

A migration `20261223110000_meta_pixel_checkout_tracking.sql` registra:

- `orders.payment_approved_at`: primeira aprovação oficial (`approved`/`captured`),
  preenchida por trigger na transição de status. Pedidos já aprovados antes da
  migration recebem `created_at` como limite conservador.
- `meta_pixel_activation`: linha única com `activated_at` e `mode` (`test`/`live`),
  justificativa e timestamp de registro. A migration insere o corte em `test` no
  instante da aplicação; nenhum evento antigo é marcado como `sent`.
- `meta_pixel_events`: ledger por `order_id` com estados auditáveis
  `sending`, `sent`, `failed` e `skipped_pre_activation`, além de `attempts`,
  `claimed_at`, `sent_at` e `last_error`. RLS habilitada e acesso revogado de
  `anon`/`authenticated`; RPCs de escrita restritas a `service_role`.

A Conversions API só envia `Purchase` quando `payment_approved_at >= activated_at`
**e** `activation.mode === META_CAPI_MODE`. Pedidos aprovados antes do corte são
registrados como `skipped_pre_activation` (nunca `sent`), e qualquer divergência
de modo desliga o envio até a reativação explícita.

### Ativação em `live` (procedimento deliberado)

1. Validar o fluxo em homologação com dataset e `test_event_code` de teste.
2. No instante em que `META_CAPI_MODE=live` for configurado, registrar o novo
   corte no SQL Editor do projeto de produção:

```sql
update public.meta_pixel_activation
set activated_at = now(),
    mode = 'live',
    reason = 'Ativação oficial Purchase CAPI',
    recorded_at = now()
where id = true;
```

3. Fazer build com `VITE_META_PIXEL_MODE=live`, remover
   `META_CAPI_TEST_EVENT_CODE` e publicar. Não usar `live` enquanto o modo de
   teste estiver em validação.

## Envio e idempotência

O navegador envia `PageView` ao abrir o checkout e no retorno, e `InitiateCheckout`
ao abrir o carrinho com valor e IDs. `Purchase` no browser depende do status
aprovado confirmado pelo endpoint autenticado por token de checkout; no servidor,
o evento é disparado após a gravação do status oficial pelo webhook/refresh ou
pela confirmação do vendedor no Pix manual. A RPC `claim_meta_pixel_event`
garante no máximo uma linha `sent` por pedido, inclusive sob reprocessamento de
webhooks, repetição de `payment_status?refresh=1` ou refresh do painel; linhas
`failed` podem ser retomadas com segurança após o lease de 5 minutos. A Meta
também recebe o mesmo ID de evento para deduplicar browser + servidor.

`fbclid`, UTMs e cookies `_fbp`/`_fbc` são mantidos no navegador e gravados no
pedido para atribuição. A tabela `meta_pixel_events` e a coluna privada
`orders.meta_attribution` são criadas pela migration
`20261223110000_meta_pixel_checkout_tracking.sql`.

Eventos usam `BRL` como solicitado; pedidos pagos em outra moeda são ignorados
para não declarar incorretamente um valor convertido como reais.
