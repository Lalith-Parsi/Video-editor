-- Upserts (INSERT ... ON CONFLICT DO UPDATE) under RLS also need a SELECT policy.
-- Users may read only their OWN embedding row; other users' vectors stay unreadable.
create policy "creators read their own embedding" on public.creator_embeddings
  for select to authenticated using (user_id = (select auth.uid()));
