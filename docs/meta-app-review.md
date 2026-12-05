# Vitrine Criativa — prontidão para App Review / Live (Meta)

Data: 01/12/2026. **Etapa 19 — CONCLUÍDA COM RESSALVAS.** As cinco funções Meta v2, o painel e as três páginas legais estão publicados e validados em homologação. A seção 15 distingue os testes no ambiente publicado, os testes controlados e o que depende de autorização real da Meta. A etapa de produção não foi iniciada.

Este documento descreve fielmente a implementação atual do repositório, separa o que já existe em código do que depende de decisão da proprietária ou da Meta e registra o que deve ser enviado no App Review. Nenhuma conta de cliente foi adicionada como tester, nenhum token pessoal do administrador foi reutilizado e nenhuma permissão foi acrescentada ao código nesta etapa.

**Legenda:**

- **[CÓDIGO]** — existe no repositório; não significa que esteja aplicado/publicado em produção.
- **[PENDENTE DE CONFIRMAÇÃO]** — depende de informação ou decisão da proprietária.
- **[PENDENTE DA META]** — depende de configuração no App Dashboard, Business Verification ou App Review.

---

## 1. Situação atual (bloqueio real)

- App Meta `1565187935655885`, business `1125237153552589`, Página `1471974265994654`, catálogo Commerce `1498539268792129`.
- O app está em **Development Mode** com apenas 1 administrador. Contas externas veem: “Aplicativo inativo: Este aplicativo não está acessível no momento…”.
- Em Development, o Facebook Login só pode pedir permissão para usuários com papel no app (Admin/Developer/Tester). Isso é regra da plataforma, não erro do código.
- Para qualquer lojista externo autorizar a própria conta, é preciso revisão/Advanced Access das permissões e a configuração correta do App Dashboard. **Não é suficiente** alternar o modo do app.
- **App Type atual: PENDENTE DE CONFIRMAÇÃO.** Não se deve afirmar que o app é Consumer ou Business sem conferir o App Dashboard.
- Business Verification e App Review continuam necessários. A “Access Verification de Tech Provider” foi aposentada em 09/10/2026 e não deve ser perseguida como substituto.

### O que NÃO fazer

- Não adicionar contas de clientes como Tester/Developer/Admin como solução de produção (decisão da proprietária). Se o App Review exigir uma conta para validação controlada, usar uma **conta de demonstração real da Vitrine Criativa**, criada para essa finalidade — nunca conta de cliente externa e nunca credenciais pessoais da proprietária do app Meta.
- Não usar o token do administrador para sincronizar lojas de terceiros.
- Não pedir `whatsapp_business_management` / `whatsapp_business_messaging` enquanto o app não gerencia WABA/telefone/templates nem envia mensagens via Cloud API. O catálogo conectado no app WhatsApp Business **não exige** Cloud API para receber itens.
- Não alternar Consumer → Live antes da aprovação: isso pode quebrar o login até para a equipe.
- Não preencher no App Dashboard URLs que não existam em produção, nem inventar App Type, `config_id`, permissões já aprovadas ou dados de configuração não confirmados.

---

## 2. Implementação atual em código (aguardando deploy autorizado)

| Arquivo | Estado real |
| --- | --- |
| `supabase/functions/_shared/meta-oauth.ts` **[CÓDIGO]** | `state` opaco assinado (usuário + loja + nonce + validade de 10 min), hash de uso único, redirect URI única e cifra de tokens em repouso com leitura compatível com tokens antigos em texto puro. |
| `meta-oauth-start/index.ts` **[CÓDIGO]** | Confere posse da loja; grava nonce no banco; não apaga conexão ativa se o lojista apenas reabrir a tela; falha fechado se o banco/RPC não estiver pronto. A URL do OAuth é montada com `client_id`, `redirect_uri`, `state`, `scope=catalog_management,business_management` e `response_type=code`, na API `v23.0` por padrão. |
| `meta-oauth-callback/index.ts` **[CÓDIGO]** | Aplica rate limit persistente **antes** de consumir o `state` (5 tentativas/10 min por usuário + loja + IP confiável da Cloudflare); consome o `state` uma vez via RPC atômica; troca o código por token de curta duração e depois por token de longa duração; valida dono da loja; impede que um catálogo Meta seja ligado a duas lojas; salva token cifrado; não loga token. Para localizar o catálogo, consulta `me?fields=id,name`, `me/businesses?fields=id,name` e `/{business-id}/owned_product_catalogs?fields=id,name`. |
| `_shared/meta-api.ts` **[CÓDIGO]** | `graphGetJson()` e `sendBatch()` enviam o token no header `Authorization: Bearer ...`. `checkBatchStatus()` usa o `handle` do lote na URL (não o token). `waitForBatch()` confirma o lote assíncrono e coleta erros por item. Também há helpers legados com token na URL, listados na seção 9. |
| `meta-sync-products/index.ts` **[CÓDIGO]** | Verifica posse da loja; trava de concorrência; renova token próximo do vencimento; aguarda o lote; propaga **CREATE/UPDATE/DELETE** via `items_batch`; grava `items_total`, `items_created`, `items_updated`, `items_deleted`, `items_failed` e detalhes de erro no log. DELETE é gerado para mapeamentos cujo produto não existe mais na loja. |
| `meta-sync-status/index.ts` **[CÓDIGO]** | Exige `catalog.user_id === auth.uid()` e devolve `mapping_stats` (sincronizados/pendentes/erros/excluídos). |
| `meta-disconnect/index.ts` **[CÓDIGO]** | Confere posse; tenta revogar o token na Meta antes de apagar o token local; **distingue** `revoked` / `failed` / `skipped`, grava o resultado e o instante em `remote_revocation_status` / `remote_revocation_attempted_at` e avisa no painel quando a revogação remota falhou (sem reter o token). Mantém os itens já publicados, conforme aviso da UI. |
| `src/lib/meta.ts` / `useMetaCatalog.ts` **[CÓDIGO]** | `completeOAuth` envia `{code, state}` (não `catalog_id`); cache invalidado pelo `catalog_id` devolvido pelo callback; hook `useMetaSyncStatus`. |
| `src/routes/painel.whatsapp.tsx` **[CÓDIGO]** | Callback one-shot; remove `code`/`state` da URL antes de usar; trata `?error=`; mostra número, catálogo, produtos sincronizados, última sincronização e histórico; traz aviso de que o app ainda está em desenvolvimento e links para `/privacidade` e `/exclusao-de-dados`. |
| `src/routes/privacidade.tsx`, `src/routes/exclusao-de-dados.tsx`, `src/routes/termos.tsx`, `src/components/LegalPage.tsx`, `src/i18n/namespaces/legal.ts` **[CÓDIGO]** | Páginas públicas de privacidade, termos de serviço e exclusão de dados em pt/en/es, com layout compartilhado responsivo e seletor de idioma. **Publicação em produção: PENDENTE DE CONFIRMAÇÃO.** |
| `supabase/migrations/20261128000000_meta_live_readiness.sql` + `supabase/fixes/blocos_meta_live/01-03` **[CÓDIGO]** | Tabela `meta_oauth_states`, RPC `consume_meta_oauth_state`, índice único de catálogo Meta ativo, RLS/grants sem token no navegador e trigger de dono da loja. **Aplicação em produção: PENDENTE.** |
| `supabase/migrations/20261130000000_meta_oauth_rate_limit.sql` + `blocos_meta_live/04_oauth_rate_limit.sql` **[CÓDIGO — aplicado em homologação]** | Tabela `meta_oauth_attempts` (RLS, sem acesso a anon/authenticated), RPC atômica `check_meta_oauth_rate_limit` com lock transacional por usuário/loja/IP e RPC `cleanup_meta_oauth_attempts`. **Aplicação em produção: PENDENTE.** |
| `supabase/migrations/20261130000100_meta_revocation_status.sql` + `blocos_meta_live/05_revocation_status.sql` **[CÓDIGO — aplicado em homologação]** | Colunas `remote_revocation_status` e `remote_revocation_attempted_at`. **Aplicação em produção: PENDENTE.** |
| `supabase/functions/_shared/meta-token-migrate.ts` **[CÓDIGO]** | Planejador puro e idempotente de recriptografia em lotes: só cifra tokens em texto puro, nunca reescreve `v1:`, verifica a descriptografia antes de aceitar e devolve apenas identificador/estado (nunca o token). **Não executado em massa** — homologação tem 0 conexões Meta. |

