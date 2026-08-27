# Supabase backend

The portal now runs on Supabase Postgres instead of Firestore. Firebase has been
removed from the project entirely.

| | |
|---|---|
| Project | **Scioly Portal** |
| Ref | `bnlsfuefvoxteeqjctvc` |
| Region | `us-east-2` |
| URL | https://bnlsfuefvoxteeqjctvc.supabase.co |
| Dashboard | https://supabase.com/dashboard/project/bnlsfuefvoxteeqjctvc |
| Plan | Free ($0/month) |

Nothing needs to be configured by hand — the schema, RLS policies, seed data and
storage bucket are all applied and the site reads and writes them today.

## Schema

```
members ──┬─< point_transactions        one row per points award
          └─< study_hours

meeting_links   signup_links   deadlines   notes   practice_tests   officer_files

member_totals   (view: totals derived from the ledger)
```

The important change is `point_transactions`. Points used to be a JSON array
stored on the member document, rewritten in full on every edit — so two officers
grading at the same time silently overwrote each other, and the stored
`totalPoints` could drift from the transactions listed under it. Now each award
is its own row with a UUID, edits target that row by id, and totals are computed
by the `member_totals` view. They cannot disagree.

`members` is seeded with all 89 students from `S numbers - Science Olympiad.csv`,
including their club positions, so the admin search and name lookups come from
the database rather than a bundled file. Login still checks the CSV — that part
was left alone.

## Local development

```bash
npm run dev
```

`.env` holds the project URL and publishable key. `.env.example` documents both
for anyone cloning the repo. For Netlify, set the same two variables under
**Site settings → Environment variables**.

## Migrations

`supabase/migrations/` matches what is applied to the project. To change the
schema, add a migration and push it:

```bash
npx supabase db push
```

To pull changes made by hand in the dashboard back into the repo:

```bash
npx supabase db pull
```

## Read this: the data is publicly writable

RLS is enabled on every table, but the policies grant the `anon` role full read
and write access. They have to, because **the app never signs in to Supabase** —
the admin passcode is the literal string `'password'` in
`src/context/AuthContext.jsx`, and `isAdmin` is just a `localStorage` flag anyone
can set in devtools.

So: anyone who views the site's JavaScript gets the publishable key and can read
or modify the points ledger and every content table. The publishable key is
*designed* to be public; the missing piece is authentication, not key secrecy.

Supabase makes fixing this much easier than Firebase did:

1. **Authentication → Providers → Google**, enable it. Students already have
   school Google accounts.
2. In `AuthContext`, replace the passcode check with
   `supabase.auth.signInWithOAuth({ provider: 'google' })`.
3. Add an `officers` table keyed by `s_number` (or email) and insert the officer
   rows — the roster already carries their titles in `members.position`.
4. Replace the write policies with ones that require an officer, for example:

   ```sql
   drop policy "public update" on public.point_transactions;

   create policy "officers update" on public.point_transactions
     for update to authenticated
     using (exists (
       select 1 from public.officers o where o.email = auth.jwt() ->> 'email'
     ));
   ```

   Reads can stay open, or move to `to authenticated` if only members should see
   the ledger.

That is a real change to the login flow, so it was not part of this pass. Until
it happens, treat the data as public.

## How failures surface

Every read and write goes through `src/lib/backend.js`, which returns
`{ data, online, error }` rather than throwing or silently succeeding. If the
database rejects a write or the network is down, the page shows the reason and
the UI does **not** advance to show a change that was not saved. Reads are cached
to `localStorage`, so a dropped connection renders the last known data instead of
an empty page; writes are never faked offline, because rows carry
server-generated ids and foreign keys that could not be reconciled later.
