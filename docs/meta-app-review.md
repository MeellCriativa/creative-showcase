# Vitrine Criativa — prontidão para App Review / Live (Meta)

Data: 28/11/2026. Status: **preparação técnica concluída localmente; ainda não publicado nem enviado à Meta.**

Este documento resume o que foi corrigido no código, o que depende de decisão/configuração no painel da Meta e o que deve ser enviado no App Review. Nenhuma conta de cliente foi adicionada como tester, nenhum token pessoal do administrador foi reutilizado e nenhuma permissão foi solicitada além da necessária.

---

## 1.Situação atual (bloqueio real)

- App Meta `1565187935655885`, business `1125237153552589`, Página `1471974265994654`, catálogo Commerce `1498539268792129`.
- O app está em **Development Mode** com apenas 1 administrador. Contas externas veem: “Aplicativo inativo: Este aplicativo não está acessível no momento…”.
- Em Development, o Facebook Login **só pode pedir permissão para usuários com papel no app** (Admin/Developer/Tester). Isso é uma regra da plataforma, não erro do código.
- Para qualquer lojista autorizar a própria conta, é preciso **Advanced Access** aprovado por App Review (ou, se o app for Consumer, Live + permissões aprovadas). **Não é suficiente** alternar o modo.

### O que NÃO fazer

- Não adicionar contas de clientes como Tester/Developer/Admin como solução de produção (decisão do usuário). Se o App Review exigir uma conta para validação controlada, usar apenas conta de demonstração pertencente ao próprio lojista do app; nunca conta de cliente externa.
- Não usar o token do administrador para sincronizar lojas de terceiros.
- Não pedir `whatsapp_business_management` / `whatsapp_business_messaging` enquanto o app não gerencia WABA/telefone/templates nem envia mensagens via Cloud API. O catálogo conectado no app WhatsApp Business **não exige** Cloud API para receber itens.
- Não alternar Consumer → Live antes da aprovação: isso pode quebrar o login até para a equipe.
- Não tentar obter “Access Verification de Tech Provider”: foi **aposentada em 09/10/2026**. Continuam obrigatórios **Business Verification** e **App Review**.

---

## 2.Correções de código já preparadas (aguardando deploy autorizado)

| Arquivo | Correção |
| --- | --- |
| `supabase/functions/_shared/meta-oauth.ts` (novo) | `state` opaco assinado (usuário + loja + nonce + validade de 10 min), com chave derivada de segredos já existentes; hash de uso único; redirect URI única; tokens cifrados em repouso com leitura compatível com tokens antigos em texto puro. |
| `meta-oauth-start/index.ts` | Confere posse da loja; grava nonce no banco; não apaga conexão ativa se o lojista apenas reabrir a tela; falha fechado se o banco/RPC não estiver pronto; nunca devolve token. |
| `meta-oauth-callback/index.ts` | Consome o `state` uma vez via RPC atômica; troca de código falha fechado; converte para token de longa duração e **não** aceita token curto como válido; valida dono da loja; impede que um catálogo Meta seja ligado a duas lojas; salva token cifrado; não loga token. |
| `_shared/meta-api.ts` | `graphGetJson()` com token no header (nunca na URL); `checkBatchStatus()` com handle codificado; `waitForBatch()` confirma o lote assíncrono e coleta erros por item; `revokeMetaToken()` para desconexão. |
| `meta-sync-products/index.ts` | Verifica posse da loja; trava de concorrência (`syncing`); renova token próximo do vencimento e persiste a versão cifrada; aguarda o lote; propaga **CREATE/UPDATE/DELETE**; registra `items_failed` e erros reais no log; marca `expired` quando a autorização morre. |
| `meta-sync-status/index.ts` | Service-role agora exige `catalog.user_id === auth.uid()`; devolve `mapping_stats` confiável (sincronizados/pendentes/erros/excluídos). |
| `meta-disconnect/index.ts` | Confere posse; revoga o token na Meta (best-effort) antes de apagar o token local; mantém os itens já publicados, conforme aviso atual da UI. |
| `src/lib/meta.ts` / `useMetaCatalog.ts` | Selects só com colunas seguras; `completeOAuth` envia `{code, state}` (não `catalog_id`); cache invalidado pelo `catalog_id` devolvido pelo callback; novo hook `useMetaSyncStatus`. |
| `src/routes/painel.whatsapp.tsx` | Callback one-shot (ref), remove `code`/`state` da URL antes de usar, trata `?error=`, contagem de sincronizados vem do status real, aviso de privacidade com links para as páginas legais. |
| `src/routes/privacidade.tsx`, `src/routes/exclusao-de-dados.tsx`, `src/i18n/namespaces/legal.ts` | Páginas públicas de privacidade e exclusão de dados em pt/en/es. |
| `supabase/migrations/20261128000000_meta_live_readiness.sql` + `supabase/fixes/blocos_meta_live/*.sql` | Tabela `meta_oauth_states`, RPC `consume_meta_oauth_state`, índice único de catálogo Meta ativo, RLS/grants sem token no navegador, trigger de dono da loja. **Aditivo: não altera conexões atuais.** |