**O que a interface atual NÃO mostra:** nome do negócio, ID do negócio, lista de permissões concedidas, `config_id`, contador de itens excluídos, contador de itens com falha ou token. O histórico mostra os últimos 5 logs; em logs concluídos exibe apenas `{{created}} criados, {{updated}} atualizados`; em logs falhados exibe a primeira mensagem de erro. O toast de sincronização também mostra apenas criados/atualizados. Qualquer roteiro de revisão deve respeitar isso.

**Segredos:** nenhum novo. A assinatura do `state` usa `PAYMENT_STATE_SECRET` → `PAYMENT_TOKEN_ENCRYPTION_KEY` → `META_APP_SECRET` (nessa ordem, com separação de domínio por hash). A cifra dos tokens usa `PAYMENT_TOKEN_ENCRYPTION_KEY` → `META_APP_SECRET`. Todos já existem nos dois projetos.

---

## 3. Ordem de aplicação (somente após autorização explícita)

1. Aplicar os três blocos em `supabase/fixes/blocos_meta_live/` no SQL Editor de **produção** (e, se desejar paridade, homologação). O bloco 2 traz consulta de conferência de duplicatas.
2. Publicar as funções: `meta-oauth-start`, `meta-oauth-callback`, `meta-sync-products`, `meta-sync-status`, `meta-disconnect` (`--no-verify-jwt`, como o histórico), sem alterar secrets.
3. Fazer build e deploy do worker. Confirmar em produção que `/privacidade`, `/exclusao-de-dados` e `/termos` respondem. A rota `/termos` já está implementada localmente; ainda depende desse deploy e da validação em produção antes de preencher a URL correspondente no App Dashboard.
4. Validar com a **conexão já existente** da loja `meell-criativa`: status carrega, sincronização manual funciona, token antigo em texto puro continua legível e é regravado cifrado somente na renovação/reautorização.
5. Somente então, no painel da Meta: confirmar App Type, completar Business Verification, preencher App Details/Display Name/App Verification Details/Data Use Checkup e enviar App Review pedindo Advanced Access.
6. Após aprovação, testar com uma conta Facebook **sem qualquer papel no app**, pertencente a um business diferente, usando o fluxo real do painel.

> Enquanto os passos 1–3 não forem feitos, o OAuth novo **falha fechado** com mensagem de “proteção ainda não aplicada” — não há risco de aceitar `state` inseguro.

---

## 4. Checklist no App Dashboard

### 4.1 Settings → Basic

- [ ] **App Type** — **PENDENTE DE CONFIRMAÇÃO**: conferir se está registrado como Consumer ou Business antes de qualquer decisão de Live/Advanced Access.
- [ ] **Display Name** — **PENDENTE DE CONFIRMAÇÃO**: conferir/preencher o nome que aparecerá na tela de concessão. Usar “Vitrine Criativa” somente se esse for o nome oficial confirmado no painel.
- [ ] **App Verification Details** — **PENDENTE DE CONFIRMAÇÃO**: preencher os dados de verificação exigidos pelo painel (contato, descrição, categoria, finalidade, domínios e demais campos exigidos). Não copiar valores deste documento como se já estivessem cadastrados.
- [ ] App conectado ao business `1125237153552589` com **Business Verification concluída** — **PENDENTE DA META / PENDENTE DE CONFIRMAÇÃO**.
- [ ] **App Purpose = Clients** (o app atende lojistas que não são donos do app) — **PENDENTE DE CONFIRMAÇÃO**.
- [ ] Categoria, contato primário, ícone 1024×1024 e domínios válidos (sem `localhost`) — **PENDENTE DE CONFIRMAÇÃO**.
- [ ] **Privacy Policy URL**: `https://vitrine.meellcriativa.workers.dev/privacidade` — rota existe em código; publicação em produção **PENDENTE DE CONFIRMAÇÃO**.
- [ ] **Terms of Service URL**: `https://vitrine.meellcriativa.workers.dev/termos` — rota `/termos` implementada localmente em pt/en/es; **publicação e validação em produção PENDENTES**. Não preencher o campo da Meta antes do deploy; é obrigatória para modo Live.
- [ ] **User Data Deletion Instructions URL**: `https://vitrine.meellcriativa.workers.dev/exclusao-de-dados` — rota existe em código; publicação em produção **PENDENTE DE CONFIRMAÇÃO**. Ver detalhes na seção 8.
- [ ] **Valid OAuth Redirect URIs**: cadastrar exatamente `https://vitrine.meellcriativa.workers.dev/painel/whatsapp`.
- [ ] Domínio verificado: `vitrine.meellcriativa.workers.dev` — **PENDENTE DE CONFIRMAÇÃO** no painel.

