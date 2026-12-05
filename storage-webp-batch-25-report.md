# Lote WebP local — 25 imagens

> **Snapshot histórico de preparação, anterior à migração de produção.** Para o estado pós-upload, validação funcional e uso real do Storage, consulte `storage-final-migration-report.md` e `storage-final-usage-report.md`.

**Projeto:** `wdcufpvlbisnqtvmbyso`  
**Origem da seleção:** inventário reconciliado da Etapa 10, gerado em `2026-12-05T07:24:26.374Z`  
**Modo:** cópias locais; nenhum upload ou substituição em produção  
**Backups independentes:** `C:\Secure\Backups\vitrine-webp-batch-01-20261205T085256Z`
**Proteção local:** diretório fora do repositório/Supabase; ACL conferida (usuário atual e SYSTEM com FullControl).

## Resultado

- Selecionadas: 25; formatos 9 PNG, 11 JPG e 5 JPEG.
- Finalidade: 20 imagens físicas de produto, 3 banners e 2 fotos de perfil.
- SHA-256 original/backup conferido: 25/25.
- WebP locais que passaram os gates automáticos e a inspeção visual: 19; originais mantidos: 6.
- Entre os aceitos: 11 tiveram pixels decodificados idênticos (PSNR infinito) e 8 tiveram PSNR finito; mínimo 46.0152 dB e delta RGB máximo 15. Nenhuma fonte selecionada tinha alpha possível ou pixels transparentes; candidatos com alpha possível foram excluídos pelo filtro.
- Bytes originais: 102.084.374; resultado local (WebP aprovado + originais mantidos): 72.215.229.
- Economia real local: 29.869.145 bytes (29.26%). Não extrapolar para o bucket.
- Critério objetivo: PSNR full-resolution ≥45 dB (ou pixel-idêntico), dimensões idênticas, alpha exato quando detectado e arquivo WebP menor. A aprovação visual individual foi necessária adicionalmente.

## Mudança de inventário durante a preparação

Na leitura mais recente antes dos backups, o Storage tinha 1313 objetos e 845 caminhos referenciados; na conferência final local, tinha 1315 objetos e 847 caminhos referenciados. A Etapa 10 registrava 1.304/836; os objetos/caminhos novos não entraram no lote. Os 25 caminhos fixados da Etapa 10 continuam com tamanho, `updated_at`, SHA-256 e fontes de referência iguais no último snapshot.

## Tabela individual

