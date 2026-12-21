create table if not exists public.pairings (
  code       text primary key,
  secret     text not null,
  expires_at timestamptz not null default now() + interval '10 minutes'
);

alter table public.pairings enable row level security;

create or replace function public.create_pairing(p_code text, p_secret text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_code !~ '^[A-HJ-NP-Z2-9]{6}$' or length(p_secret) < 20 or length(p_secret) > 64 then
    raise exception 'invalid pairing';
  end if;
  delete from public.pairings where expires_at < now();
  if (select count(*) from public.pairings) >= 1000 then
    raise exception 'too many active pairings';
  end if;
  insert into public.pairings (code, secret) values (p_code, p_secret);
end;
$$;

create or replace function public.claim_pairing(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s text;
begin

  delete from public.pairings
   where code = upper(trim(p_code)) and expires_at >= now()
  returning secret into s;
  return s;  
end;
$$;

revoke all on function public.create_pairing(text, text) from public;
revoke all on function public.claim_pairing(text) from public;
grant execute on function public.create_pairing(text, text) to anon, authenticated;
grant execute on function public.claim_pairing(text) to anon, authenticated;