### 4.2 Login da Meta / Facebook Login for Business

- **[CÓDIGO]** A implementação atual usa o OAuth Dialog manual: `https://www.facebook.com/v23.0/dialog/oauth` com `client_id`, `redirect_uri`, `state`, `scope=catalog_management,business_management` e `response_type=code`.
- **[CÓDIGO]** Não há SDK de Login for Business, não há `config_id`, não há solicitação explícita de `public_profile` e não há token de system user.
- **PENDENTE DE CONFIRMAÇÃO**: conferir no App Dashboard se o App Type é Business/Facebook Login for Business e se a Meta exige, para esse tipo de app, `config_id` e/ou Advanced Access em `public_profile` antes do Live. A documentação oficial recomenda `config_id` no Login for Business, enquanto o fluxo manual com `scope` permanece aceito; isto **não** autoriza alterar o OAuth nesta etapa.
- **PENDENTE DE CONFIRMAÇÃO**: se a decisão futura for migrar para Login for Business, o `config_id` e as permissões adicionais devem ser avaliados em etapa separada, com deploy e testes próprios.
- PKCE não foi adotado: o fluxo atual não é OIDC e a documentação oficial marca OIDC/PKCE como “still in testing”.

### 4.3 App Review → Permissions

- [ ] `catalog_management` — **Advanced Access**. Uso real: criar, atualizar e excluir itens do catálogo Commerce conectado ao WhatsApp, com título, descrição, preço, disponibilidade, imagem e link da vitrine. É dependência direta de `business_management` conforme a documentação da Meta. É necessária pelo menos 1 chamada bem-sucedida nos últimos 30 dias com a conta de demonstração, após o deploy autorizado. **Aprovação: PENDENTE DA META.**
- [ ] `business_management` — **Advanced Access**. Uso real: localizar os businesses do lojista e os catálogos que ele possui (`me/businesses` e `/{business-id}/owned_product_catalogs`), sem alterar outros ativos do negócio. **Aprovação: PENDENTE DA META.**
- [ ] **PENDENTE DE CONFIRMAÇÃO / PENDENTE DA META**: o painel pode listar `pages_show_list` e/ou `pages_read_engagement` como dependências de `business_management`. O fluxo atual **não** lista Páginas. Não acrescentar essas permissões ao código sem decisão explícita; se o App Review exigir, registrar a justificativa compatível ou ajustar em etapa separada.
- [ ] **PENDENTE DE CONFIRMAÇÃO**: se `public_profile` for exigido pelo tipo de Login, tratar como decisão separada; não adicionar ao código agora.
- [ ] Conta de teste para verificação: usar conta de demonstração real da Vitrine, sem papel de administrador no app após a aprovação. Revisores da Meta usam as próprias contas de teste; não fornecer a eles credenciais pessoais da proprietária do app Meta.

### 4.4 App Review → Data Use / Data Protection

- [ ] **Data Use Checkup** — **PENDENTE DE CONFIRMAÇÃO**: preencher categorias de dados (identificador do usuário Meta, business, catálogo, nome, número informado, token e validade), finalidade, compartilhamento (Supabase, Cloudflare, Meta e demais processadores listados na política) e retenção, usando a política pública como fonte.
- [ ] **Advanced Access** — **PENDENTE DA META**: depende de Business Verification, justificativa por permissão, plano de teste com passos, gravação de tela e pelo menos 1 chamada API bem-sucedida por permissão nos últimos 30 dias.
- [ ] Plano de teste e vídeos — **PENDENTE DE CONFIRMAÇÃO**: precisam ser gravados com a conta de demonstração real depois do deploy autorizado (seção 6).
- [ ] Limites de submissão: no máximo **3 solicitações em andamento**, **15 por período de 30 dias por desenvolvedor** e **30 por período de 30 dias por business portfolio**. Planejar uma submissão completa, não varias parciais.
- [ ] **Nenhuma aprovação deve ser considerada concluída sem evidência no App Dashboard.** Status atual: **PENDENTE DA META**.

---

## 5. Justificativas sugeridas (copiar no App Review)

**`catalog_management`**

> A Vitrine Criativa permite que cada lojista sincronize os produtos do próprio catálogo com um catálogo Meta conectado ao WhatsApp Business. Com a permissão, o lojista autoriza a criação, atualização e exclusão de itens do catálogo que ele administra. O app envia título, descrição, preço, disponibilidade, imagem e link público do produto da vitrine; o lojista controla a conexão e pode desconectá-la a qualquer momento.

**`business_management`**

> Necessária para localizar o negócio do lojista e o catálogo Commerce que ele possui, usando `me/businesses` e `/{business-id}/owned_product_catalogs`. É dependência direta de `catalog_management`; nenhum outro ativo do Business Manager é lido ou alterado. O painel exibe o nome do catálogo quando a Meta o devolve, mas não exibe o nome do negócio.

**Por que não pedir permissões WhatsApp**

> O catálogo é conectado ao WhatsApp pelo próprio lojista no app WhatsApp Business (Ferramentas → Catálogo). A sincronização de itens usa apenas a Catalog API; o app não envia mensagens, não gerencia telefones/templates e não configura WABA via Cloud API, portanto não solicita `whatsapp_business_management` nem `whatsapp_business_messaging`.

---

## 6. Roteiro de gravação (um vídeo por permissão)

**Regras gerais:** gravar somente após SQL/funções/worker em produção, com conta de demonstração real da Vitrine e catálogo Commerce existente. 1080p+, sem áudio, cursor visível/ampliado, usar mouse (não teclado), interface em inglês ou com legenda explicando os botões. Mostrar login completo e a tela de concessão. **Não usar credenciais pessoais da proprietária do app Meta.** Aguardar a propagação da Meta antes de afirmar que o item apareceu ou desapareceu no app WhatsApp Business.

**Resultados que podem ser mostrados com fidelidade:**

- **[CÓDIGO]** A função de sincronização responde com `items_total`, `items_created`, `items_updated`, `items_deleted` e `items_failed`, e grava esses valores no log interno.
- **[CÓDIGO]** A interface mostra, no toast e no histórico, apenas `criados` e `atualizados`; falhas aparecem como mensagem de erro, e itens excluídos/falhas **não** têm contador visível. O vídeo não deve prometer contadores que a tela não apresenta.

