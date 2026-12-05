# Compatibilidade de URLs antigas — lote WebP 25

**Data da pesquisa técnica:** 2026-12-05

**Hostname das URLs antigas:** `wdcufpvlbisnqtvmbyso.supabase.co`
**Estado:** análise documental e probes somente leitura; nenhuma regra/configuração foi aplicada.

## O que a auditoria observou

- Os **19 URLs antigos** ainda respondem HTTP 200 com bytes e MIME originais; esse estado atual depende de os objetos originais continuarem no bucket.
- Os **19 novos URLs** respondem HTTP 200 `image/webp`, e o SHA-256 do corpo baixado bate com o upload registrado.
- Os **19 campos de referência registrados na migração** usam o path WebP. Uma varredura read-only dos campos de imagens conhecidos em produtos/configuração visual, banners, catálogos e snapshots de pedido encontrou **0 referências DB atuais** aos paths antigos.
- A pesquisa DB não enxerga links externos enviados, catálogos Meta/WhatsApp guardados fora da aplicação, posts, e-mails, indexação nem caches de terceiros. Portanto a dependência externa segue **desconhecida**, não “zero”.
- Cabeçalhos medidos: os objetos antigos retornam `Cache-Control: private, no-cache`; os novos retornam `public, max-age=31536000`. Isso descreve comportamento de cache atual, não cria um redirect nem garante que todos os navegadores/crawlers atualizem.

## Avaliação das alternativas

| Alternativa | Compatível com o URL antigo exato? | Conclusão |
|---|---|---|
| Supabase redirect/alias por chave apagada | Não demonstrado | O endpoint público documentado resolve o path para um objeto. A documentação não descreve um cadastro de aliases/redirect por objeto. Não presumir que o Supabase redirecionará um objeto ausente. |
| Redirect Rule/Bulk Redirect no Cloudflare | Não | Cloudflare exige que o domínio de origem seja uma zona/DNS sob controle e proxied. A Vitrine não controla `supabase.co`; a requisição ao hostname Supabase nunca chega a uma regra do domínio da loja. |
| Cloudflare Worker/proxy em domínio da Vitrine | Não para links já distribuídos; sim para novos aliases | Pode atender um novo host/caminho da Vitrine e buscar um WebP por um mapa controlado. Só intercepta URLs desse próprio host; não captura o hostname antigo da Supabase. Introduz egress, teste de MIME/CORS/range, caching e purga próprios. |
| Custom Domain/Vanity Subdomain do Supabase | Não como redirect do hostname antigo | O add-on serve APIs/Storage em domínio adicional; o domínio padrão `<project-ref>.supabase.co` continua ativo e intercambiável. Isso fornece uma nova origem controlada para links novos, não muda as URLs antigas nem configura alias por object key. Add-on de domínio próprio é pago. |
| CDN/Smart CDN/cache do Supabase | Não como preservação permanente | CDN acelera/serve cópias temporárias. Smart CDN invalida objetos atualizados/removidos (propagação documentada até 60 s); cache do navegador/terceiros é independente. Cache hit não é promessa de redirect ou restauração futura. |
| Deixar um WebP nos paths antigos e apagar o original | Mantém o hostname/path, não o objeto original | Implicaria overwrite/reformatação do objeto, conteúdo diferente do backup, extensão antiga com MIME WebP e risco de compatibilidade/cache. Não é a estratégia aprovada e não foi testada em Supabase/ImgProxy isolado. |

## Veredito

**Não existe, nas opções documentadas avaliadas, uma solução comprovada para preservar a resposta do mesmo URL `supabase.co/.../<arquivo.png|jpg>` após retirar o respectivo object do bucket.** Uma regra em domínio próprio só funciona depois que quem publica o link muda para esse domínio; ela não redireciona URLs passadas no domínio controlado pelo Supabase.

Assim, remover o object antigo torna esse URL potencialmente 404 após invalidação/expiração da cache. Para manter os links antigos funcionando, mantenha os originais. Para remover depois, será necessária autorização expressa aceitando a quebra dos URLs antigos, ou uma migração de conteúdo por overwrite no mesmo path (risco alto, não recomendado e ainda não validado).

## Fontes

- Supabase — [Custom Domains](https://supabase.com/docs/guides/platform/custom-domains): domínio próprio CNAME adicional; domínio do projeto permanece ativo e URLs de Storage também podem usar o custom domain.
- Supabase — [Serving assets from Storage](https://supabase.com/docs/guides/storage/serving/downloads): URL pública convencional inclui project ID, bucket e asset path.
- Supabase — [Storage CDN fundamentals](https://supabase.com/docs/guides/storage/cdn/fundamentals): CDN cacheia objetos, mas pode remover entradas por eviction.
- Supabase — [Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn): invalidação após alteração/exclusão até 60 segundos; cache do navegador pode persistir separadamente.
- Cloudflare — [Redirects](https://developers.cloudflare.com/rules/url-forwarding/): Single/Bulk Redirect exige domínio na zona Cloudflare e DNS proxied.
- Cloudflare — [Workers Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/): cache gerido por Worker é uma camada de cache, não o controle do hostname Supabase; Cache API tem escopo/cache behavior próprio.
