# Aplicação manual — programa de afiliados nativo

Execute os quatro arquivos no Supabase SQL Editor, **um por vez e nesta ordem**:

1. `01_schema.sql` — colunas, tabelas, constraints e índices.
2. `02_rls_policies.sql` — RLS, permissões e políticas de acesso.
3. `03_functions.sql` — catálogo público, inscrição, geração de links e repasses.
4. `04_order_commissions.sql` — atribuição das linhas do pedido e ciclo da comissão.

Cada bloco tem sua própria transação (`BEGIN`/`COMMIT`). Se algum bloco falhar,
pare e envie o erro antes de executar o próximo. Não execute também a migration
completa `supabase/migrations/20261226120000_native_store_affiliates.sql` depois
de aplicar estes blocos.

Não apague pedidos nem altere comissões antigas: o gatilho só começa a registrar
atribuições de novos pedidos criados pelo checkout seguro após a aplicação.