| Caminho original | Formato | Dimensões | Bytes original → final | Economia | PSNR | Backup | URL antiga / ImgProxy | Visual |
|---|---|---:|---:|---:|---:|---|---|---|
| `a30b5605-6e02-4463-a45a-653f16598c54/7199b724-de8e-476b-bc75-92de66a7aff8.png` | .png → webp | 1170×2532 → 1170×2532 | 7.306.567 → 2.158.394 B | 5.148.173 (70.46%) | ∞ | SHA verificado | 200/200 | pass |
| `a30b5605-6e02-4463-a45a-653f16598c54/98a03a75-5bcb-4443-88ff-4bb70d6913aa.png` | .png → webp | 1170×2532 → 1170×2532 | 6.524.788 → 2.513.208 B | 4.011.580 (61.48%) | ∞ | SHA verificado | 200/200 | pass |
| `a30b5605-6e02-4463-a45a-653f16598c54/b9d0feeb-c8ab-4800-ad99-ddb0dc3c5ac4.png` | .png → webp | 1170×2532 → 1170×2532 | 4.350.193 → 1.911.580 B | 2.438.613 (56.06%) | ∞ | SHA verificado | 200/200 | pass |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/eede73fb-ec97-4601-8b95-976a18399c91.png` | .png → webp | 1728×2304 → 1728×2304 | 3.954.688 → 2.556.056 B | 1.398.632 (35.37%) | ∞ | SHA verificado | 200/200 | pass |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/570f30f7-4bdf-43d8-b432-4327f0d54bd7.png` | .png → webp | 1086×1448 → 1086×1448 | 3.554.676 → 2.643.968 B | 910.708 (25.62%) | ∞ | SHA verificado | 200/200 | pass |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/befcc2c6-3613-4499-86ca-765d25197af9.png` | .png → webp | 2480×1122 → 2480×1122 | 3.097.123 → 2.439.980 B | 657.143 (21.22%) | ∞ | SHA verificado | 200/200 | pass |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/223689bd-7b82-4ac8-95cc-318f29b8bbd4.jpg` | .jpg → .jpg | 4096×3072 → 4096×3072 | 5.689.741 → 5.689.741 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/19d2f33d-181c-496e-96a9-ad27be48d5d0.jpg` | .jpg → webp | 4096×3072 → 4096×3072 | 5.253.070 → 5.246.804 B | 6.266 (0.12%) | 46.4865 | SHA verificado | 200/200 | pass |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/78620601-21eb-47c5-9833-1a93035875aa.jpg` | .jpg → webp | 2477×1143 → 2477×1143 | 4.586.991 → 2.214.150 B | 2.372.841 (51.73%) | ∞ | SHA verificado | 200/200 | pass |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/1b060088-f8df-4fb6-94d3-d29164d077a8.jpg` | .jpg → webp | 2477×1143 → 2477×1143 | 4.335.493 → 1.875.760 B | 2.459.733 (56.73%) | ∞ | SHA verificado | 200/200 | pass |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/d332ac59-61ce-4141-9cdc-72ea615a0826.jpg` | .jpg → webp | 3060×4080 → 3060×4080 | 3.034.570 → 1.957.696 B | 1.076.874 (35.49%) | 47.3041 | SHA verificado | 200/200 | pass |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/93aa6a20-6096-4af1-96a0-80293bf0790a.jpg` | .jpg → webp | 3060×4080 → 3060×4080 | 3.011.310 → 1.933.326 B | 1.077.984 (35.8%) | 47.2594 | SHA verificado | 200/200 | pass |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/a58225f1-403b-41bc-a413-7cb71ae9af23.jpg` | .jpg → webp | 3060×4080 → 3060×4080 | 2.981.513 → 1.861.376 B | 1.120.137 (37.57%) | 47.394 | SHA verificado | 200/200 | pass |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/27f8ddd1-bf5a-4f96-b9fd-2d30c653d0b8.jpg` | .jpg → webp | 4080×2296 → 4080×2296 | 1.995.908 → 1.991.232 B | 4.676 (0.23%) | 47.0423 | SHA verificado | 200/200 | pass |
| `41a7714a-6d89-440e-abee-4298e4fe0f4a/7f1de20d-c49e-46b1-81a0-b2ce662c1845.jpg` | .jpg → webp | 1084×1535 → 1084×1535 | 1.201.377 → 700.028 B | 501.349 (41.73%) | 46.0152 | SHA verificado | 200/200 | pass |
| `41a7714a-6d89-440e-abee-4298e4fe0f4a/993ecf4d-db9f-480f-bd77-77aedcbed6dd.jpg` | .jpg → webp | 1220×1505 → 1220×1505 | 1.033.867 → 517.374 B | 516.493 (49.96%) | 46.5041 | SHA verificado | 200/200 | pass |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/bcfd0de0-85cf-401c-b369-3af67ae57b4e.jpeg` | .jpeg → .jpeg | 3024×4032 → 3024×4032 | 5.919.753 → 5.919.753 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/4d7dbb82-5406-40c4-a4fb-9af5bd89632a.jpeg` | .jpeg → .jpeg | 3024×4032 → 3024×4032 | 5.829.705 → 5.829.705 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/01441b9b-e7bd-4fad-b343-68b881ee8ee7.jpeg` | .jpeg → .jpeg | 3024×4032 → 3024×4032 | 5.520.079 → 5.520.079 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/3e57e2f6-52d6-452d-a164-1c657fd8f17f.jpeg` | .jpeg → .jpeg | 3024×4032 → 3024×4032 | 5.278.428 → 5.278.428 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |
| `a30b5605-6e02-4463-a45a-653f16598c54/29458bbd-79d6-434a-9927-8ec282a14eb7.png` | .png → webp | 2172×724 → 2172×724 | 2.690.165 → 2.491.568 B | 198.597 (7.38%) | ∞ | SHA verificado | 200/200 | pass |
| `a30b5605-6e02-4463-a45a-653f16598c54/e6103d31-7532-4b95-8ae5-214d508d540a.png` | .png → webp | 1672×941 → 1672×941 | 2.673.229 → 2.427.758 B | 245.471 (9.18%) | ∞ | SHA verificado | 200/200 | pass |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/9836ede8-2976-44ba-85da-ed3ba51ab7e8.jpg` | .jpg → webp | 3060×4080 → 3060×4080 | 3.075.134 → 1.999.166 B | 1.075.968 (34.99%) | 47.3172 | SHA verificado | 200/200 | pass |
| `6a986a38-ad6b-47b9-b79b-6658d73bb70d/6aa787fb-b03f-4f15-bd84-d74fcb08971b.png` | .png → webp | 3375×4219 → 3375×4219 | 8.937.317 → 4.289.410 B | 4.647.907 (52.01%) | ∞ | SHA verificado | 200/200 | pass |
| `e32cfc6d-9f72-4d62-afbe-1352cce1bce1/402f84db-ce1b-4fee-9c07-5fd1a6893db5.jpeg` | .jpeg → .jpeg | 1254×1254 → 1254×1254 | 248.689 → 248.689 B | 0 (0%) | — | SHA verificado | 200/200 | original_kept |

## Compatibilidade e URLs

- As 25 URLs públicas originais responderam HTTP 200; as 25 transformações atuais do ImgProxy responderam 200 com `Content-Type: image/webp`.
- O novo path `.webp` não foi criado em produção; portanto, sua URL não existe nem foi testada ao vivo. Não alterei referências no banco.
- Imagens de produto são usadas na vitrine/editor/checkout e podem ser consumidas pelo Meta via `product.images[0]`; os 25 produtos selecionados não tinham mapeamento Meta atual na consulta. Uso externo em mensagens/caches não é completamente inventariável.
- Banners aparecem na vitrine/editor; fotos de perfil aparecem na seção pública do lojista/editor. URLs antigas continuam servindo os originais porque estes não foram alterados.
- Estratégia futura preferida: upload em novo path `.webp`, validação da nova URL, atualização das referências listadas e retenção dos originais durante transição. Isso requer autorização de produção separada; excluir originais mais tarde pode quebrar links externos.

## Restrições e efeitos

- Nenhum original foi substituído ou excluído; WebPs ficam em `C:\Users\USER\AppData\Local\Temp\opencode\webp-batch-25-1796460821443\converted`.
- `catalog-images` uploads: 0; database writes: 0; URL changes: 0; migrations/deploys: 0.
- `digital-products` não foi lido ou alterado; os 86 backups Categoria A existentes não foram modificados.
- A inspeção visual está documentada em `C:\Users\USER\AppData\Local\Temp\opencode\webp-batch-25-1796460821443\review-sheets`; o detalhe por arquivo está no JSON e CSV.
- Próximo lote não iniciado. Aguardar autorização expressa.

