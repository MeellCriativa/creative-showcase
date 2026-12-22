# Meta Pixel no checkout

O Pixel `1444679157372640` cobre o carrinho/checkout e o retorno de pagamento.
O navegador e a Conversions API usam o UUID do pedido como `eventID`/`event_id`.
`Purchase` só é enviado para `approved`/`captured`; Pix aguardando, boleto gerado,
cartão em análise e demais estados não aprovados não geram compra.

## Segurança de ativação

- O frontend fica **desligado por padrão** (`VITE_META_PIXEL_MODE=off`).
- Enquanto desligado, não carrega o script, não captura atribuição e não salva
  contexto de compra Meta no navegador.
- Para teste, faça um build de homologação com `VITE_META_PIXEL_MODE=test` e abra
  o checkout com `?meta_pixel_test=1`. A flag também é carregada no retorno do
  provedor. Esse modo não emite eventos do browser fora da sessão de teste.
- Configure no projeto Supabase de homologação os secrets
  `META_CAPI_MODE=test`, `META_CAPI_ACCESS_TOKEN` (token da Conversions API) e
  `META_CAPI_TEST_EVENT_CODE` (código exibido em Gerenciador de Eventos →
  Conjuntos de dados → Testar eventos). Sem os secrets, a Conversions API fica
  desligada. Nunca grave os valores no repositório ou os envie no chat.
- Após validar, a ativação real requer build deliberado com
  `VITE_META_PIXEL_MODE=live` e `META_CAPI_MODE=live`; remova
  `META_CAPI_TEST_EVENT_CODE`. Não usar `live` enquanto o modo de teste estiver
  em validação.

O navegador envia `PageView` ao abrir o checkout e no retorno, e `InitiateCheckout`
ao abrir o carrinho com valor e IDs. `Purchase` no browser depende do status
aprovado confirmado pelo endpoint autenticado por token de checkout; no servidor,
o evento é disparado após a gravação do status oficial pelo webhook/refresh ou
pela confirmação do vendedor no Pix manual. Uma tabela de idempotência impede
reenvio servidor-servidor por pedido; a Meta também recebe o mesmo ID de evento
para deduplicar browser + servidor.

`fbclid`, UTMs e cookies `_fbp`/`_fbc` são mantidos no navegador e gravados no
pedido para atribuição. A tabela `meta_pixel_events` e a coluna privada
`orders.meta_attribution` são criadas pela migration
`20261223110000_meta_pixel_checkout_tracking.sql`.

Eventos usam `BRL` como solicitado; pedidos pagos em outra moeda são ignorados
para não declarar incorretamente um valor convertido como reais.