### Vídeo A — `catalog_management` (CREATE, UPDATE e DELETE)

1. Abrir `https://vitrine.meellcriativa.workers.dev/painel/whatsapp` na loja de demonstração. Mostrar o número informado, o botão **Autorizar e conectar**, o aviso de desenvolvimento se ainda aparecer e os links para privacidade/exclusão.
2. Clicar em **Autorizar e conectar**; mostrar a tela do Facebook e a concessão de `catalog_management` e `business_management` na conta de demonstração.
3. Voltar ao painel: mostrar **Conectado**, **Integração ativa**, **Número**, **Catálogo** (se a Meta devolver o nome), **Produtos sincronizados** (quando houver) e **Última sincronização**. Não mostrar/prometer nome do negócio.
4. **CREATE:** em **Produtos**, cadastrar um produto de demonstração com imagem, preço e disponibilidade. Voltar a WhatsApp → **Sincronizar agora**. Mostrar o toast/histórico com itens criados e o item no catálogo (Commerce Manager ou app WhatsApp Business, após propagação).
5. **UPDATE:** alterar título e/ou preço desse produto, salvar, sincronizar novamente. Mostrar o histórico com itens atualizados e o dado alterado no catálogo.
6. **DELETE:** excluir o produto de demonstração da loja, sincronizar e mostrar que o item saiu do catálogo Meta. Se quiser evidenciar o número de exclusões, usar a resposta/log da função; não atribuir à interface um contador que ela não exibe.
7. Clicar em **Desconectar**: mostrar a confirmação de que a autorização será removida, mas os produtos já sincronizados serão mantidos no catálogo, conforme o texto atual da tela.

### Vídeo B — `business_management`

1. Repetir login/concessão (mostrar as permissões solicitadas).
2. Mostrar que o painel exibe **Catálogo** quando a Meta devolve o nome; explicar por legenda que o app localiza o catálogo pertencente ao negócio por `me/businesses` e `/{business-id}/owned_product_catalogs`. Não prometer exibição de nome/ID do negócio na interface.
3. Mostrar o erro amigável caso a conta não tenha catálogo: “Nenhum catálogo encontrado. Crie um catálogo no Commerce Manager primeiro.” Para o vídeo, criar o catálogo antes da gravação.
4. Se houver segunda loja de demonstração, mostrar que trocar de loja exige nova autorização (isolamento por loja). **PENDENTE DE CONFIRMAÇÃO** se essa loja existirá para a gravação.

### Vídeo C — exclusão de dados (se exigido)

1. Abrir `https://vitrine.meellcriativa.workers.dev/exclusao-de-dados` após a publicação em produção.
2. Mostrar as instruções: desconectar a integração no painel, enviar e-mail para o contato indicado na página e remover o app em Configurações → Apps e sites → **Enviar solicitação**.
3. Não mostrar callback, pois não foi implementado nesta etapa.

---

## 7. Instruções para o revisor (texto a preencher)

**PENDENTE DE CONFIRMAÇÃO:** o texto abaixo só deve ser enviado quando existir uma conta de demonstração real da Vitrine Criativa. Preencher no campo próprio do App Review; nunca anotar senha, token, cookie ou sessão da proprietária do app Meta neste documento.

> Acesse `https://vitrine.meellcriativa.workers.dev/auth` com as credenciais da **conta de demonstração da Vitrine Criativa** fornecidas separadamente no campo de credenciais do App Review. A loja de demonstração já possui produtos. No menu lateral, abra **WhatsApp**, informe o número de demonstração vinculado ao catálogo e clique em **Autorizar e conectar**. Use a conta Facebook de demonstração (sem papel de administrador no app após a aprovação) e autorize as permissões solicitadas. Volte ao painel e clique em **Sincronizar agora**. Em **Produtos**, crie, altere e exclua um item de demonstração, sincronizando após cada ação, para ver CREATE/UPDATE/DELETE no catálogo. Para testar a revogação, use **Desconectar**.

> Se a conta de revisão não tiver um catálogo Commerce, crie um em Commerce Manager antes: o painel exibe o erro “Nenhum catálogo encontrado. Crie um catálogo no Commerce Manager primeiro.”

---

## 8. Exclusão de dados — estado real e opção escolhida

- **Diferença entre as opções da Meta:**
  - **User Data Deletion Instructions URL:** página pública que explica ao usuário como solicitar a exclusão (etapas, contato e prazo). A Meta não envia uma requisição automática para essa URL; o revisor a visita como parte da análise.
  - **User Data Deletion Callback URL:** endpoint que a Meta chama com um `signed_request` quando o usuário exclui o app. Exige validação da assinatura com o segredo do app e um fluxo automático de exclusão. **Não implementado nesta etapa.**
- **Opção registrada neste documento:** usar `/exclusao-de-dados` como **Instructions URL**, não como callback.
- **[CÓDIGO]** `/privacidade` e `/exclusao-de-dados` existem em pt/en/es, com controladora, finalidades, compartilhamentos (Supabase, Cloudflare, Meta, ViaCEP, Melhor Envio, Mercado Pago/PayPal, Brevo), retenção, direitos, contato e passos de exclusão. Publicação em produção: **PENDENTE DE CONFIRMAÇÃO**.
- **[CÓDIGO]** `meta-disconnect` revoga o token na Meta (best-effort) e apaga o token local; itens já publicados continuam na conta Meta do lojista e devem ser removidos lá se ele quiser.
- **Não implementado:** callback HTTP `POST` de exclusão do Meta. Se o App Dashboard exigir callback, será necessária decisão/etapa separada para criar a função, validar o `signed_request` com `APP_SECRET` e apagar os dados ligados ao `facebook_user_id`. **Não preencher URL fictícia.**

---

## 9. Segurança — tokens na URL e helpers revisados

- **[CÓDIGO — todos os caminhos]** `graphGetJson()` e `sendBatch()` enviam o token de acesso no header `Authorization: Bearer ...`; o token de acesso não é colocado na URL da aplicação.
- **[CÓDIGO — corrigido na Etapa 16]** a troca de código, a obtenção/renovação de token de longa duração e os dois helpers legados agora usam `buildMetaTokenRequest()` (`_shared/meta-token-request.ts`): `POST` form-urlencoded com `client_secret`/token no corpo, nunca na query string. `refreshLongLivedToken()` também valida `res.ok`, erro da API, tipo do token e `expires_in` antes de qualquer gravação.
- **[CÓDIGO]** `code` e `state` retornam na URL do navegador após o consentimento; `painel.whatsapp.tsx` remove ambos com `history.replaceState` antes de qualquer chamada, e o `state` é de uso único.
- **[CÓDIGO]** `checkBatchStatus()` inclui apenas o `handle` do lote na URL; o token continua no header.
- **[CÓDIGO — Etapa 16]** `meta-oauth-start` valida o `phone_number` também no servidor (`/^\+\d{12,15}$/`), além da validação do painel.

