-- ============================================================================
-- Oren - apply_all.sql (genere le 2026-11-27, ne pas editer a la main)
-- Contenu, dans l'ordre : migrations triees par nom, puis le seed.
-- Usage : Supabase Dashboard > SQL Editor > coller tout ce fichier > Run.
-- Projet vide : tout executer. Projet deja initialise : n'executer que les
-- migrations plus recentes que la derniere deja appliquee.
-- Apres execution, verifier avec : npm run check:remote
-- Regenerer : npx tsx scripts/build-apply-all.ts
-- ============================================================================

-- ============================================================================
-- 1/8 - Migration (supabase/migrations/20261030000100_initial_schema.sql)
-- ============================================================================
-- Oren — schéma initial (multi-entreprises).
-- Règles appliquées en base : prix FCFA entiers (jamais de décimaux ni de
-- négatifs), statuts limités à des listes fermées, business_id partout.
-- La RLS est activée dans la migration 20261030000200_rls.sql.

-- ---------------------------------------------------------------------------
-- Utilitaire : updated_at automatique
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- businesses — une ligne par entreprise (pas de table "restaurants")
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_type text not null default 'restaurant'
    check (business_type in ('restaurant')),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  enabled_capabilities text[] not null default array['catalog_orders']
    check (enabled_capabilities <@ array['catalog_orders', 'bookings', 'appointments']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger businesses_touch_updated_at
  before update on public.businesses
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- staff — lié à Supabase Auth (auth.users), rôle owner ou staff
-- ---------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index staff_business_id_idx on public.staff (business_id);

create trigger staff_touch_updated_at
  before update on public.staff
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- business_info — horaires, adresse, règles, texte libre (1 ligne / entreprise)
-- ---------------------------------------------------------------------------
create table public.business_info (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  opening_hours jsonb not null default '{}'::jsonb
    check (jsonb_typeof(opening_hours) = 'object'),
  address text,
  rules text,
  free_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger business_info_touch_updated_at
  before update on public.business_info
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- delivery_zones — quartier + frais de livraison en FCFA entier
-- ---------------------------------------------------------------------------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  neighborhood text not null check (char_length(btrim(neighborhood)) > 0),
  -- Entier, jamais négatif (AGENTS.md règle 10). 0 = livraison gratuite.
  fee_fcfa integer not null check (fee_fcfa >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, neighborhood)
);

create index delivery_zones_business_id_idx on public.delivery_zones (business_id);

create trigger delivery_zones_touch_updated_at
  before update on public.delivery_zones
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- menu_items — catalogue. Prix FCFA entier strictement positif.
-- ---------------------------------------------------------------------------
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  description text,
  price_fcfa integer not null check (price_fcfa > 0),
  category text not null default 'divers' check (char_length(btrim(category)) > 0),
  available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_business_id_idx on public.menu_items (business_id);
create index menu_items_business_category_idx on public.menu_items (business_id, category);

create trigger menu_items_touch_updated_at
  before update on public.menu_items
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- customers — identifiés par téléphone, vérification SMS plus tard
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text,
  phone text not null check (char_length(btrim(phone)) > 0),
  phone_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, phone)
);

create index customers_business_id_idx on public.customers (business_id);

create trigger customers_touch_updated_at
  before update on public.customers
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- sessions — identifiant anonyme, client optionnel
-- ---------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete set null,
  anonymous_id text not null check (char_length(btrim(anonymous_id)) > 0),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (business_id, anonymous_id)
);

create index sessions_business_id_idx on public.sessions (business_id);
create index sessions_customer_id_idx on public.sessions (customer_id);

-- ---------------------------------------------------------------------------
-- conversations — canal, statut (dont « à reprendre »), assistant en pause
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete set null,
  channel text not null default 'web'
    check (channel in ('web', 'telegram', 'whatsapp', 'sms')),
  status text not null default 'en_cours'
    check (status in ('en_cours', 'a_reprendre', 'resolue', 'fermee')),
  assistant_paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_business_id_idx on public.conversations (business_id);
create index conversations_session_id_idx on public.conversations (session_id);
create index conversations_business_status_idx on public.conversations (business_id, status);

create trigger conversations_touch_updated_at
  before update on public.conversations
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- messages
-- ---------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_role text not null
    check (sender_role in ('customer', 'assistant', 'human', 'system')),
  content text not null,
  created_at timestamptz not null default now()
);