**Segredos:** nenhum novo. A assinatura do `state` usa `PAYMENT_STATE_SECRET` → `PAYMENT_TOKEN_ENCRYPTION_KEY` → `META_APP_SECRET` (nessa ordem, com separação de domínio por hash). A cifra dos tokens usa `PAYMENT_TOKEN_ENCRYPTION_KEY` → `META_APP_SECRET`. Todos já existem nos dois projetos.

---

## 3.Ordem de aplicação (somente após autorização explícita)

1. Aplicar os três blocos em `supabase/fixes/blocos_meta_live/` no SQL Editor de **produção** (e, se desejar paridade, homologação). O bloco 2 traz uma consulta de conferência de duplicatas.
2. Publicar as funções: `meta-oauth-start`, `meta-oauth-callback`, `meta-sync-products`, `meta-sync-status`, `meta-disconnect` (`--no-verify-jwt`, como o histórico), sem alterar secrets.
3. Fazer build e deploy do worker (novas rotas públicas e alterações de UI).
4. Validar com a **conexão já existente** da loja `meell-criativa`: status carrega, sincronização manual funciona, token antigo em texto puro continua legível e é regravado cifrado somente na renovação/reautorização.
5. Somente então, no painel da Meta: completar Business Verification, revisar App Details e enviar App Review pedindo Advanced Access.
6. Após aprovação, testar com uma conta Facebook **sem qualquer papel no app**, pertencente a um business diferente, usando o fluxo real do painel.

> Enquanto os passos 1–3 não forem feitos, o OAuth novo **falha fechado** com mensagem de “proteção ainda não aplicada” — não há risco de aceitar `state` inseguro.

---

## 4.Checklist no App Dashboard

**Settings → Basic**

- [ ] Confirmar o **App Type**. Se for Consumer: só alternar para Live depois da aprovação. Se for Business: não existe toggle; o controle é por Access Level.
- [ ] App conectado ao business verificado `1125237153552589` e **Business Verification concluída**. Sem isso, usuários de outros businesses não conseguem conceder permissões avançadas.
- [ ] **App Purpose = Clients** (o app atende lojistas que não são donos do app).
- [ ] Categoria, contato primário, ícone 1024×1024 e domínios válidos (sem `localhost`).
- [ ] Privacy Policy URL: `https://vitrine.meellcriativa.workers.dev/privacidade`
- [ ] Termos/contato de exclusão: `https://vitrine.meellcriativa.workers.dev/exclusao-de-dados`
- [ ] Redirect URI de OAuth cadastrada exatamente como: `https://vitrine.meellcriativa.workers.dev/painel/whatsapp`
- [ ] Domínio verificado: `vitrine.meellcriativa.workers.dev`

**App Review → Permissions**

- [ ] `catalog_management` — Advanced Access (depende de `business_management`).
- [ ] `business_management` — Advanced Access (pedir como dependência; citar `catalog_management` como caso de uso principal).
- [ ] Se o dashboard exigir `pages_show_list` / `pages_read_engagement` como dependência, pedir apenas se o fluxo realmente precisar listar Páginas. O fluxo atual **não** precisa listar Páginas para sincronizar itens.
- [ ] Pelo menos 1 chamada bem-sucedida nos últimos 30 dias para cada permissão pedida (feita pela conta de teste do revisor/interna, sem token de cliente).

**App Review → Data Use / Data Protection**

- [ ] Preencher data handling: quais dados são coletados, por quê, com quem são compartilhados e por quanto tempo (use a política pública como fonte).
- [ ] Data deletion: a política informa e-mail e página de exclusão. Se o dashboard exigir uma URL de callback, implementar `meta-data-deletion` antes de enviar; **não** preencher URL inexistente.
- [ ] Instruções para o revisor com credenciais de teste reais do app (loja de demonstração) e passo a passo de onde clicar.

---

## 5.Justificativas sugeridas (copiar no App Review)

**`catalog_management`**

> A Vitrine Criativa permite que cada lojista sincronize os produtos do próprio catálogo com um catálogo Meta conectado ao WhatsApp Business. Com a permissão, o lojista autoriza a criação/atualização/exclusão de itens do catálogo que ele administra. O app envia título, descrição, preço, disponibilidade, imagem e link público do produto da vitrine; o lojista controla a conexão e pode desconectá-la a qualquer momento.

**`business_management`**

> Necessária para localizar o negócio do lojista e o catálogo Commerce que ele possui, usando `me/businesses` e `/{business-id}/owned_product_catalogs`. É dependência direta de `catalog_management`; nenhum outro ativo do Business Manager é lido ou alterado.

**Por que não pedir permissões WhatsApp**

