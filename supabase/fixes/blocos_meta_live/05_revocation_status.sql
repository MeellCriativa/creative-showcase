-- Meta App Review (Etapa 18) — aplicar em HOMOLOGAÇÃO (ardpqimdllzbbdvwamkh).
-- Não aplicar em produção sem autorização explícita. Original: supabase/migrations/20261130000100_meta_revocation_status.sql

-- Meta App Review — registro do resultado da revogação remota (30/11/2026)
-- Aditivo: colunas nullable; nenhum token é mantido para tentar de novo.

alter table public.meta_catalog_connections
  add column if not exists remote_revocation_status text;

alter table public.meta_catalog_connections
  add column if not exists remote_revocation_attempted_at timestamptz;

-- Estados possíveis escritos apenas pela service_role:
-- 'revoked' | 'failed' | 'skipped'
-- 'skipped' significa que não havia token legível para revogar.

notify pgrst, 'reload schema';
