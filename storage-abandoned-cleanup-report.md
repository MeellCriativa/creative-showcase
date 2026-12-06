# Etapa 19 — Limpeza de imagens abandonadas

**Projeto:** `wdcufpvlbisnqtvmbyso` (produção)

**Bucket:** `catalog-images`
**Resultado:** inventário investigado; nenhuma exclusão passou o critério de abandono comprovado.

## Resultado medido

| Indicador | Resultado |
|---|---:|
| Objetos / bytes iniciais | 1.184 / 1.267.591.515 B |
| Objetos / bytes finais | 1.184 / 1.267.591.515 B |
| Arquivos únicos sem referência direta investigados | 259 / 361.439.685 B |
| Arquivos excluídos nesta etapa | **0** |
| Bytes efetivamente recuperados | **0 B** |
| Economia projetada | Não contabilizada |
| Meta (< 900.000.000 B) | Não atingida; faltam **367.591.515 B** para chegar a 900.000.000 B (367.591.516 B para ficar abaixo) |

## Investigação individual dos 259 arquivos

- Os 259 caminhos foram conferidos individualmente contra a lista atual do Storage e o inventário SHA-256 da Etapa 18; os bytes vivos foram baixados e o SHA-256/ tamanho conferiram para todos.
- Os caminhos pertencem a **28 identificadores de proprietário distintos**. Todos os 28 ainda têm conta Auth e pelo menos uma linha de catálogo atual. Não há proprietário sem conta ou sem catálogo entre os 259.
- A varredura atual não encontrou referência direta desses arquivos em `catalogs`, `products`, `banners`, `orders`, `categories`, `catalog_visits`, `product_testimonials` ou `meta_sync_logs`. A ausência de referência direta, porém, não prova que o arquivo seja descartável.
- Não há marcador positivo de `test/demo/sample/temp/staging/homolog` nos nomes nem nos slugs dos catálogos. Não existe trilha geral de uploads/substituições/exclusões; o schema atual de `catalogs` não possui campos de exclusão/arquivamento/estado. Assim, não foi possível provar que qualquer arquivo é de conta removida, upload nunca utilizado ou versão substituída.
- Classificação primária: **F — proprietário ativo** (259). A possibilidade de URL pública compartilhada externamente também não pode ser excluída. A evidência disponível não sustenta as categorias A–D para exclusão.

## Duplicatas restantes

Os **15 grupos** restantes (33 objetos) foram baixados e revalidados: hashes SHA-256 idênticos em cada grupo, e **todos os 33 caminhos têm referência atual no banco**. Nenhuma cópia foi removida nem consolidada; isso exigiria alterar referências ativas, o que não foi feito nesta etapa.

## Testes e segurança

- As 28 vitrines associadas aos proprietários responderam HTTP 200.
- 0 exclusões, 0 uploads, 0 escritas no banco e 0 deploys.
- `digital-products`, pagamentos, pedidos, autenticação e regras da aplicação não foram modificados. A consulta de contas foi somente leitura.
- Backups anteriores da Etapa 18 não foram alterados; como não houve alvo de exclusão, nenhum backup novo foi criado.

**Conclusão:** a limpeza segura foi executada até o limite da evidência disponível. Apagar qualquer um dos 259 agora significaria remover uma imagem única de um proprietário com conta e vitrine atuais, sem prova de abandono; isso violaria o critério explícito de preservação.
