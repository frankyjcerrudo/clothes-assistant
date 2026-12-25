-- Esquema de base de datos, RLS, Storage privado y Realtime para Clothes Assistant
-- Proyecto Supabase: Clothes Assistant (uqgkmyfxaluojscnoqev · eu-west-1)

create schema if not exists private;
grant usage on schema private to authenticated;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nuestro Vestidor',
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.household_users (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.wardrobe_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  tone text not null check (tone in ('sage', 'clay')),
  style_notes text not null default '',
  try_on_photo_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id uuid not null references public.wardrobe_members(id) on delete cascade,
  name text not null,
  category text not null check (category in ('tops', 'bottoms', 'full_body', 'outerwear', 'shoes', 'accessories')),
  subcategory text not null default '',
  primary_color text not null default '',
  primary_color_hex text not null default '#8A857C',
  seasons text[] not null default array['spring', 'autumn'],
  styles text[] not null default array[]::text[],
  formality smallint not null default 3 check (formality between 1 and 5),
  material text not null default '',
  brand text,
  notes text,
  image_path text not null,
  original_image_path text,
  bg_removed boolean not null default false,
  studio_enhanced boolean not null default false,
  is_wishlist boolean not null default false,
  purchase_url text,
  price numeric(10, 2) check (price is null or price >= 0),
  is_favorite boolean not null default false,
  status text not null default 'active' check (status in ('active', 'laundry', 'archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id uuid not null references public.wardrobe_members(id) on delete cascade,
  created_by_member_id uuid not null references public.wardrobe_members(id) on delete cascade,
  name text not null,
  occasion text not null default 'Día a día',
  season text,
  garment_ids uuid[] not null default array[]::uuid[],
  ai_reasoning text,
  trend_note text,
  trend_sources jsonb,
  preview_image_path text,
  is_ai_generated boolean not null default false,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.suitcases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id uuid not null references public.wardrobe_members(id) on delete cascade,
  name text not null,
  destination text not null default '',
  days smallint not null default 3 check (days between 1 and 30),
  weather text not null default 'Templado',
  luggage_size text not null default 'cabin' check (luggage_size in ('backpack', 'cabin', 'checked')),
  activities text not null default '',
  garment_ids uuid[] not null default array[]::uuid[],
  packed_garment_ids uuid[] not null default array[]::uuid[],
  day_plans jsonb not null default '[]'::jsonb,
  missing_items text[] not null default array[]::text[],
  packing_tips text[] not null default array[]::text[],
  summary text not null default '',
  created_at timestamptz not null default now()
);

-- Índices para claves foráneas y políticas RLS
create index if not exists households_created_by_idx on public.households (created_by);
create index if not exists household_users_user_id_idx on public.household_users (user_id);
create index if not exists wardrobe_members_household_id_idx on public.wardrobe_members (household_id);
create index if not exists wardrobe_members_user_id_idx on public.wardrobe_members (user_id);
create unique index if not exists wardrobe_members_household_user_unique
  on public.wardrobe_members (household_id, user_id)
  where user_id is not null;
create index if not exists garments_household_id_idx on public.garments (household_id);
create index if not exists garments_owner_id_idx on public.garments (owner_id);
create index if not exists outfits_household_id_idx on public.outfits (household_id);
create index if not exists outfits_owner_id_idx on public.outfits (owner_id);
create index if not exists outfits_created_by_member_id_idx on public.outfits (created_by_member_id);
create index if not exists suitcases_household_id_idx on public.suitcases (household_id);
create index if not exists suitcases_owner_id_idx on public.suitcases (owner_id);

-- Helper privado para RLS (verifica auth.uid() y evita recursión)
create or replace function private.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_users hu
    where hu.household_id = p_household_id
      and hu.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_household_member(uuid) from public, anon;
grant execute on function private.is_household_member(uuid) to authenticated;

-- Activar RLS en todas las tablas públicas
alter table public.households enable row level security;
alter table public.household_users enable row level security;
alter table public.wardrobe_members enable row level security;
alter table public.garments enable row level security;
alter table public.outfits enable row level security;
alter table public.suitcases enable row level security;

-- Políticas households
create policy households_select on public.households
  for select to authenticated
  using ((select private.is_household_member(id)));

create policy households_update on public.households
  for update to authenticated
  using ((select private.is_household_member(id)))
  with check ((select private.is_household_member(id)));

-- Políticas household_users
create policy household_users_select on public.household_users
  for select to authenticated
  using ((select private.is_household_member(household_id)));

create policy household_users_delete_self on public.household_users
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Políticas wardrobe_members
create policy wardrobe_members_select on public.wardrobe_members
  for select to authenticated
  using ((select private.is_household_member(household_id)));

create policy wardrobe_members_insert on public.wardrobe_members
  for insert to authenticated
  with check ((select private.is_household_member(household_id)));

create policy wardrobe_members_update on public.wardrobe_members
  for update to authenticated
  using ((select private.is_household_member(household_id)))
  with check ((select private.is_household_member(household_id)));

create policy wardrobe_members_delete on public.wardrobe_members
  for delete to authenticated
  using ((select private.is_household_member(household_id)));

-- Políticas garments
create policy garments_select on public.garments
  for select to authenticated
  using ((select private.is_household_member(household_id)));

create policy garments_insert on public.garments
  for insert to authenticated
  with check ((select private.is_household_member(household_id)));

create policy garments_update on public.garments
  for update to authenticated
  using ((select private.is_household_member(household_id)))
  with check ((select private.is_household_member(household_id)));

create policy garments_delete on public.garments
  for delete to authenticated
  using ((select private.is_household_member(household_id)));

-- Políticas outfits
create policy outfits_select on public.outfits
  for select to authenticated
  using ((select private.is_household_member(household_id)));

create policy outfits_insert on public.outfits
  for insert to authenticated
  with check ((select private.is_household_member(household_id)));

create policy outfits_update on public.outfits
  for update to authenticated
  using ((select private.is_household_member(household_id)))
  with check ((select private.is_household_member(household_id)));

create policy outfits_delete on public.outfits
  for delete to authenticated
  using ((select private.is_household_member(household_id)));

-- Políticas suitcases
create policy suitcases_select on public.suitcases
  for select to authenticated
  using ((select private.is_household_member(household_id)));

create policy suitcases_insert on public.suitcases
  for insert to authenticated
  with check ((select private.is_household_member(household_id)));

create policy suitcases_update on public.suitcases
  for update to authenticated
  using ((select private.is_household_member(household_id)))
  with check ((select private.is_household_member(household_id)));

create policy suitcases_delete on public.suitcases
  for delete to authenticated
  using ((select private.is_household_member(household_id)));

-- RPC atómica para crear hogar con los 2 perfiles iniciales
create or replace function public.create_household_with_defaults(
  p_name text default 'Nuestro Vestidor',
  p_member1_name text default 'Él',
  p_member2_name text default 'Ella'
)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_household public.households;
  v_code text;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para crear un hogar.';
  end if;

  select h.* into v_household
  from public.households h
  join public.household_users hu on hu.household_id = h.id
  where hu.user_id = v_user_id
  limit 1;

  if v_household.id is not null then
    return v_household;
  end if;

  loop
    v_code := 'VEST-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.households where invite_code = v_code);
  end loop;

  insert into public.households (name, invite_code, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Nuestro Vestidor'), v_code, v_user_id)
  returning * into v_household;

  insert into public.household_users (household_id, user_id)
  values (v_household.id, v_user_id);

  insert into public.wardrobe_members (household_id, user_id, name, tone, style_notes, created_at)
  values
    (v_household.id, v_user_id, coalesce(nullif(trim(p_member1_name), ''), 'Él'), 'sage', 'Líneas limpias, tonos neutros, capas ligeras y calzado cómodo.', now()),
    (v_household.id, null, coalesce(nullif(trim(p_member2_name), ''), 'Ella'), 'clay', 'Estilo minimalista cálido, sastrería relajada y tejidos naturales.', now() + interval '1 millisecond');

  return v_household;
end;
$$;

revoke all on function public.create_household_with_defaults(text, text, text) from public, anon;
grant execute on function public.create_household_with_defaults(text, text, text) to authenticated;

-- RPC atómica para unirse a un hogar existente por código
create or replace function public.join_household_by_code(p_code text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_household public.households;
  v_member_count integer;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para unirte a un hogar.';
  end if;

  select * into v_household
  from public.households
  where upper(trim(invite_code)) = upper(trim(p_code))
  limit 1;

  if v_household.id is null then
    raise exception 'Código de invitación no válido.';
  end if;

  if exists (
    select 1 from public.household_users
    where household_id = v_household.id and user_id = v_user_id
  ) then
    return v_household;
  end if;

  select count(*) into v_member_count
  from public.household_users
  where household_id = v_household.id;

  if v_member_count >= 4 then
    raise exception 'Este hogar ya ha alcanzado el límite de cuentas.';
  end if;

  insert into public.household_users (household_id, user_id)
  values (v_household.id, v_user_id)
  on conflict do nothing;

  if not exists (
    select 1 from public.wardrobe_members
    where household_id = v_household.id and user_id = v_user_id
  ) then
    update public.wardrobe_members
    set user_id = v_user_id
    where id = (
      select id from public.wardrobe_members
      where household_id = v_household.id and user_id is null
      order by created_at asc
      limit 1
    );
  end if;

  return v_household;
end;
$$;

revoke all on function public.join_household_by_code(text) from public, anon;
grant execute on function public.join_household_by_code(text) to authenticated;

-- RPC para vincular un perfil de armario a la cuenta actual
create or replace function public.claim_wardrobe_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_household_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select household_id into v_household_id
  from public.wardrobe_members
  where id = p_member_id;

  if v_household_id is null or not (select private.is_household_member(v_household_id)) then
    raise exception 'No tienes permiso para asociar este perfil.';
  end if;

  update public.wardrobe_members
  set user_id = null
  where household_id = v_household_id and user_id = v_user_id;

  update public.wardrobe_members
  set user_id = v_user_id
  where id = p_member_id and household_id = v_household_id;
end;
$$;

revoke all on function public.claim_wardrobe_member(uuid) from public, anon;
grant execute on function public.claim_wardrobe_member(uuid) to authenticated;

-- Bucket privado para imágenes del armario (recortes, originales, lookbooks, probador)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-images',
  'wardrobe-images',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

-- Políticas de Storage (incluye UPDATE con USING + WITH CHECK para upsert)
create policy wardrobe_images_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'wardrobe-images'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and (select private.is_household_member((split_part(name, '/', 1))::uuid))
  );

create policy wardrobe_images_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'wardrobe-images'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and (select private.is_household_member((split_part(name, '/', 1))::uuid))
  );

create policy wardrobe_images_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'wardrobe-images'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and (select private.is_household_member((split_part(name, '/', 1))::uuid))
  )
  with check (
    bucket_id = 'wardrobe-images'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and (select private.is_household_member((split_part(name, '/', 1))::uuid))
  );

create policy wardrobe_images_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'wardrobe-images'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and (select private.is_household_member((split_part(name, '/', 1))::uuid))
  );

-- Realtime para sincronización en directo entre los dos móviles
do $$
begin
  alter publication supabase_realtime add table public.wardrobe_members;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.garments;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.outfits;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.suitcases;
exception when duplicate_object then null;
end $$;