---

## 10. Critério para considerar “liberado”

A integração **só** poderá ser considerada liberada quando:

1. SQL, funções e worker estiverem em produção, com `/privacidade`, `/exclusao-de-dados` e `/termos` publicados;
2. Business Verification, App Type, Display Name, App Verification Details, Data Use Checkup e Advanced Access estiverem corretamente configurados e aprovados, com evidência no App Dashboard;
3. um teste real com conta Facebook externa, **sem papel no app e pertencente a outro business**, concluir OAuth → sync → CREATE/UPDATE/DELETE → visualização no catálogo do WhatsApp;
4. nenhuma conexão existente tiver sido interrompida durante o processo;
5. nenhuma credencial pessoal da proprietária do app Meta tiver sido usada ou compartilhada.

Enquanto isso, o bloqueio observado pela cliente continua sendo externo (modo do app/falta de aprovação), e a orientação operacional continua sendo aguardar o review — sem adicionar testers, sem reaproveitar tokens e sem driblar as regras da Meta.

---

## 11. Termos de Serviço — implementação local e pendências jurídicas

- **[CÓDIGO]** Rota pública `/termos` criada em `src/routes/termos.tsx`, sem exigência de login, com título e descrição próprios.
- **[CÓDIGO]** Os 13 tópicos exigidos foram escritos em português, inglês e espanhol em `src/i18n/namespaces/legal.ts`: identificação da plataforma, cadastro/uso, lojistas, compradores, produtos físicos e digitais, pagamentos e integrações, entregas/envio, privacidade, propriedade intelectual, suspensão/encerramento, limitação de responsabilidade, alterações e contato/suporte.
- **[CÓDIGO]** O layout é o mesmo de `/privacidade` e `/exclusao-de-dados` (`LegalPage`), com seletor de idioma e estrutura responsiva. A página de termos inclui links para `/privacidade` e `/exclusao-de-dados`.
- **[CÓDIGO]** Nenhum CNPJ, razão social, endereço empresarial, representante legal, foro ou prazo de reembolso foi inventado.
- **Publicação e validação em produção: PENDENTE DE CONFIRMAÇÃO.** O deploy do worker não foi executado nesta etapa.

### Informações jurídicas PENDENTES DE CONFIRMAÇÃO

- Razão social/nome jurídico completo da entidade contratual (hoje aparece apenas “Meell Criativa”, sem razão social confirmada).
- CNPJ e endereço empresarial, se a proprietária quiser exibi-los nos termos.
- Representante legal ou responsável jurídico, se exigido no documento.
- Legislação aplicável e foro, se a proprietária desejar incluir cláusula de lei/jurisdição.
- Existência de planos, assinaturas ou cobranças pelo uso da plataforma e, se houver, regras de faturamento/cancelamento.
- Regras detalhadas de reembolso, troca e devolução — inclusive quem responde por cada caso e em que prazo.
- Canais de suporte além do e-mail `vitrinecriativameell@gmail.com` e eventuais prazos de atendimento.
- Data de vigência distinta da data de atualização, se aplicável.

Até que essas confirmações existam, os termos publicados devem permanecer apenas com as informações já confirmadas e não devem ser usados para afirmar garantias, obrigações ou dados jurídicos não validados.

---

## 12. Etapa 4 — prontidão técnica das páginas legais (auditoria local, sem deploy)

### 12.1 Situação de cada página

| Página | Rota | Acesso | Título / descrição | Idiomas | Links |
|---|---|---|---|---|---|
| Política de Privacidade | `/privacidade` | pública, sem `loader`, `beforeLoad` ou guarda de login | próprios, em `head()` | pt / en / es | início, seletor de idioma e exclusão de dados |
| Exclusão de dados | `/exclusao-de-dados` | pública, sem `loader`, `beforeLoad` ou guarda de login | próprios, em `head()` | pt / en / es | início, seletor de idioma e botão `mailto:` |
| Termos de Serviço | `/termos` | pública, sem `loader`, `beforeLoad` ou guarda de login | próprios, em `head()` | pt / en / es | início, seletor de idioma, privacidade e exclusão de dados |

### 12.2 Verificações técnicas já conferidas no repositório

- **[CÓDIGO]** As três rotas são filhas diretas da rota raiz em `src/routeTree.gen.ts`; a raiz só resolve o cookie de idioma e não exige autenticação.
- **[CÓDIGO]** Nenhuma das rotas nem o `LegalPage` importa Supabase, cliente de dados, `fetch`, `useQuery`, `useSession` ou localStorage/sessionStorage. O seletor de idioma usa apenas o cookie `vitrine_locale`.
- **[CÓDIGO]** Metadados: cada rota define `title` e `description` próprios; os tags Open Graph/Twitter ficam na raiz (`og:url` genérico do site, sem apontar para páginas inexistentes).
- **[CÓDIGO]** Os textos das três páginas existem em pt/en/es; o TypeScript valida as chaves dos três idiomas no `defineNamespace`.
- **[CÓDIGO]** Links internos apontam para rotas registradas (`/`, `/privacidade`, `/exclusao-de-dados`); o contato legal é o e-mail já usado nas páginas existentes.
- **[CÓDIGO]** Layout compartilhado `mx-auto max-w-3xl px-6 py-12`, com `LanguageSelector` e semântica `main`/`h1`/`h2`.
- **[CÓDIGO]** O build gera os chunks das três rotas e o manifesto `_tanstack-start-manifest` as lista como rotas do worker (`preset: cloudflare-module`). Isso confirma que o roteamento está pronto para ser servido após o deploy; **não substitui o teste HTTP em produção**.
- **[TESTE]** `tests/legal-public-readiness.test.ts` cobre registro das rotas, ausência de autenticação/dados privados, metadados, links, layout e URLs documentadas.
- **[PRÉVIA LOCAL — 29/11, sem deploy]** `wrangler dev --local` sobre o `.output` (`preset: cloudflare-module`): as três rotas responderam **HTTP 200 com HTML renderizado**, `<title>`/`<description>` corretos, sem redirecionamento para `/auth`. Os chunks das rotas e os assets estáticos (`/sw.js`, favicons, `og-image.jpg`, CSS) também responderam 200.
- **[NAVEGADOR LOCAL — 29/11]** console sem erros nas três páginas; o seletor aplicou pt → en → es com `<h1>`, `<html lang>` e cookie `vitrine_locale` coerentes.
- **[CORREÇÃO — Etapa 5]** a observação acima, de que o SSR vinha em pt-BR mesmo com cookie, era **falso positivo do teste**: `Invoke-WebRequest` do PowerShell não enviou o header `Cookie`. Com `curl.exe` e header explícito, o HTML inicial já sai no idioma do cookie nas três rotas (`en-US`/`es-ES`/`pt-BR`), com `<h1>` traduzido. Ver detalhes na Seção 13.

