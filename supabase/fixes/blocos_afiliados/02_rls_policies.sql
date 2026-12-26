-- Afiliados nativos: RLS, permissões e políticas; executar em ordem.
begin;

alter table public.affiliate_profiles enable row level security;
alter table public.catalog_affiliates enable row level security;
alter table public.affiliate_product_links enable row level security;
alter table public.affiliate_commissions enable row level security;

revoke all on public.affiliate_profiles from anon, authenticated;
revoke all on public.catalog_affiliates from anon, authenticated;
revoke all on public.affiliate_product_links from anon, authenticated;
revoke all on public.affiliate_commissions from anon, authenticated;

grant select, insert, update on public.affiliate_profiles to authenticated;
grant select, update on public.catalog_affiliates to authenticated;
grant select on public.affiliate_product_links to authenticated;
grant select on public.affiliate_commissions to authenticated;
grant all on public.affiliate_profiles to service_role;
grant all on public.catalog_affiliates to service_role;
grant all on public.affiliate_product_links to service_role;
grant all on public.affiliate_commissions to service_role;

drop policy if exists affiliate_profiles_self_read on public.affiliate_profiles;
create policy affiliate_profiles_self_read on public.affiliate_profiles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists affiliate_profiles_self_insert on public.affiliate_profiles;
create policy affiliate_profiles_self_insert on public.affiliate_profiles
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists affiliate_profiles_self_update on public.affiliate_profiles;
create policy affiliate_profiles_self_update on public.affiliate_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists affiliate_profiles_store_owner_read on public.affiliate_profiles;
create policy affiliate_profiles_store_owner_read on public.affiliate_profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.catalog_affiliates ca
      join public.catalogs c on c.id = ca.catalog_id
      where ca.affiliate_user_id = affiliate_profiles.user_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists catalog_affiliates_self_read on public.catalog_affiliates;
create policy catalog_affiliates_self_read on public.catalog_affiliates
  for select to authenticated
  using (affiliate_user_id = auth.uid());

drop policy if exists catalog_affiliates_store_owner_read on public.catalog_affiliates;
create policy catalog_affiliates_store_owner_read on public.catalog_affiliates
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists catalog_affiliates_self_join on public.catalog_affiliates;

drop policy if exists catalog_affiliates_store_owner_update on public.catalog_affiliates;
create policy catalog_affiliates_store_owner_update on public.catalog_affiliates
  for update to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists affiliate_product_links_affiliate_read on public.affiliate_product_links;
create policy affiliate_product_links_affiliate_read on public.affiliate_product_links
  for select to authenticated
  using (exists (
    select 1 from public.catalog_affiliates ca
    where ca.id = affiliate_product_links.catalog_affiliate_id
      and ca.affiliate_user_id = auth.uid()
  ));

drop policy if exists affiliate_product_links_store_owner_read on public.affiliate_product_links;
create policy affiliate_product_links_store_owner_read on public.affiliate_product_links
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = affiliate_product_links.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists affiliate_commissions_affiliate_read on public.affiliate_commissions;
create policy affiliate_commissions_affiliate_read on public.affiliate_commissions
  for select to authenticated
  using (exists (
    select 1 from public.catalog_affiliates ca
    where ca.id = affiliate_commissions.catalog_affiliate_id
      and ca.affiliate_user_id = auth.uid()
  ));

drop policy if exists affiliate_commissions_store_owner_read on public.affiliate_commissions;
create policy affiliate_commissions_store_owner_read on public.affiliate_commissions
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = affiliate_commissions.catalog_id and c.user_id = auth.uid()
  ));

commit;
