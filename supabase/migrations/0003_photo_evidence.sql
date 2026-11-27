-- SiteScribe: photo evidence on findings (D-058). Run once in the Supabase SQL editor after 0002. Safe to re-run.
--
-- Photos live in a PRIVATE bucket at  <inspection id>/<photo id>.jpg . Only the owner of that inspection can
-- upload, view (via short-lived signed URLs) or delete them. JPEG only, at most 1 MB each; the browser
-- re-encodes every photo (about 1600 px, location data removed) before upload.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finding-photos', 'finding-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- True when the first folder of the object path is an inspection the current user owns.
create or replace function public.owns_photo_path(p_name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.inspections i
     where i.id::text = (storage.foldername(p_name))[1]
       and i.owner_id = auth.uid()
  );
$$;
revoke all on function public.owns_photo_path(text) from public, anon;
grant execute on function public.owns_photo_path(text) to authenticated;

drop policy if exists "finding-photos: read own" on storage.objects;
create policy "finding-photos: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'finding-photos' and public.owns_photo_path(name));

drop policy if exists "finding-photos: upload own" on storage.objects;
create policy "finding-photos: upload own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'finding-photos'
    and public.owns_photo_path(name)
    and name ~ '^[0-9a-f-]{36}/pho-[a-z0-9]{8,32}\.jpg$'
  );

drop policy if exists "finding-photos: delete own" on storage.objects;
create policy "finding-photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'finding-photos' and public.owns_photo_path(name));
-- No UPDATE policy: a photo is never replaced in place (no silent evidence swaps).

-- Shared demo account (D-059): the app lists the caller's photos older than p_hours and deletes them through
-- the Storage API (deleting rows here would leave the files behind). Only the caller's own photos are listed;
-- the app calls this for the demo account only.
create or replace function public.expired_demo_photo_paths(p_hours integer)
returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name
    from storage.objects o
   where o.bucket_id = 'finding-photos'
     and o.created_at < now() - make_interval(hours => greatest(p_hours, 1))
     and public.owns_photo_path(o.name)
   order by o.created_at
   limit 50;
$$;
revoke all on function public.expired_demo_photo_paths(integer) from public, anon;
grant execute on function public.expired_demo_photo_paths(integer) to authenticated;
