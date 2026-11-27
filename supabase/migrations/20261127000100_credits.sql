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
