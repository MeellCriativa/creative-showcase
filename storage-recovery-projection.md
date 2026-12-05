# Projeção hipotética de recuperação — 19 originais

**Importante:** nenhum arquivo foi excluído, movido ou sobrescrito. Todos os valores “após” abaixo são simulações, não agendamento ou autorização.

O valor global atual é o snapshot de **2026-12-05T09:22:35.427Z**. Os 19 objetos/pairs e referências foram rechecados às **2026-12-05T10:08:48.478Z**.

## Resumo da conta

| Medida | Bytes | GB decimais |
|---|---:|---:|
| Storage antes do lote 25 | 1.482.115.115 | 1.482 |
| Storage atual medido após o upload | 1.525.843.949 | 1.526 |
| 19 novos WebPs já no Storage | +43.728.834 | +0.044 |
| 19 originais candidatos a aposentadoria | 73.597.979 | 0.074 |
| **Consumo hipotético após retirar somente esses 19 originais** | **1.452.245.970** | **1.452** |

**Aritmética:** `1.525.843.949 − 73.597.979 = 1.452.245.970 bytes`.
Recuperação potencial absoluta: **73.597.979 bytes (4.82% do consumo atual)**. Comparado ao baseline pré-lote, o resultado ficaria **29.869.145 bytes menor**, isto é, a economia real conjunta do lote local aprovado. Isso difere da recuperação absoluta atual porque os 19 WebPs já acrescentaram 43.728.834 bytes e os originais são maiores.

## Meta de 900 MB

- Se “900 MB” = 900.000.000 bytes, após a retirada hipotética ainda faltariam recuperar **552.245.970 bytes**.
- Se a intenção for 900 MiB = 943.718.400 bytes, ainda faltariam **508.527.570 bytes**.
- Portanto, retirar apenas estes 19 pares não atinge a meta.

## Por par

