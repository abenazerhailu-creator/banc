-- BANC : tables et règles de sécurité (à coller dans Supabase > SQL Editor > Run)
-- Comptes : connexion par e-mail (code à 6 chiffres ou lien), activée par défaut dans Supabase.

create table if not exists public.benches (
  id          text primary key,              -- "osm-123456" pour un banc OpenStreetMap, "u-..." pour un banc ajouté
  lat         double precision not null,
  lng         double precision not null,
  name        text check (name is null or char_length(name) between 2 and 40),
  matricule   text check (matricule is null or char_length(matricule) <= 20),
  named_at    timestamptz,
  named_by    uuid,
  custom      boolean not null default false,
  photo_url   text,
  added_by    uuid,
  created_at  timestamptz not null default now()
);

create table if not exists public.memories (
  id          uuid primary key default gen_random_uuid(),
  bench_id    text not null,
  body        text not null check (char_length(body) between 3 and 300),
  sign        text check (sign is null or char_length(sign) <= 30),
  author      uuid not null default auth.uid(),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists memories_bench on public.memories(bench_id);

create table if not exists public.visits (
  bench_id    text not null,
  visitor     uuid not null default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (bench_id, visitor)
);

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('bench','memory')),
  target      text not null,
  reporter    uuid not null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (kind, target, reporter)
);

alter table public.benches  enable row level security;
alter table public.memories enable row level security;
alter table public.visits   enable row level security;
alter table public.reports  enable row level security;

-- Lecture : tout le monde (les souvenirs masqués par la modération n'apparaissent pas)
drop policy if exists "read benches" on public.benches;
create policy "read benches" on public.benches for select using (true);
drop policy if exists "read memories" on public.memories;
create policy "read memories" on public.memories for select using (not hidden);
drop policy if exists "read visits" on public.visits;
create policy "read visits" on public.visits for select using (true);

-- Ajouter un banc (banc OSM baptisé, ou nouveau banc) : en son propre nom
drop policy if exists "add bench" on public.benches;
create policy "add bench" on public.benches for insert to authenticated
  with check (
    (name is null or named_by = auth.uid())
    and (not custom or (added_by = auth.uid() and photo_url is not null))
  );

-- Baptiser un banc ajouté sans nom : seulement s'il n'a pas encore de nom (nom définitif)
drop policy if exists "name bench once" on public.benches;
create policy "name bench once" on public.benches for update to authenticated
  using (name is null)
  with check (named_by = auth.uid() and name is not null);

drop policy if exists "add memory" on public.memories;
create policy "add memory" on public.memories for insert to authenticated
  with check (author = auth.uid() and not hidden);

drop policy if exists "add visit" on public.visits;
create policy "add visit" on public.visits for insert to authenticated
  with check (visitor = auth.uid());

drop policy if exists "add report" on public.reports;
create policy "add report" on public.reports for insert to authenticated
  with check (reporter = auth.uid());

-- Un souvenir signalé 3 fois est masqué automatiquement, en attente de relecture
create or replace function public.auto_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'memory' and (select count(*) from reports where kind = 'memory' and target = new.target) >= 3 then
    update memories set hidden = true where id::text = new.target;
  end if;
  -- Un nom de banc signalé 3 fois est retiré : le banc peut être rebaptisé
  if new.kind = 'bench' and (select count(*) from reports where kind = 'bench' and target = new.target) >= 3 then
    update benches set name = null, named_by = null, named_at = null, matricule = null where id = new.target;
    delete from reports where kind = 'bench' and target = new.target;
  end if;
  return new;
end $$;

drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide();

-- Photos des bancs ajoutés (obligatoires) : dossier public, chacun écrit dans son propre dossier
alter table public.benches add column if not exists photo_url text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('bench-photos', 'bench-photos', true, 3145728, array['image/jpeg'])
  on conflict (id) do nothing;
drop policy if exists "upload bench photo" on storage.objects;
create policy "upload bench photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'bench-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Profils : un pseudo unique par compte
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  pseudo      text not null unique check (char_length(pseudo) between 2 and 24),
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read profiles" on public.profiles;
create policy "read profiles" on public.profiles for select using (true);
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Profils : photo ; prénom et nom dans une table privée (visible seulement par soi)
alter table public.profiles add column if not exists avatar_url text;
create table if not exists public.profile_private (
  id          uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  first_name  text check (first_name is null or char_length(first_name) <= 40),
  last_name   text check (last_name is null or char_length(last_name) <= 40)
);
alter table public.profile_private enable row level security;
drop policy if exists "own private" on public.profile_private;
create policy "own private" on public.profile_private for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 1048576, array['image/jpeg'])
  on conflict (id) do nothing;
drop policy if exists "own avatar write" on storage.objects;
create policy "own avatar write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own avatar update" on storage.objects;
create policy "own avatar update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Souvenirs : l'auteur n'est visible que si le souvenir est signé (sinon anonyme pour de vrai)
alter table public.memories add column if not exists shown_author uuid;
create or replace function public.memories_shown_author() returns trigger language plpgsql as $$
begin new.shown_author := case when new.sign is null or new.sign = '' then null else new.author end; return new; end $$;
drop trigger if exists memories_shown_author on public.memories;
create trigger memories_shown_author before insert or update on public.memories for each row execute function public.memories_shown_author();
revoke select on public.memories from anon, authenticated;
grant select (id, bench_id, body, sign, shown_author, hidden, created_at) on public.memories to anon, authenticated;

-- Messagerie privée entre utilisateurs
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  sender      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient   uuid not null references auth.users(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  bench_id    text,
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  check (sender <> recipient)
);
create index if not exists messages_pair on public.messages (least(sender, recipient), greatest(sender, recipient), created_at);
alter table public.messages enable row level security;
drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages for select to authenticated using (auth.uid() in (sender, recipient));
drop policy if exists "send message" on public.messages;
create policy "send message" on public.messages for insert to authenticated with check (sender = auth.uid() and read_at is null);
drop policy if exists "mark read" on public.messages;
create policy "mark read" on public.messages for update to authenticated using (recipient = auth.uid()) with check (recipient = auth.uid());

-- Ses propres souvenirs (y compris anonymes), pour la page profil
create or replace function public.my_memories() returns table (id uuid, bench_id text, body text, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select id, bench_id, body, created_at from memories where author = auth.uid() order by created_at desc
$$;
grant execute on function public.my_memories() to authenticated;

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