### 12.3 Checklist de validação depois do deploy (NÃO executar nesta etapa)

1. Requisitar as três URLs em produção e confirmar **HTTP 200 com HTML renderizado** (sem redirecionamento para `/auth`, sem 404 e sem página de erro).
2. Conferir no HTML o `<title>` e a `description` esperados de cada página e o `<html lang>` coerente com o idioma escolhido.
3. Abrir em **aba/janela anônima, sem cookies e sem login** e confirmar que todo o conteúdo aparece.
4. Usar o seletor de idioma nas três páginas e conferir pt → en → es, sem aviso de hidratação no console; conferir também se o HTML do SSR já traz o idioma do cookie (confirmado na prévia local com `curl`), inclusive após recarregar com o cookie já salvo.
5. Clicar em todos os links internos (início, privacidade, exclusão, termos quando aplicável) e no `mailto:` da página de exclusão.
6. Verificar o console do navegador: nenhum erro de JavaScript, nenhum chunk 404, nenhuma dependência ausente; confirmar que `/sw.js`, favicons e `og-image.jpg` respondem 200.
7. Conferir responsividade em largura de celular (~375 px) e desktop: texto legível, seletor de idioma acessível e nenhum horizontal scroll.
8. Só após os itens 1–7, preencher no App Dashboard as três URLs absolutas e registrar a evidência (data/hora e resultado) neste documento.
9. Gravar o vídeo/fluxo do revisor usando as páginas publicadas e, se aplicável, validar com conta Facebook externa sem papel no app — sem adicionar testers e sem reutilizar token administrador.

As pendências jurídicas continuam relacionadas na Seção 11; nenhuma delas foi resolvida ou inventada nesta etapa.

---

## 13. Etapa 5 — revisão final (sem deploy, SQL, secrets, Meta ou commit)

### 13.1 Revisão jurídica

- As 22 ocorrências de `PENDENTE DE CONFIRMAÇÃO` estão **somente neste documento**; nenhuma aparece no texto visível das três páginas (`src/i18n/namespaces/legal.ts`).
- As páginas seguem com apenas informações já confirmadas: controladora “Meell Criativa”, e-mail `vitrinecriativameell@gmail.com`, finalidades, processadores, retenção, direitos e 13 tópicos de termos. **Nenhum** CNPJ, razão social completa, endereço, representante, foro, regra de reembolso ou data de vigência foi inventado.
- A lista exata do que depende da proprietária está no item “Informações jurídicas PENDENTES DE CONFIRMAÇÃO” da Seção 11 (8 itens).

### 13.2 Idioma no SSR — investigação e correção

- **SSR correto:** com `curl.exe -H "Cookie: vitrine_locale=en|es"`, as três rotas devolvem `<html lang="en-US|es-ES">` e `<h1>` traduzido já no HTML inicial. O suposto problema da Etapa 4 era artefato do `Invoke-WebRequest` do PowerShell, que não enviava o header `Cookie`.
- **Problema real encontrado:** `readStoredLocale()` priorizava `localStorage` sobre o cookie. Quando os dois divergiam (ex.: cookie `es` e `localStorage` `pt-BR`), o HTML chegava em es e o efeito pós-hidratação voltava para pt-BR — “flash” de idioma e incoerência com o SSR, embora sem erro de hidratação (o primeiro render do cliente já vinha do cookie).
- **Correção aplicada:** `src/i18n/storage.ts` agora lê o cookie primeiro (mesma fonte do SSR) e usa `localStorage` apenas como fallback; `src/i18n/context.tsx` teve o comentário do efeito ajustado. `persistLocale()` continua gravando nas duas camadas, então o fluxo normal do seletor não muda.
- **Teste de regressão:** `tests/i18n.test.ts` agora cobre cookie `es` + `localStorage` `pt-BR` → idioma final `es`, e o fallback para `pt-BR` quando o cookie falta.
- **Metadados:** `<title>` e `description` das três rotas permanecem em português em todos os idiomas (padrão do projeto, idêntico ao das demais rotas). Não há divergência entre servidor e navegador; é uma observação não bloqueante, não um defeito de hidratação.

### 13.3 Segurança

- Nenhuma das três rotas exige login; seguem sem `loader`, `beforeLoad`, Supabase, `fetch` ou storage de sessão próprio.
- O único dado gravado é o cookie de preferência de idioma (`vitrine_locale`, `SameSite=Lax`), sem valor sensível. Nenhum token, segredo, e-mail de terceiro ou dado privado aparece no HTML das páginas.
- Não houve alteração em autenticação, banco, SQL, secrets, funções ou configuração da Meta.

### 13.4 Validação

- `npm test`: **697/697 passando** na Etapa 16 (inclui o teste de precedência do cookie sobre o `localStorage` e os testes de segurança OAuth adicionados nesta etapa).
- `npx tsc --noEmit`: limpo.
- ESLint nos arquivos modificados: **0 erros**; restam 2 warnings preexistentes de `react-refresh/only-export-components` em `src/i18n/context.tsx` (não relacionados a esta mudança).
- `npm run build`: limpo, com as três rotas no manifesto do worker.
- Prévia local `wrangler dev --local` (sem deploy): rotas 200, assets 200, console sem erros nem warnings; links, `mailto:`, layout `max-w-3xl`/`px-6` sem overflow horizontal e seletor de idioma funcionando nas três páginas.
- **[NAVEGADOR — após a correção]** com cookie `es` e `localStorage` `pt-BR`, a página permaneceu em es após a hidratação (`<h1>` "Términos de servicio", `<html lang="es-ES">`, seletor "Español"), sem warnings de hidratação. Ao escolher Português, cookie e `localStorage` passaram juntos para `pt-BR`.

