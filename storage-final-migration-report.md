# Relatório final — migração WebP do lote 25

**Projeto Supabase:** `wdcufpvlbisnqtvmbyso` · **Bucket:** `catalog-images`

**Concluído:** 2026-12-05T09:51:00.410Z · **Estado:** upload, referências e smoke test verificados.
**Worker/app:** nenhum deploy foi feito.

## Resultado

- 25 originais respaldados independentemente; SHA-256 e tamanho conferidos em **25/25**.
- **19 WebPs** carregados em novos paths e **19 referências** atualizadas em **15 registros** do banco. As linhas alteradas são apenas `products.images`, `banners.image_url` e `catalogs.owner_photo_url`.
- **6 originais** mantidos porque nenhuma conversão simultaneamente menor e PSNR ≥45 dB foi aprovada.
- Todos os **25 originais continuam no Storage**; nenhum objeto foi substituído/excluído. Paths antigos permanecem válidos.
- Referências ausentes após a migração: **0**. Os 19 novos objetos responderam HTTP 200 como `image/webp`; hash, ImgProxy e URL assinada também foram validados no estado de produção.
- A preparação local havia estimado economia de **29.869.145 B (29.26%)** somente se originais fossem aposentados. Essa economia não foi realizada no bucket: como os originais foram preservados, a migração acrescentou **43.728.834 B**.

## Verificação funcional

| Catálogo | Itens selecionados | Novos WebPs | Smoke |
|---|---:|---:|---|
| `arteemimos` | 5 | 5 | página, imagens e checkout carregados |
| `lolobaby-46cw` | 6 | 5 | página, imagens e checkout carregados |
| `danny-s` | 5 | 1 | página, imagens e checkout carregados |
| `minha-loja-301ed42689` | 5 | 5 | página, imagens e checkout carregados |
| `paulinhacriativa` | 2 | 2 | página, imagens e checkout carregados |
| `https-vitrine-meellcriativa-workers-dev` | 1 | 1 | página, imagens e checkout carregados |
| `https-www-instagram-com-atelie-francie-k` | 1 | 0 | página, imagens e checkout carregados |

- As 7 vitrines públicas passaram pela tela de entrada sem login; produtos renderizados e **0 imagens quebradas**. Não houve erro de console nas repetições funcionais.
- 15/15 paths WebP de produto foram carregados e decodificados em seus detalhes; 3/3 banners e a foto de perfil WebP foram renderizados.
- O checkout abriu em **7/7** catálogos e exibiu carrinho/totais. Nenhum botão de envio/pagamento foi acionado; **nenhum pedido, cobrança ou mensagem** foi criado/enviado.
- Viewport disponível: 800×537 CSS px. A ferramenta não permite emulação de dispositivo/viewport móvel; portanto **não é certificado como teste mobile**.
- A sessão do painel disponível era de um catálogo não pertencente à seleção (`martins-dias`, zero produtos). Não foi alterado; o editor dos catálogos migrados não pôde ser validado.
- Um 403 isolado de `catalog_visits` apareceu somente na exploração inicial, sem relação com Storage/imagens; não se repetiu no smoke de 7 catálogos.

## Qualidade e integridade

O critério local exigiu dimensões iguais, PSNR full-resolution ≥45 dB (ou pixels idênticos), alpha preservado quando aplicável, economia de bytes e revisão visual. Dos 19 aprovados, 11 tiveram pixels idênticos e 8 tiveram PSNR finito; mínimo **46,0152 dB**. Os seis restantes foram conservados sem conversão. O relatório local e o CSV por objeto preservam os números por imagem.

## Segurança e escopo

- Nenhuma exclusão de original, nenhum pedido/pagamento, nenhuma migration e nenhum deploy.
- Não foram tocados `digital-products`, os 86 backups da Categoria A, os 468 objetos sem referência direta ou qualquer dado de pedidos.
- O snapshot privado de rollback contém URLs assinadas e fica somente no diretório de backup seguro; não foi copiado ao repositório.
- A meta de Storage abaixo de 900 MB continua bloqueada pela retenção dos paths públicos antigos até existir uma política explícita para URLs externas.

Ver: [resultado detalhado CSV](storage-final-migration-results.csv), [manifesto de backup](storage-final-backup-manifest.json), [plano/relatório de rollback](storage-final-rollback-report.md) e [uso real do Storage](storage-final-usage-report.md).
