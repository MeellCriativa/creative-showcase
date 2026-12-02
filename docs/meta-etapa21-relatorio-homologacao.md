# Meta/WhatsApp — Etapa 21: relatório de homologação

**Data:** 02/12/2026
**Ambiente avaliado:** homologação — Supabase `ardpqimdllzbbdvwamkh` e Worker `https://vitrine-homolog.meellcriativa.workers.dev`
**Produção (`wdcufpvlbisnqtvmbyso`):** não foi acessada, alterada, implantada nem testada nesta etapa.
**Branch:** `homolog/meta-etapa21` (não integrada na `main`).

## Classificação

**APTO PARA PREPARAR PRODUÇÃO.**

Os quatro bloqueios da Etapa 20 foram corrigidos em código, aplicados em homologação e validados por testes automatizados e por 40 verificações diretas contra o ambiente. A liberação para produção continua condicionada aos gates externos listados no final (OAuth real com conta externa, App Review e backup), que não dependem deste código.

## Bloqueios corrigidos

| # | Bloqueio da Etapa 20 | Correção aplicada |
|---|----------------------|-------------------|
| A | Contrato OAuth divergente e token/telefone sobrescritos | Callback aceita `{ code, state }`; `catalog_id` vem do `state` assinado. Gravação da conexão passou por RPC transacional `save_meta_oauth_connection` com checagem de posse e versão (`updated_at`). `meta-oauth-start` só atualiza `phone_number` e nunca reescreve `facebook_access_token`. Trigger `protect_meta_active_token` impede apagar token de conexão ativa. |
| B | Lote tratado como concluído sem confirmação | `_shared/meta-batch.ts` com `confirmMetaBatch`: valida `handles[]`, exige status terminal `finished`, atribui erros somente a retailer IDs do próprio lote (`ids_of_invalid_requests`/`errors`) e falha fechado em timeout/status ambíguo. Nenhum payload sensível é registrado. Conexão só volta a `connected` depois da confirmação. |
| C | Exclusão na Meta perdida e leitura truncada | Mapeamento durável: `product_id` nullable, FK `ON DELETE SET NULL` e coluna `catalog_id_meta`, permitindo enviar `DELETE` mesmo após excluir o produto local. Leitura paginada por chave (`metaPages`) para produtos e mappings. `DELETE` só do `catalog_id_meta` atual; estado `synced/deleted/error` por item. |
| D | Token legado invalidado | Leitura aceita texto puro e `v1:`. Migração do legado só após ida-e-volta da cifra; em falha, o valor original é preservado. Token ilegível marca `expired` sem apagar nada, e a loja pode reconectar. |

## Alterações de robustez encontradas durante a validação

- Sync preso em `syncing` após morte da função: guarda de 15 min (`STALE_SYNC_MS`) libera nova execução; recuperação sem intervenção manual.
- Resposta `401` (e não `500`) quando a conexão está expirada — é estado do usuário, não erro do servidor.
- Reconexão com catálogo vinculado inexistente agora pede desconexão explícita em vez de sugerir criar outro catálogo.
- `meta-sync-status` usa contagem exata por estado (`count: "exact", head: true`); o painel mostra aviso de sincronização parcial quando `items_failed > 0`.

## Alterações aplicadas em homologação

1. **Migration** `supabase/migrations/20261201010000_meta_sync_integrity.sql` aplicada (15 statements, 201): coluna `catalog_id_meta`, `product_id` nullable, FK `ON DELETE SET NULL`, backfill, índice `(catalog_id, id)`, trigger `protect_meta_active_token` e RPC `save_meta_oauth_connection`.
   - Verificado: FK `ON DELETE SET NULL`; `product_id`/`catalog_id_meta` anuláveis; trigger presente; `save_meta_oauth_connection` com EXECUTE só para `service_role`; `protect_meta_active_token` sem EXECUTE para `anon`/`authenticated`.
2. **Funções publicadas** (sem alterar secrets): `meta-oauth-start` v3, `meta-oauth-callback` v4, `meta-sync-products` v4, `meta-sync-status` v3, `meta-disconnect` v3 — todas `ACTIVE`, `verify_jwt=False`.
3. **Worker de homologação** publicado a partir de build `--mode homolog` (somente ref de homologação nos assets): versão `8f41243e-7e37-4705-b7fb-b23ea1c38e1e`. `/painel/whatsapp` responde 200 e o bundle contém os textos novos do painel.

## Evidências de teste

- `npm test`: **731/731**.
- `npx tsc --noEmit`: limpo.
- ESLint dos arquivos alterados: limpo.
- `npm run build -- --mode homolog`: limpo (7 arquivos com a ref de homologação, 0 com a de produção).
- Teste direcionado em homologação (`etapa21-targeted.mjs`): **40/40** verificações.

Cobertura do teste direcionado:

- 401 sem token nas 5 funções; nenhuma vaza dados com corpo vazio.
- `meta-oauth-start`: state opaco assinado, redirect exato do Worker de homologação, escopos `catalog_management,business_management`, telefone gravado sem token.
- Callback: sem `state`/`code` → 400; código inválido → 400; state consumido uma única vez; replay → 400 "já utilizado"; state adulterado → 400.
- Rate limit persistente: 429 com `Retry-After`.
- RPC: grava conexão completa preservando telefone; rejeita versão desatualizada; recusa token vazio.
- Trigger: bloqueia apagar token ativo e mantém o token original.
- Sync com token ilegível → **401**, conexão vira `expired`, token preservado e falha registrada em `meta_sync_logs`.
- `meta-sync-status` devolve `mapping_stats` por contagem exata.
- Reconexão após falha aceita; desconexão devolve `revocation: failed` (token ilegível não é reportado como revogado), limpa token/catálogo Meta, desliga `meta_catalog_connected`, registra auditoria `remote_revocation_failed` e é idempotente.

Todos os dados temporários (usuário, loja, conexão, states, tentativas e logs) foram removidos: contagens finais em homologação = 0 em `meta_catalog_connections`, `meta_product_mapping`, `meta_sync_logs`, `meta_oauth_states`, `meta_oauth_attempts` e nas lojas/usuários de teste.

## Limites desta validação

- **OAuth real não executado:** não há conexão Meta em homologação e o app `1565187935655885` segue em modo de desenvolvimento. O ciclo completo com a Graph API real (autorizar → listar catálogos → sincronizar → excluir) não foi comprovado; o comportamento de lote foi validado por testes de contrato e pelo caminho de falha real da função.
- O índice/mapeamento durável foi validado por schema e por testes de unidade; a exclusão remota real na Meta depende do gate acima.
- Produção não foi tocada: nenhum SQL, deploy, secret, conexão ou dado de produção foi alterado.

## Gates antes de publicar em produção

1. **Autorização explícita** do responsável para aplicar a migration e publicar as 5 funções no projeto `wdcufpvlbisnqtvmbyso` e o Worker `vitrine`.
2. **OAuth real** com conta Facebook sem papel no app, em homologação, cobrindo conectar, sincronizar, atualizar, excluir e desconectar.
3. **App Review/Advanced Access** para `catalog_management` e `business_management` + Business Verification (bloqueio externo já registrado).
4. **Backup/restauração** de produção comprovados antes da janela de publicação.
5. Janela de publicação: aplicar SQL antes das funções (o trigger novo falha fechado contra o código antigo), publicar funções e só então o Worker.
