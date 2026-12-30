-- Adds an independent Facebook link and moves legacy Facebook URLs out of instagram_url.
begin;

alter table public.catalogs
  add column if not exists facebook_url text;

update public.catalogs
set facebook_url = instagram_url,
    instagram_url = null
where (facebook_url is null or btrim(facebook_url) = '')
  and instagram_url ~* '^(https?://)?([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.watch)(/|[?#]|$)';

do $$
declare
  existing_columns text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position)
  into existing_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'catalogs_public'
    and column_name <> 'facebook_url';

  if existing_columns is null then
    raise exception 'catalogs_public must exist before adding facebook_url';
  end if;

  execute format(
    'create or replace view public.catalogs_public as select %s, facebook_url from public.catalogs',
    existing_columns
  );
end
$$;

grant select on public.catalogs_public to anon, authenticated;
notify pgrst, 'reload schema';

commit;
