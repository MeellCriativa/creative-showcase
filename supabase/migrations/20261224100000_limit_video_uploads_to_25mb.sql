-- Reduce the maximum size for both product and highlight MP4 videos.
-- Existing videos are checked before the stricter database constraint is added.
begin;

do $$
begin
  if exists (
    select 1
    from public.products
    where video_size_bytes > 26214400
  ) then
    raise exception 'A product video is larger than 25 MiB; replace it before applying this limit.';
  end if;

  if exists (
    select 1
    from storage.objects
    where bucket_id = 'product-videos'
      and nullif(metadata->>'size', '')::bigint > 26214400
  ) then
    raise exception 'A stored video is larger than 25 MiB; remove or replace it before applying this limit.';
  end if;

  if not exists (
    select 1 from storage.buckets where id = 'product-videos'
  ) then
    raise exception 'The product-videos bucket is missing.';
  end if;
end
$$;

update storage.buckets
set file_size_limit = 26214400
where id = 'product-videos';

alter table public.products
  drop constraint if exists products_video_size_limit;

alter table public.products
  add constraint products_video_size_limit
  check (video_size_bytes is null or video_size_bytes between 1 and 26214400);

notify pgrst, 'reload schema';

commit;