| Original (path legado) | WebP referenciado | Bytes original | Bytes WebP | MIME antigo → novo | Backup SHA | WebP SHA | DB usa WebP |
|---|---|---:|---:|---|---|---|---|
| `a30b5605-6e02-4463-a45a-653f16598c54/7199b724-de8e-476b-bc75-92de66a7aff8.png` | `a30b5605-6e02-4463-a45a-653f16598c54/7199b724-de8e-476b-bc75-92de66a7aff8.webp` | 7.306.567 | 2.158.394 | image/png → image/webp | OK | OK | WebP |
| `a30b5605-6e02-4463-a45a-653f16598c54/98a03a75-5bcb-4443-88ff-4bb70d6913aa.png` | `a30b5605-6e02-4463-a45a-653f16598c54/98a03a75-5bcb-4443-88ff-4bb70d6913aa.webp` | 6.524.788 | 2.513.208 | image/png → image/webp | OK | OK | WebP |
| `a30b5605-6e02-4463-a45a-653f16598c54/b9d0feeb-c8ab-4800-ad99-ddb0dc3c5ac4.png` | `a30b5605-6e02-4463-a45a-653f16598c54/b9d0feeb-c8ab-4800-ad99-ddb0dc3c5ac4.webp` | 4.350.193 | 1.911.580 | image/png → image/webp | OK | OK | WebP |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/eede73fb-ec97-4601-8b95-976a18399c91.png` | `6c8e20d2-bc0a-4136-a7cb-332b44af1755/eede73fb-ec97-4601-8b95-976a18399c91.webp` | 3.954.688 | 2.556.056 | image/png → image/webp | OK | OK | WebP |
| `e8e4c333-7e14-4263-baa0-0d5a95b46175/570f30f7-4bdf-43d8-b432-4327f0d54bd7.png` | `e8e4c333-7e14-4263-baa0-0d5a95b46175/570f30f7-4bdf-43d8-b432-4327f0d54bd7.webp` | 3.554.676 | 2.643.968 | image/png → image/webp | OK | OK | WebP |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/befcc2c6-3613-4499-86ca-765d25197af9.png` | `6c8e20d2-bc0a-4136-a7cb-332b44af1755/befcc2c6-3613-4499-86ca-765d25197af9.webp` | 3.097.123 | 2.439.980 | image/png → image/webp | OK | OK | WebP |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/19d2f33d-181c-496e-96a9-ad27be48d5d0.jpg` | `6c8e20d2-bc0a-4136-a7cb-332b44af1755/19d2f33d-181c-496e-96a9-ad27be48d5d0.webp` | 5.253.070 | 5.246.804 | image/jpeg → image/webp | OK | OK | WebP |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/78620601-21eb-47c5-9833-1a93035875aa.jpg` | `6c8e20d2-bc0a-4136-a7cb-332b44af1755/78620601-21eb-47c5-9833-1a93035875aa.webp` | 4.586.991 | 2.214.150 | image/jpeg → image/webp | OK | OK | WebP |
| `6c8e20d2-bc0a-4136-a7cb-332b44af1755/1b060088-f8df-4fb6-94d3-d29164d077a8.jpg` | `6c8e20d2-bc0a-4136-a7cb-332b44af1755/1b060088-f8df-4fb6-94d3-d29164d077a8.webp` | 4.335.493 | 1.875.760 | image/jpeg → image/webp | OK | OK | WebP |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/d332ac59-61ce-4141-9cdc-72ea615a0826.jpg` | `a1fc1e4a-d303-4619-a689-81add2e36ce6/d332ac59-61ce-4141-9cdc-72ea615a0826.webp` | 3.034.570 | 1.957.696 | image/jpeg → image/webp | OK | OK | WebP |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/93aa6a20-6096-4af1-96a0-80293bf0790a.jpg` | `a1fc1e4a-d303-4619-a689-81add2e36ce6/93aa6a20-6096-4af1-96a0-80293bf0790a.webp` | 3.011.310 | 1.933.326 | image/jpeg → image/webp | OK | OK | WebP |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/a58225f1-403b-41bc-a413-7cb71ae9af23.jpg` | `a1fc1e4a-d303-4619-a689-81add2e36ce6/a58225f1-403b-41bc-a413-7cb71ae9af23.webp` | 2.981.513 | 1.861.376 | image/jpeg → image/webp | OK | OK | WebP |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/27f8ddd1-bf5a-4f96-b9fd-2d30c653d0b8.jpg` | `a1fc1e4a-d303-4619-a689-81add2e36ce6/27f8ddd1-bf5a-4f96-b9fd-2d30c653d0b8.webp` | 1.995.908 | 1.991.232 | image/jpeg → image/webp | OK | OK | WebP |
| `41a7714a-6d89-440e-abee-4298e4fe0f4a/7f1de20d-c49e-46b1-81a0-b2ce662c1845.jpg` | `41a7714a-6d89-440e-abee-4298e4fe0f4a/7f1de20d-c49e-46b1-81a0-b2ce662c1845.webp` | 1.201.377 | 700.028 | image/jpeg → image/webp | OK | OK | WebP |
| `41a7714a-6d89-440e-abee-4298e4fe0f4a/993ecf4d-db9f-480f-bd77-77aedcbed6dd.jpg` | `41a7714a-6d89-440e-abee-4298e4fe0f4a/993ecf4d-db9f-480f-bd77-77aedcbed6dd.webp` | 1.033.867 | 517.374 | image/jpeg → image/webp | OK | OK | WebP |
| `a30b5605-6e02-4463-a45a-653f16598c54/29458bbd-79d6-434a-9927-8ec282a14eb7.png` | `a30b5605-6e02-4463-a45a-653f16598c54/29458bbd-79d6-434a-9927-8ec282a14eb7.webp` | 2.690.165 | 2.491.568 | image/png → image/webp | OK | OK | WebP |
| `a30b5605-6e02-4463-a45a-653f16598c54/e6103d31-7532-4b95-8ae5-214d508d540a.png` | `a30b5605-6e02-4463-a45a-653f16598c54/e6103d31-7532-4b95-8ae5-214d508d540a.webp` | 2.673.229 | 2.427.758 | image/png → image/webp | OK | OK | WebP |
| `a1fc1e4a-d303-4619-a689-81add2e36ce6/9836ede8-2976-44ba-85da-ed3ba51ab7e8.jpg` | `a1fc1e4a-d303-4619-a689-81add2e36ce6/9836ede8-2976-44ba-85da-ed3ba51ab7e8.webp` | 3.075.134 | 1.999.166 | image/jpeg → image/webp | OK | OK | WebP |
| `6a986a38-ad6b-47b9-b79b-6658d73bb70d/6aa787fb-b03f-4f15-bd84-d74fcb08971b.png` | `6a986a38-ad6b-47b9-b79b-6658d73bb70d/6aa787fb-b03f-4f15-bd84-d74fcb08971b.webp` | 8.937.317 | 4.289.410 | image/png → image/webp | OK | OK | WebP |

## Risco da projeção

- 19/19 originals estão HTTP 200 agora e 0 referências aos paths antigos foram encontradas nos campos DB examinados. Isso **não prova** que ninguém fora do banco tenha guardado as URLs.
- Risco principal: URLs antigas compartilhadas diretamente podem passar a 404. A meta de links não é coberta pela ausência de referência DB.
- Cache não é garantia de retenção; pode expirar/evict ou ser invalidada após a exclusão. Não considerar cache como rollback.
- Os 19 backups originais independentes foram recalculados: SHA-256 e tamanhos conferem 19/19. Podem permitir reupload ao path original, mas isso requer ação de restauração posterior e acesso ao backup local.
- Rollback após uma eventual retirada exigiria reupload individual dos bytes/MIME originais para cada path exato, verificar tamanho/hash e testar URL/ImgProxy. Não é rollback automático nem preserva disponibilidade durante o intervalo.
- Há 6 originais adicionais do lote que foram mantidos por qualidade; não estão incluídos na recuperação. Os 468 objects sem referência direta também não entram nessa simulação.

## Estado

Projeção somente. Nenhum delete, SQL/DB change, URL change, upload, deploy ou edição de backup foi efetuado nesta Etapa 13.
