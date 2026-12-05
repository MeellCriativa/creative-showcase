# Relatório de uso — Storage após WebP lote 25

**Projeto:** `wdcufpvlbisnqtvmbyso` · **Bucket alterado:** `catalog-images`
**Snapshot final:** 2026-12-05T09:22:35.427Z

## Medição

| Métrica | Antes dos uploads | Depois dos uploads | Diferença |
|---|---:|---:|---:|
| Objetos em `catalog-images` | 1.315 | 1.334 | +19 |
| Bytes no bucket | 1.482.115.115 | 1.525.843.949 | +43.728.834 B |
| Paths referenciados | 847 | 847 | 0 |
| Pares de referência | 858 | 858 | 0 |
| Referências ausentes | — | 0 | — |

O aumento equivale a **2.95%** do tamanho anterior (aprox. 1.526 GB decimais). Os 19 WebPs adicionaram 43.728.834 B porque foram gravados em paths novos e os originais ficaram para preservar URLs públicas/externas.

## O que a economia local significa

Na preparação, os 19 WebPs aprovados mais os 6 originais mantidos ocupariam 72.215.229 B, contra 102.084.374 B dos 25 originais: diferença teórica local de 29.869.145 B (29.26%). Isso só reduziria o Storage se originais fossem excluídos; **não** foi feito e permanece proibido sem decisão explícita sobre dependências de URLs antigas.

## Meta e próximos passos

- A meta **<900 MB não foi atingida**; o bucket terminou em 1.525.843.949 B.
- Não iniciar outro lote que mantenha cópias duplicadas sem avaliar o aumento líquido.
- Para reduzir o uso legado, primeiro decidir e documentar retenção/aposentadoria de URLs públicas externas desconhecidas. Até lá, manter os originais.
- Otimizar novos uploads em um fluxo opt-in separado, estimar bytes antes de aceitar e acompanhar 70/80/90% dos limites efetivos do plano.

## Limites de escopo

`digital-products` não foi lido nem alterado; pedidos/pagamentos ficaram intocados; os 86 backups da Categoria A e os 468 objetos sem referência direta foram preservados. Nenhum deploy foi realizado.
