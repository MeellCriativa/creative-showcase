# Reconciliação de referências e arquitetura WebP — Vitrine Criativa

**Projeto:** produção `wdcufpvlbisnqtvmbyso`  
**Bucket auditado:** `catalog-images` (público)  
**Gerado:** 2026-12-05T07:24:26.374Z  
**Modo:** auditoria somente de leitura; nenhuma alteração de infraestrutura

## Resultado executivo

- Inventário paginado atual: **1.304 objetos**, **1.478.793.032 bytes**.
- Os 1304 arquivos já haviam sido baixados integralmente e hasheados em 2026-12-05T05:25:58.077Z; falhas 0, divergências de tamanho 0. A listagem atual tem o mesmo conjunto de caminhos, tamanhos e `updated_at` para **1304/1304** objetos; os SHA-256 atuais correspondem ao download integral confirmado.
- Dimensões decodificadas: 1304/1304; falhas/ausências: 0. As dimensões são da decodificação em orientação aplicada e não propõem resize.
- Normalização de referências: **847 pares únicos objeto-origem**, **836 caminhos de objeto distintos** depois de percent-decode por segmento, Unicode NFC e remoção de query/token.
- Conteúdo binário: os 836 caminhos correspondem a **818 SHA-256 distintos**; 15 grupos de bytes idênticos abrangem 33 caminhos referenciados. Paths distintos continuam distintos em URL; nenhum foi deduplicado ou excluído.
- Todos os 836 caminhos referenciados existem no inventário; referências a objetos inexistentes: **0**.
- **468 objetos** não têm referência direta encontrada. Como o bucket é público, isso não prova ausência de links externos.
- Há 9 caminhos usados por mais de uma origem DB (detalhes abaixo); isso é compartilhamento de referência, não arquivo duplicado por conteúdo.

## Reconciliação da divergência 543 → 836

| Medida | Objetos |
|---|---:|
| Inventário antigo incompleto | 918 |
| Referências distintas no inventário antigo | 543 |
| Inventário completo atual | 1304 |
| Referências distintas atuais normalizadas | 836 |
| Caminhos atuais referenciados que faltavam no inventário antigo | 293 |
| Referências antigas não encontradas agora | 0 |

**Causa confirmada:** o scanner legado de referências formava o conjunto de caminhos válidos usando a listagem antiga de 918 objetos e só gravava referências encontradas dentro desse conjunto. A paginação anterior avançava 1.000 itens apesar do limite 100, omitindo 386 objetos. Assim, referências DB a caminhos fora dos 918 foram descartadas pelo filtro. Na reconciliação completa, **293 dos 386 omitidos têm referência DB atual**; os outros **93** não têm referência direta encontrada. Portanto, os 543 eram um subconjunto subcontado, não o total atual.

Os 293 caminhos correspondem a 298 pares objeto-origem (há alguns caminhos compartilhados). Por tabela: `products` 287; `banners` 2; `orders` 5; `catalogs` 4. A contagem por finalidade é sobreposta porque o mesmo caminho pode ter mais de um uso.

### As 293 referências omitidas anteriormente (cada caminho e origem)

- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/993ecf4d-db9f-480f-bd77-77aedcbed6dd.jpg` — 1 referência(s): `products.id=4f0fd954-82f0-4d4e-9269-9ed02ee78c28.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/9a47c8b3-0379-4336-8d0f-d73c1821bfd9.png` — 1 referência(s): `products.id=76c232d6-9bec-493d-a6ef-fdc3bc43a943.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/9a54a08e-089c-48c8-83db-c4c790eb34d1.jpg` — 1 referência(s): `products.id=70261459-4ad9-4fb7-a9bf-26fa550ac718.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/9b29c73a-15cd-4a2f-a23f-40696e4f3a22.jpg` — 1 referência(s): `products.id=ef174d18-8602-44cc-9921-71f6886f49ff.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/9ce0fc16-8c9f-412e-836a-c9b6cd99c9f7.jpg` — 1 referência(s): `products.id=c8394f75-48df-41ef-86f4-2fbe02e8fad1.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/9e7fe3c4-b3e6-46c5-96ad-a08321e23674.png` — 1 referência(s): `products.id=bb4dbb53-c687-4a5b-a60a-10a34a10ef2e.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/a1d2156e-7372-4460-a440-a20bb256b007.jpg` — 1 referência(s): `products.id=805f6e7a-42aa-4eff-b8a7-f36592205a61.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/a2c4e492-7d13-4f9f-bcc2-b588873b0190.jpg` — 1 referência(s): `products.id=6b44c38e-18e7-48ce-996b-99865b2afabe.images[2]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/a9f11387-41ba-4553-97f7-30ba35a83e96.jpg` — 1 referência(s): `products.id=7a71b819-490c-43cf-8e30-e1d19e36b2b6.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/aabda78a-aac0-45a2-a37b-4f1fd9ba17c0.jpg` — 1 referência(s): `products.id=8ecc2a33-f781-43aa-9902-07aa75ba1417.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/aae57299-ae9a-4108-91aa-31fdf0d89fb2.jpg` — 1 referência(s): `products.id=5c839eab-c50b-4e95-b341-3a4e7bf2c845.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/ac335add-d230-43d8-b43a-820fe37574c8.jpg` — 1 referência(s): `products.id=668db5d1-d0d4-4616-9b18-b91d817cef56.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/ae335a77-d8fd-4ac0-bc9c-b55e5d51a36f.jpg` — 1 referência(s): `products.id=e20d8433-c81c-4dba-9481-9df4108886c6.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b2a010c0-b91d-4bf9-9776-fc70736d8913.jpg` — 1 referência(s): `products.id=6b44c38e-18e7-48ce-996b-99865b2afabe.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b3a1c236-99d8-4b6f-8dca-361bad0b5e0d.jpg` — 1 referência(s): `products.id=02f5933c-3285-439d-8004-dd73526ed752.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b4cca676-9d43-461b-b196-ddf6cee63d77.jpg` — 1 referência(s): `products.id=00a84e31-599f-4e82-b63b-64643cfa1e0f.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b5a179d8-081b-4026-bda9-9f0053679c6b.jpg` — 1 referência(s): `products.id=76dd19bc-a707-4917-bf8e-18fc39dc5e42.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b6a28055-bbe6-4a74-8814-0357d52db174.jpg` — 1 referência(s): `products.id=9faaf619-0882-4025-a018-f66c31a18cf1.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b7009cbe-2a8a-4118-90a1-c7cd6556be33.jpg` — 1 referência(s): `products.id=d941a18a-e7eb-409c-b539-28b13fdbd07d.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b733ff29-988b-411e-93b9-7ddb2c508a81.jpg` — 1 referência(s): `products.id=ff47b098-0d52-4bb3-b2bb-82d8e572d03f.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/b74c51a7-1091-4814-a79a-5693860af463.jpg` — 1 referência(s): `products.id=6df08502-3d6c-438b-b1d2-6d06eb5f9280.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/bb4f100a-6729-44d3-8000-a2dde57d4808.jpg` — 1 referência(s): `products.id=c7d18cd4-6959-49d0-8349-2d9d7b4ca37a.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c4e5fa6e-f364-4388-9dff-73d321100b4d.jpg` — 1 referência(s): `products.id=805f6e7a-42aa-4eff-b8a7-f36592205a61.images[2]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c5016f11-7b35-4d27-93d7-464e4256a962.jpg` — 1 referência(s): `products.id=d9e09013-6e3a-41c7-91c1-71b2279f9070.images[6]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c582615a-ffa2-4e6f-b235-6c8b0917dada.jpg` — 1 referência(s): `products.id=d30ca65e-d520-401f-b212-02a066e3d04f.images[2]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c5941aa3-efc4-431d-be22-de0702b6ef60.jpg` — 1 referência(s): `products.id=f6f32c1b-9e29-4e37-bfc3-836f05cf9982.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c660b000-7813-4bcb-a386-35e0605d9276.jpg` — 1 referência(s): `products.id=6ea3c79b-9059-4362-b81a-226eca1abebc.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c6957476-8193-4620-aef4-04da53357575.jpg` — 1 referência(s): `products.id=fccd4f76-bf77-4ec9-84a9-706f521abb6e.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c726a0c7-d3c4-47c6-8dfd-0e8f361c2540.jpg` — 1 referência(s): `products.id=7c151740-ae5d-415f-bc02-5f763363a05c.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/c8e6fee0-1de3-4750-973d-55feefa25cec.jpg` — 1 referência(s): `products.id=d30ca65e-d520-401f-b212-02a066e3d04f.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/ce1ff970-761d-4f70-a808-fb7739abdce7.jpg` — 1 referência(s): `products.id=1cb5abf0-fd3d-4a14-a303-1984f7ed2d81.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/ceea1281-1655-4850-b49b-bbab3f0512fe.jpg` — 1 referência(s): `products.id=76dd19bc-a707-4917-bf8e-18fc39dc5e42.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/d2586899-f955-4a6a-9c63-fa1e8823696b.jpg` — 1 referência(s): `products.id=de64dc39-fa65-49ba-b933-b7d8ba76b45e.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/d56d45b2-ace2-407a-a6f2-ccc62380efc3.jpg` — 1 referência(s): `products.id=098b4f08-40d1-4ccf-816a-e3dd292f0efe.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/d815e097-ddc8-4666-a8a8-3cbde4d592d1.jpg` — 1 referência(s): `products.id=38875fc8-3a82-4f7f-aabb-9fa265a8ff52.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/d875c0f3-dd3b-4c33-a5ea-4b00a0c56919.jpg` — 1 referência(s): `products.id=4f0fd954-82f0-4d4e-9269-9ed02ee78c28.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/dac4539b-467c-42f1-85ca-555d84915be3.jpg` — 1 referência(s): `products.id=668db5d1-d0d4-4616-9b18-b91d817cef56.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/dc22e887-4de2-4890-9ff9-ae4fcb7d9807.jpg` — 1 referência(s): `products.id=72e1d098-eee1-4e80-9eb7-afdd0e2b634a.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/df6a8d98-64ea-4b95-a1ce-3de76fecc091.jpg` — 1 referência(s): `products.id=ff47b098-0d52-4bb3-b2bb-82d8e572d03f.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/e10557c4-64e9-4590-ae93-217c5c9d9b51.jpg` — 1 referência(s): `products.id=f83fc8e7-d11f-44b5-8df6-738e1fdbcbd0.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/e60ace26-c899-482d-b21f-c71a164acfa8.jpg` — 1 referência(s): `products.id=f91aa095-575f-4e8b-9bf1-396987abc5e2.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/e6d8d6f1-528d-4e92-9aa6-3817e97df374.jpg` — 1 referência(s): `products.id=c5f66d00-5c1f-4d86-ba24-8109dfb0e2ed.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/e8a51df2-f98c-4030-b3c6-8c9b4b1fe4b1.jpg` — 1 referência(s): `products.id=fed47a75-02c1-4ccc-b556-58e33f3eee80.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/e986fde5-40f0-43ed-bcea-0ddfd17fa428.jpg` — 1 referência(s): `products.id=7590b993-5983-4348-8f06-bba712dd81b5.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/ee520438-0364-448e-b311-359cdb4dbf2b.jpg` — 1 referência(s): `products.id=165728a9-5f49-4a00-a4f4-0c5577f9007a.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f0c3a308-a473-4dd7-ba30-3ada2faaee98.jpg` — 1 referência(s): `products.id=00a84e31-599f-4e82-b63b-64643cfa1e0f.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f20775ce-7923-44d9-bab8-8c395f9de663.jpg` — 1 referência(s): `products.id=7925b5bb-c751-4427-a9f9-06d396799bc8.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f215a49b-f696-46e9-be5e-9a9a30314f30.jpg` — 1 referência(s): `products.id=f3d4b39a-6d0d-453a-9e1d-8154895eb2a4.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f9022d5b-1d41-49b2-a16a-f390789acca3.jpg` — 1 referência(s): `products.id=7b45b86f-3c7f-4166-9b7b-bbd0082faf62.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f908fdf0-13f9-4cf4-8af2-927377b625ce.jpg` — 1 referência(s): `products.id=805f6e7a-42aa-4eff-b8a7-f36592205a61.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/f9cf162d-85a7-4726-a91f-0e92d3ff58ef.jpg` — 1 referência(s): `products.id=142cf93b-a947-417b-9129-5ec4770562b7.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fbf6af49-7f78-444b-a0df-b2cbef0977bc.jpg` — 1 referência(s): `products.id=753d5244-b51e-4a8d-896b-2e1ab08946cd.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fbfcd0a3-675f-4fa7-910a-9867bfc367f1.jpg` — 1 referência(s): `products.id=9faaf619-0882-4025-a018-f66c31a18cf1.images[1]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fc6def7c-4add-45b0-8baa-399c63ba2b13.png` — 1 referência(s): `products.id=050f6b49-07b0-4946-a548-32848041565c.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fda2e961-2258-49c0-9d1c-314d6c17eaa6.png` — 1 referência(s): `products.id=841210d2-f9a0-4bce-941c-f6a78f8f992b.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fe4fd14f-94ab-4728-a31c-196b3f5e550b.png` — 1 referência(s): `products.id=4d4c186f-8aa7-4aa5-a536-1fafb2a02f29.images[0]`
- `catalog-images/41a7714a-6d89-440e-abee-4298e4fe0f4a/fe5f7a1c-6dad-425c-8cfa-d313d864df29.jpg` — 1 referência(s): `products.id=6804a269-f636-4902-93fd-7bcdc91674ed.images[0]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/7870949e-e008-4723-905c-d6a23c37b3b2.jpg` — 1 referência(s): `banners.id=74a98bba-62e8-4d33-b6fd-2cbc31a82c06.image_url`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/794d8b04-a012-411b-bbb4-b3e9567a4e6f.png` — 1 referência(s): `products.id=687ad9e5-6fca-431d-ba4d-aa3bfac6771b.images[5]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/7d9df30a-7538-41da-9bbd-ccc084fe0c19.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[19]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/7ecab005-c55a-4476-9c60-b41a43fb7a70.jpg` — 1 referência(s): `products.id=080dbf1f-f09b-4c5c-ab89-1eedae925158.images[0]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/809eebd9-2458-40b8-a7f3-43fa6f7a09e6.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[4]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/810363b5-9f01-4015-8dd5-c9a7aadaae7d.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[10]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/863152de-cf32-47dd-9829-15a7924995d3.jpg` — 1 referência(s): `products.id=e7fa4977-c612-4c31-b622-17396f5a1c68.images[1]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/86f8ed08-a606-4d44-af8c-8a9f3f095d92.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[13]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/87da81c8-213e-433f-b86e-de7974eec978.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[14]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/883184dd-1ae8-4592-b913-764400ee4050.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[11]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/8835b57a-05cb-4713-83c9-f721a96c7ab6.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[8]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/894e7b8e-3cb1-400c-8b8b-e0bc61622df4.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[18]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/8d33744c-dc3d-4cc8-8961-3a432f53719a.jpg` — 4 referência(s): `products.id=ef77ac78-c358-41a1-8041-7df85c6eff9c.images[0]`; `orders.id=91a61214-bd08-4cb3-a26e-d4bfe56496f3.items[0].image`; `orders.id=8f954456-227f-456e-9204-2dfe72f147e9.items[0].image`; `orders.id=03595a7f-e3d7-451f-8c32-84cc45f4210d.items[0].image`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/92787b3e-91af-4846-9da2-88f86ed836fd.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[17]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/932a20c1-b7b9-4526-810c-acfdac7af39c.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[14]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/9aca31ee-8bd7-415d-8318-7e9483eb9631.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[16]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/9cd0d5ce-454a-470d-ad4c-980b69c01492.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[7]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/9de04325-3cef-4ba0-b20b-cba5795550a4.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[15]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/a2a4dfbe-73bd-42dc-b4ca-eb2aa390beeb.png` — 2 referência(s): `products.id=687ad9e5-6fca-431d-ba4d-aa3bfac6771b.images[0]`; `orders.id=a8addd5a-e471-4fd3-bc30-79070a14cdc3.items[0].image`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/a3a7ecb4-9605-469a-ad31-4b7c84acac43.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[15]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/a814ffdb-d14f-4e32-b242-b3043e2cdba1.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[9]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ad1b8519-1585-4122-90ad-193fe94a11c2.jpg` — 1 referência(s): `products.id=e7fa4977-c612-4c31-b622-17396f5a1c68.images[3]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/adb0e3e0-4e21-4332-90c3-1d03465ba0cf.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[3]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/b7e526a8-c2b1-4dc7-ad79-3a0eb6b1ccc2.png` — 1 referência(s): `banners.id=00cc6b46-c45d-4cce-8173-8c5e3a7f5f2a.image_url`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/b8dfddbb-d432-46d7-8dfa-9e0f8bc17fc1.jpg` — 1 referência(s): `products.id=ef77ac78-c358-41a1-8041-7df85c6eff9c.images[1]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ba9d9aeb-34b9-4134-a199-4701fe754ffb.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[6]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/be90fcd3-0292-4b02-b6f3-a2038cee85a8.jpg` — 1 referência(s): `products.id=bb43d124-f186-47c2-9881-ddd95ea033b0.images[5]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/beaece9f-6788-4ffc-a487-a16e759f489a.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[1]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/bf947975-38f0-46ef-b32b-18a10ebe11ea.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[26]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/c4484d42-ae93-4414-b170-154a57f83399.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[2]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ca5f9d29-05a5-4432-b02e-a61482cf847a.jpg` — 1 referência(s): `products.id=e7fa4977-c612-4c31-b622-17396f5a1c68.images[5]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/caaa29af-2106-4abf-9787-128eaa0f4ae5.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[4]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/cc350de4-280e-4255-b6f9-97849e6610b4.jpg` — 1 referência(s): `products.id=bb43d124-f186-47c2-9881-ddd95ea033b0.images[4]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ce250ddd-19fb-4b8f-afde-4b756b594f06.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[26]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/d576b290-5dc7-43ff-85d6-b997d579687d.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[20]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/d7cd78db-d86c-4518-9238-7650837c1228.jpg` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[24]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/d9fd1a3f-0611-43f5-97d5-2136eda2a35b.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[5]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/dbc85855-dcc4-4d29-8b34-fd6cf8f428dc.jpg` — 1 referência(s): `products.id=e7fa4977-c612-4c31-b622-17396f5a1c68.images[7]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/dbcc7a6b-019f-45fe-ab16-73365d8274fa.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[3]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/e0148d51-734f-4ea7-8632-7636574c75b8.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[24]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/e8b50701-96c2-48d7-9c21-d08f34cbb692.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[22]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/e8c1baba-8146-4be1-a233-561170e3dd8c.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[17]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/e8e13ae9-8f86-4dc9-b09d-22d8255a1499.jpg` — 1 referência(s): `catalogs.id=7fdd223f-8529-45e8-b411-011811574c2c.owner_photo_url`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/eaef31b4-e012-4115-a409-18f5319e0e38.png` — 1 referência(s): `products.id=bb43d124-f186-47c2-9881-ddd95ea033b0.images[2]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ef9369cd-167b-470b-830c-451fabe95ff7.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[11]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f05caab2-9163-48e5-8013-b6f9bf4a34bc.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[23]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f1634821-5fe2-47ab-9891-2aff32c480b0.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[21]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f26a76ff-7bd5-4063-9447-9f6fd85e4b15.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[16]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f489e81d-5d31-4375-b222-3ef473ffce8f.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[12]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f514cf9a-ef7e-4e32-a6c6-e1510a1eb719.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[23]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f6031d39-4696-49e8-a3c8-2bd91ab4bf8a.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[25]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f7184745-a10f-40e8-bd47-52f60f596e5c.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[22]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f85971f6-4490-4f9e-ac09-429ef3ad4ad2.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[1]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/f89a0689-357f-434c-8455-e9da2840f829.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[3]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/fa85cce9-9f2d-4644-91e7-77617f023603.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[10]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/fcd4e0b3-5cce-438c-bb84-1491dddb16fc.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[27]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/fcdbae09-3e12-4e3a-99b4-5890c98ce2f2.png` — 1 referência(s): `products.id=628a62a3-8ce6-482a-8021-9ab565c8b62c.images[25]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/fee427f8-b0cc-4751-81c8-c0b69f787927.jpg` — 1 referência(s): `products.id=ffe451cb-ff77-431a-9c2f-24c741a1c0d7.images[5]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/ffd79d25-67f0-4b89-86e4-39714716a1a7.png` — 1 referência(s): `products.id=5e3128f2-0d75-42c0-9134-96c4ffd933c0.images[14]`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/share-1200x630.jpg` — 1 referência(s): `catalogs.id=7fdd223f-8529-45e8-b411-011811574c2c.share_image_url`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/57562cdd-8683-46e6-addd-15a57dcaf8b1.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/58ec71ca-25e9-413b-b78c-8324490e0e91.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[14]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/5b3dd5de-e272-4026-b1dc-f41f952c21fa.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/5c793f6a-a00b-49ab-90d5-7d9609f3f311.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/60289827-a9d8-4e3c-8665-17503622bc40.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/60a6ac8b-c4ca-4ee7-8655-85ba5270dd78.jpg` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/61ffd4a2-e601-40f3-b1a4-049128ad7aed.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/62885c85-0013-4b2d-b855-90dc268c3aa3.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6370104c-a449-4ff5-ac46-6e3b7b6ab488.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/66deabb0-5193-48b6-949e-ca7f63444d21.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[14]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6706ad27-ee73-496b-b014-1dfbf722f1f7.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/681b9b45-79bd-4303-b6b0-c34ebfe84232.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/69e441e9-2151-45c4-9368-84dd25eb1fb2.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6a017ab9-b6df-4230-81b6-3e7a410b29dc.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[26]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6acf2237-3f99-469c-87a1-77337dc43455.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6b22b4a5-391b-4c0a-a6d5-64c6598e4305.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6c91962f-357d-494e-a8ab-3bad72ae12a5.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6d54f329-e360-4c40-a7e8-b9add25a15c0.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/6f79dee4-8943-4cda-b1d1-814ed2607d16.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/739bcc8d-a220-4d76-986d-d1b3ad355e5d.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/75de76db-fb2a-4b9d-b5c6-43c8cf328de7.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[17]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/76a004ec-ec3b-40f5-a8e5-3d4c24fb37d2.jpg` — 1 referência(s): `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/77dfc638-e9f1-490b-be69-d735eff6e325.jpg` — 1 referência(s): `products.id=96066dd5-a4e3-4ac5-a960-d943bd1934ab.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/78620601-21eb-47c5-9833-1a93035875aa.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[22]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7964751b-670e-4f01-bd13-24e5f7d86772.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7b473995-c253-479d-bbf6-fc1d73c25def.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7b5d5af4-436f-4457-b111-9a0b0e4f9bab.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7c2a1bc8-b91a-4917-95d0-445e97b31836.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[17]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7d40c2f8-e312-4c10-9a72-9597f2c5137a.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[17]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/7dc80954-5e12-4430-891a-0bad9116f090.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[23]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/81485136-fa50-45cb-a5b9-e307e7e66aba.png` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[20]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/820c3fd8-b918-4f4d-a58d-d24472817b5e.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8462f1cc-0f57-4ec6-a4db-5802ff5cab33.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[21]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8464d33d-e226-404f-b914-578d9d6a5906.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/86ba99d2-d0d2-4276-a89f-e6978e529c73.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[24]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/86fd72c8-fb34-4a76-bf21-bc96e9019eee.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/877df89e-72ee-4191-98d7-c289b28cfe08.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/87bf423c-d678-4d31-96fd-7430f65b7437.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/894097ec-d6f0-4c2c-9021-81a1d44c7084.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/899496b0-757a-498a-be4b-5eee097f20ee.jpg` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[11]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8bb4e570-7c7a-4af6-ab04-ad6008017964.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8d0a0598-6d4a-4044-8e41-8cab05c8d14d.jpg` — 1 referência(s): `catalogs.id=748aaf66-6425-4386-bd7a-ff07a47ece28.cover_url`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8de08422-e57d-4684-ade7-f1ed3617d199.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/8f3c13ae-f75a-4ee9-b215-201070389fe8.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/91d779fa-ae1e-4f9b-8cc9-8603809be36e.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[17]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/927f7a9f-e169-4667-988a-5055a68eaa54.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[5]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/962b4b94-c9e8-40c6-b36e-966656504070.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9659ae97-e077-4568-94da-f79c52faae45.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/973ded18-e646-46d3-bd74-1a2ba8eace8c.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[27]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/98719b6d-3282-4575-a26e-58260da60321.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[9]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/98caae69-aa4f-4445-89f1-f8ed62e63f7c.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[21]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/99c005bd-dced-4591-bbc8-0506fc031640.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[23]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9a31c2a0-3e4e-46b8-8b5c-1d2f9773bbbc.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[28]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9a516f8c-d7cd-434d-bc7d-d0c041a2ce8b.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9afa5d77-fa88-4e9f-9a1d-71a3c1779592.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9d16d751-cb87-4018-a2c8-d934d887ae6d.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[19]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9d4bb5e8-b5b1-4584-9276-d320575e83f5.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/9e81886f-cd03-4133-b3d8-c63558134af5.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a10f1011-8b0e-45a2-8427-a6bdf7a7fa78.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[5]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a1588517-4ab9-4dc7-9238-19a4a9e51aa6.jpg` — 1 referência(s): `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[5]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a279bfec-8e02-49d6-ad09-4e1b562ef9a9.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[18]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a33e9679-0c2c-44d0-8748-e736c7804016.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[18]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a3940d35-1266-4af1-90e0-1aed3fbd9f9c.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a626f1e9-bd87-4106-8a06-4bc33a585c2d.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[18]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a7b4ce6a-934b-4989-b6e1-79e73764d50d.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/a936de12-8169-4ae4-880d-7b204351e093.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/aa168c85-4ef5-42f5-b560-6c43e43830bf.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[19]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/aa85f075-3e43-40e0-9ae3-8fb2225b14bb.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ac6eafa0-08c5-4459-a532-f3e7d9663c42.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ae0cdd8a-68cd-4441-b119-f31bfd721a73.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[24]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/af2bd344-a27c-4cdf-9ac3-5f7ec915c085.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b0058e93-52b2-4157-a918-b432644a5fcd.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b0440ca7-0d71-4b6a-9ed3-bd4a15f7e395.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b051dc13-b67b-4dbd-bffb-6b673afaa28f.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b13681dd-f682-4495-8958-292a722ed3c0.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b139d6c5-3a1e-4c1b-b983-ad12941b40fc.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[22]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b365ff8a-1ba6-4434-b3a3-c13b20e92039.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[17]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b3a8f5c4-5b2a-4347-8607-d64303862a16.png` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[21]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b4bd01ab-d8bd-498e-8fc5-540bdfd70632.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b512a1bb-da3a-4276-8d4c-2b64b76ae31c.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b5ccd4ff-50c1-41bc-af3e-a4646d8e0b17.jpg` — 1 referência(s): `products.id=3a239566-9036-4243-81fd-b7b32a3c0689.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b6610389-b8f8-493c-8993-62b21abca1fd.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b670ab85-7d0a-40fa-9eb2-fa9f0b5fde3c.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[5]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b8e65fad-e8fe-44c6-a0ad-017d6a3e3cf7.jpg` — 2 referência(s): `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[0]`; `orders.id=aeb17c8c-a85a-42b8-ae99-ced7024f303b.items[0].image`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b9551bce-4f15-439e-9eca-ace849e42f7d.jpg` — 1 referência(s): `products.id=96066dd5-a4e3-4ac5-a960-d943bd1934ab.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/bb37153a-5933-4ae0-a0fd-c885d9ab1357.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/be31ecfa-c7fb-499b-bccd-ba4b74bc1f30.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[5]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/be78b305-dacc-4db9-a929-b638bda2971a.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[11]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/befcc2c6-3613-4499-86ca-765d25197af9.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c13d0606-deff-4043-ac07-8e7eeaf3e732.jpg` — 1 referência(s): `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c1f69b89-4833-450b-9284-41f46de6fc96.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c331b6fd-09a6-477c-937e-ec7c9cb49bd1.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c3857e90-5ca6-4d55-a5ac-2cb350cc151d.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[24]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c4985ae3-da36-4f81-ac2c-323113478c1f.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c4d1070c-ec2c-48ac-9b2a-49b3e1095688.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c52071f3-ed0c-4679-b0bd-52db90d9e832.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c60e896c-e07e-4925-bdda-e4a50794767c.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c6e6664c-05eb-4806-91b1-c2b4a1bc45cc.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c7930373-5720-4062-af8f-6e58fcaca8ff.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c8c029ff-16b9-4185-bba3-9f95308977b0.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[9]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c9385840-ba85-4b9a-b5ac-dc66dd2bbce2.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/c96ed850-28f1-4d9d-b76d-8aa9b8e2e45e.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[24]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ca161edb-b6d7-485a-b6ef-0add5135802d.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cb153647-c977-4abc-97e7-9a65582fc7ee.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[25]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cb46d29a-89d4-410c-8708-f73f63f8a8f6.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[18]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cb676d7b-4bb0-4745-b6d1-1bbcd17a582d.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cd9ba8b7-8453-4f20-a0be-6ac59a4ae050.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[21]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ce1982f2-79d9-4858-9b31-2834a05a7fba.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ce202d22-8516-4fb8-b8c6-b703d918dd59.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cf2591d1-3a22-418f-8000-3edf232ee80d.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[12]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/cfe3e8d1-5b7f-4246-b633-36a353d71d11.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d09a5b09-ac6d-4a27-94e8-389001f33b82.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d1671358-ab37-43a3-a3e7-039d72e0822b.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d2871ef5-5489-4d8b-97e8-de24ea7a2061.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[19]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d2b738cb-8b36-4e35-960d-f4ed07836d81.jpg` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[13]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d81c220d-6708-42f8-972c-180de8cc3847.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[22]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/d91999ba-0992-471a-bebd-b23b02c2cd4d.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[29]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/db02e8d3-7adf-4c5e-9ec7-188cb5ff9fb5.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dbcf2887-e3aa-4442-b2d6-8614ced8f142.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[14]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dbe6419c-bb9e-4a59-b91b-6809030a1716.jpg` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dcf6e4a5-471e-4197-b69d-3d9803c287b3.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dd08dc9e-2dbd-447e-b03d-4c177c4bce66.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dd77fc7e-3d01-49d5-8c46-eca9fbfd1c58.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/de2670d5-2c71-43bb-a3ba-fc5e7ff36d33.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/de462e1a-f0ba-4d98-b1ab-70b65c328027.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[14]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/de96f56f-9587-4070-912a-0ea4c7eefce7.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[11]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/debe8f30-97ed-4bb6-bfb1-3c606b9aba87.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/df8030bc-83ff-44f4-b929-286d0e093e99.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/dfe6d4a2-195d-444b-85fe-0c10198417c3.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[20]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e0148007-f1b6-4bc1-bb30-b6b2e1d3c606.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[23]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e06bc5a7-81d1-49c0-8ed2-43efc14c22ff.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[4]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e079fddc-68e2-4b5d-9f77-6fab844a15fd.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e13d39b9-22be-45b2-9d0d-6bfca47f92c3.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e1d30c59-5d4d-4678-8ee2-8191b4c79c79.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e2cec073-4ee0-414f-8e4a-66c666a04cbe.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e3cd4769-cc36-454c-97fc-da04b1889eef.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e4d9ecfd-6702-4474-a1cc-035253f7991d.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e76c4828-0ab4-4b75-aef0-e957757d3a11.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e7a956bd-d314-4b42-b13d-498af8240efa.jpg` — 1 referência(s): `products.id=112a7014-b6e9-40d4-a0c4-86c0150cb234.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/e97439a9-c8d9-4a5b-a159-2dda9cfab5dd.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[11]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ea49ac5f-7a32-4cee-8588-ff3923e253f9.jpg` — 1 referência(s): `catalogs.id=748aaf66-6425-4386-bd7a-ff07a47ece28.logo_url`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ea77446b-9b0d-4867-8f85-44396de5b6e2.jpg` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ec1885fb-6073-4c33-83e8-672a246e157e.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[18]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ecbef29f-5e33-49f2-a868-de407d2ed708.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/edfb5a14-d83e-4fcf-be37-ac956f17b547.jpg` — 1 referência(s): `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ee27622f-a149-4160-b383-b5b09177ef19.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[10]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ee27f9a5-34e6-4253-8be1-9245079212ce.jpg` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[15]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ee85a9c8-bc37-4af6-a543-3485f34b1de8.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[9]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/eede73fb-ec97-4601-8b95-976a18399c91.png` — 1 referência(s): `products.id=96066dd5-a4e3-4ac5-a960-d943bd1934ab.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ef11d23f-8434-4e75-8d01-5174d3bfaa51.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ef30bae0-c7ae-45f5-ba3f-1a61c3df398e.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[26]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/efc1ab2b-53fb-4f53-9f28-37874a5c6c3f.jpg` — 1 referência(s): `products.id=2fd444a4-5c10-4a4c-b152-34ec280212dd.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/efdf2402-ba5a-491a-9367-e9e099468de6.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[9]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f0b30393-12f8-4d0e-ae91-b4b78908cd0a.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[19]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f0e6f01a-7b76-4b38-a5a6-6b51cf40de9a.png` — 1 referência(s): `products.id=db0a7544-28e3-4787-82c1-c1b3ea4c2dcb.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f1beb45b-4a75-4371-8dd5-c633e0c3e755.jpg` — 1 referência(s): `products.id=1081feda-8eec-47a4-a347-3b034ed0493b.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f2f118c2-d64a-4f64-9417-256d392ac445.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[3]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f2fbb264-def6-43a4-abad-eee5cdac2e4b.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f33633b4-b1e4-475e-a1c7-d95d036b7dfe.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[26]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f44e3578-4dd7-4735-85aa-cf26be600022.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[16]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f4f53813-f0b7-47c2-9716-1bc62f4c714b.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f5614295-b5a2-4376-bd2d-51f955b1e9ce.jpg` — 1 referência(s): `products.id=6fdb801c-121f-4be4-8cdc-28b57ec05136.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f67677fa-4571-4752-aef8-6fb13b542180.png` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f78ddf70-e760-47b7-8863-9a7899f4a130.jpg` — 1 referência(s): `products.id=2ef121b8-34d5-4554-8473-b004837a4537.images[27]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f7ae429b-b479-4382-85ee-640696862f1a.jpg` — 1 referência(s): `products.id=57dc8360-5d70-4025-81c7-7a1f964d42c8.images[20]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f82a868a-159a-4171-8ae7-0e26137ae574.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[7]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f84ab6d5-30ff-4681-b7ca-5fb9e35f889e.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[1]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f8cc20e8-b080-4177-90a4-8d7d9b76e762.jpg` — 1 referência(s): `products.id=485fcc32-0c2d-47c1-81ed-794d0db7f73d.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f8fadb35-a262-4c81-9245-5b3bf9d1c3a0.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[9]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f90e5692-d681-40f3-ad25-0c61ce13f43f.png` — 1 referência(s): `products.id=1e9b9fe4-6a5e-445b-89e4-09a633c3cfd1.images[25]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/f9287e72-9a20-49c4-86e3-318c2d008595.jpg` — 1 referência(s): `products.id=b73e4cae-1306-47ff-ad3c-93822d729e08.images[8]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/fad515b5-7f87-480f-84ca-50e25355f0fd.jpg` — 1 referência(s): `products.id=8ded6e06-9938-4c03-92b9-61b5969aae6d.images[20]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/fb6c049b-05b4-4cfe-b4a5-3cc627a81bd1.jpg` — 1 referência(s): `products.id=19a08d6f-e110-4a49-ab99-7381298e878f.images[6]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/fc2cd08f-42ad-4239-aba3-91388bfe465b.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[2]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/fd35654e-7b09-46b6-9764-aecc4ed50b49.jpg` — 1 referência(s): `products.id=c721044d-58d7-4a87-a750-39145e0d6504.images[0]`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/ff58368e-3fe2-4fbc-8c47-ce286b96d171.jpg` — 1 referência(s): `products.id=eac829b5-b4b3-4224-bf7d-58c5603e0c1b.images[10]`

