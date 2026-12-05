# Etapa 15 — validação final

**Executado:** 2026-12-05T19:04:45.426Z · **Modo:** somente leitura. Sem alterações para validar pós-delete.

## Inventário e hashes

- Listagem recursiva somente do bucket `catalog-images`: **1363 objetos**, 1.531.665.103 B, sem metadados ausentes.
- A base completa de 1.304 paths não teve divergência de size/updated_at; os SHA anteriores permanecem aplicáveis. Os **59 paths novos** foram baixados e hasheados: 59/59 OK (inclui hash de upload correspondente para os 19 WebPs).
- Os backups Categoria A foram recalculados e comparados: **86/86** tamanho e SHA corretos; 86/86 objetos atuais ainda byte-idênticos ao backup.
- Backups do lote WebP 25 foram recalculados: **25/25** tamanho/SHA corretos.
- Grupos SHA-256 atuais: 171 grupos/406 objetos; 2 grupos incluem imagens guardadas em `orders.items`. Snapshots de pedidos não foram editados.

## Database

- 873 paths referenciados em 884 pares; **0 referências quebradas**.
- Campos examinados: `products.images`, configurações de checkout desktop/mobile, `banners.image_url`, URLs de logo/capa/share/perfil/QR em catálogos e `orders.items`.
- 490 objects não têm referência direta nesses campos; isso **não** prova que os URLs não estejam fora do banco.

## Funcionalidades públicas

- Não houve exclusão nem alteração de URL nesta etapa; não há teste “após remoção” aplicável.
- Smoke existente da Etapa 13, mesmo build de produção: 7 vitrines públicas, imagens selecionadas, banners e checkout sem finalizar pedido ou pagamento.
- Nesta etapa, preview Open Graph de 7/7 catálogos foi lido sem compartilhar: title/description/image presentes e cada og:image respondeu HTTP 200. Não se acionou WhatsApp/Facebook/Meta nem enviou mensagem.
- Conteúdo compartilhado entre clientes permaneceu byte-a-byte no mesmo path; não houve atualização de referência para nenhum cliente.
- Logs de API Gateway foram consultados em modo read-only via CLI v3 temporário para 105 URLs legadas na janela 2026-12-04 19:00Z–2026-12-05 19:00Z: 124 combinações de path/rota e 421 requests agregadas. Os bursts coincidem com janelas de auditoria/backup/migração, mas UA/referrer vazios não permitem atribuir todos os hits. Consultas a Dec 1–2 e Dec 3–4 vieram vazias; não se confirmou a retenção/plano.
- Não verifiquei/abri `digital-products`.

## Conclusão

Os arquivos ativamente referenciados, banners, personalizações e paths compartilhados permanecem disponíveis no inventário; nenhum objeto foi tocado. Como os logs não identificam com segurança os consumidores dos links antigos e não há redirect para `supabase.co`, os candidatos sem referência DB permanecem preservados e a economia efetiva é **0 B**.
