# Rollback — limpeza do Storage Etapa 15

## Estado desta execução

Nenhum objeto foi removido, sobrescrito ou movido e nenhuma referência do banco foi modificada. **Não há rollback a executar.** O inventário depois da auditoria continua em 1.363 objetos / 1.531.665.103 B.

## Se uma remoção futura, expressamente aprovada, precisar ser desfeita

1. Interromper qualquer outra limpeza; confirmar o path, bucket e tamanho atual antes de reenviar.
2. Localizar a cópia independente verificada no [manifesto](storage-cleanup-backup-manifest.json); recalcular SHA-256 e MIME do arquivo de backup.
3. Fazer upload do original ao mesmo bucket e mesmo path **somente se o object estiver ausente**; usar o MIME original e `upsert=false`. Nunca sobrescrever um path que já contenha um object.
4. Conferir HTTP 200, MIME, tamanho e SHA-256 do object restaurado; validar a URL pública e a transformação ImgProxy.
5. Se alguma referência de banco tiver sido alterada em uma operação autorizada futura, restaurar apenas os valores exatos que essa operação mudou, preservando edições concorrentes; nenhuma alteração de banco faz parte do estado atual.
6. Revalidar vitrine, mídia, banner e checkout sem criar pedido ou pagamento.

## Limite importante

Restaurar object binário devolve a URL do Supabase a 200, mas pode haver período de indisponibilidade entre delete e restore e propagação de CDN/cache. Não apague path antigo enquanto uso externo for desconhecido: não há redirect de legado sob controle da Vitrine para o hostname `wdcufpvlbisnqtvmbyso.supabase.co`.

Backups existentes foram apenas lidos e rehashados; não foram alterados nesta etapa. `digital-products` permaneceu intocado.