## Escopo e normalização

- Listagem Supabase Storage completa por prefixo, páginas de 100 com offset incrementado em 100, sem duplicar caminhos: 1304 objetos, 40 chamadas, tamanhos conhecidos em todos.
- OpenAPI PostgREST consultado (30 definições); referências contabilizadas nas tabelas-fonte `catalogs`, `products`, `banners`, `orders`, `product_testimonials` e `digital_deliveries`. A view `catalogs_public` replica `catalogs` e foi excluída para não contar os mesmos valores duas vezes.
- Campos/estruturas: `catalogs.logo_url/cover_url/share_image_url/owner_photo_url/pix_qr_path`; `products.images[]` e imagens aninhadas em `checkout_desktop_config/checkout_mobile_config`; `banners.image_url`; snapshots em `orders.items`; demais campos das duas tabelas verificadas.
- Caminhos URL: decodificação por segmento, sem transformar barras codificadas em separadores; Unicode NFC; assinaturas e query strings não fazem parte da chave. Contagem é por caminho canônico do objeto, não por URL assinada/variante.
- Variações de URL por um mesmo par origem/caminho: 0. Colisões de normalização que apontem para chaves distintas: 0.
- O bucket `digital-products` não foi listado, baixado ou alterado. 168 caminhos em `catalog-images` são imagens de catálogo de produtos marcados como digitais; não são arquivos de entrega digital.

