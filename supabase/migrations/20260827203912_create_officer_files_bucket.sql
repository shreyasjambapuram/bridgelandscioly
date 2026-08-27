-- Public bucket so download links work without signing; 10 MB ceiling matches
-- the limit OfficerFiles.jsx enforces client-side.
insert into storage.buckets (id, name, public, file_size_limit)
values ('officer-files', 'officer-files', true, 10485760)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

-- Same caveat as the table policies: the app has no Supabase session, so these
-- grant the anon role access. Scoped to this one bucket.
create policy "officer files read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'officer-files');

create policy "officer files insert"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'officer-files');

create policy "officer files update"
  on storage.objects for update to anon, authenticated
  using (bucket_id = 'officer-files')
  with check (bucket_id = 'officer-files');

create policy "officer files delete"
  on storage.objects for delete to anon, authenticated
  using (bucket_id = 'officer-files');
