begin;

create table public.journal_personal_issues (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_en text not null check (length(trim(title_en)) > 0),
  title_es text not null check (length(trim(title_es)) > 0),
  preview_en text not null check (length(trim(preview_en)) > 0),
  preview_es text not null check (length(trim(preview_es)) > 0),
  body_en text[] not null check (cardinality(body_en) > 0),
  body_es text[] not null check (cardinality(body_es) > 0),
  cover_path text not null check (cover_path ~ '^/assets/covers/[a-z0-9-]+\.webp$'),
  cover_alt_en text not null,
  cover_alt_es text not null,
  approved_at timestamptz,
  published_at timestamptz,
  check (published_at is null or (approved_at is not null and published_at >= approved_at))
);

create function public.reset_journal_issue_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'approved_at' - 'published_at')
      is distinct from (to_jsonb(old) - 'approved_at' - 'published_at') then
    new.approved_at := null;
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger reset_journal_issue_approval
before update on public.journal_personal_issues
for each row execute function public.reset_journal_issue_approval();

create table public.journal_billing_events (
  event_id text primary key,
  event_type text not null,
  recorded_at timestamptz not null default now()
);

alter table public.journal_personal_issues enable row level security;
alter table public.journal_billing_events enable row level security;
revoke all on public.journal_personal_issues, public.journal_billing_events
  from public, anon, authenticated;
grant select, insert, update on public.journal_personal_issues to service_role;
grant select, insert on public.journal_billing_events to service_role;

commit;
