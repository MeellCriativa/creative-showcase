-- Meta Live readiness — bloco 2/3: um catálogo Meta só pode pertencer a uma loja ativa.
-- Antes de rodar, confira se não há duplicatas (a consulta deve devolver 0 linhas):
-- select catalog_id_meta, count(*)
--   from public.meta_catalog_connections
--  where catalog_id_meta <> '' and sync_status <> 'disconnected'
--  group by catalog_id_meta having count(*) > 1;

create unique index if not exists meta_connections_active_catalog_meta_uidx
  on public.meta_catalog_connections (catalog_id_meta)
  where catalog_id_meta <> '' and sync_status <> 'disconnected';