### 13.5 Riscos restantes

- As três URLs ainda **não estão publicadas** em produção; `/termos` existe só em código até o deploy autorizado.
- Pendências jurídicas e de App Dashboard da Seção 11 seguem dependendo de decisão humana/Meta.
- `<title>`/`description` não acompanham o idioma escolhido (não bloqueante).

---

## 14. Etapa 18 — segurança OAuth, tokens legados, rate limit e App Review (30/11/2026)

Escopo executado **somente em homologação** (`ardpqimdllzbbdvwamkh`, via Management API com `project-ref` explícito; **nenhum** uso de `--linked`). Nenhuma operação em produção, nenhuma conexão real alterada, nenhum secret modificado, nenhum OAuth real executado e nenhuma conta de cliente usada como tester.

### 14.1 Auditoria de tokens legados em homologação

Consulta somente-leitura (`/database/query/read-only`) retornou: `meta_catalog_connections` = **0 linhas**; `v1:` = 0, texto puro = 0, vazio = 0. Ou seja, **não há tokens legados em homologação** e não havia o que recriptografar. As tabelas/RPCs da Etapa 15 estavam presentes (`meta_oauth_states`, índice único, `consume_meta_oauth_state`, `cleanup_meta_oauth_states`, trigger de dono e policy `meta_conn_owner_all`); `meta_sync_logs`, `meta_product_mapping` e `meta_oauth_states` também vazias.

**Não foi feita migração em massa.** A rotina `meta-token-migrate.ts` está preparada para ser executada em lotes, com `dryRun`/plano explícito, idempotente e com sucesso/falha por identificador; só cifra texto puro, pula `v1:`, não sobrescreve cifrado ilegível (para não destruir o único acesso) e verifica a descriptografia antes de aceitar. Nenhum token aparece em logs ou registros.

### 14.2 Rate limit persistente do OAuth

- Migration/bloco `04_oauth_rate_limit.sql` aplicados em homologação: `meta_oauth_attempts` por **usuário + loja + IP**, RLS sem acesso a anon/authenticated, RPC atômica `check_meta_oauth_rate_limit` com `pg_advisory_xact_lock` (serializa tentativas simultâneas) e janela deslizante configurável (padrão **5 tentativas / 10 min**), mais `cleanup_meta_oauth_attempts`.
- O callback chama a RPC **antes** de consumir o `state`, conta também as tentativas que falham depois e responde `429` genérico com `Retry-After` — sem revelar escopo bloqueado, IP ou contagem. Falha de schema devolve `503` com orientação de suporte.
- Só o IP injetado pela Cloudflare (`cf-connecting-ip`) é confiável; `X-Forwarded-For` é ignorado para evitar bucket escolhido pelo atacante. O IP é armazenado como hash com domínio separado, nunca em claro.
- **Teste real em homologação** com identificadores sintéticos: 5 chamadas permitidas, 6ª bloqueada com `retry_after_seconds=599`, contagem 5/5/5 por escopo, usuário diferente bloqueado pelo escopo de loja/IP, janela expirada liberou, limpeza removeu 100% dos registros de teste (`restantes=0`).

### 14.3 Revogação remota

`revokeMetaToken()` agora devolve `{ ok, status }` e não engole a falha; não loga a resposta da Meta (pode ecoar o token). `meta-disconnect` grava `revoked` / `failed` / `skipped` e o instante da tentativa, e o painel mostra aviso específico quando a revogação falha — orientando remover o app em Configurações → Apps e sites. Limpeza local e revogação remota são reportadas como resultados distintos. O painel também passou a explicar, em pt/en/es, para que servem `catalog_management` e `business_management` e como encerrar o acesso (útil para a justificativa do App Review).

### 14.4 Requisitos oficiais confirmados na pesquisa (30/11/2026)

Pesquisa pública, sem login/credenciais, em documentação oficial Meta/WhatsApp. Quando a fonte não afirma, o item está marcado como não confirmado em vez de presumido.

