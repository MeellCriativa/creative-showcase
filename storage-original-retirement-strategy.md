# Etapa 13 — estratégia de aposentadoria dos originais

**Projeto:** Vitrine Criativa · Supabase `wdcufpvlbisnqtvmbyso` · bucket `catalog-images`

**Auditoria somente leitura concluída:** 2026-12-05T10:08:48.478Z
**Decisão recomendada:** não excluir nem sobrescrever nenhum dos 19 originais nesta etapa.

O total global de bytes usa a última listagem completa registrada em **2026-12-05T09:22:35.427Z**; a auditoria de objetos, hashes, referências e HEAD foi repetida nesta etapa.

## Resumo auditado dos 19 pares

- Backups originais comparados byte a byte com o manifesto: **19/19 SHA-256 e tamanhos corretos**.
- Objetos WebP atuais baixados da URL pública: **19/19** com SHA-256 igual ao registro de upload e `Content-Type: image/webp`.
- URLs antigas originais: **19/19 HTTP 200**, com MIME e tamanho originais.
- Referências específicas que a migração gravou em `products.images`, `banners.image_url` e `catalogs.owner_photo_url`: **19/19 apontam ao novo path WebP**.
- Busca read-only atual dos 19 paths antigos em 270 produtos (incluindo arrays e configuração visual), 18 banners, 37 catálogos e 23 snapshots em `orders.items`: **zero correspondências** nos campos analisados.
- Isso confirma que o banco atual não depende desses 19 paths nos campos examinados. **Não prova** que WhatsApp, Meta, redes sociais, outros sites, e-mails, mensagens privadas, crawlers ou caches externos não os usem.

O inventário por par, com origem, hash e resultado HTTP, está no [relatório final da migração](storage-final-migration-report.md), [CSV de resultados](storage-final-migration-results.csv) e [manifesto de backup](storage-final-backup-manifest.json).

## Conclusão sobre preservação de links

Os links antigos são da forma `https://wdcufpvlbisnqtvmbyso.supabase.co/storage/v1/object/public/catalog-images/<path-original>`. O hostname `wdcufpvlbisnqtvmbyso.supabase.co` pertence ao Supabase, não à zona Cloudflare da Vitrine. Não há uma regra/Worker sob controle da Vitrine que receba essas requisições. O bucket público entrega diretamente o objeto correspondente ao path; a documentação consultada não apresenta alias nem regra de redirect por objeto.

Consequentemente, não foi encontrada uma forma documentada e compatível de apagar os 19 objects de produção **e manter para sempre os mesmos URLs**. O CDN não é redirect nem arquivo de recuperação. Uma resposta antiga pode sobreviver temporariamente em cache, mas isso não é garantido depois de invalidação/expiração.

As alternativas e evidências estão em [compatibilidade de URL legada](storage-legacy-url-compatibility.md).

## Política definitiva recomendada

1. **Enquanto preservar os URLs antigos for obrigatório ou desconhecido:** manter os 19 originais no Storage. É a única opção verificada que conserva binário, caminho, MIME e URL exatamente.
2. **Se a Vitrine precisar reduzir cota:** obter decisão expressa de negócio sobre a possibilidade de links antigos passarem a 404; registrar a aprovação por path/lojista; só então planejar uma exclusão futura, individual e reversível por backup externo.
3. Antes de qualquer exclusão futura, repetir imediatamente o inventário DB, hashes, teste público e cálculo da projeção; conferir se o backup ainda está íntegro e acessível; preservar os novos WebPs e estabelecer um período/janela de recuperação. Esta etapa não concede autorização.
4. Não tentar substituir os arquivos originais por bytes WebP no mesmo path como atalho. Apesar de manter o texto do URL, isso substitui o binário original, mistura extensão `.png/.jpg` com MIME `image/webp`, pode atingir consumidores que inferem o tipo pela extensão e colide com o cache de um ano dos novos objetos. Não foi provado compatível com ImgProxy, Meta e crawlers antigos.
5. Para novos lotes, não criar duplicação em produção até existir decisão sobre URL legada. Paths sem referência DB continuam excluídos; referências históricas de pedidos, QR Pix, assets digitais e imagens que falhem o gate de qualidade continuam fora.

## Próximos lotes sem crescimento evitável

Com a exigência simultânea de manter o objeto original intacto, usar chave `.webp` correta e não alterar links antigos, **não existe migração de produção que reduza bytes sem uma fase de duplicação**. O fluxo de menor risco, caso a aposentadoria dos URLs seja aprovada no futuro, é:

1. selecionar somente caminhos referenciados e elegíveis; gerar backup externo verificável;
2. converter localmente em dimensão/orientação originais e aplicar PSNR ≥45 dB (ou pixel idêntico), alpha exato quando houver e inspeção visual;
3. upload em path `.webp`, validar MIME/hash/ImgProxy;
4. atualizar referências do banco em transação por lote e testar páginas/editor/checkout;
5. manter a cópia original durante janela aprovada;
6. depois do aceite explícito do risco de link externo, excluir **somente** os originais enumerados e verificar de novo o total do Storage.

Sem o passo 6 a duplicação persiste; sem aceitar o risco, não se deve fingir que a meta de cota e a preservação irrestrita das URLs podem ser obtidas simultaneamente. Nenhum lote novo foi selecionado ou carregado nesta Etapa 13.