> O catálogo é conectado ao WhatsApp pelo próprio lojista no app WhatsApp Business (Ferramentas → Catálogo). A sincronização de itens usa apenas a Catalog API; o app não envia mensagens, não gerencia telefones/templates e não configura WABA via Cloud API, portanto não solicita `whatsapp_business_management` nem `whatsapp_business_messaging`.

---

## 6.Roteiro de gravação (um vídeo por permissão)

Regras: 1080p+, sem áudio, cursor visível/ampliado, usar mouse (não teclado), interface em inglês ou com legenda explicando os botões, conta real do lojista (não fake), mostrar login completo e a tela de concessão.

**Vídeo A — `catalog_management`**

1. Abrir `https://vitrine.meellcriativa.workers.dev/painel/whatsapp` na loja de demonstração (mostrar o nome da loja).
2. Clicar em **Autorizar e conectar**; mostrar a tela do Facebook e marcar/aceitar `catalog_management` e `business_management` na conta do lojista.
3. Voltar ao painel: mostrar “Conectado”, nome do catálogo e a quantidade de produtos sincronizados.
4. No painel de produtos, editar o preço/título de um produto de demonstração e salvar.
5. Voltar a WhatsApp → **Sincronizar agora**; mostrar o log com itens atualizados e `0` falhas.
6. Mostrar o mesmo produto no catálogo do WhatsApp Business (Ferramentas → Catálogo) com o dado alterado.
7. Excluir um produto de teste e rodar a sincronização: mostrar que o item também sai do catálogo Meta (a correção de DELETE).
8. Clicar em **Desconectar**: mostrar aviso de que os itens publicados permanecem no catálogo e que o token local foi apagado.

**Vídeo B — `business_management`**

1. Repetir login/concessão (mostrar as duas permissões solicitadas).
2. No painel, mostrar o nome do negócio e do catálogo Commerce exibidos após a autorização.
3. Explicar com legenda: “O app apenas localiza o catálogo que o lojista possui; nenhum outro ativo do negócio é alterado.”
4. Mostrar que trocar de loja na conta exige uma nova autorização (isolamento por loja).

**Vídeo C — exclusão de dados (se exigido)**

1. Abrir `/exclusao-de-dados`.
2. Mostrar o passo de desconectar a integração e o e-mail de solicitação.
3. Mostrar, na conta Facebook, Configurações → Apps e sites → remover app → **Enviar solicitação**.

---

## 7.Instruções para o revisor (texto pronto)

> Acesse `https://vitrine.meellcriativa.workers.dev/auth` com `reviewer@vitrinecriativa.example` / senha `<definir no painel>`. A loja de demonstração já possui produtos. No menu lateral, abra **WhatsApp**, informe o número de demonstração e clique em **Autorizar e conectar**. Use sua própria conta Facebook (ela não precisa ser administradora do app após a aprovação) e autorize as permissões solicitadas. Volte ao painel e clique em **Sincronizar agora**. Em **Produtos**, altere o nome de um item e sincronize novamente para ver a atualização no catálogo. Para testar a revogação, use **Desconectar**.

> Se a conta de revisão não tiver um catálogo Commerce, crie um em Commerce Manager antes: o painel exibe o erro “Nenhum catálogo encontrado. Crie um catálogo no Commerce Manager primeiro.”

---

## 8.Exclusão de dados — estado real

- Implementado: páginas `/privacidade` e `/exclusao-de-dados` (pt/en/es), com controladora, finalidades, compartilhamentos (Supabase, Cloudflare, Meta, ViaCEP, Melhor Envio, Mercado Pago/PayPal, Brevo), retenção, direitos, contato e passos de exclusão.
- Implementado: `meta-disconnect` revoga o token na Meta (best-effort) e apaga o token local; itens já publicados continuam na conta Meta do lojista e devem ser removidos lá se ele quiser.
- **Não implementado**: callback HTTP `POST` de exclusão do Meta. A documentação oficial diz que informar na política de privacidade como solicitar a exclusão é obrigatório; o callback é opcional. Se o App Dashboard exigir URL, o próximo passo é criar uma função que valide o `signed_request` com `APP_SECRET` e apague os dados ligados ao `facebook_user_id` — não preencher URL fictícia.

---

## 9.Critério para considerar “liberado”

A integração **só** poderá ser considerada liberada quando:

1. SQL, funções e worker estiverem em produção;
2. Business Verification e Advanced Access estiverem aprovados;
3. um teste real com conta Facebook externa, **sem papel no app e pertencente a outro business**, concluir OAuth → sync → visualização no catálogo do WhatsApp;
4. nenhuma conexão existente tiver sido interrompida durante o processo.

Enquanto isso, o bloqueio observado pela cliente continua sendo externo (modo do app), e a orientação operacional continua sendo aguardar o review — sem adicionar testers e sem reaproveitar tokens.
