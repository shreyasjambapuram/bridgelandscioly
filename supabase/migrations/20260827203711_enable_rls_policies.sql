-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
--
-- IMPORTANT: the portal does not authenticate against Supabase. The admin
-- passcode is compared in client-side JavaScript and `isAdmin` is a
-- localStorage flag, so every request arrives with the `anon` role. These
-- policies therefore grant anon full access to the portal's tables.
--
-- The practical consequence: anyone who reads the site's JavaScript gets the
-- publishable key and can read or modify this data. RLS is still enabled so
-- that locking this down later is a policy change, not a rewrite -- see
-- SUPABASE_SETUP.md for the Google-sign-in path.
-- ─────────────────────────────────────────────────────────────────────────


alter table public.members enable row level security;
alter table public.point_transactions enable row level security;
alter table public.meeting_links enable row level security;
alter table public.signup_links enable row level security;
alter table public.deadlines enable row level security;
alter table public.notes enable row level security;
alter table public.practice_tests enable row level security;
alter table public.study_hours enable row level security;
alter table public.officer_files enable row level security;

-- Readable by anyone using the site.
create policy "public read"   on public.members for select to anon, authenticated using (true);
create policy "public read"   on public.point_transactions for select to anon, authenticated using (true);
create policy "public read"   on public.meeting_links for select to anon, authenticated using (true);
create policy "public read"   on public.signup_links for select to anon, authenticated using (true);
create policy "public read"   on public.deadlines for select to anon, authenticated using (true);
create policy "public read"   on public.notes for select to anon, authenticated using (true);
create policy "public read"   on public.practice_tests for select to anon, authenticated using (true);
create policy "public read"   on public.study_hours for select to anon, authenticated using (true);
create policy "public read"   on public.officer_files for select to anon, authenticated using (true);

-- Writable because the app has no server-side notion of who an officer is.
create policy "public insert" on public.members for insert to anon, authenticated with check (true);
create policy "public update" on public.members for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.members for delete to anon, authenticated using (true);

create policy "public insert" on public.point_transactions for insert to anon, authenticated with check (true);
create policy "public update" on public.point_transactions for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.point_transactions for delete to anon, authenticated using (true);

create policy "public insert" on public.meeting_links for insert to anon, authenticated with check (true);
create policy "public update" on public.meeting_links for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.meeting_links for delete to anon, authenticated using (true);

create policy "public insert" on public.signup_links for insert to anon, authenticated with check (true);
create policy "public update" on public.signup_links for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.signup_links for delete to anon, authenticated using (true);

create policy "public insert" on public.deadlines for insert to anon, authenticated with check (true);
create policy "public update" on public.deadlines for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.deadlines for delete to anon, authenticated using (true);

create policy "public insert" on public.notes for insert to anon, authenticated with check (true);
create policy "public update" on public.notes for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.notes for delete to anon, authenticated using (true);

create policy "public insert" on public.practice_tests for insert to anon, authenticated with check (true);
create policy "public update" on public.practice_tests for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.practice_tests for delete to anon, authenticated using (true);

create policy "public insert" on public.study_hours for insert to anon, authenticated with check (true);
create policy "public update" on public.study_hours for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.study_hours for delete to anon, authenticated using (true);

create policy "public insert" on public.officer_files for insert to anon, authenticated with check (true);
create policy "public update" on public.officer_files for update to anon, authenticated using (true) with check (true);
create policy "public delete" on public.officer_files for delete to anon, authenticated using (true);
