create table if not exists public.unio_daily_votes (
  poll_day date not null,
  vote_hash text not null check (vote_hash ~ '^[0-9a-f]{64}$'),
  choice smallint not null check (choice between 0 and 3),
  primary key (poll_day, vote_hash)
);
alter table public.unio_daily_votes enable row level security;
revoke all on table public.unio_daily_votes from public, anon, authenticated, service_role;
grant select, insert on table public.unio_daily_votes to service_role;
create or replace function public.unio_daily_vote_counts(p_day date)
returns table(choice smallint, votes bigint)
language sql stable security invoker set search_path = ''
as $$ select v.choice, count(*) from public.unio_daily_votes v where v.poll_day = p_day group by v.choice order by v.choice $$;
revoke all on function public.unio_daily_vote_counts(date) from public, anon, authenticated, service_role;
grant execute on function public.unio_daily_vote_counts(date) to service_role;