create index messages_business_id_idx on public.messages (business_id);
create index messages_conversation_id_idx on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- orders — total calculé par le code, jamais par le modèle
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete set null,
  session_id uuid references public.sessions (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled')),
  total_fcfa integer not null check (total_fcfa >= 0),
  delivery_fee_fcfa integer not null default 0 check (delivery_fee_fcfa >= 0),
  payment_method text not null default 'cash_on_delivery'
    check (payment_method in ('cash_on_delivery', 'cash_on_pickup', 'fake', 'mobile_money')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_business_id_idx on public.orders (business_id);
create index orders_business_status_idx on public.orders (business_id, status);
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_session_id_idx on public.orders (session_id);

create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- confirmation_tokens — jeton à usage unique lié à un récapitulatif exact.
-- On stocke un hachage, jamais le jeton en clair.
-- ---------------------------------------------------------------------------
create table public.confirmation_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  token_hash text not null unique check (char_length(btrim(token_hash)) > 0),
  -- Empreinte du récapitulatif confirmé (montants calculés par le code).
  summary_hash text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (used_at is null or used_at >= created_at)
);

create index confirmation_tokens_business_id_idx on public.confirmation_tokens (business_id);
create index confirmation_tokens_order_id_idx on public.confirmation_tokens (order_id);

-- Le jeton courant d'une commande (référence circulaire ajoutée après coup).
alter table public.orders
  add column confirmation_token_id uuid
  references public.confirmation_tokens (id) on delete set null;

create index orders_confirmation_token_id_idx on public.orders (confirmation_token_id);

-- ---------------------------------------------------------------------------
-- order_items — prix figés au moment de la commande (snapshot)
-- ---------------------------------------------------------------------------
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  item_name text not null check (char_length(btrim(item_name)) > 0),
  unit_price_fcfa integer not null check (unit_price_fcfa > 0),
  quantity integer not null check (quantity > 0),
  line_total_fcfa integer not null check (line_total_fcfa >= 0),
  created_at timestamptz not null default now(),
  check (line_total_fcfa = unit_price_fcfa * quantity)
);

create index order_items_business_id_idx on public.order_items (business_id);
create index order_items_order_id_idx on public.order_items (order_id);

-- ---------------------------------------------------------------------------
-- audit_log — chaque appel d'outil : qui, quand, entrées, sorties.
-- Écriture seule pour l'application (pas de modification après coup).
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  actor_type text not null
    check (actor_type in ('staff', 'customer', 'assistant', 'system')),
  actor_id text,
  tool_name text,
  action text not null check (char_length(btrim(action)) > 0),
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_business_id_idx on public.audit_log (business_id);
create index audit_log_business_created_idx on public.audit_log (business_id, created_at);

-- ============================================================================
-- 2/8 - Migration (supabase/migrations/20261030000200_rls.sql)
-- ============================================================================
-- Oren — Row Level Security : isolation par entreprise sur CHAQUE table.
--
-- Modèle d'accès :
-- - Rôle `authenticated` (patron/staff connecté via Supabase Auth) : le staff
--   n'accède qu'aux lignes de SON entreprise (staff.business_id, via auth.uid()).
--   La gestion des lignes `staff` et la modification de `businesses` sont
--   réservées au rôle owner. audit_log est en lecture + ajout seulement.
-- - Rôle `anon` (public) : AUCUN accès direct aux tables. Le public passe
--   par une route serveur (rôle service_role, qui contourne la RLS) qui ne
--   sert que les données de sa propre session (sessions.anonymous_id vérifié
--   côté serveur). Aucune politique anon n'est créée volontairement.
-- - Rôle `service_role` : contourne la RLS (comportement Supabase), réservé
--   au serveur. Ne jamais l'exposer côté client.

-- ---------------------------------------------------------------------------
-- Fonctions d'aide (security definer pour éviter la récursion sur `staff`)
-- ---------------------------------------------------------------------------
create or replace function public.staff_business_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.business_id
  from public.staff as s
  where s.user_id = auth.uid()
  limit 1
$$;

create or replace function public.staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.role
  from public.staff as s
  where s.user_id = auth.uid()
  limit 1
$$;

create or replace function public.is_business_staff(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff as s
    where s.user_id = auth.uid()
      and s.business_id = target_business_id
  )
$$;

