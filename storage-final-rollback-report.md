# Relatório de rollback — lote WebP 25

**Estado atual:** rollback não executado nem necessário. O lote está funcional; os 25 originais seguem preservados nos paths originais. Nenhum original foi sobrescrito ou apagado.

## Impacto atual conhecido

- 19 novos objetos WebP em `catalog-images`.
- 19 referências do catálogo passaram a apontar aos novos paths, distribuídas em 15 registros: produtos, banners e uma foto de perfil.
- 6 imagens permaneceram no original por não passarem o gate de conversão.
- Nenhum deploy, pedido ou pagamento associado.

## Procedimento seguro se for necessário reverter referências

1. Interromper alterações concorrentes e obter uma cópia atual dos 15 registros tocados.
2. Usar o snapshot privado `C:\Secure\Backups\vitrine-webp-batch-01-20261205T085256Z\webp-batch-25-production-reference-rollback-private.json` como referência dos paths antigos. **Não publicar seu conteúdo:** inclui URLs assinadas.
3. Antes de escrever, confirmar que cada valor atual ainda corresponde ao WebP deste lote. Se algum campo/array mudou depois da migração, parar e reconciliar manualmente.
4. Em `products.images`, trocar apenas cada path WebP listado pelo caminho original correspondente, preservando os demais itens e a ordem do array. Em banners/perfil, restaurar somente o campo e o path específicos.
5. Confirmar via leitura que as 19 referências voltaram aos paths originais e que não restou referência para os novos objetos; revalidar URL pública e ImgProxy para as imagens.
6. Repetir o smoke de vitrine e checkout sem finalizar pedido ou pagamento.
7. **Não apagar os 19 WebPs automaticamente.** Deixá-los no Storage até autorização separada e confirmação de que URLs/cache externos não dependem deles.

## Backups

Os 25 originais têm cópia byte a byte independente em `C:\Secure\Backups\vitrine-webp-batch-01-20261205T085256Z`, com SHA-256 conferido 25/25. Como os originais continuam íntegros no Storage, uma restauração de arquivo binário não é necessária. O manifesto por objeto está em `storage-final-backup-manifest.json`.

**Não executar** delete amplo, overwrite do original, reset de banco ou limpeza dos objetos neste rollback. A alteração de código/deploy não faz parte do lote.
