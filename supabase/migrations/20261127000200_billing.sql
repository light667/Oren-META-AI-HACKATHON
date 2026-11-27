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