revoke all on function public.staff_business_id() from public;
revoke all on function public.staff_role() from public;
revoke all on function public.is_business_staff(uuid) from public;
grant execute on function public.staff_business_id() to authenticated, service_role;
grant execute on function public.staff_role() to authenticated, service_role;
grant execute on function public.is_business_staff(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Activation de la RLS sur chaque table (aucune exception)
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.staff enable row level security;
alter table public.business_info enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.menu_items enable row level security;
alter table public.customers enable row level security;
alter table public.sessions enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.confirmation_tokens enable row level security;
alter table public.audit_log enable row level security;

-- ---------------------------------------------------------------------------
-- Privilèges (les politiques ci-dessous restreignent ensuite par ligne)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on table
  public.businesses, public.staff, public.business_info, public.delivery_zones,
  public.menu_items, public.customers, public.sessions, public.conversations,
  public.messages, public.orders, public.order_items, public.confirmation_tokens,
  public.audit_log
  from authenticated;

grant select, update on public.businesses to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.business_info to authenticated;
grant select, insert, update, delete on public.delivery_zones to authenticated;
grant select, insert, update, delete on public.menu_items to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
-- Jetons : pas de suppression (un jeton consommé ou expiré reste traçable).
grant select, insert, update on public.confirmation_tokens to authenticated;
-- Journal d'audit : lecture + ajout seulement, jamais de réécriture.
grant select, insert on public.audit_log to authenticated;

grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------------
-- businesses : visible et modifiable (owner) uniquement par son propre staff.
-- Création/suppression d'entreprise : service_role uniquement (provisioning).
-- ---------------------------------------------------------------------------
create policy businesses_select_own on public.businesses
  for select to authenticated
  using (id = public.staff_business_id());

create policy businesses_update_own_owner on public.businesses
  for update to authenticated
  using (id = public.staff_business_id() and public.staff_role() = 'owner')
  with check (id = public.staff_business_id() and public.staff_role() = 'owner');

-- ---------------------------------------------------------------------------
-- staff : lecture par tout le staff de l'entreprise, écriture owner seulement.
-- ---------------------------------------------------------------------------
create policy staff_select_own_business on public.staff
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy staff_insert_owner on public.staff
  for insert to authenticated
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy staff_update_owner on public.staff
  for update to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner')
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy staff_delete_owner on public.staff
  for delete to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner');

-- ---------------------------------------------------------------------------
-- Tables métier génériques : CRUD complet, limité à sa propre entreprise.
-- business_info, delivery_zones, menu_items, customers, sessions,
-- conversations, messages, orders, order_items.
-- ---------------------------------------------------------------------------
create policy business_info_all_own on public.business_info
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy delivery_zones_all_own on public.delivery_zones
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy menu_items_all_own on public.menu_items
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy customers_all_own on public.customers
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy sessions_all_own on public.sessions
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy conversations_all_own on public.conversations
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy messages_all_own on public.messages
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy orders_all_own on public.orders
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

create policy order_items_all_own on public.order_items
  for all to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

-- ---------------------------------------------------------------------------
-- confirmation_tokens : lecture, création et consommation dans son entreprise.
-- ---------------------------------------------------------------------------
create policy confirmation_tokens_select_own on public.confirmation_tokens
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy confirmation_tokens_insert_own on public.confirmation_tokens
  for insert to authenticated
  with check (business_id = public.staff_business_id());

create policy confirmation_tokens_update_own on public.confirmation_tokens
  for update to authenticated
  using (business_id = public.staff_business_id())
  with check (business_id = public.staff_business_id());

-- ---------------------------------------------------------------------------
-- audit_log : lecture + ajout dans son entreprise, aucune réécriture.
-- ---------------------------------------------------------------------------
create policy audit_log_select_own on public.audit_log
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy audit_log_insert_own on public.audit_log
  for insert to authenticated
  with check (business_id = public.staff_business_id());

-- ============================================================================
-- 3/8 - Migration (supabase/migrations/20261030000300_settings_owner_only.sql)
-- ============================================================================
-- Oren — les réglages sont réservés au rôle owner.
-- Un membre du personnel (staff) voit les commandes et le catalogue,
-- mais ne peut modifier ni les informations de l'entreprise, ni les
-- zones de livraison, ni le menu. Lecture pour tout le staff de
-- l'entreprise, écriture owner uniquement (en plus des règles métier
-- déjà posées dans la migration 20261030000200_rls.sql).
--
-- Ré-exécutable : chaque politique est d'abord supprimée avec
-- « if exists » (ancien et nouveau nom), donc coller ce fichier deux
-- fois dans le SQL Editor donne le même résultat qu'une seule fois.

-- business_info -------------------------------------------------------------
drop policy if exists business_info_all_own on public.business_info;
drop policy if exists business_info_select_own on public.business_info;
drop policy if exists business_info_insert_owner on public.business_info;
drop policy if exists business_info_update_owner on public.business_info;
drop policy if exists business_info_delete_owner on public.business_info;

