-- Flag Builder: names players give to the invented country.
-- Paste this into Supabase → SQL Editor → Run. Run it once.
--
-- Security idea:
--   * Anyone may ADD a name (insert), but nobody may READ the raw table through the API.
--   * Counts come from one function, name_stats(), which only returns numbers and popular names.
--   * A name only shows up in "popular" when 3 or more players chose it, so one person can't
--     put something nasty on everyone's screen. Still slipped through? Add it to hidden_names.

-- 1. The table ---------------------------------------------------------------

create table public.country_names (
  id bigint generated always as identity primary key,
  puzzle integer not null check (puzzle >= 1),
  -- Stored normalised: lowercase, no spaces at the ends. Same rules as in names.js.
  name text not null check (
    char_length(name) between 2 and 24
    and name = lower(name)
    and name = btrim(name)
    and name ~ '^[[:alpha:]][[:alpha:] -]*$'
    and name !~ '  '
  ),
  -- A random id per browser (not a person): one name per player per puzzle.
  player uuid not null,
  created_at timestamptz not null default now(),
  unique (puzzle, player)
);

-- 2. Row Level Security: insert yes, read no ------------------------------------

alter table public.country_names enable row level security;

create policy "Anyone can add a name"
  on public.country_names
  for insert
  to anon, authenticated
  with check (true); -- the CHECK rules on the table already validate the name

-- Belt and braces: only allow inserting, nothing else.
revoke all on public.country_names from anon, authenticated;
grant insert (puzzle, name, player) on public.country_names to anon, authenticated;

-- 3. Names you want to keep off the "popular" list ------------------------------
-- Fill this yourself via Table Editor → hidden_names → Insert row (lowercase).

create table public.hidden_names (
  name text primary key
);

alter table public.hidden_names enable row level security;
revoke all on public.hidden_names from anon, authenticated;
-- No policies: only you (in the dashboard) can see or change it.

-- 4. The only way to read: counts ------------------------------------------------
-- "security definer" = runs with the rights of the owner, so it can count rows
-- that the public can't read. It only returns numbers and names chosen ≥ 3 times.

create or replace function public.name_stats(p_puzzle integer, p_name text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'total', (
      select count(*) from public.country_names where puzzle = p_puzzle
    ),
    'same', (
      select count(*) from public.country_names
      where puzzle = p_puzzle and name = lower(btrim(p_name))
    ),
    'top', coalesce((
      select json_agg(json_build_object('name', t.name, 'count', t.n) order by t.n desc, t.name)
      from (
        select c.name, count(*) as n
        from public.country_names c
        where c.puzzle = p_puzzle
          and not exists (select 1 from public.hidden_names h where h.name = c.name)
        group by c.name
        having count(*) >= 3
        order by n desc, c.name
        limit 5
      ) t
    ), '[]'::json)
  );
$$;

revoke execute on function public.name_stats(integer, text) from public;
grant execute on function public.name_stats(integer, text) to anon, authenticated;
