-- Droits d'accès pour l'API (les nouveaux projets Supabase n'en donnent plus automatiquement).
-- Les règles RLS du schéma décident toujours qui peut lire ou écrire quelle ligne.
grant usage on schema public to anon, authenticated;
grant select on public.benches, public.visits, public.profiles to anon, authenticated;
grant insert on public.benches to authenticated;
grant update (name, matricule, named_at, named_by) on public.benches to authenticated;
grant insert on public.memories, public.visits, public.reports to authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update on public.profile_private to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant execute on function public.my_memories() to authenticated;