create policy business_info_select_own on public.business_info
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy business_info_insert_owner on public.business_info
  for insert to authenticated
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy business_info_update_owner on public.business_info
  for update to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner')
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy business_info_delete_owner on public.business_info
  for delete to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner');

-- delivery_zones -------------------------------------------------------------
drop policy if exists delivery_zones_all_own on public.delivery_zones;
drop policy if exists delivery_zones_select_own on public.delivery_zones;
drop policy if exists delivery_zones_insert_owner on public.delivery_zones;
drop policy if exists delivery_zones_update_owner on public.delivery_zones;
drop policy if exists delivery_zones_delete_owner on public.delivery_zones;

create policy delivery_zones_select_own on public.delivery_zones
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy delivery_zones_insert_owner on public.delivery_zones
  for insert to authenticated
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy delivery_zones_update_owner on public.delivery_zones
  for update to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner')
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy delivery_zones_delete_owner on public.delivery_zones
  for delete to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner');

-- menu_items -----------------------------------------------------------------
drop policy if exists menu_items_all_own on public.menu_items;
drop policy if exists menu_items_select_own on public.menu_items;
drop policy if exists menu_items_insert_owner on public.menu_items;
drop policy if exists menu_items_update_owner on public.menu_items;
drop policy if exists menu_items_delete_owner on public.menu_items;

create policy menu_items_select_own on public.menu_items
  for select to authenticated
  using (business_id = public.staff_business_id());

create policy menu_items_insert_owner on public.menu_items
  for insert to authenticated
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy menu_items_update_owner on public.menu_items
  for update to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner')
  with check (business_id = public.staff_business_id() and public.staff_role() = 'owner');

create policy menu_items_delete_owner on public.menu_items
  for delete to authenticated
  using (business_id = public.staff_business_id() and public.staff_role() = 'owner');

-- ============================================================================
-- 4/8 - Migration (supabase/migrations/20261030000400_order_alerts_push.sql)
-- ============================================================================
-- Oren — tableau patron temps réel, alertes et prise de contrôle.
-- Ré-exécutable autant que possible (if exists / if not exists, do blocks).

-- Nouveau statut patron « accepted » (acceptée), entre la réception
-- (confirmed = confirmée par le client, affichée « Reçue ») et la
-- préparation. Les horodatages received_at / accepted_at permettent
-- d'enregistrer et d'afficher le délai d'acceptation.
alter table public.orders
  add column if not exists received_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists owner_notified_at timestamptz,
  add column if not exists fallback_email_sent_at timestamptz;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled'));

-- Pour que les événements UPDATE de Realtime portent l'ancienne ligne
-- (détecter le passage pending -> confirmed côté patron).
alter table public.orders replica identity full;
alter table public.conversations replica identity full;
alter table public.messages replica identity full;

-- Abonnements Web Push du staff (notification navigateur hors page).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_business_id_idx
  on public.push_subscriptions (business_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (user_id = auth.uid());

create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check (user_id = auth.uid() and business_id = public.staff_business_id());

create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.push_subscriptions from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Publication Realtime (Supabase) : commandes, conversations, messages.
-- Protégé pour rester exécutable hors Supabase (tests locaux PGlite).
do $$
begin
  if exists (select from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.orders;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.conversations;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;

-- ============================================================================
-- 5/8 - Migration (supabase/migrations/20261106000100_firebase_identities.sql)
-- ============================================================================
-- Oren — liaison des comptes Firebase Auth aux comptes Supabase.
-- Firebase gère l'identité (e-mail + mot de passe, vérification d'e-mail,
-- Google). Chaque compte Firebase vérifié est relié à UN compte
-- auth.users propre, qui porte toute la RLS existante (auth.uid(),
-- staff.user_id). Table d'identité, pas table métier : pas de business_id.
-- Accès : service_role uniquement (route serveur /api/auth/session).

create table if not exists public.auth_identities (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text not null unique check (length(firebase_uid) between 1 and 128),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  email text not null check (length(email) between 3 and 320),
  provider text not null default 'password' check (length(provider) between 1 and 64),
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz not null default now()
);

alter table public.auth_identities enable row level security;
-- Aucune politique : ni anon ni authenticated n'y ont accès.
revoke all on public.auth_identities from anon, authenticated;
grant all on public.auth_identities to service_role;

-- Recherche d'un compte Supabase existant par e-mail (comptes créés avant
-- la migration, ou invités). service_role uniquement.
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1
$$;