- **Development Mode:** só permite pedir permissões a usuários com papel no app; alternar para Live antes da aprovação não resolve e expõe dados criados em Development. Fontes: [App Modes](https://developers.facebook.com/documentation/development/build-and-test/app-modes), [App Roles](https://developers.facebook.com/documentation/development/build-and-test/app-roles), [Submission guide](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide).
- **Advanced Access:** necessário para lojistas sem papel no app; exige Business Verification, justificativa por permissão, vídeo por permissão e **pelo menos 1 chamada bem-sucedida por permissão nos 30 dias anteriores** ao envio. Limites: 3 submissões em andamento, 15/30 dias por desenvolvedor e 30/30 dias por business. Fontes: [App Review](https://developers.facebook.com/docs/apps/review/), [Conteúdo](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/content), [Data Handling](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/data-handling-questions).
- **Business Verification:** obrigatória para Advanced Access e para outros businesses concederem permissão. Feita no Business Manager/Security Center por Admin do business, com razão legal, endereço, telefone, site e confirmação por e-mail/telefone/SMS/WhatsApp/domínio; documentos oficiais aceitos incluem estatuto, registro/licença comercial, documento tributário governamental, extrato bancário comercial e conta de utilidade pública (somente endereço/telefone). Decisão em até 14 dias úteis. **Não confirmado:** elegibilidade atual do business `1125237153552589` nem quais documentos serão pedidos. Fontes: [Business Verification para apps](https://developers.facebook.com/documentation/development/release/business-verification), [Como verificar](https://www.facebook.com/business/help/2058515294227817), [Documentos oficiais](https://www.facebook.com/business/help/159334372093366).
- **App Purpose = Clients** é o valor documentado para app usado por pessoas sem papel no app; **não confirmado:** App Type atual nem exigência de `config_id` neste app específico. Fontes: [Basic Settings](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/basic-settings), [Login for Business](https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business).
- **OAuth:** HTTPS, `state` único, redirect com correspondência exata (`https://vitrine.meellcriativa.workers.dev/painel/whatsapp`), Strict Mode e segredo do app apenas no servidor. **Não confirmado:** valores já cadastrados no painel. Fontes: [Login Security](https://developers.facebook.com/documentation/facebook-login/security), [Redirect URIs](https://developers.facebook.com/documentation/facebook-login/guides/redirect-uris).
- **Revisor:** usa as próprias contas de teste; vídeo por permissão, 1080p+, sem áudio, cursor visível, login do estado deslogado até o uso real. Testers devem ser funcionários ou agir em nome do desenvolvedor — reforça a decisão de **não** usar contas de clientes. Fontes: [Submission guide](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide), [Screen Recordings](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings), [App Roles](https://developers.facebook.com/documentation/development/build-and-test/app-roles).
- **Privacidade/exclusão:** Privacy Policy e Terms of Service são exigidas para Live; para exclusão basta **instruções públicas** ou callback HTTPS com `signed_request` e JSON `{url, confirmation_code}`. A opção registrada aqui continua sendo a página de instruções `/exclusao-de-dados`; **não confirmado:** se o painel pedirá callback. Fontes: [Privacy Policy Expectations](https://developers.facebook.com/documentation/development/terms-and-policies/privacy-policy), [Data Deletion Callback](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/data-deletion-callback).
- **Tech Provider / WABA / Embedded Signup:** documentados para mensageria/onboarding da WhatsApp Business Platform; **não confirmado** como pré-requisito para catálogo conectado no app. A FAQ oficial diz que a conexão é feita no próprio app WhatsApp Business com Página associada e que atualizações refletem no WhatsApp Web em até 24h. Fontes: [Solution Providers](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview), [FAQ: connected catalogs](https://faq.whatsapp.com/1057141349534704?locale=en_US).

### 14.5 Validação da Etapa 18

- `npm test`: **720/720 passando** (11 testes novos em `tests/meta-etapa18.test.ts`: recriptografia idempotente/lotes/sem vazamento, janela e escopos do rate limit, hash do IP, presença/atomo/RPC do SQL, ordem de aplicação no callback, revogação remota, textos do painel e rotas legais).
- `npx tsc --noEmit`: limpo. ESLint nos arquivos alterados: **0 erros**. `npm run build`: limpo, com as três rotas legais no manifesto do worker.
- As cinco funções Meta seguem publicadas em homologação; nenhuma foi publicada em produção nesta etapa.
- **Não alterado:** migrations da Etapa 15, SQL de produção, secrets, conexão da `meell-criativa`, app Meta, Worker de produção, dados de clientes.
- **Pendências que continuam externas:** Business Verification, App Purpose/App Type, URLs legais publicadas e validadas em produção, App Review/Advanced Access e teste com conta externa sem papel no app. Nada disso foi feito ou simulado nesta etapa.

## 15. Validação final de homologação — 01/12/2026

Supabase `ardpqimdllzbbdvwamkh`: `meta-oauth-start`, `meta-oauth-callback`, `meta-disconnect`, `meta-sync-products` e `meta-sync-status` passaram de v1 a **v2 ACTIVE**. As cinco validam a sessão dentro da função e devolveram 401 sem usuário. Foram conferidos a tabela, RLS, RPCs e colunas da Etapa 18. A migration incremental `supabase/migrations/20261201000000_meta_validation.sql` foi aplicada exclusivamente nesse projeto.

| Controle | Evidência |
| --- | --- |
| Limite e consumo único | A função de início retornou o redirect do Worker de homologação. Para não enviar um código à Meta, consumimos o `state` da loja sintética pela RPC: uma linha no primeiro consumo, zero no segundo. Cinco chamadas ao callback passaram pelo limite e receberam 400 por `state` já utilizado. A sexta devolveu **429, `Retry-After: 597`**, com o cabeçalho acessível ao navegador. Em outra verificação da RPC, após vencer a janela de 600 s, seis tentativas concorrentes do mesmo usuário com lojas/IPs distintos tiveram exatamente cinco liberações. |
| Criptografia | Testes com WebCrypto e chaves de teste: recuperação do texto original, recusa de chave errada, leitura do formato legado e preservação de `v1:`. Não havia conexão nem token real em homologação para validar a chave contra um dado da Meta. |
| Revogação | Conforme a [documentação do Facebook Login](https://developers.facebook.com/documentation/facebook-login/guides/permissions/request-revoke), `DELETE /me/permissions` exige confirmação positiva da Graph. A autorização é por pessoa/app; a função verifica se outra loja ainda a usa antes de pedir a revogação. Respostas positivas, negativas, malformadas e falha de rede foram testadas localmente com transporte controlado. **Não foi revogada uma autorização real.** |
| Persistência da desconexão | A limpeza dos tokens, a atualização do catálogo e o log agora são transacionais. No endpoint publicado, ausência de token produziu `skipped`; um valor cifrado de teste ilegível produziu `failed` sem chamada externa. Repetir o pedido preservou o resultado e não duplicou o log. `revoked` foi gravado e relido pela RPC com entrada sintética para testar **só a persistência**. |
| Painel e páginas legais | O diálogo de desconexão estava no ramo da tela que não mostrava o botão. Em Chromium, no endereço público de homologação com sessão temporária, o diálogo abriu, os avisos de `failed`/`skipped` apareceram, e os textos sobre desenvolvimento e permissões ficaram visíveis. No Worker `vitrine-homolog` (`ed32572e-aab6-4df7-8231-97d937f85473`), `/privacidade`, `/exclusao-de-dados` e `/termos` passaram de 404 para 200 com HTML renderizado. |
| Logs | Removido o registro de objetos de erro e mensagens externas brutas nos fluxos Meta. Entre 02:35 e 03:20 UTC, a verificação de mensagens e URLs de **55 eventos de runtime e 52 de invocação** das cinco funções v2 não encontrou padrões de tokens, segredos ou marcadores dos testes. A conclusão é restrita a essa amostra. |
| Verificações locais | `npm test`: **721/721**. `tsc --noEmit`, ESLint dos arquivos alterados e `npm run build -- --mode homolog`: passaram. O ESLint global reportou 7.763 erros e 9 avisos fora da alteração, incluindo finais de linha. |

Somente as fixtures criadas para o teste foram removidas. Conferência final: zero contas/lojas da Etapa 19, conexões Meta, tentativas, states e logs de sincronização no ambiente de teste. Nenhum secret foi alterado.

**Gate externo:** falta uma autorização Meta de demonstração para testar o ciclo completo (concessão, token real, sincronização e revogação). Permanecem pendentes a Business Verification, a confirmação dos campos do app e o Advanced Access para `catalog_management` e `business_management`, com instruções e vídeos de revisão. A liberação para lojistas depende do teste com conta externa sem papel no app após aprovação. Nada foi enviado ao App Review. Produção não foi consultada nem modificada; sua etapa depende de autorização expressa.
