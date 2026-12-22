-- Product MP4 gallery media uses a dedicated public bucket with a strict
-- per-object size/MIME cap; the existing catalog-images bucket is untouched.
begin;

alter table public.products
  add column if not exists video_path text,
  add column if not exists video_poster_path text,
  add column if not exists video_position integer,
  add column if not exists video_size_bytes bigint,
  add column if not exists video_checksum text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_video_position_nonnegative'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_video_position_nonnegative
      check (video_position is null or video_position >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_video_size_limit'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_video_size_limit
      check (video_size_bytes is null or video_size_bytes between 1 and 52428800);
  end if;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-videos', 'product-videos', true, 52428800, array['video/mp4']::text[])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists product_videos_public_read on storage.objects;
create policy product_videos_public_read
  on storage.objects for select to public
  using (bucket_id = 'product-videos');

drop policy if exists product_videos_owner_insert on storage.objects;
create policy product_videos_owner_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and lower(name) ~ '^[0-9a-f-]+/[0-9a-f]{64}\.mp4$'
  );

drop policy if exists product_videos_owner_delete on storage.objects;
create policy product_videos_owner_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create index if not exists products_video_path_idx
  on public.products (video_path)
  where video_path is not null;
create index if not exists products_video_poster_path_idx
  on public.products (video_poster_path)
  where video_poster_path is not null;

comment on column public.products.video_path is
  'Content-addressed MP4 object path in the public product-videos bucket.';
comment on column public.products.video_poster_path is
  'Generated JPEG poster path in catalog-images; prevents loading the video to render gallery previews.';
comment on column public.products.video_position is
  'Zero-based insertion slot of the product video among images in the gallery.';

notify pgrst, 'reload schema';
commit;