revoke all on function public.auth_user_id_by_email(text) from public;
revoke all on function public.auth_user_id_by_email(text) from anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- ============================================================================
-- 6/8 - Migration (supabase/migrations/20261127000100_credits.sql)
-- ============================================================================
-- Oren — crédits : un portefeuille par entreprise, un registre en ajout
-- seul, et un crédit d'essai unique par identité vérifiée.
--
-- Règles :
-- - Le solde ne passe jamais sous zéro (contrainte + débit atomique).
-- - Le registre ne se modifie jamais : chaque mouvement est une ligne.
-- - Aucune écriture directe par le patron ou le public : seules les
--   fonctions ci-dessous (service_role, routes serveur) écrivent.
-- - Le patron (owner) lit son registre ; tout le staff lit le solde.
-- - Crédits = nombres entiers, jamais de décimaux.

-- ---------------------------------------------------------------------------
-- Portefeuille : un solde par entreprise
-- ---------------------------------------------------------------------------
create table if not exists public.credit_wallets (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  -- Entreprise de démonstration : jamais débitée. Modifiable par
  -- service_role seulement (le patron ne peut pas se l'attribuer).
  unlimited boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Registre des mouvements (ajout seul)
-- ---------------------------------------------------------------------------
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  delta integer not null check (delta <> 0),
  balance_after integer not null check (balance_after >= 0),
  kind text not null check (kind in ('trial', 'top_up', 'plan', 'usage', 'adjustment', 'refund')),
  activity text check (activity is null or length(activity) between 1 and 64),
  -- Référence d'idempotence : un même événement n'est compté qu'une fois.
  reference text check (reference is null or length(reference) between 1 and 200),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists credit_ledger_reference_once
  on public.credit_ledger (business_id, kind, reference)
  where reference is not null;
create index if not exists credit_ledger_business_recent
  on public.credit_ledger (business_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Essai gratuit : une seule fois par identité (e-mail normalisé)
-- Table d'identité, pas table métier : service_role uniquement.
-- ---------------------------------------------------------------------------
create table if not exists public.trial_grants (
  id uuid primary key default gen_random_uuid(),
  identity_key text not null unique check (length(identity_key) between 3 and 320),
  user_id uuid unique references auth.users (id) on delete set null,
  business_id uuid references public.businesses (id) on delete set null,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.credit_wallets enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.trial_grants enable row level security;

revoke all on public.credit_wallets from anon, authenticated;
revoke all on public.credit_ledger from anon, authenticated;
revoke all on public.trial_grants from anon, authenticated;
grant select on public.credit_wallets to authenticated;
grant select on public.credit_ledger to authenticated;
grant all on public.credit_wallets, public.credit_ledger, public.trial_grants to service_role;

drop policy if exists credit_wallets_select_own on public.credit_wallets;
create policy credit_wallets_select_own on public.credit_wallets
  for select to authenticated
  using (public.is_business_staff(business_id));

drop policy if exists credit_ledger_select_owner on public.credit_ledger;
create policy credit_ledger_select_owner on public.credit_ledger
  for select to authenticated
  using (public.is_business_staff(business_id) and public.staff_role() = 'owner');

-- ---------------------------------------------------------------------------
-- Ajout de crédits (essai, recharge, forfait, remboursement, ajustement)
-- Idempotent : même (entreprise, type, référence) = rien de plus.
-- ---------------------------------------------------------------------------
create or replace function public.credit_grant(
  p_business_id uuid,
  p_amount integer,
  p_kind text,
  p_reference text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns table (applied boolean, balance integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'credit_grant: montant invalide';
  end if;
  if p_kind not in ('trial', 'top_up', 'plan', 'adjustment', 'refund') then
    raise exception 'credit_grant: type invalide';
  end if;

  insert into public.credit_wallets (business_id) values (p_business_id)
    on conflict (business_id) do nothing;
  -- Verrou de la ligne : les mouvements d'une entreprise passent un par un.
  select w.balance into v_balance from public.credit_wallets w
    where w.business_id = p_business_id for update;

  if p_reference is not null and exists (
    select 1 from public.credit_ledger l
    where l.business_id = p_business_id and l.kind = p_kind and l.reference = p_reference
  ) then
    return query select false, v_balance;
    return;
  end if;

  update public.credit_wallets w
    set balance = w.balance + p_amount, updated_at = now()
    where w.business_id = p_business_id
    returning w.balance into v_balance;

  insert into public.credit_ledger (business_id, delta, balance_after, kind, reference, metadata)
    values (p_business_id, p_amount, v_balance, p_kind, p_reference, coalesce(p_metadata, '{}'::jsonb));

  return query select true, v_balance;
end;
$$;

-- ---------------------------------------------------------------------------
-- Débit d'une activité. Refusé (ok = false) si le solde est insuffisant :
-- le solde ne devient jamais négatif. Entreprise « unlimited » : accepté
-- sans débit. Idempotent par référence.
-- ---------------------------------------------------------------------------
create or replace function public.credit_debit(
  p_business_id uuid,
  p_amount integer,
  p_activity text,
  p_reference text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns table (ok boolean, balance integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
  v_unlimited boolean;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'credit_debit: montant invalide';
  end if;

  insert into public.credit_wallets (business_id) values (p_business_id)
    on conflict (business_id) do nothing;
  select w.balance, w.unlimited into v_balance, v_unlimited from public.credit_wallets w
    where w.business_id = p_business_id for update;

  if v_unlimited then
    return query select true, v_balance;
    return;
  end if;

  if p_reference is not null and exists (
    select 1 from public.credit_ledger l
    where l.business_id = p_business_id and l.kind = 'usage' and l.reference = p_reference
  ) then
    return query select true, v_balance;
    return;
  end if;

  if v_balance < p_amount then
    return query select false, v_balance;
    return;
  end if;

  update public.credit_wallets w
    set balance = w.balance - p_amount, updated_at = now()
    where w.business_id = p_business_id
    returning w.balance into v_balance;

  insert into public.credit_ledger (business_id, delta, balance_after, kind, activity, reference, metadata)
    values (p_business_id, -p_amount, v_balance, 'usage', p_activity, p_reference, coalesce(p_metadata, '{}'::jsonb));

  return query select true, v_balance;
end;
$$;

-- ---------------------------------------------------------------------------
-- Crédit d'essai : accordé une seule fois par identité (e-mail normalisé
-- par le serveur) et par compte. Renvoie true si l'essai vient d'être donné.
-- ---------------------------------------------------------------------------
create or replace function public.credit_grant_trial(
  p_identity_key text,
  p_user_id uuid,
  p_business_id uuid,
  p_amount integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  insert into public.trial_grants (identity_key, user_id, business_id, amount)
    values (p_identity_key, p_user_id, p_business_id, p_amount)
    on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;
  perform public.credit_grant(p_business_id, p_amount, 'trial', 'trial', '{}'::jsonb);
  return true;
end;
$$;

revoke all on function public.credit_grant(uuid, integer, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.credit_debit(uuid, integer, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.credit_grant_trial(text, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.credit_grant(uuid, integer, text, text, jsonb) to service_role;
grant execute on function public.credit_debit(uuid, integer, text, text, jsonb) to service_role;
grant execute on function public.credit_grant_trial(text, uuid, uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Entreprises existantes : même crédit d'essai que les nouvelles (200),
-- pour que rien ne s'arrête au déploiement. La démo publique est illimitée.
-- ---------------------------------------------------------------------------
insert into public.credit_wallets (business_id, balance)
  select b.id, 200 from public.businesses b
  on conflict (business_id) do nothing;

insert into public.credit_ledger (business_id, delta, balance_after, kind, reference)
  select w.business_id, 200, 200, 'trial', 'trial'
  from public.credit_wallets w
  where w.balance = 200
    and not exists (
      select 1 from public.credit_ledger l
      where l.business_id = w.business_id and l.kind = 'trial'
    );

update public.credit_wallets w set unlimited = true
  from public.businesses b
  where b.id = w.business_id and b.slug = 'chez-chef-t';

-- ============================================================================
-- 7/8 - Migration (supabase/migrations/20261127000200_billing.sql)
-- ============================================================================
-- Oren — paiements GeniusPay (recharges et forfait Pro).
--
-- Règles :
-- - Un paiement est créé « pending » par le serveur avec le montant et
--   les crédits calculés par le code (src/billing/pricing.ts).
-- - Il n'est validé qu'une fois : par la fonction billing_complete_payment,
--   appelée après vérification de la signature du webhook ET relecture du
--   paiement chez GeniusPay. Le montant payé doit être égal au montant dû.
-- - La validation crédite le portefeuille (référence = paiement : jamais
--   deux fois) et, pour le Pro, prolonge le forfait de 30 jours.
-- - Le patron (owner) lit ses paiements et son forfait ; personne n'écrit
--   directement, sauf le serveur (service_role).

create table if not exists public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('top_up', 'pro')),
  amount_fcfa integer not null check (amount_fcfa > 0),
  credits integer not null check (credits > 0),
  -- Notre référence, envoyée à GeniusPay (external_reference = idempotence).
  external_reference text not null unique check (length(external_reference) between 8 and 120),
  -- Référence GeniusPay (MTX-… en production, SANDBOX-… en test).
  provider_reference text unique check (provider_reference is null or length(provider_reference) between 3 and 120),
  environment text check (environment is null or environment in ('sandbox', 'live')),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed', 'cancelled', 'refunded')),
  checkout_url text check (checkout_url is null or length(checkout_url) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists billing_payments_business_recent
  on public.billing_payments (business_id, created_at desc);

-- Forfait de l'entreprise : Pro tant que pro_until est dans le futur.
create table if not exists public.business_plans (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  pro_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.billing_payments enable row level security;
alter table public.business_plans enable row level security;
revoke all on public.billing_payments, public.business_plans from anon, authenticated;
grant select on public.billing_payments, public.business_plans to authenticated;
grant all on public.billing_payments, public.business_plans to service_role;

drop policy if exists billing_payments_select_owner on public.billing_payments;
create policy billing_payments_select_owner on public.billing_payments
  for select to authenticated
  using (public.is_business_staff(business_id) and public.staff_role() = 'owner');

-- Tout le staff voit si l'entreprise est Pro (affichage des fonctions).
drop policy if exists business_plans_select_own on public.business_plans;
create policy business_plans_select_own on public.business_plans
  for select to authenticated
  using (public.is_business_staff(business_id));

-- ---------------------------------------------------------------------------
-- Validation d'un paiement réussi. Idempotent : un paiement déjà validé
-- renvoie applied = false sans rien recréditer.
-- Résultat : applied, status (statut final), balance, pro_until.
-- ---------------------------------------------------------------------------
create or replace function public.billing_complete_payment(
  p_external_reference text,
  p_provider_reference text,
  p_amount_paid integer,
  p_environment text
)
returns table (applied boolean, status text, balance integer, pro_until timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.billing_payments%rowtype;
  v_balance integer;
  v_until timestamptz;
begin
  select * into v_payment from public.billing_payments p
    where p.external_reference = p_external_reference
    for update;
  if not found then
    raise exception 'billing_complete_payment: paiement inconnu';
  end if;

  select w.balance into v_balance from public.credit_wallets w where w.business_id = v_payment.business_id;
  select bp.pro_until into v_until from public.business_plans bp where bp.business_id = v_payment.business_id;

  if v_payment.status <> 'pending' then
    return query select false, v_payment.status, coalesce(v_balance, 0), v_until;
    return;
  end if;
  -- Le code décide : un montant différent du montant dû n'est jamais validé.
  if p_amount_paid is null or p_amount_paid <> v_payment.amount_fcfa then
    raise exception 'billing_complete_payment: montant inattendu';
  end if;

  update public.billing_payments p
    set status = 'completed',
        completed_at = now(),
        provider_reference = coalesce(p.provider_reference, p_provider_reference),
        environment = coalesce(p_environment, p.environment)
    where p.id = v_payment.id;

  select g.balance into v_balance from public.credit_grant(
    v_payment.business_id,
    v_payment.credits,
    case when v_payment.kind = 'pro' then 'plan' else 'top_up' end,
    'payment:' || v_payment.external_reference,
    jsonb_build_object('payment_id', v_payment.id, 'amount_fcfa', v_payment.amount_fcfa)
  ) g;

  if v_payment.kind = 'pro' then
    insert into public.business_plans (business_id, pro_until)
      values (v_payment.business_id, now() + interval '30 days')
      on conflict (business_id) do update
        set pro_until = greatest(coalesce(public.business_plans.pro_until, now()), now()) + interval '30 days',
            updated_at = now();
    select bp.pro_until into v_until from public.business_plans bp where bp.business_id = v_payment.business_id;
  end if;

  return query select true, 'completed'::text, v_balance, v_until;
end;
$$;

-- Échec, annulation ou remboursement signalé par GeniusPay : seulement
-- depuis « pending » (un paiement validé ne redevient jamais « failed »).
create or replace function public.billing_mark_payment(
  p_external_reference text,
  p_status text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_status not in ('failed', 'cancelled') then
    raise exception 'billing_mark_payment: statut invalide';
  end if;
  update public.billing_payments p
    set status = p_status
    where p.external_reference = p_external_reference and p.status = 'pending'
    returning p.status into v_status;
  if v_status is null then
    select p.status into v_status from public.billing_payments p where p.external_reference = p_external_reference;
  end if;
  return v_status;
end;
$$;

revoke all on function public.billing_complete_payment(text, text, integer, text) from public, anon, authenticated;
revoke all on function public.billing_mark_payment(text, text) from public, anon, authenticated;
grant execute on function public.billing_complete_payment(text, text, integer, text) to service_role;
grant execute on function public.billing_mark_payment(text, text) to service_role;

-- ============================================================================
-- 8/8 - Seed de demonstration (supabase/seed.sql)
-- ============================================================================
-- Oren — entreprise de démonstration (restaurant, Lomé).
-- Appliqué par `supabase db reset` en local uniquement (jamais en production).
-- Données fictives de démonstration, inspirées de la photo de menu test/menu.jpg
-- (Chez Chef T : attiéké, riz au gras, frites, alloco). Prix FCFA entiers.

insert into public.businesses (id, name, slug, business_type, config, enabled_capabilities)
values (
  'd0000000-0000-4000-8000-000000000001',
  'Chez Chef T',
  'chez-chef-t',
  'restaurant',
  '{"city": "Lomé", "country": "TG", "currency": "FCFA", "phone": "+228 90 00 00 00"}'::jsonb,
  array['catalog_orders']
)
on conflict (id) do nothing;

insert into public.business_info (business_id, opening_hours, address, rules, free_text)
values (
  'd0000000-0000-4000-8000-000000000001',
  '{"lundi": "24h/24", "mardi": "24h/24", "mercredi": "24h/24", "jeudi": "24h/24", "vendredi": "24h/24", "samedi": "24h/24", "dimanche": "24h/24"}'::jsonb,
  'Agoè Zilon, derrière l''école Mariam, Lomé (Togo)',
  'Paiement à la livraison ou sur place. Aucune commande sans confirmation explicite du client.',
  'Restaurant de démonstration pour le hackathon. Cuisine locale : attiéké, riz au gras, frites, alloco.'
)
on conflict (business_id) do nothing;

insert into public.delivery_zones (business_id, neighborhood, fee_fcfa) values
  ('d0000000-0000-4000-8000-000000000001', 'Agoè', 500),
  ('d0000000-0000-4000-8000-000000000001', 'Cacavéli', 800),
  ('d0000000-0000-4000-8000-000000000001', 'Centre-ville', 1000)
on conflict (business_id, neighborhood) do nothing;

insert into public.menu_items (business_id, name, description, price_fcfa, category, available) values
  ('d0000000-0000-4000-8000-000000000001', 'Attiéké poulet', 'Attiéké, poulet, oignons, tomate', 2000, 'attiéké', true),
  ('d0000000-0000-4000-8000-000000000001', 'Attiéké poisson', 'Attiéké, poisson frit, oignons, tomate', 1500, 'attiéké', true),
  ('d0000000-0000-4000-8000-000000000001', 'Riz au gras poulet', 'Riz au gras, poulet, légumes', 2000, 'riz au gras', true),
  ('d0000000-0000-4000-8000-000000000001', 'Riz au gras poisson', 'Riz au gras, poisson, légumes', 1500, 'riz au gras', true),
  ('d0000000-0000-4000-8000-000000000001', 'Frites poulet', 'Frites maison, poulet, mayonnaise', 2000, 'frites', true),
  ('d0000000-0000-4000-8000-000000000001', 'Alloco poulet', 'Bananes plantain frites, poulet', 1500, 'alloco', true),
  ('d0000000-0000-4000-8000-000000000001', 'Salade de fruits', 'Fruits de saison', 1000, 'desserts', true),
  ('d0000000-0000-4000-8000-000000000001', 'Jus de gingembre', 'Boisson maison 50 cl', 500, 'boissons', true)
on conflict do nothing;

-- Démo publique : crédits illimités (jamais débitée), voir migration 20261127000100_credits.sql.
insert into public.credit_wallets (business_id, balance, unlimited)
values ('d0000000-0000-4000-8000-000000000001', 0, true)
on conflict (business_id) do update set unlimited = true;

-- Patron de démonstration : créer l'utilisateur dans Supabase Auth
-- (dashboard ou `supabase auth`), puis lier ici en remplaçant l'UUID :
-- insert into public.staff (user_id, business_id, role, display_name)
-- values ('<uuid-auth-du-patron>', 'd0000000-0000-4000-8000-000000000001', 'owner', 'Patron démo')
-- on conflict (user_id) do nothing;
