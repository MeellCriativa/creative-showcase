# Etapa 15 — relatório final de limpeza do Supabase Storage

**Produção:** `wdcufpvlbisnqtvmbyso` · bucket `catalog-images`
**Inventário verificado:** 2026-12-05T18:59:59.009Z · **Referências DB:** 2026-12-05T19:00:24.399Z · **Hashes/backups:** 2026-12-05T19:04:45.426Z

## Resultado

**Execução de limpeza: 0 exclusões, 0 bytes recuperados.** O usuário autorizou a retirada de arquivos que passem os gates, mas a dependência de URLs públicas externas não pôde ser descartada. Os logs recentes têm requests nas janelas conhecidas de auditoria/migração, sem campos de origem confiáveis; janelas mais antigas vieram vazias e a retenção efetiva não foi estabelecida. Não existe redirect sob controle da Vitrine para `*.supabase.co`; remover esses objetos pode quebrar links antigos. Preservei-os conforme as condições da etapa.

Nenhum objeto ativo foi excluído, movido ou sobrescrito; nenhum registro ou URL foi alterado; nenhum upload/backup foi feito nesta etapa; o bucket `digital-products` não foi consultado ou modificado; nenhum deploy foi feito.

## Inventário atual

| Indicador | Resultado |
|---|---:|
| Objetos de `catalog-images` | 1.363 |
| Tamanho total | 1.531.665.103 B (1.532 GB decimais) |
| Referências diretas encontradas | 873 paths / 884 pares |
| Paths referenciados ausentes do bucket | 0 |
| Paths sem referência DB | 490 |
| Objetos com SHA-256 idêntico em mais de um path | 406 em 171 grupos |

Foram consultados apenas os campos de mídia de produtos e configurações de checkout, banners, logos/capas/share/perfil/QR dos catálogos e snapshots `orders.items`; foram lidos 296 produtos, 18 banners, 37 catálogos e 23 pedidos, sem selecionar dados do comprador. Nenhuma referência apontava para path inexistente.

## O que poderia liberar espaço — não executado

| Situação | Bytes | Objetos | Observação |
|---|---:|---:|---|
| Antes desta etapa | 1.531.665.103 | 1.363 | Snapshot read-only atual |
| Depois desta etapa | 1.531.665.103 | 1.363 | Sem alteração de Storage |
| Bytes efetivamente recuperados | 0 | 0 | Nenhum objeto passou todos os gates de segurança |
| Hipótese: retirar só Categoria A | 1.406.870.763 | 1.277 | 124.794.340 B — URL externa pendente |
| Hipótese: retirar os 19 originais WebP | 1.458.067.124 | 1.344 | 73.597.979 B — URL externa pendente |
| Hipótese: apagar todos os paths sem ref DB | 837.639.844 | 873 | 694.025.259 B — **não seguro**, uso externo desconhecido |


### Bytes efetivamente recuperados por categoria

| Categoria | Bytes removidos | Objetos removidos |
|---|---:|---:|
| Duplicatas exatas | 0 | 0 |
| Originais/versões antigas, incluindo os pares WebP | 0 | 0 |
| Arquivos sem referência direta | 0 | 0 |
| Temporários/testes/resíduos identificáveis | 0 | 0 |
| **Total** | **0** | **0** |

As 86 cópias Categoria A são idênticas em SHA-256 a um keeper referenciado e possuem backups independentes; as 86 cópias em produção também foram rebaixadas e seu hash atual coincide com o backup. **Mesmo assim**, os 86 paths públicos antigos podem estar em mensagens, websites, Meta/WhatsApp ou cache. Logs de 24h registraram 254 requests para esses 86 paths, concentrados na janela do scan/backup, e 167 requests para os 19 originais WebP até 09:20Z na janela de migração/testes. User-agent/referrer estavam vazios; portanto não é possível excluir acesso externo. Outros 83 paths duplicados sem keeper DB ativo e 238 paths únicos sem ref continuam sem evidência suficiente de abandono.

Os 19 originais substituídos por WebP também seguem no Storage. As referências atuais usam os WebPs e a busca dos campos DB retornou zero referências aos originais, mas não há compatibilidade de redirect para o hostname público antigo. A projeção realista dos 19 originais sozinha deixaria o bucket em 1.458.067.124 B. Mesmo a hipótese insegura de apagar todos os 490 paths sem ref resultaria em 837.639.844 B; não executei.

## Relatórios detalhados

- [Arquivos excluídos](storage-cleanup-deleted-files.csv) — somente cabeçalho; não houve remoções.
- [Grupos de duplicatas exatas e keeper(s)](storage-cleanup-duplicates.csv).
- [Inventário de todos os arquivos preservados](storage-cleanup-preserved-files.csv).
- [Manifesto dos backups independentes verificados](storage-cleanup-backup-manifest.json).
- [Validação de referências e testes funcionais](storage-cleanup-validation.md).
- [Procedimento de rollback](storage-cleanup-rollback.md).