### Referências por tabela

| Tabela | Pares objeto-origem |
|---|---:|
| `catalogs` | 83 |
| `products` | 738 |
| `orders` | 8 |
| `banners` | 18 |

### Caminhos compartilhados por múltiplos campos/linhas

- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/a2a4dfbe-73bd-42dc-b4ca-eb2aa390beeb.png` — 2 referências: `products.id=687ad9e5-6fca-431d-ba4d-aa3bfac6771b.images[0]`; `orders.id=a8addd5a-e471-4fd3-bc30-79070a14cdc3.items[0].image`
- `catalog-images/6f15a311-95a3-4719-bec7-ccf2c003864a/4eabca47-4661-47dd-ba08-ed3839509b86.jpeg` — 2 referências: `products.id=ac88ad71-a563-4bc8-bad0-f2d8c17ba349.checkout_desktop_config.banner.imageUrl`; `banners.id=e2640d70-46cd-4bde-b1f9-d0be4a012023.image_url`
- `catalog-images/6f15a311-95a3-4719-bec7-ccf2c003864a/662842d9-735c-4efb-b104-e8715afd8c88.png` — 2 referências: `products.id=8b88472f-d891-4fc6-b73c-da6f59bb9e2a.images[0]`; `orders.id=736c22fb-8449-43ea-9249-bfac62ee4a18.items[0].image`
- `catalog-images/6f15a311-95a3-4719-bec7-ccf2c003864a/77fa15da-9ad7-481c-a218-6a627bca38f2.png` — 2 referências: `products.id=8b88472f-d891-4fc6-b73c-da6f59bb9e2a.checkout_desktop_config.banner.imageUrl`; `banners.id=2e209ac6-58f0-415c-9b65-c45e6e456fc6.image_url`
- `catalog-images/6f15a311-95a3-4719-bec7-ccf2c003864a/db284b3c-d94c-4ded-a439-2ea27e36c5ab.jpeg` — 2 referências: `products.id=8c090408-a279-4fd9-b842-b9fd7150e7d2.checkout_desktop_config.banner.imageUrl`; `banners.id=e5feee7d-836a-447f-94d1-0b8dfe59ba87.image_url`
- `catalog-images/81dd3fb4-1af8-479a-8d2f-c3c58c0ed60b/14a9cb37-75c5-49db-8b4e-8958fefe5f73.jpg` — 2 referências: `products.id=edccee1f-a651-4054-b643-8e35667b9ce4.images[0]`; `orders.id=10321852-370f-4270-a7b1-dbfeb09c37fd.items[0].image`
- `catalog-images/6c8e20d2-bc0a-4136-a7cb-332b44af1755/b8e65fad-e8fe-44c6-a0ad-017d6a3e3cf7.jpg` — 2 referências: `products.id=1e5f2556-01f2-458f-bdcb-ca921d530b15.images[0]`; `orders.id=aeb17c8c-a85a-42b8-ae99-ced7024f303b.items[0].image`
- `catalog-images/85301ad6-6c5b-460a-b2d1-be26455f0df1/0cb579fb-08f6-440f-b542-b9e6aa6eeb25.png` — 2 referências: `products.id=46ae42bf-d5f6-4355-bd5b-2c7a3c306ecf.images[0]`; `orders.id=5ac3bd73-1778-4922-b728-291675ba011a.items[0].image`
- `catalog-images/5b721660-98bc-485b-a5f1-a4c305059937/8d33744c-dc3d-4cc8-8961-3a432f53719a.jpg` — 4 referências: `products.id=ef77ac78-c358-41a1-8041-7df85c6eff9c.images[0]`; `orders.id=91a61214-bd08-4cb3-a26e-d4bfe56496f3.items[0].image`; `orders.id=8f954456-227f-456e-9204-2dfe72f147e9.items[0].image`; `orders.id=03595a7f-e3d7-451f-8c32-84cc45f4210d.items[0].image`

### Finalidade — objetos (categorias podem se sobrepor)

| Finalidade | Objetos |
|---|---:|
| `logo` | 25 |
| `catalog_cover` | 23 |
| `share_image` | 11 |
| `profile_photo` | 21 |
| `pix_qr` | 3 |
| `digital_product_image` | 168 |
| `product_image` | 567 |
| `order_snapshot` | 6 |
| `product_checkout_art` | 3 |
| `banner` | 18 |

## Inventário completo

| Extensão | Objetos |
|---|---:|
| `.jfif` | 13 |
| `.jpeg` | 239 |
| `.jpg` | 643 |
| `.png` | 405 |
| `.webp` | 4 |

O CSV contém uma linha para cada um dos 1.304 objetos: caminho/bucket, tamanho, formato/MIME, largura/altura/pixels, SHA-256, origens/quantidade de referências, finalidade, presença/hash do backup Stage3 e estado/razão de compatibilidade WebP. O JSON contém os mesmos 1.304 objetos, uma lista detalhada dos 836 referenciados, os 847 pares objeto-origem e as 293 linhas da reconciliação histórica.

## Backups Categoria A

- Raiz independente: `C:\Secure\Backups\vitrine-storage-cleanup-A-20261205T051211Z`
- Arquivos: 86; tamanho agregado: 124.794.340 bytes.
- Verificação de leitura e SHA-256: 86/86 confirmados; nenhum arquivo foi lido para modificação, movido, regravado ou excluído por esta etapa.
- 0 paths da Categoria A aparecem com referência direta na varredura atual; lista por linha consta no JSON.
- Esses backups são para os 86 paths específicos. Nenhum dos outros objetos tem backup Stage3 atribuído; não foi criado backup novo nesta auditoria.

## Compatibilidade observada — sem mutações

- `optimizedImageUrl()` já usa Supabase ImgProxy com `resize=contain`, `format=webp`, q=82 e larguras 400/800/1200. Testes HTTP somente leitura de PNG/JPG/JPEG/JFIF: objeto original 200 com MIME original; transformação 200 com `Content-Type: image/webp`, `Cache-Control: public, max-age=31536000` e bytes RIFF/WEBP.
- A resposta de HEAD para os objetos públicos testados mostrou `Cache-Control: private, no-cache`; não generalizar esse header para todos os objetos/URLs assinados sem teste específico. Transformações ImgProxy observadas usam cache longo.
- React usa a transformação e cai para a URL original salva quando há erro. Editor, vitrine, banners, checkout, zoom e carrinho compartilham esses utilitários.
- Upload atual cria paths com extensão original e informa cacheControl de 1 ano; o URL salvo é assinado por 10 anos. `publicImageUrl()` produz URL pública estável para crawlers.
- Meta `image_link` usa `products.images[0]`; o cache externo da Meta não é invalidado por alterar Storage.
- Open Graph prioriza `share_image_url`, depois capa/logo; para share image, o código declara `og:image:type=image/jpeg`. Esses tipos não devem ser convertidos por substituição simples.
- Supabase documenta que Smart CDN invalida objetos alterados (até 60 s), mas browser cache pode continuar com a cópia anterior. A documentação de upload recomenda evitar overwrite quando possível e usar path novo para evitar propagação/stale content.

## Comparação das estratégias WebP

| Estratégia | URL/extensão/MIME | Cache e rollback | Storage/externos | Decisão técnica |
|---|---|---|---|---|
| **A. Sobrescrever mesmo path** | URL textual permanece; extensão .jpg/.png passa a conter WebP. Só seria coerente definindo MIME WebP, ainda com extensão discordante. | Smart CDN pode invalidar em até 60 s; browsers e crawlers podem reter versões antigas. Rollback exige subir binário antigo ao mesmo URL. | Possível risco para OG image/jpeg, Meta image_link, ImgProxy, URLs assinadas e links externos; não há prova de todos os consumidores. Economiza Storage imediatamente. | **Não recomendar** sem teste por tipo de uso e decisão expressa sobre URL/MIME/cache. |
| **B. Novo path .webp + atualizar referências** | Extensão e MIME corretos; novos URLs/chaves de cache. | Rollback é DB→path original enquanto o original fica intocado. | Links externos antigos continuam abrindo original enquanto este existir; Storage aumenta durante coexistência. Meta pode precisar de sync separado. | **Mais seguro tecnicamente** para arquivos internos; retire originais apenas após política de URLs externos e autorização. |
| **C. Original + WebP durante transição** | Cada path mantém formato/MIME coerentes. | Melhor rollback e observação; original continua disponível a URLs e caches antigos. | Maior consumo durante a fase e sem redução de quota enquanto ambos forem mantidos. Apagar o original depois pode quebrar URLs antigas. | **Recomendado como fase inicial** de um piloto em novo path. |

Não há solução que simultaneamente remova os bytes originais do Storage e garanta para sempre que URLs públicas externas antigas continuem servindo o original, sem camada de redirecionamento/indireção ou política explícita de aposentadoria dessas URLs.

## Proteção de qualidade e plano futuro em lotes de 25

Pré-filtro do inventário: 564 caminhos são exclusivamente imagens de produtos físicos; 535 deles não têm alpha possível e estão abaixo de 30 MP. A simulação antiga q=82 full-resolution estima saída menor em 530 desses caminhos, mas não mede PSNR full-resolution nem aprovação visual — nenhum é considerado aprovado por esse número.

1. Planejar apenas objetos físicos com finalidade exclusivamente `product_image`; excluir QR Pix, snapshots de pedidos, share/OG, logos, capas, perfil, banners, arte de checkout, imagens de produtos digitais e paths sem referência.
2. Excluir na primeira seleção PNG com alpha possível; qualquer exceção exige teste alpha exato e revisão individual.
3. No momento da autorização do lote: refazer a consulta, congelar manifesto de 25 caminhos, baixar cada original para backup independente fora do Supabase, validar SHA-256 e tamanho antes de converter.
4. Converter cópia local sem resize/crop/zoom; exigir dimensão/largura/altura/orientação/alpha, avaliação visual individual, hash e economia. Falha em qualquer critério mantém o original.
5. Se opção B/C: gravar WebP em novo `.webp`, validar MIME/ImgProxy/URL, só então atualizar exatamente as referências atuais; desktop/celular, editor, vitrine, checkout e Meta devem ser checados sem criar pedidos/pagamentos. Preservar originals para rollback.
6. Rollback: restaurar cada referência para o path original registrado; manter o original sem modificação. Nenhuma exclusão de original faz parte do piloto sem autorização separada.
7. Lote de 25 é somente um plano; não há lista de 25 congelada nem conversão aprovada nesta etapa.

### Fontes de compatibilidade

- [Supabase Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn)
- [Supabase Standard Uploads — overwrite e content type](https://supabase.com/docs/guides/storage/uploads/standard-uploads)
- [Supabase Purge CDN Cache](https://supabase.com/docs/guides/storage/cdn/purge-cdn-cache)
- Código local: `src/lib/imageUrls.ts`, `src/lib/catalog.ts`, `src/routes/c.$slug.tsx`, `supabase/functions/_shared/meta-api.ts`.

## Limites e efeitos

- A leitura da referência DB não prova uso externo de caminhos sem referência direta.
- O probe de MIME/ImgProxy foi HEAD/GET de amostras originais; não se enviou WebP a um path de produção, portanto o comportamento de overwrite com extensão incompatível continua deliberadamente não testado.
- Nenhum upload, substituição, exclusão, alteração de banco/URL, migration, deploy, homologação ou modificação dos backups foi executado.
- Os relatórios Stage4–8 que usavam os 543 refs e 761 sem referência devem ser tratados como supersedidos para classificação de referência; suas métricas de inventário/hash continuam úteis conforme descrito acima.

